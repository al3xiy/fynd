"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { ArrowRightIcon, RotateCwIcon } from "lucide-react"
import { CommandBar, type CategoryOption, type CommandBarState } from "@/components/stage/CommandBar"
import { StageView } from "@/components/stage/StageView"
import { useEventAnimator } from "@/components/stage/useEventAnimator"
import type { StageEvent, StageRun } from "@/components/stage/types"
import { Button } from "@/components/ui/button"
import { useAnimationStore } from "@/lib/store/animation"
import { useUIStore } from "@/lib/store/ui"
import { friendlyError } from "@/lib/errors"

export function AgentStage({
  categoryOptions,
  defaultLocation,
  initialSpeed,
  initialMode,
  initialRun,
  initialEvents,
  autorun,
}: {
  categoryOptions: CategoryOption[]
  defaultLocation: string
  initialSpeed: "1x" | "2x" | "off"
  initialMode: "BUSINESSES" | "BUYERS" | "BOTH"
  initialRun: StageRun | null
  initialEvents: StageEvent[]
  autorun: string | null
}) {
  const [state, setState] = useState<CommandBarState>({
    mode: initialMode,
    locations: [defaultLocation || "Nairobi"],
    allKenya: false,
    categories: [],
    focus: "",
  })
  const [run, setRun] = useState<StageRun | null>(initialRun)
  const [events, setEvents] = useState<StageEvent[]>(initialEvents)
  const [starting, setStarting] = useState(false)
  const [speed, setSpeed] = useState<"1x" | "2x" | "off">(initialSpeed)
  const eventsRef = useRef(events)
  const lastPoke = useRef(0)
  const autoRan = useRef(false)
  const setUIAnimationSpeed = useUIStore((s) => s.setAnimationSpeed)

  useEffect(() => {
    eventsRef.current = events
  }, [events])

  useEffect(() => {
    setUIAnimationSpeed(initialSpeed)
  }, [initialSpeed, setUIAnimationSpeed])

  const runId = run?.id ?? null
  const runActive = run?.status === "QUEUED" || run?.status === "RUNNING"

  // Poll real RunEvents while a run is active, and poke advance for redundancy.
  useEffect(() => {
    if (!runId || !runActive) return
    let stopped = false
    async function tick() {
      try {
        const after = eventsRef.current[eventsRef.current.length - 1]?.seq ?? 0
        const res = await fetch(`/api/runs/${runId}/events?after=${after}`, { cache: "no-store" })
        if (!res.ok) return
        const json = await res.json()
        if (stopped) return
        if (Array.isArray(json.events) && json.events.length > 0) {
          setEvents((prev) => {
            const seen = new Set(prev.map((e) => e.seq))
            const merged = [...prev, ...json.events.filter((e: StageEvent) => !seen.has(e.seq))].sort(
              (a, b) => a.seq - b.seq
            )
            eventsRef.current = merged
            return merged
          })
        }
        if (json.run) {
          setRun((prev) => (prev ? { ...prev, ...json.run } : prev))
        }
        if (
          json.run &&
          (json.run.status === "QUEUED" || json.run.status === "RUNNING") &&
          Date.now() - lastPoke.current > 1800
        ) {
          lastPoke.current = Date.now()
          fetch(`/api/runs/${runId}/advance`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ budgetMs: 6000, maxSteps: 8 }),
          }).catch(() => {})
        }
      } catch {
        // next poll retries
      }
    }
    tick()
    const id = setInterval(tick, 900)
    return () => {
      stopped = true
      clearInterval(id)
    }
  }, [runId, runActive])

  const { liveEvent, catchUpAvailable, catchUp, reduced } = useEventAnimator({
    events,
    resetKey: runId ?? "idle",
    speed,
  })

  const start = useCallback(
    async (overrides?: Partial<CommandBarState>) => {
      const merged = { ...state, ...overrides }
      setStarting(true)
      try {
        const locations = merged.allKenya ? ["Nairobi", "Mombasa"] : merged.locations
        const res = await fetch("/api/runs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: merged.mode,
            locations,
            categories: merged.categories,
            focus: merged.focus || undefined,
          }),
        })
        const json = await res.json()
        if (!res.ok) {
          toast.error(json.error ?? "Could not start the hunt.")
          return
        }
        if (json.attached) toast.info("Resumed your active run.")
        if (json.paused) {
          toast.warning("Agents are paused in Settings → Metrics.")
        }
        useAnimationStore.getState().reset()
        eventsRef.current = json.events ?? []
        setEvents(json.events ?? [])
        setRun(json.run as StageRun)
      } catch {
        toast.error("Network error while starting the hunt.")
      } finally {
        setStarting(false)
      }
    },
    [state]
  )

  useEffect(() => {
    if (!autorun || autoRan.current || initialRun) return
    autoRan.current = true
    const mode = autorun === "buyers" ? "BUYERS" : "BUSINESSES"
    setState((s) => ({ ...s, mode }))
    void start({ mode })
  }, [autorun, initialRun, start])

  function changeSpeed(next: "1x" | "2x" | "off") {
    setSpeed(next)
    setUIAnimationSpeed(next)
    fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ animationSpeed: next }),
    }).catch(() => {})
  }

  async function handleRetry() {
    if (!run) return
    try {
      const res = await fetch(`/api/runs/${run.id}/retry`, { method: "POST" })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error ?? "Could not retry.")
        return
      }
      toast.success(json.requeued ? "Run requeued." : "Continuing the run.")
      setRun((prev) => (prev ? { ...prev, status: "RUNNING", error: null } : prev))
    } catch {
      toast.error("Network error while retrying.")
    }
  }

  async function handleCancel() {
    if (!run) return
    try {
      const res = await fetch(`/api/runs/${run.id}/cancel`, { method: "POST" })
      if (!res.ok) {
        toast.error("Run is no longer active.")
        return
      }
      setRun((prev) => (prev ? { ...prev, status: "CANCELLED" } : prev))
      toast.message("Run cancelled.")
    } catch {
      toast.error("Could not cancel the run.")
    }
  }

  const showStage = Boolean(run)

  return (
    <div className="w-full px-4 py-5 sm:px-6 lg:px-7">
      <div className="mb-6">
        <p className="font-label mb-2">{runActive ? "On the hunt" : "Agent"}</p>
        <h1 className="font-serif text-3xl font-light tracking-tight sm:text-4xl">
          {runActive ? "Watching the agent work" : "What should I look for today?"}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-3">
          {runActive
            ? "Every highlight below is driven by a real RunEvent. Fynd reads public pages, checks evidence and drafts outreach — it never sends."
            : "Tell Fynd what you sell and where to look. It finds businesses and public requests, sources every contact, and drafts messages you send yourself."}
        </p>
      </div>

      <CommandBar
        state={state}
        onChange={(patch) => setState((s) => ({ ...s, ...patch }))}
        categoryOptions={categoryOptions}
        onStart={() => start()}
        starting={starting}
        runActive={runActive}
        onCancel={handleCancel}
      />

      {run && run.status === "DONE" && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline bg-wash/60 px-3.5 py-2.5 text-sm">
          <span className="text-ink-2">
            {run.cursor?.finishedReason ?? "Run complete."}
          </span>
          <Link href="/leads" className="inline-flex items-center gap-1 text-damson hover:underline">
            Open results <ArrowRightIcon strokeWidth={1.25} className="size-3.5" />
          </Link>
        </div>
      )}
      {run && (run.status === "FAILED" || run.status === "CANCELLED") && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-error/20 bg-error/5 px-3.5 py-2.5 text-sm">
          <span className="text-ink-2">
            {run.status === "FAILED"
              ? `We could not finish this run: ${friendlyError(run.error ?? run.cursor?.finishedReason ?? "unknown error")}`
              : "Run cancelled. You can start a new hunt whenever you like."}
          </span>
          {run.status === "FAILED" && (
            <Button size="xs" variant="outline" className="border-error/30" onClick={handleRetry}>
              <RotateCwIcon strokeWidth={1.25} className="size-3" /> Retry
            </Button>
          )}
        </div>
      )}

      {showStage && run ? (
        <div className="mt-6">
          <StageView
            run={run}
            events={events}
            liveEvent={liveEvent}
            speed={speed}
            onSpeedChange={changeSpeed}
            catchUpAvailable={catchUpAvailable}
            onCatchUp={catchUp}
            reduced={reduced}
            onRetry={handleRetry}
          />
        </div>
      ) : (
        <div className="mt-10 flex flex-col items-center justify-center rounded-xl border border-dashed border-hairline px-6 py-16 text-center">
          <p className="max-w-md font-serif text-2xl font-light leading-snug text-ink-2">
            Find real leads. Send the right message.
          </p>
          <p className="mt-3 max-w-md text-sm text-ink-3">
            Start with a town like Nakuru or Nairobi. Press Start above and watch the loop,
            the pages and the leads appear live.
          </p>
        </div>
      )}
    </div>
  )
}
