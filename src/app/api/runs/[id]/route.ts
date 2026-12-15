import { NextResponse } from "next/server"
import { getApiUser } from "@/lib/auth"
import { getRunForUser } from "@/lib/engine/run"
import { and, eq } from "drizzle-orm"
import { db } from "@/db"
import { runs } from "@/db/schema"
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

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await params
  const run = await getRunForUser(id, user.id)
  if (!run) return NextResponse.json({ error: "Run not found" }, { status: 404 })
  if (run.status === "QUEUED" || run.status === "RUNNING") {
    return NextResponse.json(
      { error: "Cancel the active run before deleting it." },
      { status: 409 }
    )
  }
  const [deleted] = await db
    .delete(runs)
    .where(and(eq(runs.id, id), eq(runs.userId, user.id)))
    .returning({ id: runs.id })
  if (!deleted) return NextResponse.json({ error: "Run not found" }, { status: 404 })
  return NextResponse.json({ ok: true, id: deleted.id })
}
