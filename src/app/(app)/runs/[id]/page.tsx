import { notFound } from "next/navigation"
import { eq } from "drizzle-orm"
import { requireUser } from "@/lib/auth"
import { db } from "@/db"
import { userSettings } from "@/db/schema"
import { getRunForUser } from "@/lib/engine/run"
import { getRunEventsForRun } from "@/lib/engine/events"
import { getUserLimits } from "@/lib/engine/budget"
import { RunReplayClient } from "@/components/stage/RunReplayClient"
import type { StageEvent, StageRun } from "@/components/stage/types"

export const metadata = { title: "Run replay" }

export default async function RunReplayPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser()
  const { id } = await params
  const run = await getRunForUser(id, user.id)
  if (!run) notFound()
  const events = await getRunEventsForRun(run.id, 0)
  const limits = await getUserLimits(user.id)
  const [settings] = await db
    .select({ animationSpeed: userSettings.animationSpeed })
    .from(userSettings)
    .where(eq(userSettings.userId, user.id))
    .limit(1)
  const serializedRun: StageRun = {
    id: run.id,
    status: run.status,
    mode: run.mode,
    params: run.params,
    stats: run.stats,
    cursor: run.cursor,
    error: run.error,
    startedAt: run.startedAt?.toISOString() ?? null,
    finishedAt: run.finishedAt?.toISOString() ?? null,
    createdAt: run.createdAt.toISOString(),
    trigger: run.trigger,
  }
  const serializedEvents: StageEvent[] = events.map((e) => ({
    id: e.id,
    runId: e.runId,
    seq: e.seq,
    at: e.at.toISOString(),
    phase: e.phase,
    kind: e.kind,
    level: e.level,
    message: e.message,
    meta: e.meta,
  }))
  return (
    <RunReplayClient
      run={serializedRun}
      events={serializedEvents}
      limits={limits}
      initialSpeed={settings?.animationSpeed ?? "1x"}
    />
  )
}
