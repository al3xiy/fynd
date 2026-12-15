"use client"

import { useEffect, useState } from "react"
import { Clock3Icon } from "lucide-react"
import { cn } from "@/lib/utils"
import { formatClock } from "@/lib/time"

export function RunTimer({
  startedAt,
  finishedAt,
  running,
  className,
}: {
  startedAt: string | null
  finishedAt?: string | null
  running: boolean
  className?: string
}) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [running])
  const elapsed = startedAt
    ? Math.max(
        0,
        Math.floor(
          ((finishedAt ? new Date(finishedAt).getTime() : running ? now : new Date(startedAt).getTime()) -
            new Date(startedAt).getTime()) /
            1000
        )
      )
    : 0
  return (
    <span
      className={cn(
        "mono inline-flex items-center gap-1.5 rounded-full border border-hairline bg-card px-2.5 py-1 text-[11px] text-ink-2",
        className
      )}
      title={startedAt ? `Run started ${new Date(startedAt).toLocaleString()}` : "Run has not started yet"}
    >
      <Clock3Icon className="size-3.5 text-ink-3" />
      <span className="font-label !text-[9px]">Run time</span>
      <span>{startedAt ? formatClock(elapsed) : "--:--"}</span>
    </span>
  )
}
