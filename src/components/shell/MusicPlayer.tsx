/* eslint-disable react-hooks/set-state-in-effect */
"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import {
  ChevronDownIcon,
  MusicIcon,
  PauseIcon,
  PlayIcon,
  SkipBackIcon,
  SkipForwardIcon,
  Volume2Icon,
  VolumeXIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { getMusicEngine, MUSIC_TRACKS, type MusicEngineState } from "@/lib/music/engine"

type StatusResponse =
  | { active: false }
  | { active: true; run: { id: string; status: string } }

type MusicPrefs = {
  enabled: boolean
  auto: boolean
  volume: number
  track: number
}

const STORAGE_KEY = "fynd:music:v1"
const IDLE_MS = 2 * 60 * 1000
const DEFAULT_PREFS: MusicPrefs = { enabled: true, auto: true, volume: 0.55, track: 0 }

function readPrefs(): MusicPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<MusicPrefs> | null
    if (!raw || typeof raw !== "object") return DEFAULT_PREFS
    return {
      enabled: typeof raw.enabled === "boolean" ? raw.enabled : DEFAULT_PREFS.enabled,
      auto: typeof raw.auto === "boolean" ? raw.auto : DEFAULT_PREFS.auto,
      volume:
        typeof raw.volume === "number" && Number.isFinite(raw.volume)
          ? Math.max(0, Math.min(1, raw.volume))
          : DEFAULT_PREFS.volume,
      track:
        typeof raw.track === "number" && raw.track >= 0 && raw.track < MUSIC_TRACKS.length
          ? Math.floor(raw.track)
          : DEFAULT_PREFS.track,
    }
  } catch {
    return DEFAULT_PREFS
  }
}

function Equalizer() {
  return (
    <span className="flex h-3.5 items-end gap-[2px]" aria-hidden>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="fynd-eq-bar block h-3 w-[2px] rounded-full bg-damson"
          style={{ animationDelay: `${i * 0.16}s` }}
        />
      ))}
    </span>
  )
}

export function MusicPlayer() {
  const [prefs, setPrefs] = useState<MusicPrefs>(DEFAULT_PREFS)
  const [hydrated, setHydrated] = useState(false)
  const [recentlyActive, setRecentlyActive] = useState(false)
  const [open, setOpen] = useState(false)
  const [engineState, setEngineState] = useState<MusicEngineState>({
    playing: false,
    trackIndex: 0,
    volume: DEFAULT_PREFS.volume,
    supported: true,
  })
  const lastActivityRef = useRef(0)
  const prefsRef = useRef(prefs)
  const hydratedRef = useRef(false)
  const agentActiveRef = useRef(false)

  const { data: status } = useQuery<StatusResponse>({
    queryKey: ["status"],
    queryFn: async () => {
      const res = await fetch("/api/status")
      if (!res.ok) return { active: false }
      return res.json()
    },
    refetchInterval: 2500,
  })
  const agentActive = Boolean(
    status?.active && ["RUNNING", "QUEUED"].includes(status.run.status)
  )
  useEffect(() => {
    prefsRef.current = prefs
  }, [prefs])

  useEffect(() => {
    hydratedRef.current = hydrated
  }, [hydrated])

  useEffect(() => {
    agentActiveRef.current = agentActive
  }, [agentActive])

  const syncPlayback = useCallback(() => {
    const engine = getMusicEngine()
    if (!engine || !hydratedRef.current) return
    const current = prefsRef.current
    const recent = Date.now() - lastActivityRef.current < IDLE_MS
    const shouldPlay = current.enabled && (!current.auto || agentActiveRef.current || recent)
    if (shouldPlay) {
      engine.resumeIfSuspended()
      void engine.start()
    } else {
      engine.pause()
    }
  }, [])

  useEffect(() => {
    const engine = getMusicEngine()
    if (!engine) return
    const saved = readPrefs()
    setPrefs(saved)
    prefsRef.current = saved
    engine.setTrack(saved.track)
    engine.setVolume(saved.volume)
    setHydrated(true)
    hydratedRef.current = true
    const unsubscribe = engine.subscribe(setEngineState)
    return () => {
      unsubscribe()
      engine.pause()
    }
  }, [])

  useEffect(() => {
    if (!hydrated) return
    const engine = getMusicEngine()
    if (!engine) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
    } catch {
      // localStorage may be unavailable in private modes
    }
    engine.setTrack(prefs.track)
    engine.setVolume(prefs.volume)
    syncPlayback()
  }, [prefs, hydrated, syncPlayback])

  useEffect(() => {
    if (!hydrated) return
    syncPlayback()
  }, [agentActive, hydrated, syncPlayback])

  useEffect(() => {
    const bump = () => {
      lastActivityRef.current = Date.now()
      setRecentlyActive(true)
      const engine = getMusicEngine()
      if (!engine) return
      const current = prefsRef.current
      if (current.enabled) {
        engine.resumeIfSuspended()
        void engine.start()
      }
    }
    const events: Array<keyof WindowEventMap> = ["pointerdown", "keydown", "scroll", "touchstart"]
    for (const ev of events) window.addEventListener(ev, bump, { capture: true, passive: true })
    const interval = window.setInterval(() => {
      const recent = Date.now() - lastActivityRef.current < IDLE_MS
      setRecentlyActive(recent)
      syncPlayback()
    }, 5000)
    return () => {
      for (const ev of events) window.removeEventListener(ev, bump, true)
      window.clearInterval(interval)
    }
  }, [syncPlayback])

  const track = MUSIC_TRACKS[prefs.track % MUSIC_TRACKS.length]
  const playing = engineState.playing
  const statusText = playing
    ? agentActive
      ? "Playing · agent working"
      : "Playing · you're active"
    : !prefs.enabled
      ? "Music off"
      : recentlyActive || agentActive
        ? "Waiting for a tap to allow audio"
        : "Idle · pauses until you're active or a hunt starts"

  function updatePrefs(patch: Partial<MusicPrefs>) {
    setPrefs((p) => ({ ...p, ...patch }))
  }

  function toggleMusic() {
    updatePrefs({ enabled: !prefs.enabled })
  }

  function selectTrack(index: number) {
    updatePrefs({ track: index, enabled: true })
  }

  return (
    <div className="flex items-center rounded-full border border-hairline bg-card p-0.5">
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={toggleMusic}
            aria-label={playing ? "Pause music" : "Play music"}
            aria-pressed={playing}
            disabled={!engineState.supported}
            className={cn(
              "flex h-7 items-center gap-1.5 rounded-full px-2 text-xs transition-colors disabled:opacity-50",
              playing
                ? "bg-brand/60 text-damson"
                : prefs.enabled
                  ? "text-ink-2 hover:bg-wash hover:text-ink"
                  : "text-ink-3 hover:bg-wash hover:text-ink"
            )}
          >
            {playing ? <Equalizer /> : prefs.enabled ? <MusicIcon className="size-3.5" strokeWidth={1.25} /> : <VolumeXIcon className="size-3.5" strokeWidth={1.25} />}
            <span className="hidden text-[11px] font-medium md:inline">
              {playing ? track.name : prefs.enabled ? "Music" : "Music off"}
            </span>
          </button>
        </TooltipTrigger>
        <TooltipContent>
          {engineState.supported ? `${track.name} · ${statusText}` : "Audio is not supported in this browser"}
        </TooltipContent>
      </Tooltip>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Open music player"
            className="flex size-7 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-wash hover:text-ink"
          >
            <ChevronDownIcon className="size-3.5" strokeWidth={1.5} />
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-80 p-4">
          <div className="mb-3 flex items-start justify-between gap-2">
            <div>
              <p className="font-label !text-[10px]">Fynd soundtrack</p>
              <p className="mt-1 font-serif text-xl font-normal leading-tight text-ink">{track.name}</p>
              <p className="text-xs text-ink-3">{track.mood} · generated live in your browser</p>
            </div>
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider",
                playing ? "border-damson bg-brand text-damson" : "border-hairline text-ink-3"
              )}
            >
              {playing ? "Playing" : "Paused"}
            </span>
          </div>

          <div className="mb-3 flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              className="border-hairline"
              aria-label="Previous track"
              onClick={() => {
                const next = (prefs.track - 1 + MUSIC_TRACKS.length) % MUSIC_TRACKS.length
                updatePrefs({ track: next, enabled: true })
              }}
            >
              <SkipBackIcon strokeWidth={1.25} />
            </Button>
            <Button
              type="button"
              size="sm"
              className="flex-1"
              onClick={() => updatePrefs({ enabled: !prefs.enabled })}
            >
              {playing ? <PauseIcon strokeWidth={1.5} className="size-3.5" /> : <PlayIcon strokeWidth={1.5} className="size-3.5" />}
              {playing ? "Pause" : "Play"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              className="border-hairline"
              aria-label="Next track"
              onClick={() => {
                const next = (prefs.track + 1) % MUSIC_TRACKS.length
                updatePrefs({ track: next, enabled: true })
              }}
            >
              <SkipForwardIcon strokeWidth={1.25} />
            </Button>
          </div>

          <div className="mb-3 space-y-1">
            {MUSIC_TRACKS.map((t, index) => (
              <button
                key={t.id}
                type="button"
                onClick={() => selectTrack(index)}
                className={cn(
                  "flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors",
                  prefs.track === index
                    ? "border-damson bg-brand/50 text-damson"
                    : "border-hairline bg-vellum text-ink-2 hover:bg-wash"
                )}
              >
                <span className="font-medium">{t.name}</span>
                <span className={cn("text-[10px]", prefs.track === index ? "text-damson/75" : "text-ink-3")}>
                  {t.bpm} bpm
                </span>
              </button>
            ))}
          </div>

          <div className="mb-3 flex items-center gap-2">
            {prefs.volume === 0 ? (
              <VolumeXIcon strokeWidth={1.25} className="size-4 shrink-0 text-ink-3" />
            ) : (
              <Volume2Icon strokeWidth={1.25} className="size-4 shrink-0 text-ink-3" />
            )}
            <Slider
              value={[Math.round(prefs.volume * 100)]}
              min={0}
              max={100}
              step={1}
              onValueChange={(values) => updatePrefs({ volume: (values[0] ?? 0) / 100 })}
              aria-label="Music volume"
            />
            <span className="mono w-8 text-right text-[10px] text-ink-3">{Math.round(prefs.volume * 100)}%</span>
          </div>

          <div className="flex items-start justify-between gap-3 border-t border-hairline pt-3">
            <div>
              <div className="text-xs font-medium text-ink">Auto play</div>
              <p className="text-[11px] leading-relaxed text-ink-3">
                Plays while the agent works or you are active; pauses after 2 minutes idle.
              </p>
            </div>
            <Switch
              checked={prefs.auto}
              onCheckedChange={(v) => updatePrefs({ auto: v })}
              aria-label="Auto play music while active or agent is working"
            />
          </div>

          <p className="mt-3 text-[11px] leading-relaxed text-ink-3">{statusText}</p>
        </PopoverContent>
      </Popover>
    </div>
  )
}
