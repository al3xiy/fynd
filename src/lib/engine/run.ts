import { and, desc, eq, inArray, sql } from "drizzle-orm"
import { db } from "@/db"
import {
  appSettings,
  leads,
  runs,
  userSettings,
  type RunCursor,
  type RunParams,
  type RunStats,
} from "@/db/schema"
import { emit, incrementStats } from "@/lib/engine/events"
import { acquireLease, releaseLease } from "@/lib/engine/lease"
import { checkRunBudget, getUserLimits, isKillSwitchPaused } from "@/lib/engine/budget"
import { runAgentStep } from "@/lib/agent/loop"
import { ensureUserDefaults } from "@/db/seed"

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
    throw new RunLimitError("All agents are paused in Settings → Limits. Resume them to start a run.")
  }
  const limits = await getUserLimits(userId)
  const active = await getActiveRun(userId)
  if (active && (limits.activeRuns <= 1 || active.status === "RUNNING")) {
    return { run: active, attached: true as const }
  }
  if (limits.activeRuns > 1) {
    const actives = await db
      .select({ id: runs.id })
      .from(runs)
      .where(and(eq(runs.userId, userId), inArray(runs.status, ["QUEUED", "RUNNING"])))
    if (actives.length >= limits.activeRuns) {
      return { run: active!, attached: true as const }
    }
  }
  if ((opts.trigger ?? "MANUAL") === "MANUAL") {
    const countRows = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(runs)
      .where(
        and(
          eq(runs.userId, userId),
          eq(runs.trigger, "MANUAL"),
          sql`${runs.createdAt} >= (date_trunc('day', now() AT TIME ZONE 'Africa/Nairobi') AT TIME ZONE 'Africa/Nairobi')`
        )
      )
    const count = countRows[0]?.count ?? 0
    if (count >= limits.manualRunsPerDay) {
      throw new RunLimitError(
        `Daily manual run limit reached (${limits.manualRunsPerDay}/day). Adjust it in Settings → Limits or wait until tomorrow (EAT).`
      )
    }
  }

  const mode = input.mode ?? "BUSINESSES"
  const locations = (input.locations ?? []).map((l) => l.trim()).filter(Boolean)
  const params: RunParams = {
    mode,
    locations: locations.length ? locations : ["Nairobi"],
    categories: (input.categories ?? []).map((c) => c.trim()).filter(Boolean),
    focus: input.focus?.trim() || undefined,
    intentKeywords: input.intentKeywords?.filter(Boolean),
    targetLeads:
      input.targetLeads ??
      (mode === "BUYERS" ? 10 : mode === "BOTH" ? 18 : 15),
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
  const leased = await acquireLease(runId)
  if (!leased) {
    const [row] = await db.select({ status: runs.status }).from(runs).where(eq(runs.id, runId)).limit(1)
    return { leased: false, processed: 0, done: row ? row.status === "DONE" || row.status === "FAILED" || row.status === "CANCELLED" : true, status: row?.status ?? "UNKNOWN" }
  }

  let done = false
  let processed = 0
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
      if (current.status === "CANCELLED") {
        done = true
        finalStatus = "CANCELLED"
        break
      }
      if (processed > 0 && Date.now() - startedLoop >= budgetMs) break
      if (processed >= maxSteps) break

      const limits = await getUserLimits(initial.userId)
      let hit = checkRunBudget({
        stats: current.stats,
        limits,
        params: current.params,
        startedAt: current.startedAt,
        cursorStep: cursor.step,
      })

      if (hit?.reason === "target_leads") {
        const searchStage = [
          "plan",
          "business_osm",
          "business_search",
          "business_enrich",
          "business_save",
          "intent_search",
          "intent_analyze",
          "intent_save",
        ].includes(cursor.stage)
        if (searchStage) {
          await emit(runId, {
            phase: "PLAN",
            kind: "THOUGHT",
            level: "INFO",
            message: `Target lead count reached · moving to drafts`,
            meta: { targetLeads: current.params.targetLeads },
          })
          cursor = { ...cursor, stage: "drafts_prep" }
          await db.update(runs).set({ cursor }).where(eq(runs.id, runId))
          hit = null
        } else {
          hit = null
        }
      }

      if (hit) {
        await emit(runId, {
          phase: "SYSTEM",
          kind: "BUDGET_HIT",
          level: "WARN",
          message: hit.message,
          meta: { reason: hit.reason, stats: current.stats },
        })
        const leadRows = await db
          .select({ type: leads.type })
          .from(leads)
          .where(eq(leads.runId, runId))
        const summary = `Run stopped by budget · ${hit.message} · ${leadRows.length} leads collected${leadRows.length > 0 ? " · drafts created where possible" : ""}.`
        cursor = { ...cursor, stage: "done", finishedReason: summary }
        await db
          .update(runs)
          .set({ cursor, status: "DONE", finishedAt: new Date(), lockedUntil: null })
          .where(eq(runs.id, runId))
        await emit(runId, {
          phase: "SYSTEM",
          kind: "RUN_DONE",
          level: "WARN",
          message: summary,
          meta: { reason: hit.reason, stats: current.stats },
        })
        done = true
        finalStatus = "DONE"
        break
      }

      try {
        const step = await runAgentStep({
          runId,
          userId: initial.userId,
          params: current.params,
          cursor,
          stats: current.stats,
          limits,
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
            })
            .where(eq(runs.id, runId))
          done = true
          finalStatus = step.status ?? "DONE"
          break
        }
        await db.update(runs).set({ cursor, status: "RUNNING" }).where(eq(runs.id, runId))
      } catch (err) {
        const message = ((err as Error).message || "Unknown agent error")
          .replace(/\u0000/g, "")
          .replace(/\s+/g, " ")
          .slice(0, 400)
        const retries = { ...(cursor.retries ?? {}) }
        const key = cursor.stage
        retries[key] = (retries[key] ?? 0) + 1
        cursor = { ...cursor, retries }
        await emit(runId, {
          phase: "SYSTEM",
          kind: "TOOL_FAIL",
          level: "ERROR",
          message: `Agent step failed · ${key} · ${message}${retries[key] >= 3 ? " · giving up on this run" : " · retrying"}`,
          meta: { stage: key, error: message, attempt: retries[key] },
        })
        if (retries[key] >= 3) {
          cursor.finishedReason = `Run failed after repeated errors: ${message}`
          await db
            .update(runs)
            .set({
              cursor,
              status: "FAILED",
              error: message,
              finishedAt: new Date(),
              lockedUntil: null,
            })
            .where(eq(runs.id, runId))
          await emit(runId, {
            phase: "SYSTEM",
            kind: "RUN_FAIL",
            level: "ERROR",
            message: `Run failed · ${message}`,
            meta: { stage: key, error: message },
          })
          done = true
          finalStatus = "FAILED"
          break
        }
        await db.update(runs).set({ cursor }).where(eq(runs.id, runId))
      }
    }

    if (!done) {
      finalStatus = "RUNNING"
      await db.update(runs).set({ status: "RUNNING", lockedUntil: null }).where(eq(runs.id, runId))
    }
    return { leased: true, processed, done, status: finalStatus }
  } finally {
    if (!done) await releaseLease(runId).catch(() => {})
  }
}

export async function cancelRun(runId: string, userId: string) {
  const [updated] = await db
    .update(runs)
    .set({ status: "CANCELLED", lockedUntil: null, finishedAt: new Date() })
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
    .set({ status: "QUEUED", error: null, finishedAt: null, lockedUntil: null })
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
