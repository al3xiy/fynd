import { NextResponse } from "next/server"
import { getApiUser } from "@/lib/auth"
import { getActiveRun } from "@/lib/engine/run"
import { getRunEventsForRun } from "@/lib/engine/events"

export async function GET() {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const active = await getActiveRun(user.id)
  if (!active) return NextResponse.json({ active: false })
  const events = await getRunEventsForRun(active.id, 0)
  const recent = events.slice(-12)
  const lastThought = [...events].reverse().find((e) => e.kind === "THOUGHT")?.message ?? ""
  const activePhase = [...events].reverse().find((e) => e.kind === "STAGE_START")?.phase ?? "PLAN"
  const sources = new Set(
    recent
      .filter((e) => e.kind === "TOOL_CALL" || e.kind === "TOOL_OK")
      .map((e) => (e.meta as Record<string, unknown>)?.tool)
      .filter(Boolean)
  )
  return NextResponse.json({
    active: true,
    run: {
      id: active.id,
      status: active.status,
      mode: active.mode,
      stats: active.stats,
      phase: activePhase,
      lastThought,
      sources: [...sources],
    },
  })
}
