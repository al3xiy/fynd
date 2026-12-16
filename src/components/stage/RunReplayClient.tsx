"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  CopyIcon,
  DownloadIcon,
  Loader2Icon,
  MailIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  Trash2Icon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { StageView } from "@/components/stage/StageView"
import { useEventAnimator } from "@/components/stage/useEventAnimator"
import type { StageEvent, StageRun } from "@/components/stage/types"
import { useUIStore } from "@/lib/store/ui"
import { formatRunDetails } from "@/lib/format-details"

export function RunReplayClient({
  run,
  events,
  initialSpeed,
  embedded = false,
  onDeleted,
}: {
  run: StageRun
  events: StageEvent[]
  initialSpeed: "1x" | "2x" | "off"
  embedded?: boolean
  onDeleted?: () => void
}) {
  const router = useRouter()
  const [speed, setSpeed] = useState<"1x" | "2x" | "off">(initialSpeed)
  const [replayKey, setReplayKey] = useState(0)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [emailing, setEmailing] = useState(false)
  const setUIAnimationSpeed = useUIStore((s) => s.setAnimationSpeed)
  const { liveEvent, catchUpAvailable, catchUp, reduced, playing, setPlaying } = useEventAnimator({
    events,
    resetKey: `${run.id}-${replayKey}`,
    speed,
  })

  function changeSpeed(s: "1x" | "2x" | "off") {
    setSpeed(s)
    setUIAnimationSpeed(s)
  }

  async function copyDetails() {
    try {
      await navigator.clipboard.writeText(formatRunDetails(run))
      toast.success("Run details copied.")
    } catch {
      toast.error("Clipboard is unavailable in this browser.")
    }
  }

  async function emailReport() {
    setEmailing(true)
    try {
      const res = await fetch(`/api/runs/${run.id}/email-report`, { method: "POST" })
      const json = await res.json().catch(() => ({}))
      const result = json.result as { status?: string; leadCount?: number; error?: string } | undefined
      if (result?.status === "SENT") {
        toast.success(`Report emailed · ${result.leadCount} lead${result.leadCount === 1 ? "" : "s"}.`)
      } else if (result?.status === "SKIPPED") {
        toast.info(result.error ? `Report not sent: ${result.error}` : "Report skipped.")
      } else {
        toast.error(result?.error ?? json.error ?? "Could not email the report. Check Resend settings.")
      }
    } catch {
      toast.error("Network error while emailing the report.")
    } finally {
      setEmailing(false)
    }
  }

  async function deleteRun() {
    setDeleting(true)
    try {
      const res = await fetch(`/api/runs/${run.id}`, { method: "DELETE" })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json.error ?? "Could not delete the run.")
        return
      }
      toast.success("Run deleted. Saved leads are untouched.")
      setDeleteOpen(false)
      if (onDeleted) {
        onDeleted()
      } else {
        router.push("/runs")
        router.refresh()
      }
    } catch {
      toast.error("Network error while deleting the run.")
    } finally {
      setDeleting(false)
    }
  }

  const active = run.status === "RUNNING" || run.status === "QUEUED"

  return (
    <div className={embedded ? "w-full" : "w-full px-4 py-5 sm:px-6 lg:px-7"}>
      <div className={`${embedded ? "mb-4" : "mb-6"} flex flex-wrap items-end justify-between gap-4`}>
        <div className={embedded ? "pr-10" : undefined}>
          <p className="font-label mb-2">Run replay</p>
          <h1 className={`font-serif ${embedded ? "text-2xl sm:text-3xl" : "text-3xl sm:text-4xl"} font-light tracking-tight`}>
            {run.mode === "BOTH" ? "Businesses + buyers" : run.mode === "BUYERS" ? "Buyer hunt" : "Business hunt"}
            {run.params.locations?.length ? ` · ${run.params.locations.join(", ")}` : ""}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-3">
            A faithful replay of {events.length} real RunEvents. Each step highlights only when an event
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
          <Button variant="outline" size="sm" className="border-hairline" onClick={copyDetails}>
            <CopyIcon strokeWidth={1.25} className="size-3.5" /> Copy details
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="border-hairline"
            onClick={() => void emailReport()}
            disabled={active || emailing}
            title={active ? "Finish the run first" : "Email this run's report to you"}
          >
            {emailing ? <Loader2Icon strokeWidth={1.25} className="animate-spin" /> : <MailIcon strokeWidth={1.25} />}
            Email report
          </Button>
          <Button variant="outline" size="sm" className="border-hairline" asChild>
            <a href={`/api/runs/${run.id}/log`}>
              <DownloadIcon strokeWidth={1.25} className="size-3.5" /> Download log (JSON)
            </a>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="border-error/30 text-error"
            onClick={() => setDeleteOpen(true)}
            disabled={active}
            title={active ? "Cancel the active run before deleting it" : undefined}
          >
            <Trash2Icon strokeWidth={1.25} className="size-3.5" /> Delete run
          </Button>
          {!embedded && (
            <Button variant="ghost" size="sm" asChild>
              <Link href="/runs">All runs</Link>
            </Button>
          )}
        </div>
      </div>

      <StageView
        run={run}
        events={events}
        liveEvent={liveEvent}
        speed={speed}
        onSpeedChange={changeSpeed}
        catchUpAvailable={catchUpAvailable}
        onCatchUp={catchUp}
        reduced={reduced}
        replay
      />

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-serif text-2xl font-normal">Delete this run?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the run and its event log from history. Saved leads and drafts remain untouched.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault()
                void deleteRun()
              }}
            >
              {deleting ? <Loader2Icon className="size-3.5 animate-spin" /> : <Trash2Icon strokeWidth={1.25} className="size-3.5" />}
              Delete run
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
