import { NextResponse } from "next/server"
import { getApiUser } from "@/lib/auth"
import { getRunForUser, retryFailedRun, advanceRun } from "@/lib/engine/run"
import { scheduleAdvance } from "@/lib/engine/after"

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await params
  const run = await getRunForUser(id, user.id)
  if (!run) return NextResponse.json({ error: "Not found" }, { status: 404 })
  if (run.status === "RUNNING" || run.status === "QUEUED") {
    const res = await advanceRun(run.id, { budgetMs: 4000, maxSteps: 4 })
    if (!res.done) scheduleAdvance(run.id)
    return NextResponse.json({ ok: true, requeued: false, advance: res })
  }
  if (run.status === "FAILED" || run.status === "CANCELLED") {
    const requeued = await retryFailedRun(run.id, user.id)
    if (!requeued) return NextResponse.json({ error: "Could not retry" }, { status: 400 })
    const res = await advanceRun(run.id, { budgetMs: 3000, maxSteps: 2 })
    if (!res.done) scheduleAdvance(run.id)
    return NextResponse.json({ ok: true, requeued: true, advance: res })
  }
  return NextResponse.json({ ok: false, error: "Run already finished" }, { status: 409 })
}
