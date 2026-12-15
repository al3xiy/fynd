import { NextResponse } from "next/server"
import { env } from "@/lib/env"
import { tickCron } from "@/lib/engine/scheduler"
import { scheduleAdvance } from "@/lib/engine/after"

export const maxDuration = 60

function authorized(request: Request) {
  if (!env.CRON_SECRET) return false
  return request.headers.get("authorization") === `Bearer ${env.CRON_SECRET}`
}

export async function GET(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const result = await tickCron(new Date())
  for (const r of result.advanceResults ?? []) {
    if (!r.done && r.status === "RUNNING") scheduleAdvance(r.runId)
  }
  for (const w of result.watchRuns ?? []) {
    if (w.started && w.runId) scheduleAdvance(w.runId)
  }
  return NextResponse.json(result)
}

export async function POST(request: Request) {
  return GET(request)
}
