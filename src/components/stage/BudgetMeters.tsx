"use client"

import { useEffect, useState } from "react"
import { Progress } from "@/components/ui/progress"
import { cn } from "@/lib/utils"
import type { RunStats, UserLimits } from "@/db/schema"

function useElapsed(startedAt: string | null, running: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [running])
  if (!startedAt) return 0
  const start = new Date(startedAt).getTime()
  if (Number.isNaN(start)) return 0
  return Math.max(0, Math.floor((now - start) / 1000))
}

function MeterRow({
  label,
  value,
  max,
  display,
}: {
  label: string
  value: number
  max: number
  display: string
}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0
  const near = pct >= 85
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-ink-2">{label}</span>
        <span className={cn("mono text-[11px]", near ? "text-warn" : "text-ink-3")}>{display}</span>
      </div>
      <Progress value={pct} className="h-1.5 bg-wash [&>div]:bg-brand" />
    </div>
  )
}

export function BudgetMeters({
  stats,
  limits,
  startedAt,
  running,
}: {
  stats: RunStats
  limits: UserLimits
  startedAt: string | null
  running: boolean
}) {
  const elapsedSec = useElapsed(startedAt, running)
  const wallMax = limits.maxWallMinutesPerRun * 60
  const elapsedMin = Math.max(elapsedSec / 60, 0.05)
  const tokPerMin = Math.round(stats.tokens / elapsedMin)
  const timeLabel = `${Math.floor(elapsedSec / 60)}:${String(elapsedSec % 60).padStart(2, "0")} / ${limits.maxWallMinutesPerRun}:00`
  return (
    <section aria-label="Budget meters" className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="font-label">Budgets</span>
        <span className="mono text-[11px] text-ink-3">~{tokPerMin} tok/min</span>
      </div>
      <div className="space-y-3 rounded-xl border border-hairline bg-white px-3.5 py-3.5">
        <MeterRow
          label="Steps"
          value={stats.steps}
          max={limits.maxStepsPerRun}
          display={`${stats.steps} / ${limits.maxStepsPerRun}`}
        />
        <MeterRow
          label="Searches"
          value={stats.searches}
          max={limits.maxSearchesPerRun}
          display={`${stats.searches} / ${limits.maxSearchesPerRun}`}
        />
        <MeterRow
          label="Pages read"
          value={stats.pages}
          max={limits.maxPagesPerRun}
          display={`${stats.pages} / ${limits.maxPagesPerRun}`}
        />
        <MeterRow
          label="LLM calls"
          value={stats.llmCalls}
          max={limits.maxLlmCallsPerRun}
          display={`${stats.llmCalls} / ${limits.maxLlmCallsPerRun}`}
        />
        <MeterRow
          label="Wall time"
          value={elapsedSec}
          max={wallMax}
          display={timeLabel}
        />
      </div>
    </section>
  )
}
