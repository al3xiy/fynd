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
import { acquireLease, releaseLease } from "@/lib/engine/lease"
import { isKillSwitchPaused } from "@/lib/engine/budget"
import { friendlyError } from "@/lib/errors"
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
    throw new RunLimitError("All agents are paused in Settings → Metrics. Resume them to start a run.")
  }
  const active = await getActiveRun(userId)
  if (active) {
    return { run: active, attached: true as const }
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
            })
            .where(eq(runs.id, runId))
          done = true
          finalStatus = step.status ?? "DONE"
          break
        }
        await db.update(runs).set({ cursor, status: "RUNNING" }).where(eq(runs.id, runId))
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
