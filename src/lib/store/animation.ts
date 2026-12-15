"use client"

import { create } from "zustand"
import type { RunEventRow } from "@/lib/engine/events"

export type AnimationItem = {
  event: RunEventRow
  target: string
  action: "move" | "click" | "type" | "chip" | "error"
}

type AnimationState = {
  queue: AnimationItem[]
  current: AnimationItem | null
  liveEvent: RunEventRow | null
  lastProcessedSeq: number
  catchUpAvailable: boolean
  playing: boolean
  enqueue: (items: AnimationItem[]) => void
  shift: () => AnimationItem | null
  setCurrent: (item: AnimationItem | null) => void
  setLiveEvent: (event: RunEventRow | null) => void
  setLastSeq: (seq: number) => void
  setCatchUpAvailable: (v: boolean) => void
  setPlaying: (v: boolean) => void
  ignoreUntil: (seq: number) => void
  reset: () => void
}

export const useAnimationStore = create<AnimationState>((set, get) => ({
  queue: [],
  current: null,
  liveEvent: null,
  lastProcessedSeq: 0,
  catchUpAvailable: false,
  playing: false,
  enqueue: (items) => set((s) => ({ queue: [...s.queue, ...items] })),
  shift: () => {
    const q = get().queue
    if (q.length === 0) return null
    const [next, ...rest] = q
    set({ queue: rest, current: next })
    return next
  },
  setCurrent: (current) => set({ current }),
  setLiveEvent: (liveEvent) => set({ liveEvent }),
  setLastSeq: (lastProcessedSeq) => set({ lastProcessedSeq }),
  setCatchUpAvailable: (catchUpAvailable) => set({ catchUpAvailable }),
  setPlaying: (playing) => set({ playing }),
  ignoreUntil: (seq) => {
    const q = get().queue.filter((i) => i.event.seq > seq)
    set({ queue: q, lastProcessedSeq: Math.max(get().lastProcessedSeq, seq), catchUpAvailable: false })
  },
  reset: () =>
    set({
      queue: [],
      current: null,
      liveEvent: null,
      lastProcessedSeq: 0,
      catchUpAvailable: false,
      playing: false,
    }),
}))

export function mapEventToAnimation(event: RunEventRow): AnimationItem {
  const meta = (event.meta ?? {}) as Record<string, unknown>
  const tool = typeof meta.tool === "string" ? meta.tool : ""
  const phase = event.phase
  let target = "loop-evaluate"
  let action: AnimationItem["action"] = "click"

  if (event.kind === "STAGE_START" && phase === "PLAN") {
    target = "what-field"
    action = "move"
  } else if (event.kind === "THOUGHT" && phase === "PLAN" && Array.isArray(meta.categories)) {
    target = "what-field"
    action = "type"
  } else if (event.kind === "THOUGHT") {
    target = "what-field"
    action = "move"
  } else if (event.kind === "TOOL_CALL") {
    target = "loop-act"
    action = "click"
  } else if (event.kind === "TOOL_OK" || event.kind === "TOOL_EMPTY" || event.kind === "TOOL_FAIL") {
    target = "loop-observe"
    action = event.kind === "TOOL_FAIL" || event.level === "ERROR" ? "error" : "click"
  } else if (event.kind === "PAGE_READ") {
    target = "browser-preview"
    action = "move"
  } else if (event.kind === "CONTACT_FOUND") {
    target = "browser-preview"
    action = "move"
  } else if (event.kind === "LEAD_FOUND") {
    target = "leads-preview"
    action = "chip"
  } else if (event.kind === "DRAFT_READY") {
    target = "loop-evaluate"
    action = "click"
  } else if (event.kind === "CRITIC_VERDICT" || event.kind === "BUDGET_HIT") {
    target = "loop-evaluate"
    action = event.level === "WARN" ? "error" : "click"
  } else if (event.kind === "RUN_DONE" || event.kind === "RUN_FAIL") {
    target = "loop-evaluate"
    action = event.kind === "RUN_FAIL" ? "error" : "move"
  } else if (event.kind === "RATE_LIMITED" || event.kind === "MODEL_FALLBACK") {
    target = "loop-think"
    action = "move"
  } else if (event.kind.startsWith("SKIPPED")) {
    target = "loop-observe"
    action = "error"
  } else if (event.level === "ERROR") {
    target = "loop-act"
    action = "error"
  } else if (phase === "PLAN") {
    target = "loop-think"
  } else if (phase === "SEARCH" || phase === "SCRAPE" || phase === "DRAFT") {
    target = "loop-act"
  } else if (phase === "ANALYZE" || phase === "COMPILE") {
    target = "loop-evaluate"
  }
  if (tool === "classify_intent" && action !== "error") target = "loop-evaluate"
  return { event, target, action }
}
