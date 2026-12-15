"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { cn } from "@/lib/utils"
import { formatTime } from "@/lib/time"
import { feedCategory, eventGlyph, type StageEvent } from "@/components/stage/types"

const FILTERS = [
  { key: "all", label: "All" },
  { key: "found", label: "Found" },
  { key: "failed", label: "Failed" },
  { key: "skipped", label: "Skipped" },
] as const

function kindLabel(event: StageEvent) {
  const m = event.meta as Record<string, unknown>
  const tool = typeof m.tool === "string" ? m.tool : ""
  if (event.kind === "LEAD_FOUND") return "LEAD"
  if (event.kind === "DRAFT_READY") return "DRAFT"
  if (event.kind === "RATE_LIMITED") return "RATE"
  if (event.kind === "MODEL_FALLBACK") return "MODEL"
  if (event.kind.startsWith("SKIPPED")) return "SKIPPED"
  if (event.kind === "PAGE_READ") return "SCRAPE"
  if (event.kind === "THOUGHT") return "THINK"
  if (event.kind === "CRITIC_VERDICT") return "CRITIC"
  if (event.kind === "BUDGET_HIT") return "BUDGET"
  if (event.kind === "RUN_DONE") return "DONE"
  if (event.kind === "RUN_FAIL") return "FAIL"
  if (event.kind === "STAGE_START") return "STAGE"
  if (tool === "search_web" || tool === "osm_search") return "SEARCH"
  if (tool === "fetch_page") return "SCRAPE"
  if (tool === "extract_contacts" || tool === "check_site" || tool === "classify_intent") return "ANALYZE"
  if (tool === "save_lead") return "COMPILE"
  if (tool === "draft_messages") return "DRAFT"
  return event.phase
}

export function ActionFeed({ events, liveEvent }: { events: StageEvent[]; liveEvent?: StageEvent | null }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all")
  const scrollRef = useRef<HTMLDivElement>(null)
  const filtered = useMemo(() => {
    if (filter === "all") return events
    return events.filter((e) => feedCategory(e) === filter)
  }, [events, filter])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    el.scrollTop = el.scrollHeight
  }, [filtered.length, filter])

  return (
    <section aria-label="Action feed" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="font-label">Action feed</span>
        <div className="flex items-center gap-1" role="tablist" aria-label="Feed filters">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] transition-colors",
                filter === f.key ? "bg-ink text-vellum" : "text-ink-3 hover:bg-wash hover:text-ink"
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>
      <div
        ref={scrollRef}
        className="mono max-h-[300px] min-h-[110px] overflow-y-auto rounded-xl border border-hairline bg-vellum px-3 py-2.5 text-[11.5px] leading-relaxed"
      >
        {filtered.length === 0 ? (
          <p className="py-8 text-center font-sans text-xs text-ink-3">No activity yet.</p>
        ) : (
          <div className="space-y-1">
            {filtered.map((event) => {
              const cat = feedCategory(event)
              const glyphColor =
                cat === "failed"
                  ? "text-error"
                  : cat === "skipped"
                    ? "text-warn"
                    : cat === "found"
                      ? "text-damson"
                      : event.level === "SUCCESS"
                        ? "text-ok"
                        : "text-ink-3"
              const isLive = Boolean(liveEvent && (liveEvent.id === event.id || liveEvent.seq === event.seq))
              return (
                <div
                  key={event.id ?? event.seq}
                  className={cn(
                    "-mx-1 flex gap-1.5 rounded px-1 transition-colors",
                    isLive && "bg-brand/25"
                  )}
                >
                  <span className="shrink-0 text-ink-3/60">{formatTime(event.at)}</span>
                  <span className={cn("shrink-0", glyphColor)} aria-hidden>
                    {eventGlyph(event)}
                  </span>
                  <span className="shrink-0 text-ink-3">{kindLabel(event)}</span>
                  <span className="min-w-0 break-words text-ink-2">{event.message}</span>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
