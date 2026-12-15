import { NextResponse } from "next/server"
import { getApiUser } from "@/lib/auth"
import { getRunForUser } from "@/lib/engine/run"
import { getRunEventsForRun } from "@/lib/engine/events"

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await params
  const run = await getRunForUser(id, user.id)
  if (!run) return NextResponse.json({ error: "Not found" }, { status: 404 })
  const events = await getRunEventsForRun(run.id, 0)
  return NextResponse.json({ run, events })
}
