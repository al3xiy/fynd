import { NextResponse } from "next/server"
import { getApiUser } from "@/lib/auth"
import { env } from "@/lib/env"
import { advanceRun, getRunForUser } from "@/lib/engine/run"
import { scheduleAdvance } from "@/lib/engine/after"
import { friendlyError } from "@/lib/errors"

export const maxDuration = 60

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const authHeader = request.headers.get("authorization") ?? ""
  const isCron = Boolean(env.CRON_SECRET) && authHeader === `Bearer ${env.CRON_SECRET}`
  if (!isCron) {
    const user = await getApiUser()
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    const run = await getRunForUser(id, user.id)
    if (!run) return NextResponse.json({ error: "Not found" }, { status: 404 })
  }
  const body = (await request.json().catch(() => ({}))) as { budgetMs?: number; maxSteps?: number }
  try {
    const result = await advanceRun(id, {
      budgetMs: Math.min(body.budgetMs ?? 6000, 30_000),
      maxSteps: Math.min(body.maxSteps ?? 8, 12),
    })
    if (!result.done && !result.paused && result.status === "RUNNING") {
      scheduleAdvance(id)
    }
    return NextResponse.json(result)
  } catch (err) {
    const message = friendlyError(err, "The run paused briefly while saving. It will continue automatically.")
    scheduleAdvance(id)
    return NextResponse.json({ leased: false, processed: 0, done: false, status: "RUNNING", error: message }, { status: 200 })
  }
}
