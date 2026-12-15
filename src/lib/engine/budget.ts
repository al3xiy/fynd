import { eq } from "drizzle-orm"
import { db } from "@/db"
import { appSettings, userSettings, type RunStats, type RunParams, type UserLimits } from "@/db/schema"

export const DEFAULT_LIMITS: UserLimits = {
  manualRunsPerDay: 10,
  activeRuns: 1,
  maxStepsPerRun: 40,
  maxSearchesPerRun: 25,
  maxPagesPerRun: 60,
  maxLlmCallsPerRun: 80,
  maxWallMinutesPerRun: 12,
  draftGenerationsPerDay: 40,
  dailySearches: 120,
}

export async function getUserLimits(userId: string): Promise<UserLimits> {
  const row = await db
    .select({ limits: userSettings.limits })
    .from(userSettings)
    .where(eq(userSettings.userId, userId))
    .limit(1)
  return { ...DEFAULT_LIMITS, ...(row[0]?.limits ?? {}) }
}

export type BudgetHit = {
  reason:
    | "max_steps"
    | "max_llm_calls"
    | "max_searches"
    | "max_pages"
    | "max_wall_time"
    | "target_leads"
  message: string
}

export function checkRunBudget(input: {
  stats: RunStats
  limits: UserLimits
  params: RunParams
  startedAt: Date | null
  cursorStep?: number
  now?: Date
}): BudgetHit | null {
  const { stats, limits, params } = input
  const step = input.cursorStep ?? stats.steps
  const now = input.now ?? new Date()
  if (step >= limits.maxStepsPerRun) {
    return {
      reason: "max_steps",
      message: `Step budget reached (${limits.maxStepsPerRun} steps)`,
    }
  }
  if (stats.llmCalls >= limits.maxLlmCallsPerRun) {
    return {
      reason: "max_llm_calls",
      message: `LLM call budget reached (${limits.maxLlmCallsPerRun} calls)`,
    }
  }
  if (stats.searches >= limits.maxSearchesPerRun) {
    return {
      reason: "max_searches",
      message: `Search budget reached (${limits.maxSearchesPerRun} searches)`,
    }
  }
  if (stats.pages >= limits.maxPagesPerRun) {
    return {
      reason: "max_pages",
      message: `Page budget reached (${limits.maxPagesPerRun} pages)`,
    }
  }
  if (input.startedAt) {
    const elapsedMin = (now.getTime() - input.startedAt.getTime()) / 60_000
    if (elapsedMin >= limits.maxWallMinutesPerRun) {
      return {
        reason: "max_wall_time",
        message: `Wall-clock budget reached (${limits.maxWallMinutesPerRun} min)`,
      }
    }
  }
  if (params.targetLeads && stats.leads >= params.targetLeads) {
    return {
      reason: "target_leads",
      message: `Target lead count reached (${params.targetLeads} leads)`,
    }
  }
  return null
}

export async function isKillSwitchPaused(): Promise<boolean> {
  const rows = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, "kill_switch"))
    .limit(1)
    .catch(() => [])
  const value = rows[0]?.value as { paused?: boolean } | undefined
  return Boolean(value?.paused)
}

export async function setKillSwitch(paused: boolean) {
  await db
    .insert(appSettings)
    .values({ key: "kill_switch", value: { paused }, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: { value: { paused }, updatedAt: new Date() },
    })
}
