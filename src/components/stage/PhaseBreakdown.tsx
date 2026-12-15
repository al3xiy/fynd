"use client"

import { cn } from "@/lib/utils"
import type { StageEvent } from "@/components/stage/types"
import type { RunStats } from "@/db/schema"

const PHASES = [
  { phase: "SEARCH", label: "Searching" },
  { phase: "SCRAPE", label: "Scraping" },
  { phase: "ANALYZE", label: "Analyzing" },
  { phase: "COMPILE", label: "Compiling" },
  { phase: "DRAFT", label: "Drafting" },
] as const

function countsFor(events: StageEvent[], phase: string) {
  const filtered = events.filter((e) => e.phase === phase)
  let ok = 0
  let empty = 0
  let failed = 0
  let skipped = 0
  for (const e of filtered) {
    if (e.kind === "TOOL_EMPTY" || e.level === "EMPTY") empty++
    else if (e.level === "ERROR" || e.kind === "TOOL_FAIL" || e.kind === "RATE_LIMITED") failed++
    else if (
      e.kind.startsWith("SKIPPED") ||
      ["DUPLICATE", "SUPPRESSED", "BUDGET_HIT", "MODEL_FALLBACK"].includes(e.kind) ||
      e.level === "WARN"
    )
      skipped++
    else if (
      ["TOOL_OK", "PAGE_READ", "LEAD_FOUND", "DRAFT_READY", "CONTACT_FOUND"].includes(e.kind) ||
      e.level === "SUCCESS"
    )
      ok++
  }
  return { ok, empty, failed, skipped, total: filtered.length }
}

export function PhaseBreakdown({
  events,
  liveEvent,
  status,
}: {
  events: StageEvent[]
  liveEvent: StageEvent | null
  status: string
}) {
  return (
    <section aria-label="Phase breakdown" className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="font-label">Phase breakdown</span>
        <span className="mono text-[11px] text-ink-3">{events.length} events</span>
      </div>
      <div className="divide-y divide-hairline rounded-xl border border-hairline bg-vellum">
        {PHASES.map((p) => {
          const c = countsFor(events, p.phase)
          const active = liveEvent?.phase === p.phase && status === "RUNNING"
          const done = c.total > 0 && !active
          const finished = status === "DONE" || status === "FAILED" || status === "CANCELLED"
          const state = active ? "active" : done ? "done" : finished ? "n/a" : "idle"
          const width = active ? Math.max(24, Math.min(90, c.total * 12)) : done ? 100 : 0
          return (
            <div
              key={p.phase}
              className={cn(
                "px-3.5 py-2.5 transition-colors",
                active && "bg-brand/20 shadow-[inset_3px_0_0_var(--color-brand)]"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "size-1.5 rounded-full",
                      active ? "bg-brand ring-2 ring-damson/20" : done ? "bg-ok" : "bg-hairline"
                    )}
                    aria-hidden
                  />
                  <span className={cn("text-sm", active ? "text-ink" : done ? "text-ink-2" : "text-ink-3")}>
                    {p.label}
                  </span>
                </div>
                <span className={cn("font-label !text-[10px]", active && "!text-damson")}>{active ? "Active" : state}</span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                <div className="mono flex items-center gap-2 text-[10px] text-ink-3">
                  <span className="text-ok">ok {c.ok}</span>
                  <span>empty {c.empty}</span>
                  <span className="text-error">failed {c.failed}</span>
                  <span className="text-warn">skipped {c.skipped}</span>
                </div>
              </div>
              <div className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-wash">
                <div
                  className={cn("h-full rounded-full transition-[width] duration-500", active ? "bg-brand" : "bg-ok/70")}
                  style={{ width: `${width}%` }}
                />
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

export function Funnel({ stats }: { stats: RunStats }) {
  const items = [
    { label: "found", value: stats.found },
    { label: "read", value: stats.read },
    { label: "has contact", value: stats.hasContact },
    { label: "deduped", value: Math.max(0, stats.saved - stats.duplicates) },
    { label: "saved", value: stats.saved },
  ]
  return (
    <section aria-label="Funnel" className="space-y-2">
      <span className="font-label">Funnel</span>
      <div className="flex items-center justify-between gap-1 rounded-xl border border-hairline bg-vellum px-3 py-2.5">
        {items.map((item, i) => (
          <div key={item.label} className="flex items-center gap-1">
            <div className="text-center">
              <div className="mono text-sm text-ink">{item.value}</div>
              <div className="text-[10px] text-ink-3">{item.label}</div>
            </div>
            {i < items.length - 1 && <span className="px-1 text-ink-3/50">→</span>}
          </div>
        ))}
      </div>
    </section>
  )
}
