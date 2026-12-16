import { and, desc, eq, inArray } from "drizzle-orm"
import { db } from "@/db"
import {
  appSettings,
  runs,
  userSettings,
  type RunCursor,
  type RunParams,
  type RunStats,
} from "@/db/schema"
import { emit, incrementStats } from "@/lib/engine/events"
import { acquireLease, releaseLease, renewLease } from "@/lib/engine/lease"
import { isKillSwitchPaused } from "@/lib/engine/budget"
import { friendlyError } from "@/lib/errors"
import { runAgentStep } from "@/lib/agent/loop"
import { sendRunReportEmail } from "@/lib/digest/runReport"
import { ensureUserDefaults } from "@/db/seed"
import { RUN_POLICY } from "@/lib/engine/run-policy"

export class RunLimitError extends Error {}

export type CreateRunInput = {
  mode?: "BUSINESSES" | "BUYERS" | "BOTH"
  locations?: string[]
  categories?: string[]
  focus?: string
  intentKeywords?: string[]
  targetLeads?: number
}

const DEFAULT_CURSOR: RunCursor = {
  messages: [],
  stage: "plan",
  step: 0,
  toolCalls: 0,
  coverage: {},
}

export async function getActiveRun(userId: string) {
  const rows = await db
    .select()
    .from(runs)
    .where(and(eq(runs.userId, userId), inArray(runs.status, ["QUEUED", "RUNNING"])))
    .orderBy(desc(runs.createdAt))
    .limit(1)
  return rows[0] ?? null
}

export async function getRunForUser(runId: string, userId: string) {
  const [row] = await db
    .select()
    .from(runs)
    .where(and(eq(runs.id, runId), eq(runs.userId, userId)))
    .limit(1)
  return row ?? null
}

export async function listRunsForUser(userId: string, limit = 50) {
  return db
    .select()
    .from(runs)
    .where(eq(runs.userId, userId))
    .orderBy(desc(runs.createdAt))
    .limit(limit)
}

export async function createOrAttachRun(
  userId: string,
  input: CreateRunInput,
  opts: { trigger?: "MANUAL" | "WATCH" | "TICK"; watchId?: string } = {}
) {
  await ensureUserDefaults(userId)
  if (await isKillSwitchPaused()) {
    throw new RunLimitError("All agents are paused in Settings → Metrics. Resume them to start a run.")
  }
  const active = await getActiveRun(userId)
  if (active) {
    return { run: active, attached: true as const }
  }

  const mode = input.mode ?? "BUSINESSES"
  const locations = (input.locations ?? []).map((l) => l.trim()).filter(Boolean)
  // Automation (WATCH) with no locations is the global Kenya hunt; a manual
  // run with no location still defaults to Nairobi.
  const params: RunParams = {
    mode,
    locations: locations.length ? locations : opts.trigger === "WATCH" ? ["Kenya"] : ["Nairobi"],
    categories: (input.categories ?? []).map((c) => c.trim()).filter(Boolean),
    focus: input.focus?.trim() || undefined,
    intentKeywords: input.intentKeywords?.filter(Boolean),
    targetLeads: input.targetLeads ?? RUN_POLICY.qualityLeadTarget,
  }
  const [run] = await db
    .insert(runs)
    .values({
      userId,
      watchId: opts.watchId,
      trigger: opts.trigger ?? "MANUAL",
      mode,
      params,
      status: "QUEUED",
      cursor: DEFAULT_CURSOR,
    })
    .returning()
  return { run, attached: false as const }
}

export type AdvanceResult = {
  leased: boolean
  processed: number
  done: boolean
  status: string
  paused?: boolean
}

export async function advanceRun(
  runId: string,
  opts: { budgetMs?: number; maxSteps?: number } = {}
): Promise<AdvanceResult> {
  const budgetMs = opts.budgetMs ?? 7000
  const maxSteps = opts.maxSteps ?? 8
  const leaseToken = await acquireLease(runId)
  if (!leaseToken) {
    const [row] = await db.select({ status: runs.status }).from(runs).where(eq(runs.id, runId)).limit(1)
    return { leased: false, processed: 0, done: row ? row.status === "DONE" || row.status === "FAILED" || row.status === "CANCELLED" : true, status: row?.status ?? "UNKNOWN" }
  }

  let done = false
  let processed = 0
  let leaseLost = false
  let finalStatus = "RUNNING"
  const startedLoop = Date.now()

  try {
    const [initial] = await db.select().from(runs).where(eq(runs.id, runId)).limit(1)
    if (!initial) return { leased: true, processed: 0, done: true, status: "MISSING" }
    if (initial.status !== "QUEUED" && initial.status !== "RUNNING") {
      return { leased: true, processed: 0, done: true, status: initial.status }
    }
    if (await isKillSwitchPaused()) {
      return { leased: true, processed: 0, done: false, status: initial.status, paused: true }
    }

    await db
      .update(runs)
      .set({
        status: "RUNNING",
        startedAt: initial.startedAt ?? new Date(),
      })
      .where(eq(runs.id, runId))

    let cursor: RunCursor = structuredClone(initial.cursor)

    while (true) {
      const [current] = await db.select().from(runs).where(eq(runs.id, runId)).limit(1)
      if (!current) break
      if (current.leaseId !== leaseToken) {
        // Another worker took over after this worker stalled. Stop quietly; do not touch its lease.
        leaseLost = true
        break
      }
      if (current.status === "CANCELLED") {
        done = true
        finalStatus = "CANCELLED"
        break
      }
      if (processed > 0 && Date.now() - startedLoop >= budgetMs) break
      if (processed >= maxSteps) break

      // Safety stopping rules: stop discovery (never fail the run) once we have enough
      // qualified leads, or if a very long hunt needs to wrap up and finish drafting.
      const elapsedMinutes = current.startedAt
        ? (Date.now() - new Date(current.startedAt).getTime()) / 60_000
        : 0
      const discoveryStages = [
        "plan",
        "business_osm",
        "business_search",
        "business_enrich",
        "business_save",
        "intent_search",
        "intent_analyze",
        "intent_save",
      ]
      const timeSafetyHit = elapsedMinutes >= RUN_POLICY.safetyWallMinutes
      const stepSafetyHit = cursor.step >= RUN_POLICY.safetyMaxSteps
      if ((timeSafetyHit || stepSafetyHit) && discoveryStages.includes(cursor.stage)) {
        const reason = stepSafetyHit
          ? `step safety cap (${RUN_POLICY.safetyMaxSteps} steps)`
          : `time safety cap (${RUN_POLICY.safetyWallMinutes} min)`
        await emit(runId, {
          phase: "SYSTEM",
          kind: "THOUGHT",
          level: "WARN",
          message: `${reason} reached · wrapping up discovery and finishing drafts`,
          meta: {
            reason: stepSafetyHit ? "safety_max_steps" : "safety_wall_time",
            elapsedMinutes: Math.round(elapsedMinutes * 10) / 10,
            steps: cursor.step,
            leads: current.stats.leads,
          },
        })
        cursor = { ...cursor, stage: "drafts_prep" }
        await db.update(runs).set({ cursor }).where(eq(runs.id, runId))
        continue
      }

      try {
        const step = await runAgentStep({
          runId,
          userId: initial.userId,
          params: current.params,
          cursor,
          stats: current.stats,
          emit: async (event) => {
            await emit(runId, event)
          },
        })
        cursor = step.cursor
        cursor.step = (cursor.step ?? 0) + 1
        processed++
        await incrementStats(runId, { steps: 1 })
        if (step.done) {
          await db
            .update(runs)
            .set({
              cursor,
              status: step.status ?? "DONE",
              finishedAt: new Date(),
              lockedUntil: null,
              leaseId: null,
            })
            .where(eq(runs.id, runId))
          done = true
          finalStatus = step.status ?? "DONE"
          // Manual runs email the owner a report on completion; watch/tick
          // runs are covered by the 07:00 digest instead. A failed report
          // email is logged as a warning and never fails the finished run.
          if (finalStatus === "DONE" && initial.trigger === "MANUAL") {
            const report = await sendRunReportEmail(runId, initial.userId).catch((err) => ({
              status: "FAILED" as const,
              leadCount: 0,
              error: (err as Error).message,
            }))
            await emit(runId, {
              phase: "SYSTEM",
              kind: report.status === "SENT" ? "TOOL_OK" : "TOOL_FAIL",
              level: report.status === "SENT" ? "SUCCESS" : "WARN",
              message:
                report.status === "SENT"
                  ? `Report emailed to you · ${report.leadCount} lead${report.leadCount === 1 ? "" : "s"}`
                  : `Report email not sent · ${report.error ?? report.status} · use “Email report” in Runs to retry`,
              meta: { tool: "email_report", status: report.status, leadCount: report.leadCount, error: report.error ?? null },
            }).catch(() => {})
          }
          break
        }
        await db.update(runs).set({ cursor, status: "RUNNING" }).where(eq(runs.id, runId))
        await renewLease(runId, leaseToken)
      } catch (err) {
        const message = friendlyError(err, "Something interrupted this step, but the run can continue.")
        const retries = { ...(cursor.retries ?? {}) }
        const key = cursor.stage
        retries[key] = (retries[key] ?? 0) + 1
        cursor = { ...cursor, retries }
        await emit(runId, {
          phase: "SYSTEM",
          kind: "TOOL_FAIL",
          level: "ERROR",
          message:
            retries[key] >= 3
              ? `Skipping ${key} after repeated problems · ${message}`
              : `Step paused briefly · ${message} · retrying`,
          meta: { stage: key, error: message, attempt: retries[key], friendly: true },
        })
        if (retries[key] >= 3) {
          // Never let one stubborn stage kill the whole run; move to a safe next stage or finish honestly.
          const stage = cursor.stage
          const nextStage =
            stage === "business_osm"
              ? "business_search"
              : stage === "business_search"
                ? "business_enrich"
                : stage === "business_enrich"
                  ? "business_save"
                  : stage === "business_save"
                    ? "intent_search"
                    : stage === "intent_search"
                      ? "intent_analyze"
                      : stage === "intent_analyze"
                        ? "intent_save"
                        : stage === "intent_save"
                          ? "drafts_prep"
                          : stage === "drafts_prep"
                            ? "critic"
                            : stage === "drafts"
                              ? "critic"
                              : stage === "critic"
                                ? "finish"
                                : "finish"
          cursor = { ...cursor, stage: nextStage, retries: {} }
          await db.update(runs).set({ cursor }).where(eq(runs.id, runId))
          continue
        }
        await db.update(runs).set({ cursor }).where(eq(runs.id, runId))
      }
    }

    if (!done && !leaseLost) {
      finalStatus = "RUNNING"
      await db.update(runs).set({ status: "RUNNING" }).where(eq(runs.id, runId))
    }
    if (leaseLost) finalStatus = "RUNNING"
    return { leased: true, processed, done, status: finalStatus }
  } finally {
    await releaseLease(runId, leaseToken)
  }
}

export async function cancelRun(runId: string, userId: string) {
  const [updated] = await db
    .update(runs)
    .set({ status: "CANCELLED", lockedUntil: null, leaseId: null, finishedAt: new Date() })
    .where(and(eq(runs.id, runId), eq(runs.userId, userId), inArray(runs.status, ["QUEUED", "RUNNING"])))
    .returning({ id: runs.id })
  if (!updated) return false
  await emit(runId, {
    phase: "SYSTEM",
    kind: "RUN_DONE",
    level: "WARN",
    message: "Run cancelled by user",
    meta: { cancelled: true },
  })
  return true
}

export async function updateUserSettings(userId: string, patch: {
  digestEnabled?: boolean
  digestLocalTime?: string
  digestSkipIfEmpty?: boolean
  timezone?: string
  animationSpeed?: "1x" | "2x" | "off"
  limits?: Record<string, number>
  modelRoles?: Record<string, string[]>
}) {
  await ensureUserDefaults(userId)
  const [existing] = await db.select().from(userSettings).where(eq(userSettings.userId, userId)).limit(1)
  if (!existing) return
  await db
    .update(userSettings)
    .set({
      digestEnabled: patch.digestEnabled ?? existing.digestEnabled,
      digestLocalTime: patch.digestLocalTime ?? existing.digestLocalTime,
      digestSkipIfEmpty: patch.digestSkipIfEmpty ?? existing.digestSkipIfEmpty,
      timezone: patch.timezone ?? existing.timezone,
      animationSpeed: patch.animationSpeed ?? existing.animationSpeed,
      limits: patch.limits ? { ...existing.limits, ...patch.limits } : existing.limits,
      modelRoles: patch.modelRoles ?? existing.modelRoles,
      updatedAt: new Date(),
    })
    .where(eq(userSettings.userId, userId))
}

export async function retryFailedRun(runId: string, userId: string) {
  const [run] = await db
    .select()
    .from(runs)
    .where(and(eq(runs.id, runId), eq(runs.userId, userId)))
    .limit(1)
  if (!run) return null
  if (run.status !== "FAILED" && run.status !== "CANCELLED") return run
  await db
    .update(runs)
    .set({ status: "QUEUED", error: null, finishedAt: null, lockedUntil: null, leaseId: null })
    .where(eq(runs.id, runId))
  await emit(runId, {
    phase: "SYSTEM",
    kind: "THOUGHT",
    level: "INFO",
    message: "Run requeued by user",
    meta: { retried: true },
  })
  return { ...run, status: "QUEUED" as const }
}

void appSettings
void (null as unknown as RunStats)
