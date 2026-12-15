import { eq } from "drizzle-orm"
import { requireUser } from "@/lib/auth"
import { db } from "@/db"
import { offerProfiles, runs as runsTable, userSettings } from "@/db/schema"
import { getActiveRun } from "@/lib/engine/run"
import { getRunEventsForRun } from "@/lib/engine/events"
import { getUserLimits } from "@/lib/engine/budget"
import { TAXONOMY } from "@/fixtures/taxonomy"
import { AgentStage } from "@/components/stage/AgentStage"
import type { StageEvent, StageRun } from "@/components/stage/types"

export const metadata = { title: "Agent" }

function serializeRun(run: typeof runsTable.$inferSelect): StageRun {
  return {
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
}

export default async function AgentPage({
  searchParams,
}: {
  searchParams: Promise<{ autorun?: string }>
}) {
  const user = await requireUser()
  const sp = await searchParams
  const [offer] = await db
    .select()
    .from(offerProfiles)
    .where(eq(offerProfiles.userId, user.id))
    .limit(1)
  const limits = await getUserLimits(user.id)
  const [settings] = await db
    .select({ animationSpeed: userSettings.animationSpeed })
    .from(userSettings)
    .where(eq(userSettings.userId, user.id))
    .limit(1)
  const active = await getActiveRun(user.id)
  let initialRun: StageRun | null = null
  let initialEvents: StageEvent[] = []
  if (active) {
    initialRun = serializeRun(active)
    const rows = await getRunEventsForRun(active.id, 0)
    initialEvents = rows.map((e) => ({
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
  }
  return (
    <AgentStage
      categoryOptions={TAXONOMY.map((c) => ({ slug: c.slug, name: c.name, group: c.group }))}
      defaultLocation={offer?.defaultLocation || "Nairobi"}
      limits={limits}
      initialSpeed={settings?.animationSpeed ?? "1x"}
      initialMode={sp.autorun === "buyers" ? "BUYERS" : "BUSINESSES"}
      initialRun={initialRun}
      initialEvents={initialEvents}
      autorun={sp.autorun ?? null}
    />
  )
}
