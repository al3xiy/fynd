import { Suspense } from "react"
import { eq } from "drizzle-orm"
import { requireUser } from "@/lib/auth"
import { db } from "@/db"
import { userSettings } from "@/db/schema"
import { listRunsForUser } from "@/lib/engine/run"
import { RunsClient, type RunListItem } from "@/components/runs/RunsClient"

export const metadata = { title: "Runs" }

export default async function RunsPage({
  searchParams,
}: {
  searchParams: Promise<{ run?: string }>
}) {
  const user = await requireUser()
  const sp = await searchParams
  const runs = await listRunsForUser(user.id)
  const [settings] = await db
    .select({ animationSpeed: userSettings.animationSpeed })
    .from(userSettings)
    .where(eq(userSettings.userId, user.id))
    .limit(1)
  const serialized: RunListItem[] = runs.map((run) => ({
    id: run.id,
    mode: run.mode,
    status: run.status,
    trigger: run.trigger,
    params: run.params,
    stats: run.stats,
    cursor: run.cursor,
    error: run.error,
    createdAt: run.createdAt.toISOString(),
    startedAt: run.startedAt?.toISOString() ?? null,
    finishedAt: run.finishedAt?.toISOString() ?? null,
  }))
  return (
    <Suspense fallback={null}>
      <RunsClient
        runs={serialized}
        initialRunId={sp.run ?? null}
        initialSpeed={settings?.animationSpeed ?? "1x"}
      />
    </Suspense>
  )
}
