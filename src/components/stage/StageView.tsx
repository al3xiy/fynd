"use client"

import Link from "next/link"
import { motion, useReducedMotion } from "motion/react"
import { ArrowRightIcon, GaugeIcon, RotateCcwIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { LoopDiagram } from "@/components/stage/LoopDiagram"
import { BrowserPreview } from "@/components/stage/BrowserPreview"
import { PhaseBreakdown, Funnel } from "@/components/stage/PhaseBreakdown"
import { BudgetMeters } from "@/components/stage/BudgetMeters"
import { ActionFeed } from "@/components/stage/ActionFeed"
import { ErrorList } from "@/components/stage/ErrorList"
import { AgentCursor } from "@/components/stage/AgentCursor"
import { useTypewriter } from "@/lib/useTypewriter"
import type { AnimationItem } from "@/lib/store/animation"
import type { StageEvent, StageRun } from "@/components/stage/types"
import type { UserLimits } from "@/db/schema"

function CurrentThought({
  events,
  liveEvent,
  reduced,
}: {
  events: StageEvent[]
  liveEvent: StageEvent | null
  reduced: boolean
}) {
  const thought = liveEvent?.kind === "THOUGHT" ? liveEvent.message : null
  const latest = thought ?? [...events].reverse().find((e) => e.kind === "THOUGHT")?.message ?? ""
  const typed = useTypewriter(latest, reduced ? 0 : 14)
  if (!latest) return null
  return (
    <div className="min-h-[46px] rounded-xl border border-hairline bg-wash/50 px-3.5 py-2.5">
      <span className="font-label !text-[10px]">Current thought</span>
      <p className="mt-0.5 text-[13px] leading-relaxed text-ink-2">
        {typed}
        {typed.length < latest.length && <span className="ml-0.5 inline-block h-3 w-px bg-ink-3 align-middle" />}
      </p>
    </div>
  )
}

function LeadsPreview({ events }: { events: StageEvent[] }) {
  const found = events
    .filter((e) => e.kind === "LEAD_FOUND")
    .map((e) => e.meta as Record<string, unknown>)
  const latest = found.slice(-6).reverse()
  return (
    <section aria-label="Leads found" data-agent-target="leads-preview" className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="font-label">Leads found</span>
        <Link
          href="/leads"
          className="inline-flex items-center gap-1 text-[11px] text-ink-3 hover:text-ink"
        >
          Open results <ArrowRightIcon strokeWidth={1.25} className="size-3" />
        </Link>
      </div>
      <div className="rounded-xl border border-hairline bg-white">
        {latest.length === 0 ? (
          <p className="px-3.5 py-4 text-xs text-ink-3">
            Saved leads will fade in here as soon as they are verified and deduped.
          </p>
        ) : (
          <ul className="divide-y divide-hairline">
            {latest.map((lead, index) => (
              <motion.li
                key={String(lead.leadId ?? index)}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="flex items-center justify-between gap-3 px-3.5 py-2"
              >
                <div className="min-w-0">
                  <Link
                    href={`/leads?lead=${String(lead.leadId ?? "")}`}
                    className="block truncate text-sm text-ink hover:underline"
                  >
                    {String(lead.name ?? "Lead")}
                  </Link>
                  <div className="truncate text-[11px] text-ink-3">
                    {[lead.location, lead.category].filter(Boolean).join(" · ")}
                    {lead.contacts ? ` · ${lead.contacts} contact${Number(lead.contacts) === 1 ? "" : "s"}` : ""}
                  </div>
                </div>
                <Badge variant="outline" className="mono shrink-0 border-hairline text-[10px]">
                  {lead.type === "INTENT" ? `intent ${lead.intentScore}` : `fit ${lead.fitScore}`}
                </Badge>
              </motion.li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

export function StageView({
  run,
  events,
  current,
  liveEvent,
  speed,
  onSpeedChange,
  catchUpAvailable,
  onCatchUp,
  limits,
  reduced,
  replay,
  onRetry,
  topExtra,
}: {
  run: StageRun
  events: StageEvent[]
  current: AnimationItem | null
  liveEvent: StageEvent | null
  speed: "1x" | "2x" | "off"
  onSpeedChange: (s: "1x" | "2x" | "off") => void
  catchUpAvailable: boolean
  onCatchUp: () => void
  limits: UserLimits
  reduced: boolean
  replay?: boolean
  onRetry?: (event: StageEvent) => void
  topExtra?: React.ReactNode
}) {
  const motionReduced = useReducedMotion() ?? false
  const errorTarget = current?.action === "error" ? current.target : null
  const step = Math.max(run.cursor?.step ?? run.stats.steps, run.stats.steps)
  const active = run.status === "RUNNING" || run.status === "QUEUED"
  return (
    <>
      <AgentCursor speed={speed} reduced={motionReduced || reduced} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-ink-3">
          <Badge
            variant="outline"
            className={cn(
              "border-hairline text-[10px] uppercase tracking-wider",
              active && "border-brand/30 text-brand",
              run.status === "FAILED" && "border-error/30 text-error",
              run.status === "DONE" && "text-ok"
            )}
          >
            {run.status === "RUNNING" ? "live" : run.status.toLowerCase()}
          </Badge>
          <span>{run.mode === "BOTH" ? "Businesses + buyers" : run.mode === "BUYERS" ? "Buyers" : "Businesses"}</span>
          {run.params.locations?.length ? <span>· {run.params.locations.join(", ")}</span> : null}
        </div>
        <div className="flex items-center gap-2">
          {topExtra}
          {catchUpAvailable && (
            <Button variant="outline" size="xs" className="border-hairline" onClick={onCatchUp}>
              Catch up to live
            </Button>
          )}
          <div className="flex items-center gap-1 rounded-lg border border-hairline bg-white p-0.5" role="group" aria-label="Animation speed">
            <GaugeIcon strokeWidth={1.25} className="mx-1 size-3.5 text-ink-3" />
            {(["1x", "2x", "off"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onSpeedChange(s)}
                aria-pressed={speed === s}
                className={cn(
                  "rounded-md px-2 py-0.5 text-[11px] transition-colors",
                  speed === s ? "bg-ink text-white" : "text-ink-3 hover:text-ink"
                )}
              >
                {s === "off" ? "Off" : s}
              </button>
            ))}
          </div>
          {replay && (
            <span className="mono hidden items-center gap-1 text-[10px] text-ink-3 sm:inline-flex">
              <RotateCcwIcon strokeWidth={1.25} className="size-3" /> replay
            </span>
          )}
        </div>
      </div>

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-5">
          <LoopDiagram
            events={events}
            liveEvent={liveEvent}
            step={step}
            maxSteps={limits.maxStepsPerRun}
            reduced={motionReduced || reduced}
            errorTarget={errorTarget}
          />
          <CurrentThought events={events} liveEvent={liveEvent} reduced={motionReduced || reduced} />
          <BrowserPreview events={events} liveEvent={liveEvent} />
          <LeadsPreview events={events} />
        </div>
        <div className="min-w-0 space-y-5">
          <PhaseBreakdown events={events} liveEvent={liveEvent} status={run.status} />
          <Funnel stats={run.stats} />
          <BudgetMeters
            stats={run.stats}
            limits={limits}
            startedAt={run.startedAt}
            running={active}
          />
          <ActionFeed events={events} />
          <ErrorList events={events} onRetry={onRetry} replay={replay} />
        </div>
      </div>
    </>
  )
}
