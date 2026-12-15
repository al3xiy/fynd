"use client"

/**
 * Tiny zero-asset ambient soundtrack engine built on the Web Audio API.
 * All tunes are generated in the browser (no downloaded audio files/copyright).
 */

export type MusicTrack = {
  id: string
  name: string
  mood: string
  bpm: number
  filterHz: number
  padWave: OscillatorType
  pluckWave: OscillatorType
  chords: number[][]
  melody: number[]
  pattern: Array<number | null>
}

export const MUSIC_TRACKS: MusicTrack[] = [
  {
    id: "vellum-drift",
    name: "Vellum Drift",
    mood: "Warm, slow, focused",
    bpm: 62,
    filterHz: 1500,
    padWave: "triangle",
    pluckWave: "sine",
    chords: [
      [50, 57, 62, 66],
      [47, 54, 59, 62],
      [43, 50, 55, 59],
      [45, 52, 57, 61],
    ],
    melody: [62, 64, 66, 69, 71, 74, 76, 78],
    pattern: [0, null, 2, 4, null, 3, 1, null, 2, null, 5, 4, null, 2, null, 0],
  },
  {
    id: "damson-nocturne",
    name: "Damson Nocturne",
    mood: "Deep, calm, late-night",
    bpm: 54,
    filterHz: 1100,
    padWave: "sine",
    pluckWave: "triangle",
    chords: [
      [45, 52, 57, 60],
      [41, 48, 53, 57],
      [43, 50, 55, 59],
      [40, 47, 52, 55],
    ],
    melody: [57, 60, 62, 64, 67, 69, 72, 74],
    pattern: [0, null, null, 2, 4, null, 3, null, null, 2, null, 5, 4, null, null, 1],
  },
  {
    id: "chartreuse-focus",
    name: "Chartreuse Focus",
    mood: "Light, steady, productive",
    bpm: 76,
    filterHz: 1900,
    padWave: "triangle",
    pluckWave: "sine",
    chords: [
      [53, 57, 60, 64],
      [48, 55, 60, 64],
      [50, 57, 62, 65],
      [55, 59, 62, 67],
    ],
    melody: [65, 67, 69, 72, 74, 76, 79, 81],
    pattern: [0, 2, null, 4, 3, null, 2, 5, null, 4, null, 6, 5, null, 2, null],
  },
]

export type MusicEngineState = {
  playing: boolean
  trackIndex: number
  volume: number
  supported: boolean
}

type MusicListener = (state: MusicEngineState) => void

function midiToFreq(midi: number) {
  return 440 * 2 ** ((midi - 69) / 12)
}

class MusicEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private delay: DelayNode | null = null
  private timer: number | null = null
  private trackIndex = 0
  private volume = 0.55
  private playing = false
  private starting = false
  private step = 0
  private nextStepTime = 0
  private listeners = new Set<MusicListener>()
  private suspendTimer: number | null = null

  isSupported() {
    return typeof window !== "undefined" && Boolean(window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
  }

  getState(): MusicEngineState {
    return {
      playing: this.playing,
      trackIndex: this.trackIndex,
      volume: this.volume,
      supported: this.isSupported(),
    }
  }

  subscribe(listener: MusicListener) {
    this.listeners.add(listener)
    listener(this.getState())
    return () => {
      this.listeners.delete(listener)
    }
  }

  private notify() {
    const state = this.getState()
    for (const l of this.listeners) l(state)
  }

  private ensureContext() {
    if (this.ctx) return
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) throw new Error("Web Audio is not supported in this browser")
    const ctx = new Ctor()
    const master = ctx.createGain()
    master.gain.value = 0.0001
    master.connect(ctx.destination)

    const delay = ctx.createDelay(1)
    delay.delayTime.value = 0.34
    const feedback = ctx.createGain()
    feedback.gain.value = 0.26
    const wet = ctx.createGain()
    wet.gain.value = 0.24
    delay.connect(feedback)
    feedback.connect(delay)
    delay.connect(wet)
    wet.connect(master)

    this.ctx = ctx
    this.master = master
    this.delay = delay
  }

  private track() {
    return MUSIC_TRACKS[this.trackIndex % MUSIC_TRACKS.length]
  }

  private playPad(midi: number, when: number, duration: number, wave: OscillatorType) {
    const ctx = this.ctx
    const master = this.master
    if (!ctx || !master) return
    const track = this.track()
    for (const detune of [-4, 4]) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      const filter = ctx.createBiquadFilter()
      osc.type = wave
      osc.frequency.value = midiToFreq(midi)
      osc.detune.value = detune
      filter.type = "lowpass"
      filter.frequency.value = track.filterHz
      filter.Q.value = 0.4
      gain.gain.setValueAtTime(0.0001, when)
      gain.gain.linearRampToValueAtTime(0.032, when + 1.1)
      gain.gain.setValueAtTime(0.032, Math.max(when + 1.1, when + duration - 1.1))
      gain.gain.exponentialRampToValueAtTime(0.0001, when + duration + 0.7)
      osc.connect(filter)
      filter.connect(gain)
      gain.connect(master)
      osc.start(when)
      osc.stop(when + duration + 0.8)
    }
  }

  private playBass(midi: number, when: number, duration: number) {
    const ctx = this.ctx
    const master = this.master
    if (!ctx || !master) return
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    const filter = ctx.createBiquadFilter()
    osc.type = "sine"
    osc.frequency.value = midiToFreq(midi)
    filter.type = "lowpass"
    filter.frequency.value = 420
    gain.gain.setValueAtTime(0.0001, when)
    gain.gain.linearRampToValueAtTime(0.075, when + 0.08)
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration)
    osc.connect(filter)
    filter.connect(gain)
    gain.connect(master)
    osc.start(when)
    osc.stop(when + duration + 0.05)
  }

  private playPluck(midi: number, when: number, wave: OscillatorType) {
    const ctx = this.ctx
    const master = this.master
    const delay = this.delay
    if (!ctx || !master) return
    const track = this.track()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    const filter = ctx.createBiquadFilter()
    osc.type = wave
    osc.frequency.value = midiToFreq(midi)
    filter.type = "lowpass"
    filter.frequency.setValueAtTime(Math.max(900, track.filterHz), when)
    filter.frequency.exponentialRampToValueAtTime(500, when + 1.2)
    filter.Q.value = 0.7
    gain.gain.setValueAtTime(0.0001, when)
    gain.gain.linearRampToValueAtTime(0.085, when + 0.025)
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 1.45)
    osc.connect(filter)
    filter.connect(gain)
    gain.connect(master)
    if (delay) gain.connect(delay)
    osc.start(when)
    osc.stop(when + 1.55)
  }

  private scheduleStep() {
    const ctx = this.ctx
    if (!ctx || !this.playing) return
    const track = this.track()
    const stepSec = 60 / track.bpm / 2
    const now = ctx.currentTime

    if (this.nextStepTime < now - 0.4) this.nextStepTime = now + 0.06

    while (this.nextStepTime < now + 0.22 && this.playing) {
      const when = this.nextStepTime
      const step = this.step
      const chord = track.chords[Math.floor(step / 8) % track.chords.length]
      if (step % 8 === 0) {
        for (const midi of chord) this.playPad(midi, when, stepSec * 8 * 0.92, track.padWave)
        this.playBass(chord[0] - 12, when, stepSec * 5)
      }
      const degree = track.pattern[step % track.pattern.length]
      if (degree !== null) {
        const midi = track.melody[degree % track.melody.length]
        this.playPluck(midi, when, track.pluckWave)
      }
      // A sparse high shimmer every two bars.
      if (step % 32 === 18) {
        this.playPluck(track.melody[track.melody.length - 1] + 12, when + stepSec * 0.5, "sine")
      }
      this.nextStepTime += stepSec
      this.step += 1
    }
  }

  async start() {
    if (!this.isSupported()) return
    if (this.playing || this.starting) return
    this.starting = true
    try {
      this.ensureContext()
      const ctx = this.ctx
      const master = this.master
      if (!ctx || !master) return
      if (this.suspendTimer) {
        window.clearTimeout(this.suspendTimer)
        this.suspendTimer = null
      }
      await ctx.resume()
      if (ctx.state !== "running") return
      if (this.playing) return
      this.playing = true
      this.step = 0
      this.nextStepTime = ctx.currentTime + 0.12
      master.gain.cancelScheduledValues(ctx.currentTime)
      master.gain.setValueAtTime(0.0001, ctx.currentTime)
      master.gain.linearRampToValueAtTime(this.volume * 0.85, ctx.currentTime + 0.8)
      this.scheduleStep()
      this.timer = window.setInterval(() => this.scheduleStep(), 90)
      this.notify()
    } catch {
      // Autoplay may be blocked until the next user gesture; the component retries on interaction.
    } finally {
      this.starting = false
    }
  }

  resumeIfSuspended() {
    if (!this.ctx) return
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {})
    }
  }

  pause() {
    if (!this.playing) {
      // Still ensure a scheduled audio context can't play later while disabled.
      if (this.ctx && this.ctx.state === "running") void this.ctx.suspend().catch(() => {})
      return
    }
    this.playing = false
    if (this.timer !== null) {
      window.clearInterval(this.timer)
      this.timer = null
    }
    const ctx = this.ctx
    const master = this.master
    if (ctx && master) {
      master.gain.cancelScheduledValues(ctx.currentTime)
      master.gain.setValueAtTime(master.gain.value, ctx.currentTime)
      master.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.25)
      this.suspendTimer = window.setTimeout(() => {
        if (!this.playing && this.ctx && this.ctx.state === "running") {
          void this.ctx.suspend().catch(() => {})
        }
      }, 350)
    }
    this.notify()
  }

  setTrack(index: number) {
    const next = ((index % MUSIC_TRACKS.length) + MUSIC_TRACKS.length) % MUSIC_TRACKS.length
    if (next === this.trackIndex) return
    this.trackIndex = next
    this.step = 0
    if (this.ctx) this.nextStepTime = this.ctx.currentTime + 0.1
    this.notify()
  }

  next() {
    this.setTrack(this.trackIndex + 1)
  }

  previous() {
    this.setTrack(this.trackIndex - 1)
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v))
    if (this.ctx && this.master && this.playing) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime)
      this.master.gain.setTargetAtTime(this.volume * 0.85, this.ctx.currentTime, 0.08)
    }
    this.notify()
  }

  dispose() {
    this.pause()
    if (this.timer !== null) window.clearInterval(this.timer)
    this.timer = null
    if (this.ctx) {
      void this.ctx.close().catch(() => {})
      this.ctx = null
      this.master = null
      this.delay = null
    }
    this.listeners.clear()
  }
}

let singleton: MusicEngine | null = null

export function getMusicEngine(): MusicEngine | null {
  if (typeof window === "undefined") return null
  if (!singleton) singleton = new MusicEngine()
  return singleton
}

export type { MusicEngine }
