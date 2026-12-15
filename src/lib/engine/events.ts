import { asc, eq, gt, sql } from "drizzle-orm"
import { db } from "@/db"
import { runEvents, runs, type RunStats } from "@/db/schema"

export type EventPhase = "PLAN" | "SEARCH" | "SCRAPE" | "ANALYZE" | "COMPILE" | "DRAFT" | "SYSTEM"
export type EventKind =
  | "STAGE_START"
  | "THOUGHT"
  | "TOOL_CALL"
  | "TOOL_OK"
  | "TOOL_EMPTY"
  | "TOOL_FAIL"
  | "SKIPPED_QUOTA"
  | "SKIPPED_ROBOTS"
  | "SKIPPED_POLICY"
  | "PAGE_READ"
  | "CONTACT_FOUND"
  | "LEAD_FOUND"
  | "DUPLICATE"
  | "SUPPRESSED"
  | "DRAFT_READY"
  | "RATE_LIMITED"
  | "MODEL_FALLBACK"
  | "CRITIC_VERDICT"
  | "BUDGET_HIT"
  | "RUN_DONE"
  | "RUN_FAIL"
  | string

export type EmitEventInput = {
  phase: EventPhase
  kind: EventKind
  level?: "INFO" | "SUCCESS" | "EMPTY" | "WARN" | "ERROR"
  message: string
  meta?: Record<string, unknown>
}

export type RunEventRow = typeof runEvents.$inferSelect

export async function emit(runId: string, input: EmitEventInput): Promise<RunEventRow> {
  const [updated] = await db
    .update(runs)
    .set({ nextSeq: sql`${runs.nextSeq} + 1` })
    .where(eq(runs.id, runId))
    .returning({ nextSeq: runs.nextSeq })
  if (!updated) throw new Error(`Run ${runId} not found`)
  const seq = updated.nextSeq - 1
  let safeMeta: Record<string, unknown> = {}
  try {
    safeMeta = JSON.parse(
      JSON.stringify(input.meta ?? {})
        .replace(/\\u0000/g, "")
        .replace(/\u0000/g, "")
    ) as Record<string, unknown>
  } catch {
    safeMeta = {}
  }
  const [row] = await db
    .insert(runEvents)
    .values({
      runId,
      seq,
      phase: input.phase,
      kind: input.kind,
      level: input.level ?? "INFO",
      message: input.message.replace(/\u0000/g, "").slice(0, 5000),
      meta: safeMeta,
    })
    .returning()
  if ((input.level ?? "INFO") === "ERROR") {
    await incrementStats(runId, { errors: 1 }).catch(() => {})
  }
  return row
}

const STAT_KEYS = new Set<keyof RunStats>([
  "steps",
  "searches",
  "pages",
  "leads",
  "contacts",
  "errors",
  "llmCalls",
  "tokens",
  "skipped",
  "duplicates",
  "found",
  "read",
  "hasContact",
  "deduped",
  "saved",
  "rateLimited",
  "modelFallbacks",
])

export async function incrementStats(runId: string, delta: Partial<Record<keyof RunStats, number>>) {
  const entries = Object.entries(delta).filter(
    ([key, value]) => STAT_KEYS.has(key as keyof RunStats) && typeof value === "number" && value !== 0
  )
  if (entries.length === 0) return
  const parts = entries.map(([key, value]) => {
    const keyLit = sql.raw(`'${key}'`)
    return sql`${keyLit}, to_jsonb(coalesce((${runs.stats} ->> ${keyLit})::int, 0) + ${Number(value)}::int)`
  })
  await db.execute(
    sql`UPDATE runs SET stats = stats || jsonb_build_object(${sql.join(parts, sql`, `)}) WHERE id = ${runId}`
  )
}

export async function getRunEvents(runId: string, afterSeq = 0, limit = 2000) {
  return db
    .select()
    .from(runEvents)
    .where(gt(runEvents.seq, afterSeq))
    .orderBy(asc(runEvents.seq))
    .limit(limit)
}

export async function getRunEventsForRun(runId: string, afterSeq = 0) {
  const { and } = await import("drizzle-orm")
  return db
    .select()
    .from(runEvents)
    .where(and(eq(runEvents.runId, runId), gt(runEvents.seq, afterSeq)))
    .orderBy(asc(runEvents.seq))
    .limit(2000)
}
