/* eslint-disable react-hooks/set-state-in-effect */
"use client"

import { useEffect, useRef, useState } from "react"
import { motion } from "motion/react"
import { useAnimationStore } from "@/lib/store/animation"
import { BRAND } from "@/lib/brand"

type Pos = { x: number; y: number }

function centerOf(selector: string): Pos | null {
  if (typeof document === "undefined") return null
  const el = document.querySelector(`[data-agent-target="${selector}"]`)
  if (!el) return null
  const rect = el.getBoundingClientRect()
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}

export function AgentCursor({ speed, reduced }: { speed: "1x" | "2x" | "off"; reduced: boolean }) {
  const current = useAnimationStore((s) => s.current)
  const [pos, setPos] = useState<Pos>({ x: 320, y: 180 })
  const [visible, setVisible] = useState(false)
  const [clicking, setClicking] = useState(false)
  const [errorMode, setErrorMode] = useState(false)
  const [chip, setChip] = useState<string | null>(null)
  const [typingPos, setTypingPos] = useState(false)
  const timeouts = useRef<ReturnType<typeof setTimeout>[]>([])

  useEffect(() => {
    timeouts.current.forEach(clearTimeout)
    timeouts.current = []
    if (!current) return
    if (speed === "off" || reduced) {
      setVisible(false)
      setClicking(false)
      setErrorMode(false)
      setChip(null)
      return
    }
    const target = centerOf(current.target)
    if (!target) {
      // Target may be below the fold; scroll it into view once.
      const el = document.querySelector(`[data-agent-target="${current.target}"]`)
      el?.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" })
    }
    const resolved = centerOf(current.target) ?? { x: window.innerWidth / 2, y: 220 }
    setPos(resolved)
    setVisible(true)
    setErrorMode(current.action === "error")
    setChip(current.action === "chip" ? String((current.event.meta as Record<string, unknown>)?.name ?? "Lead saved") : null)
    setClicking(current.action === "click" || current.action === "chip")
    const c1 = setTimeout(() => setClicking(false), 360)
    timeouts.current.push(c1)

    if (current.action === "type") {
      setTypingPos(true)
      const c2 = setTimeout(() => {
        const where = centerOf("where-field")
        if (where) setPos(where)
        setTypingPos(false)
      }, 900)
      timeouts.current.push(c2)
    } else {
      setTypingPos(false)
    }
    const c3 = setTimeout(() => {
      setChip(null)
      setErrorMode(false)
    }, current.action === "error" ? 900 : 700)
    timeouts.current.push(c3)
    return () => {
      timeouts.current.forEach(clearTimeout)
      timeouts.current = []
    }
  }, [current, speed, reduced])

  if (!visible || speed === "off" || reduced) return null

  return (
    <motion.div
      aria-hidden
      className="pointer-events-none fixed left-0 top-0 z-50"
      initial={false}
      animate={{ x: pos.x - 3, y: pos.y - 2 }}
      transition={{ type: "spring", stiffness: 240, damping: 26, mass: 0.7 }}
    >
      <div className="relative">
        <motion.svg
          width="22"
          height="24"
          viewBox="0 0 22 24"
          fill="none"
          animate={errorMode ? { rotate: [0, -6, 6, -4, 4, 0] } : { scale: clicking ? [1, 0.88, 1] : 1 }}
          transition={{ duration: errorMode ? 0.45 : 0.25 }}
        >
          <path
            d="M2.2 1.8L19.2 11.2L11.1 13.1L8.2 21.2L2.2 1.8Z"
            fill={errorMode ? "#d14343" : BRAND.accent}
            stroke="#ffffff"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </motion.svg>
        <span className="absolute left-5 top-4 rounded-full border border-hairline bg-white px-1.5 py-0.5 text-[10px] font-normal text-ink shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          {BRAND.botName}
        </span>
        {clicking && (
          <motion.span
            className="absolute left-0 top-0 size-8 rounded-full border border-brand"
            initial={{ scale: 0.4, opacity: 0.6 }}
            animate={{ scale: 1.8, opacity: 0 }}
            transition={{ duration: 0.45, ease: "easeOut" }}
          />
        )}
        {chip && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="absolute left-8 top-1 whitespace-nowrap rounded-lg border border-brand/30 bg-white px-2 py-1 text-[11px] text-ink shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
          >
            ◇ {chip}
          </motion.div>
        )}
        {typingPos && (
          <div className="absolute left-8 top-1 rounded-md bg-white px-1.5 py-0.5 text-[10px] text-brand">
            typing query…
          </div>
        )}
      </div>
    </motion.div>
  )
}
