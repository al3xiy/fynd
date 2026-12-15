"use client"

import { useReducedMotion } from "motion/react"

/**
 * Decorative Damson dragonfly that glides across the viewport every ~26s.
 * Purely visual: pointer-events-none, aria-hidden, hidden for reduced-motion users.
 */
export function DragonflyOverlay() {
  const reduced = useReducedMotion()
  if (reduced) return null
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      <div className="dragonfly-flight absolute left-0 top-0">
        <svg
          width="112"
          height="82"
          viewBox="0 0 120 84"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="overflow-visible"
        >
          {/* Left wings */}
          <g className="dragonfly-wing-left" style={{ transformBox: "view-box", transformOrigin: "62px 41px" }}>
            <path
              d="M60 38C45 25 28 12 17 15C13 16 12 21 16 24C30 33 46 40 59 42Z"
              fill="#3a1230"
              fillOpacity="0.16"
              stroke="#3a1230"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M59 43C43 48 26 56 19 62C16 64 17 69 22 69C36 66 50 54 61 46Z"
              fill="#3a1230"
              fillOpacity="0.16"
              stroke="#3a1230"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path d="M58 40C42 31 28 21 18 17" stroke="#3a1230" strokeOpacity="0.45" strokeWidth="0.8" />
            <path d="M58 45C43 52 30 59 21 64" stroke="#3a1230" strokeOpacity="0.45" strokeWidth="0.8" />
          </g>

          {/* Right wings */}
          <g className="dragonfly-wing-right" style={{ transformBox: "view-box", transformOrigin: "62px 41px" }}>
            <path
              d="M65 37C74 21 91 7 103 10C108 12 108 17 104 20C91 31 77 39 66 42Z"
              fill="#3a1230"
              fillOpacity="0.16"
              stroke="#3a1230"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M66 43C81 45 99 50 105 55C108 58 106 63 101 63C86 62 72 53 64 46Z"
              fill="#3a1230"
              fillOpacity="0.16"
              stroke="#3a1230"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path d="M66 40C79 29 93 18 103 13" stroke="#3a1230" strokeOpacity="0.45" strokeWidth="0.8" />
            <path d="M67 45C81 50 95 55 103 59" stroke="#3a1230" strokeOpacity="0.45" strokeWidth="0.8" />
          </g>

          {/* Tail / abdomen */}
          <path
            d="M57 41C44 41.5 27 44 9 49C6.5 49.5 6.5 46.5 9 45.8C27 40.2 44 37.7 57 38.2Z"
            fill="#3a1230"
          />
          <path d="M51 40V45M42 40.4V45.7M33 41.8V47M24 43.8V48.8M15 46.4V50.6" stroke="#f5efdb" strokeOpacity="0.35" strokeWidth="0.8" />

          {/* Thorax */}
          <ellipse cx="63" cy="41.5" rx="10.5" ry="6.6" fill="#3a1230" />
          <path d="M57 39.5C60 38.6 66 38.6 69 39.5M57 43.5C60 44.4 66 44.4 69 43.5" stroke="#f5efdb" strokeOpacity="0.25" strokeWidth="0.8" />

          {/* Head + eyes */}
          <circle cx="76" cy="40.8" r="6.2" fill="#3a1230" />
          <circle cx="74.6" cy="38.8" r="2.1" fill="#f5efdb" fillOpacity="0.8" />
          <circle cx="78.2" cy="39.2" r="1.8" fill="#f5efdb" fillOpacity="0.65" />
          <path d="M80 45C83 47 85 49 86 51" stroke="#3a1230" strokeWidth="1" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  )
}
