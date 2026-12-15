"use client"

import { useEffect, useState } from "react"
import type { RunStats } from "@/db/schema"
import { RUN_POLICY } from "@/lib/engine/run-policy"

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

function MetricCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-hairline bg-card px-3 py-2">
      <div className="font-label !text-[10px]">{label}</div>
      <div className="mono mt-0.5 text-sm text-ink">{value}</div>
    </div>
  )
}

export function BudgetMeters({
  stats,
  startedAt,
  running,
}: {
  stats: RunStats
  startedAt: string | null
  running: boolean
}) {
  const elapsedSec = useElapsed(startedAt, running)
  const elapsedMin = Math.max(elapsedSec / 60, 0.05)
  const tokPerMin = Math.round(stats.tokens / elapsedMin)
  const timeLabel = `${Math.floor(elapsedSec / 60)}:${String(elapsedSec % 60).padStart(2, "0")}`
  return (
    <section aria-label="Run metrics" className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="font-label">Run metrics</span>
        <span className="mono text-[11px] text-ink-3">~{tokPerMin} tok/min</span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-2">
        <MetricCell label="Steps" value={String(stats.steps)} />
        <MetricCell label="Searches" value={String(stats.searches)} />
        <MetricCell label="Pages read" value={String(stats.pages)} />
        <MetricCell label="LLM calls" value={String(stats.llmCalls)} />
        <MetricCell label="Time" value={timeLabel} />
        <MetricCell label="Tokens" value={stats.tokens.toLocaleString()} />
        <MetricCell label="Leads" value={String(stats.leads)} />
        <MetricCell label="Contacts" value={String(stats.contacts)} />
        <MetricCell label="Known skipped" value={String(stats.duplicates)} />
        <MetricCell label="Qualified target" value={`${stats.hasContact}/${RUN_POLICY.qualityLeadTarget}`} />
      </div>
    </section>
  )
}
