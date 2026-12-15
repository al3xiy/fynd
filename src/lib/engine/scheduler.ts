import { and, eq, inArray, lt, or, sql } from "drizzle-orm"
import { db } from "@/db"
import { leads, pages, runEvents, runs, sourceCache, watches } from "@/db/schema"
import { advanceRun, createOrAttachRun } from "@/lib/engine/run"
import { isKillSwitchPaused } from "@/lib/engine/budget"

export type WatchRow = typeof watches.$inferSelect

export function isWatchDue(watch: Pick<WatchRow, "lastRunAt" | "frequency">, now: Date): boolean {
  if (!watch.lastRunAt) return true
  const elapsedMs = now.getTime() - watch.lastRunAt.getTime()
  if (elapsedMs < 0) return true
  switch (watch.frequency) {
    case "TWICE_DAILY":
      return elapsedMs >= 10 * 60 * 60 * 1000
    case "WEEKLY":
      return elapsedMs >= (6 * 24 + 20) * 60 * 60 * 1000
    case "DAILY":
    default:
      return elapsedMs >= 22 * 60 * 60 * 1000
  }
}

export async function pruneRetention(now = new Date()) {
  const eventsCutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
  const leadsCutoff = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000)
  const pagesCutoff = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000)
  const deletedEvents = await db
    .delete(runEvents)
    .where(lt(runEvents.at, eventsCutoff))
    .returning({ id: runEvents.id })
    .catch(() => [])
  const deletedLeads = await db
    .delete(leads)
    .where(
      and(
        inArray(leads.status, ["NEW", "SKIP"]),
        lt(leads.firstSeenAt, leadsCutoff)
      )
    )
    .returning({ id: leads.id })
    .catch(() => [])
  const deletedPages = await db
    .delete(pages)
    .where(lt(pages.fetchedAt, pagesCutoff))
    .returning({ id: pages.id })
    .catch(() => [])
  await db
    .delete(sourceCache)
    .where(lt(sourceCache.expiresAt, now))
    .catch(() => {})
  return {
    runEvents: deletedEvents.length,
    leads: deletedLeads.length,
    pages: deletedPages.length,
  }
}

export async function tickCron(now = new Date()) {
  const paused = await isKillSwitchPaused()
  const pruned = await pruneRetention(now)
  if (paused) {
    return { paused, advanced: 0, runsStarted: 0, watchRuns: [], pruned }
  }

  const activeRuns = await db
    .select({ id: runs.id })
    .from(runs)
    .where(inArray(runs.status, ["QUEUED", "RUNNING"]))
    .limit(10)
  let advanced = 0
  const advanceResults = []
  for (const r of activeRuns) {
    const res = await advanceRun(r.id, { budgetMs: 4000, maxSteps: 4 })
    if (res.processed > 0) advanced++
    advanceResults.push({ runId: r.id, ...res })
  }

  const enabledWatches = await db
    .select()
    .from(watches)
    .where(eq(watches.enabled, true))
    .limit(100)
  const watchRuns: Array<{ watchId: string; runId: string; started: boolean }> = []
  for (const watch of enabledWatches) {
    if (!isWatchDue(watch, now)) continue
    if (watchRuns.length >= 10) break
    try {
      const { run, attached } = await createOrAttachRun(
        watch.userId,
        {
          mode: watch.mode,
          locations: watch.locations,
          categories: watch.categories,
          focus: watch.focusText || undefined,
          intentKeywords: watch.intentKeywords,
        },
        { trigger: "WATCH", watchId: watch.id }
      )
      watchRuns.push({ watchId: watch.id, runId: run.id, started: !attached })
      if (!attached) {
        await db
          .update(watches)
          .set({ lastRunAt: now, updatedAt: now })
          .where(eq(watches.id, watch.id))
        const res = await advanceRun(run.id, { budgetMs: 3000, maxSteps: 3 })
        if (res.processed > 0) advanced++
      }
    } catch (err) {
      watchRuns.push({ watchId: watch.id, runId: "", started: false })
      void err
    }
  }

  const runsStarted = watchRuns.filter((w) => w.started).length
  return {
    paused,
    advanced,
    runsStarted,
    watchRuns,
    advanceResults,
    pruned,
    at: now.toISOString(),
  }
}

export async function findDueWatches(now = new Date()) {
  const rows = await db
    .select()
    .from(watches)
    .where(eq(watches.enabled, true))
  return rows.filter((w) => isWatchDue(w, now))
}

void or
void sql
