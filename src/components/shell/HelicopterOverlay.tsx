"use client"

import { useEffect, useRef, useState } from "react"
import { motion, useReducedMotion } from "motion/react"

const HELI_W = 48
const HELI_H = 34
const FILTERED_SELECTOR =
  'button:not([disabled]), a[data-slot="button"], [role="button"]:not([aria-disabled="true"])'

type HeliPos = { x: number; y: number; rotate: number }

function isUsableButton(el: HTMLElement, viewportW: number, viewportH: number) {
  if (el.closest('[role="dialog"]') || el.closest('[aria-hidden="true"]')) return false
  if (el.getAttribute("aria-hidden") === "true") return false
  const rect = el.getBoundingClientRect()
  if (rect.width < 28 || rect.width > 420 || rect.height < 20 || rect.height > 84) return false
  if (rect.bottom <= 68 || rect.top >= viewportH - 6 || rect.right <= 4 || rect.left >= viewportW - 4) {
    return false
  }
  const style = window.getComputedStyle(el)
  return style.visibility !== "hidden" && style.display !== "none" && Number(style.opacity) > 0.2
}

/**
 * Small Damson search helicopter that visits visible buttons (perching just
 * above their top edge, never flying across body text). It stays below modals
 * and never intercepts clicks.
 */
export function HelicopterOverlay() {
  const reduced = useReducedMotion()
  const [pos, setPos] = useState<HeliPos | null>(null)
  const lastTarget = useRef<HTMLElement | null>(null)
  const lastPos = useRef<HeliPos | null>(null)
  const lastIndex = useRef(-1)

  useEffect(() => {
    if (reduced) return
    let disposed = false

    function perchOn(el: HTMLElement): HeliPos | null {
      const viewportW = window.innerWidth
      const viewportH = window.innerHeight
      if (!isUsableButton(el, viewportW, viewportH)) return null
      const rect = el.getBoundingClientRect()
      const prev = lastPos.current
      const rawX = rect.left + rect.width / 2 - HELI_W / 2
      const rawY = rect.top - HELI_H + 3
      const x = Math.max(8, Math.min(viewportW - HELI_W - 8, rawX))
      const y = Math.max(6, Math.min(viewportH - HELI_H - 8, rawY))
      const movedX = prev ? x - prev.x : 0
      const rotate = movedX === 0 ? (Math.random() > 0.5 ? 2 : -2) : movedX > 0 ? 5 : -5
      return { x, y, rotate }
    }

    function getButtons() {
      const viewportW = window.innerWidth
      const viewportH = window.innerHeight
      return Array.from(document.querySelectorAll<HTMLElement>(FILTERED_SELECTOR)).filter((el) =>
        isUsableButton(el, viewportW, viewportH)
      )
    }

    function visitNext() {
      if (disposed) return
      const buttons = getButtons()
      if (buttons.length === 0) {
        setPos(null)
        lastTarget.current = null
        return
      }
      let nextIndex = (lastIndex.current + 1) % buttons.length
      if (buttons[nextIndex] === lastTarget.current && buttons.length > 1) {
        nextIndex = (nextIndex + 1) % buttons.length
      }
      // Prefer a button with enough space above it for the helicopter to perch.
      if (
        nextIndex === lastIndex.current &&
        buttons.some((b) => b.getBoundingClientRect().top >= 78) &&
        buttons[nextIndex].getBoundingClientRect().top < 78
      ) {
        const idx = buttons.findIndex((b) => b.getBoundingClientRect().top >= 78)
        if (idx >= 0) nextIndex = idx
      }
      const target = buttons[nextIndex]
      const nextPos = perchOn(target)
      if (!nextPos) {
        setPos(null)
        return
      }
      lastIndex.current = nextIndex
      lastTarget.current = target
      lastPos.current = nextPos
      setPos(nextPos)
    }

    function repositionCurrent() {
      const el = lastTarget.current
      if (!el || !el.isConnected) {
        visitNext()
        return
      }
      const nextPos = perchOn(el)
      if (nextPos) {
        lastPos.current = nextPos
        setPos(nextPos)
      } else {
        visitNext()
      }
    }

    let raf = 0
    function onViewportChange() {
      if (raf) cancelAnimationFrame(raf)
      raf = requestAnimationFrame(repositionCurrent)
    }

    const firstVisit = window.setTimeout(visitNext, 1100)
    const interval = window.setInterval(() => {
      // If the current target scrolled away or hid, find another one on the next tick.
      if (!lastTarget.current || !lastTarget.current.isConnected) visitNext()
      else repositionCurrent()
    }, 4200)
    window.addEventListener("scroll", onViewportChange, { passive: true, capture: true })
    window.addEventListener("resize", onViewportChange)

    return () => {
      disposed = true
      window.clearTimeout(firstVisit)
      window.clearInterval(interval)
      if (raf) cancelAnimationFrame(raf)
      window.removeEventListener("scroll", onViewportChange, true)
      window.removeEventListener("resize", onViewportChange)
    }
  }, [reduced])

  if (reduced || !pos) return null

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      <motion.div
        className="pointer-events-none absolute left-0 top-0"
        style={{ width: HELI_W, height: HELI_H }}
        initial={{ opacity: 0, scale: 0.85, x: pos.x, y: pos.y }}
        animate={{ opacity: 1, scale: 1, x: pos.x, y: pos.y, rotate: pos.rotate }}
        transition={{
          x: { type: "spring", stiffness: 135, damping: 17, mass: 0.75 },
          y: { type: "spring", stiffness: 135, damping: 17, mass: 0.75 },
          rotate: { duration: 0.45, ease: "easeOut" },
          opacity: { duration: 0.3 },
          scale: { duration: 0.3 },
        }}
      >
        <motion.div
          animate={{ y: [0, -1.5, 0] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
          className="relative h-full w-full"
        >
          <svg
            width={HELI_W}
            height={HELI_H}
            viewBox="0 0 96 64"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="overflow-visible"
          >
            <defs>
              <linearGradient id="heli-body" x1="28" y1="28" x2="78" y2="52" gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor="#6a2d54" />
                <stop offset="0.52" stopColor="#3a1230" />
                <stop offset="1" stopColor="#260a1f" />
              </linearGradient>
              <linearGradient id="heli-glass" x1="64" y1="29" x2="82" y2="42" gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor="#f5efdb" stopOpacity="0.95" />
                <stop offset="0.55" stopColor="#d8c9a8" stopOpacity="0.8" />
                <stop offset="1" stopColor="#8a6c80" stopOpacity="0.55" />
              </linearGradient>
              <linearGradient id="heli-rotor" x1="14" y1="10" x2="82" y2="10" gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor="#3a1230" stopOpacity="0.2" />
                <stop offset="0.5" stopColor="#3a1230" stopOpacity="0.95" />
                <stop offset="1" stopColor="#3a1230" stopOpacity="0.2" />
              </linearGradient>
            </defs>

            {/* Rotor blur disc */}
            <ellipse cx="48" cy="9" rx="37" ry="2.6" fill="#3a1230" fillOpacity="0.12" />

            {/* Main rotor */}
            <g className="heli-rotor-main">
              <path d="M48 9L12 7.3C10.2 7.5 10.2 10 12 10.2L48 9Z" fill="url(#heli-rotor)" />
              <path d="M48 9L84 7.3C85.8 7.5 85.8 10 84 10.2L48 9Z" fill="url(#heli-rotor)" />
              <path d="M48 8.2V2.8" stroke="#3a1230" strokeWidth="1.1" strokeLinecap="round" />
            </g>
            {/* Rotor mast */}
            <path d="M48 9V22" stroke="#3a1230" strokeWidth="2" strokeLinecap="round" />
            <circle cx="48" cy="9" r="2.4" fill="#3a1230" />
            <circle cx="48" cy="9" r="1" fill="#c9f24b" />

            {/* Tail boom + fin */}
            <path
              d="M39 35C33 35 24 36 14 38.3C12.8 38.6 12.8 41 14 41.3C25 43.2 34 44 41 44Z"
              fill="url(#heli-body)"
              stroke="#2b0d23"
              strokeWidth="0.8"
            />
            <path d="M15 38.5L11 27.5C10.7 26.8 11.5 26.2 12.1 26.7L21 34.5L19 39.5L15 38.5Z" fill="#3a1230" />
            <path d="M15 39.5L13 46L18 43.5L20 39.5Z" fill="#3a1230" />
            <path d="M19 37.2C27 36 33 35.8 39 36" stroke="#f5efdb" strokeOpacity="0.32" strokeWidth="0.8" strokeLinecap="round" />

            {/* Tail rotor */}
            <g className="heli-rotor-tail" style={{ transformBox: "view-box", transformOrigin: "12.5px 32.5px" }}>
              <path d="M12.5 27V38" stroke="#3a1230" strokeWidth="1.5" strokeLinecap="round" />
              <path d="M7.8 29.5L17.2 35.5" stroke="#3a1230" strokeWidth="1.5" strokeLinecap="round" />
              <path d="M7.8 35.5L17.2 29.5" stroke="#3a1230" strokeWidth="1.1" strokeLinecap="round" opacity="0.65" />
            </g>
            <circle cx="12.5" cy="32.5" r="1.6" fill="#2b0d23" />
            <circle cx="12.5" cy="32.5" r="0.7" fill="#c9f24b" />

            {/* Main fuselage */}
            <path
              d="M39 28.5C45 24.8 57 23.8 68 26.2C78 28.3 86 32.3 89 36.6C91.2 39.8 89.8 44.6 85.5 47C78.5 50.8 66 51.4 55.5 49.2C48.8 47.8 43 44.4 39 41.2C36.5 39.2 35.2 35.4 36 32.4C36.5 30.8 37.4 29.4 39 28.5Z"
              fill="url(#heli-body)"
              stroke="#2b0d23"
              strokeWidth="1"
            />
            {/* Fuselage highlight / brand stripe */}
            <path
              d="M40 30.5C48 27.6 58 27.2 67 29"
              stroke="#f5efdb"
              strokeOpacity="0.45"
              strokeWidth="1.1"
              strokeLinecap="round"
            />
            <path
              d="M43.5 43.6C52 46.5 65 47.3 76 45.5"
              stroke="#c9f24b"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeOpacity="0.95"
            />

            {/* Cockpit glass */}
            <path
              d="M62.5 28.9C70.5 29.7 79 32.7 84.2 36.7C85.7 37.9 85.4 40.2 83.3 40.8C77.3 42.5 69.3 42.4 63 40.9C60.7 40.3 59.4 38.6 59.5 36.3C59.6 32.9 60.4 30.2 62.5 28.9Z"
              fill="url(#heli-glass)"
              stroke="#2b0d23"
              strokeWidth="0.9"
            />
            <path d="M70.5 29.4C72.4 33.1 73 37 72.7 41.6" stroke="#3a1230" strokeOpacity="0.55" strokeWidth="0.8" />
            <path d="M61.8 34.2L83.2 37.6" stroke="#3a1230" strokeOpacity="0.35" strokeWidth="0.6" />
            <path d="M66.5 30.3C70 30.6 74 31.6 77 33" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="0.8" strokeLinecap="round" />

            {/* Side door + handle */}
            <path
              d="M47.4 33.2C49.8 32.4 54 31.9 58.2 31.8L58.2 40.6C54 41 50.1 40.4 47.8 39.3C46.5 38.6 46.2 34.1 47.4 33.2Z"
              fill="#2f0d26"
              fillOpacity="0.5"
              stroke="#f5efdb"
              strokeOpacity="0.25"
              strokeWidth="0.7"
            />
            <path d="M55.8 35.3V38.2" stroke="#f5efdb" strokeOpacity="0.55" strokeWidth="1" strokeLinecap="round" />

            {/* Nose sensor / light */}
            <path d="M78.5 43.8C81 44.2 83.4 44.6 85.7 44.3" stroke="#3a1230" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="86.7" cy="44" r="1.4" fill="#c9f24b" />
            <circle cx="86.7" cy="44" r="2.4" fill="#c9f24b" fillOpacity="0.22" />

            {/* Landing skids */}
            <path d="M47 49.2L45.2 56.2M68.5 50L66.8 56.2" stroke="#3a1230" strokeWidth="1.7" strokeLinecap="round" />
            <path d="M37.5 56.8H73.5C75 56.8 75.8 58.2 74.6 58.8C73.5 59.4 71.8 59.3 70.6 59.2H39.4C37.8 59.2 36.4 58.6 36.1 57.8C35.8 57.1 36.5 56.8 37.5 56.8Z" fill="#3a1230" />
            <path d="M41 55.8H69.5" stroke="#f5efdb" strokeOpacity="0.25" strokeWidth="0.7" strokeLinecap="round" />

            {/* Belly camera pod */}
            <circle cx="58" cy="50.3" r="3.1" fill="#2b0d23" stroke="#6a2d54" strokeWidth="0.7" />
            <circle cx="58" cy="50.3" r="1.5" fill="#c9f24b" fillOpacity="0.85" />
            <circle cx="57.5" cy="49.8" r="0.5" fill="#ffffff" fillOpacity="0.8" />
          </svg>
        </motion.div>
      </motion.div>
    </div>
  )
}
