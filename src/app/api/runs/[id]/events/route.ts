import { NextResponse } from "next/server"
import { getApiUser } from "@/lib/auth"
import { getRunForUser } from "@/lib/engine/run"
import { getRunEventsForRun } from "@/lib/engine/events"

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await params
  const run = await getRunForUser(id, user.id)
  if (!run) return NextResponse.json({ error: "Not found" }, { status: 404 })
  const url = new URL(request.url)
  const after = Number(url.searchParams.get("after") ?? "0") || 0
  const events = await getRunEventsForRun(run.id, after)
  return NextResponse.json({
    events,
    run: {
      id: run.id,
      status: run.status,
      mode: run.mode,
      params: run.params,
      stats: run.stats,
      cursor: run.cursor,
      error: run.error,
      startedAt: run.startedAt,
      finishedAt: run.finishedAt,
    },
  })
}
