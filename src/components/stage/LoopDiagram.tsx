"use client"

import { useState } from "react"
import { motion } from "motion/react"
import { cn } from "@/lib/utils"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { LOOP_NODES, loopNodeForEvent, type LoopNodeKey, type StageEvent } from "@/components/stage/types"

export const TOOL_CHIPS = [
  "search_web",
  "osm_search",
  "fetch_page",
  "extract_contacts",
  "check_site",
  "classify_intent",
  "save_lead",
  "draft_messages",
] as const

export function LoopDiagram({
  events,
  liveEvent,
  step,
  maxSteps,
  reduced,
  errorTarget,
}: {
  events: StageEvent[]
  liveEvent: StageEvent | null
  step: number
  maxSteps: number
  reduced: boolean
  errorTarget: string | null
}) {
  const [inspect, setInspect] = useState<{ title: string; events: StageEvent[] } | null>(null)
  const activeNode: LoopNodeKey | null = liveEvent ? loopNodeForEvent(liveEvent) : null
  const activeTool = typeof liveEvent?.meta?.tool === "string" ? liveEvent.meta.tool : ""
  const seenTools = new Set(
    events
      .map((e) => (typeof e.meta?.tool === "string" ? e.meta.tool : ""))
      .filter(Boolean)
  )

  function inspectNode(node: (typeof LOOP_NODES)[number]) {
    const relevant = events.filter((e) => loopNodeForEvent(e) === node.key).slice(-12)
    setInspect({
      title: `${node.label} · recent steps`,
      events: relevant,
    })
  }

  function inspectTool(tool: string) {
    const relevant = events.filter((e) => e.meta?.tool === tool).slice(-12)
    setInspect({ title: `${tool} · calls and observations`, events: relevant })
  }

  return (
    <section aria-label="Execution loop" className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="font-label">Execution loop</span>
        <span className="mono text-[11px] text-ink-3">
          Step {step} / {maxSteps}
        </span>
      </div>

      <div className="relative rounded-xl border border-hairline bg-white px-4 py-6 sm:px-6">
        <div className="flex items-center justify-between gap-2">
          {LOOP_NODES.map((node, index) => {
            const active = activeNode === node.key
            const failed = Boolean(errorTarget && errorTarget === node.target)
            return (
              <div key={node.key} className="flex flex-1 items-center">
                <div className="flex flex-1 flex-col items-center gap-2">
                  <motion.button
                    type="button"
                    data-agent-target={node.target}
                    onClick={() => inspectNode(node)}
                    animate={
                      active && !reduced
                        ? { scale: [1, 1.06, 1], y: failed ? [0, -2, 2, -2, 2, 0] : [0, -2, 0] }
                        : failed && !reduced
                          ? { x: [0, -3, 3, -3, 3, 0] }
                          : { scale: 1, x: 0, y: 0 }
                    }
                    transition={
                      active && !reduced ? { duration: 1.2, repeat: Infinity, ease: "easeInOut" } : { duration: 0.25 }
                    }
                    className={cn(
                      "relative flex size-11 items-center justify-center rounded-full border text-[13px] transition-colors focus-visible:outline-none",
                      failed
                        ? "border-error/60 bg-error/5 text-error"
                        : active
                          ? "border-brand bg-brand/10 text-brand"
                          : "border-hairline bg-white text-ink-2 hover:border-ink-3/40"
                    )}
                    aria-label={`${node.label} step`}
                    aria-current={active ? "step" : undefined}
                  >
                    {index + 1}
                    {active && !reduced && (
                      <motion.span
                        className="absolute inset-0 rounded-full border border-brand"
                        initial={{ scale: 1, opacity: 0.5 }}
                        animate={{ scale: 1.5, opacity: 0 }}
                        transition={{ duration: 1.2, repeat: Infinity }}
                      />
                    )}
                  </motion.button>
                  <span className={cn("text-xs", active ? "text-ink" : "text-ink-3")}>{node.label}</span>
                </div>
                {index < LOOP_NODES.length - 1 && (
                  <div className="mx-1 mb-5 h-px flex-1 bg-hairline sm:mx-2" aria-hidden />
                )}
              </div>
            )
          })}
        </div>
        <div className="mt-4 flex items-center justify-center gap-2 text-[11px] text-ink-3">
          <span className="h-px w-10 bg-hairline" aria-hidden />
          <span className="mono">↺ repeats until finish or budget</span>
          <span className="h-px w-10 bg-hairline" aria-hidden />
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5" aria-label="Tools">
        {TOOL_CHIPS.map((tool) => {
          const active = activeTool === tool && liveEvent?.kind === "TOOL_CALL"
          const seen = seenTools.has(tool)
          return (
            <button
              key={tool}
              type="button"
              data-agent-target={`tool-${tool}`}
              onClick={() => inspectTool(tool)}
              className={cn(
                "mono rounded-full border px-2.5 py-1 text-[11px] transition-colors",
                active
                  ? "border-brand bg-brand/10 text-brand"
                  : seen
                    ? "border-hairline bg-wash text-ink-2"
                    : "border-hairline bg-white text-ink-3/70 hover:text-ink-2"
              )}
            >
              {tool}
            </button>
          )
        })}
      </div>

      <Dialog open={Boolean(inspect)} onOpenChange={(open) => !open && setInspect(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl font-light">{inspect?.title}</DialogTitle>
            <DialogDescription>Structured RunEvents from the event log.</DialogDescription>
          </DialogHeader>
          <ScrollArea className="max-h-[60vh]">
            <div className="space-y-2 pr-3">
              {inspect?.events.length ? (
                inspect.events.map((e) => (
                  <div key={e.id ?? e.seq} className="rounded-lg border border-hairline bg-wash p-3">
                    <div className="mb-1 flex items-center justify-between gap-2 text-[11px] text-ink-3">
                      <span className="mono">
                        #{e.seq} · {e.kind} · {e.phase}
                      </span>
                      <span className="mono">{e.level}</span>
                    </div>
                    <p className="mb-2 text-sm text-ink">{e.message}</p>
                    <pre className="mono max-h-48 overflow-auto whitespace-pre-wrap rounded-md bg-white p-2 text-[11px] text-ink-2">
                      {JSON.stringify(e.meta ?? {}, null, 2)}
                    </pre>
                  </div>
                ))
              ) : (
                <p className="text-sm text-ink-3">No events for this step yet.</p>
              )}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </section>
  )
}
