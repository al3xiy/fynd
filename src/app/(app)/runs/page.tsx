import { requireUser } from "@/lib/auth"
import { listRunsForUser } from "@/lib/engine/run"
import { RunsClient, type RunListItem } from "@/components/runs/RunsClient"

export const metadata = { title: "Runs" }

export default async function RunsPage() {
  const user = await requireUser()
  const runs = await listRunsForUser(user.id)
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
  return <RunsClient runs={serialized} />
}
