import type { RunCursor, RunParams, RunStats, UserLimits } from "@/db/schema"

export type StageEvent = {
  id: number
  runId: string
  seq: number
  at: string
  phase: string
  kind: string
  level: string
  message: string
  meta: Record<string, unknown>
}

export type StageRun = {
  id: string
  status: "QUEUED" | "RUNNING" | "DONE" | "FAILED" | "CANCELLED"
  mode: "BUSINESSES" | "BUYERS" | "BOTH"
  params: RunParams
  stats: RunStats
  cursor: RunCursor
  error: string | null
  startedAt: string | null
  finishedAt: string | null
  createdAt: string
  trigger?: string
}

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

export const LOOP_NODES = [
  { key: "think", label: "Think", target: "loop-think" },
  { key: "act", label: "Act", target: "loop-act" },
  { key: "observe", label: "Observe", target: "loop-observe" },
  { key: "evaluate", label: "Evaluate", target: "loop-evaluate" },
] as const

export type LoopNodeKey = (typeof LOOP_NODES)[number]["key"]

export function loopNodeForEvent(event: Pick<StageEvent, "phase" | "kind">): LoopNodeKey {
  if (
    ["TOOL_OK", "TOOL_EMPTY", "TOOL_FAIL", "PAGE_READ", "CONTACT_FOUND", "SKIPPED_QUOTA", "SKIPPED_ROBOTS", "SKIPPED_POLICY"].includes(
      event.kind
    )
  ) {
    return "observe"
  }
  if (event.kind === "TOOL_CALL") return "act"
  if (event.kind === "LEAD_FOUND" || event.kind === "DRAFT_READY" || event.kind === "CRITIC_VERDICT") return "evaluate"
  if (event.phase === "PLAN" || event.phase === "SYSTEM") return "think"
  if (event.phase === "SEARCH" || event.phase === "SCRAPE" || event.phase === "DRAFT") return "act"
  return "evaluate"
}

export function eventGlyph(event: Pick<StageEvent, "kind" | "level">) {
  if (event.kind === "LEAD_FOUND") return "◇"
  if (event.kind === "DRAFT_READY") return "✓"
  if (event.kind === "RATE_LIMITED") return "⚠"
  if (event.kind === "MODEL_FALLBACK") return "⇄"
  if (event.kind === "PAGE_READ") return "✓"
  if (event.kind === "CONTACT_FOUND") return "·"
  if (event.kind.startsWith("SKIPPED") || event.kind === "DUPLICATE" || event.kind === "SUPPRESSED") return "⊘"
  if (event.kind === "TOOL_EMPTY" || event.level === "EMPTY") return "○"
  if (event.kind === "TOOL_FAIL" || event.kind === "RUN_FAIL" || event.level === "ERROR") return "✗"
  if (event.kind === "TOOL_CALL") return "→"
  if (event.kind === "THOUGHT") return "·"
  if (event.kind === "STAGE_START") return "▸"
  if (event.kind === "BUDGET_HIT" || event.kind === "CRITIC_VERDICT") return event.level === "WARN" ? "⚠" : "✓"
  if (event.kind === "RUN_DONE") return event.level === "EMPTY" ? "○" : "✓"
  if (event.kind === "TOOL_OK") return "✓"
  return "·"
}

export function feedCategory(event: Pick<StageEvent, "kind" | "level">): "found" | "failed" | "skipped" | "other" {
  if (["LEAD_FOUND", "DRAFT_READY", "CONTACT_FOUND"].includes(event.kind)) return "found"
  if (event.level === "ERROR" || event.kind === "TOOL_FAIL" || event.kind === "RUN_FAIL") return "failed"
  if (
    event.kind.startsWith("SKIPPED") ||
    ["TOOL_EMPTY", "DUPLICATE", "SUPPRESSED", "BUDGET_HIT"].includes(event.kind) ||
    event.level === "EMPTY" ||
    event.level === "WARN"
  ) {
    return "skipped"
  }
  return "other"
}
