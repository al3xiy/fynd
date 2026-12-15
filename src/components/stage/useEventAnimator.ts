"use client"

import { useEffect, useRef } from "react"
import { useReducedMotion } from "motion/react"
import { useAnimationStore, mapEventToAnimation } from "@/lib/store/animation"
import type { RunEventRow } from "@/lib/engine/events"
import type { StageEvent } from "@/components/stage/types"

export function useEventAnimator({
  events,
  resetKey,
  speed,
}: {
  events: StageEvent[]
  resetKey: string
  speed: "1x" | "2x" | "off"
}) {
  const reduced = useReducedMotion() ?? false
  const queue = useAnimationStore((s) => s.queue)
  const current = useAnimationStore((s) => s.current)
  const liveEvent = useAnimationStore((s) => s.liveEvent)
  const playing = useAnimationStore((s) => s.playing)
  const catchUpAvailable = useAnimationStore((s) => s.catchUpAvailable)
  const enqueue = useAnimationStore((s) => s.enqueue)
  const shift = useAnimationStore((s) => s.shift)
  const setCurrent = useAnimationStore((s) => s.setCurrent)
  const setLiveEvent = useAnimationStore((s) => s.setLiveEvent)
  const setLastSeq = useAnimationStore((s) => s.setLastSeq)
  const setCatchUpAvailable = useAnimationStore((s) => s.setCatchUpAvailable)
  const setPlaying = useAnimationStore((s) => s.setPlaying)
  const ignoreUntil = useAnimationStore((s) => s.ignoreUntil)
  const reset = useAnimationStore((s) => s.reset)
  const lastEnqueued = useRef(0)

  useEffect(() => {
    reset()
    lastEnqueued.current = 0
    setPlaying(true)
  }, [resetKey, reset, setPlaying])

  useEffect(() => {
    if (events.length === 0) return
    const fresh = events.filter((e) => e.seq > lastEnqueued.current).sort((a, b) => a.seq - b.seq)
    if (fresh.length === 0) return
    enqueue(fresh.map((e) => mapEventToAnimation(e as unknown as RunEventRow)))
    lastEnqueued.current = fresh[fresh.length - 1].seq
    setPlaying(true)
    if (useAnimationStore.getState().queue.length > 8) setCatchUpAvailable(true)
  }, [events, resetKey, enqueue, setPlaying, setCatchUpAvailable])

  // Pick up the next queued event.
  useEffect(() => {
    if (!playing || current || queue.length === 0) return
    const next = shift()
    if (next) {
      setLiveEvent(next.event)
      setLastSeq(next.event.seq)
    }
  }, [playing, current, queue.length, shift, setLiveEvent, setLastSeq])

  // Dwell on the current event so the animation is watchable.
  useEffect(() => {
    if (!current) return
    if (!playing) return
    const base = current.action === "error" ? 850 : current.action === "type" ? 950 : 480
    const dwell = speed === "off" || reduced ? 70 : speed === "2x" ? Math.round(base / 2) : base
    const id = setTimeout(() => {
      setCurrent(null)
    }, dwell)
    return () => clearTimeout(id)
  }, [current, playing, speed, reduced, setCurrent])

  useEffect(() => {
    if (queue.length > 8) setCatchUpAvailable(true)
  }, [queue.length, setCatchUpAvailable])

  function catchUp() {
    const latest = events[events.length - 1]
    if (!latest) return
    ignoreUntil(latest.seq)
    setCurrent(null)
    setLiveEvent(latest as unknown as RunEventRow)
    lastEnqueued.current = latest.seq
  }

  return {
    current,
    liveEvent: liveEvent as unknown as StageEvent | null,
    catchUpAvailable,
    catchUp,
    reduced,
    playing,
    setPlaying,
  }
}
