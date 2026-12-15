"use client"

import { useState } from "react"
import Link from "next/link"
import { DownloadIcon, PauseIcon, PlayIcon, RotateCcwIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { StageView } from "@/components/stage/StageView"
import { useEventAnimator } from "@/components/stage/useEventAnimator"
import type { StageEvent, StageRun } from "@/components/stage/types"
import type { UserLimits } from "@/db/schema"
import { useUIStore } from "@/lib/store/ui"

export function RunReplayClient({
  run,
  events,
  limits,
  initialSpeed,
}: {
  run: StageRun
  events: StageEvent[]
  limits: UserLimits
  initialSpeed: "1x" | "2x" | "off"
}) {
  const [speed, setSpeed] = useState<"1x" | "2x" | "off">(initialSpeed)
  const [replayKey, setReplayKey] = useState(0)
  const setUIAnimationSpeed = useUIStore((s) => s.setAnimationSpeed)
  const { current, liveEvent, catchUpAvailable, catchUp, reduced, playing, setPlaying } = useEventAnimator({
    events,
    resetKey: `${run.id}-${replayKey}`,
    speed,
  })

  function changeSpeed(s: "1x" | "2x" | "off") {
    setSpeed(s)
    setUIAnimationSpeed(s)
  }

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-8 sm:px-8 lg:px-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-label mb-2">Run replay</p>
          <h1 className="font-serif text-3xl font-light tracking-tight sm:text-4xl">
            {run.mode === "BOTH" ? "Businesses + buyers" : run.mode === "BUYERS" ? "Buyer hunt" : "Business hunt"}
            {run.params.locations?.length ? ` · ${run.params.locations.join(", ")}` : ""}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-3">
            A faithful replay of {events.length} real RunEvents. The cursor only moves when an event
            says something actually happened.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" className="border-hairline" onClick={() => setPlaying(!playing)}>
            {playing ? (
              <PauseIcon strokeWidth={1.25} className="size-3.5" />
            ) : (
              <PlayIcon strokeWidth={1.25} className="size-3.5" />
            )}
            {playing ? "Pause" : "Play"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="border-hairline"
            onClick={() => {
              setReplayKey((k) => k + 1)
              setPlaying(true)
            }}
          >
            <RotateCcwIcon strokeWidth={1.25} className="size-3.5" /> Restart
          </Button>
          <Button variant="outline" size="sm" className="border-hairline" asChild>
            <a href={`/api/runs/${run.id}/log`}>
              <DownloadIcon strokeWidth={1.25} className="size-3.5" /> Download log (JSON)
            </a>
          </Button>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/runs">All runs</Link>
          </Button>
        </div>
      </div>

      <StageView
        run={run}
        events={events}
        current={current}
        liveEvent={liveEvent}
        speed={speed}
        onSpeedChange={changeSpeed}
        catchUpAvailable={catchUpAvailable}
        onCatchUp={catchUp}
        limits={limits}
        reduced={reduced}
        replay
      />
    </div>
  )
}
