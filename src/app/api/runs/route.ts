import { NextResponse } from "next/server"
import { z } from "zod"
import { getApiUser } from "@/lib/auth"
import { advanceRun, createOrAttachRun, getRunForUser, listRunsForUser, RunLimitError } from "@/lib/engine/run"
import { scheduleAdvance } from "@/lib/engine/after"
import { getRunEventsForRun } from "@/lib/engine/events"
import { isKillSwitchPaused } from "@/lib/engine/budget"
import { friendlyError } from "@/lib/errors"

const createRunSchema = z.object({
  mode: z.enum(["BUSINESSES", "BUYERS", "BOTH"]).default("BUSINESSES"),
  locations: z.array(z.string().min(1).max(80)).max(5).optional(),
  categories: z.array(z.string().max(80)).max(20).optional(),
  focus: z.string().max(400).optional(),
  intentKeywords: z.array(z.string().max(80)).max(10).optional(),
  targetLeads: z.number().int().min(1).max(50).optional(),
})

export async function GET() {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const runs = await listRunsForUser(user.id)
  return NextResponse.json({ runs })
}

export async function POST(request: Request) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = await request.json().catch(() => null)
  const parsed = createRunSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid run parameters", issues: parsed.error.issues }, { status: 400 })
  }
  try {
    const { run, attached } = await createOrAttachRun(user.id, parsed.data)
    if (await isKillSwitchPaused()) {
      return NextResponse.json({ run, attached, paused: true })
    }
    let result = null
    try {
      result = await advanceRun(run.id, { budgetMs: 3000, maxSteps: 2 })
    } catch {
      // run stays queued; cron tick or browser poke will retry
    }
    if (!result || (!result.done && result.status === "RUNNING")) scheduleAdvance(run.id)
    const freshRun = (await getRunForUser(run.id, user.id)) ?? run
    const events = await getRunEventsForRun(run.id, 0)
    return NextResponse.json({ run: freshRun, attached, events, advance: result })
  } catch (err) {
    if (err instanceof RunLimitError) {
      return NextResponse.json({ error: err.message }, { status: 429 })
    }
    return NextResponse.json({ error: friendlyError(err) }, { status: 500 })
  }
}
