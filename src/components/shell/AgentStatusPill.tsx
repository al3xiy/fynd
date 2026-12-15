"use client"

import Link from "next/link"
import { useQuery } from "@tanstack/react-query"

type StatusResponse =
  | { active: false }
  | {
      active: true
      run: {
        id: string
        status: string
        phase: string
        sources: string[]
        stats: { leads: number }
      }
    }

const PHASE_LABEL: Record<string, string> = {
  PLAN: "Planning · 1 source",
  SEARCH: "Searching",
  SCRAPE: "Reading pages",
  ANALYZE: "Analyzing",
  COMPILE: "Compiling",
  DRAFT: "Drafting",
  SYSTEM: "Working",
}

export function AgentStatusPill() {
  const { data } = useQuery<StatusResponse>({
    queryKey: ["status"],
    queryFn: async () => {
      const res = await fetch("/api/status")
      if (!res.ok) return { active: false }
      return res.json()
    },
    refetchInterval: 2500,
  })

  if (!data?.active) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-vellum px-2.5 py-1 text-xs text-ink-3">
        <span className="size-1.5 rounded-full bg-ink-3/60" />
        Idle
      </span>
    )
  }

  const phase = data.run.phase
  const label =
    phase === "SEARCH" && data.run.sources.length > 0
      ? `Searching · ${data.run.sources.length} source${data.run.sources.length === 1 ? "" : "s"}`
      : PHASE_LABEL[phase] ?? "Working"

  return (
    <Link
      href={`/runs?run=${data.run.id}`}
      className="inline-flex items-center gap-1.5 rounded-full border border-brand/25 bg-brand/5 px-2.5 py-1 text-xs text-damson transition-colors hover:bg-brand/10"
    >
      <span className="relative flex size-1.5">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand opacity-50 motion-reduce:animate-none" />
        <span className="relative inline-flex size-1.5 rounded-full bg-brand" />
      </span>
      {label}
    </Link>
  )
}
