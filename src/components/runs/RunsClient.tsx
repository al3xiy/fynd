"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  CopyIcon,
  DownloadIcon,
  EyeIcon,
  Loader2Icon,
  MailIcon,
  MoreHorizontalIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react"
import { PageContainer } from "@/components/shell/PageContainer"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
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
import { RunReplayDialog } from "@/components/runs/RunReplayDialog"
import { formatDateTime, formatDuration, nowMs } from "@/lib/time"
import { formatRunDetails } from "@/lib/format-details"
import type { RunCursor, RunParams, RunStats } from "@/db/schema"

export type RunListItem = {
  id: string
  mode: "BUSINESSES" | "BUYERS" | "BOTH"
  status: string
  trigger: string
  params: RunParams
  stats: RunStats
  cursor: RunCursor
  error: string | null
  createdAt: string
  startedAt: string | null
  finishedAt: string | null
}

const STATUS_CLASS: Record<string, string> = {
  DONE: "border-ok/30 text-ok",
  RUNNING: "border-brand/30 text-damson",
  QUEUED: "border-brand/30 text-damson",
  FAILED: "border-error/30 text-error",
  CANCELLED: "border-hairline text-ink-3",
}

function runDuration(run: RunListItem) {
  if (!run.startedAt) return ""
  const end = run.finishedAt ? new Date(run.finishedAt).getTime() : nowMs()
  return `took ${formatDuration(Math.max(0, Math.floor((end - new Date(run.startedAt).getTime()) / 1000)))}`
}

export function RunsClient({
  runs,
  initialRunId = null,
  initialSpeed = "1x",
}: {
  runs: RunListItem[]
  initialRunId?: string | null
  initialSpeed?: "1x" | "2x" | "off"
}) {
  const router = useRouter()
  const [deleteTarget, setDeleteTarget] = useState<RunListItem | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [emailingRunId, setEmailingRunId] = useState<string | null>(null)
  const [selectedRunId, setSelectedRunId] = useState<string | null>(initialRunId)

  function closeReplay() {
    setSelectedRunId(null)
    if (typeof window !== "undefined" && new URLSearchParams(window.location.search).has("run")) {
      router.replace("/runs", { scroll: false })
    }
    router.refresh()
  }

  async function copyRun(run: RunListItem) {
    try {
      await navigator.clipboard.writeText(formatRunDetails(run))
      toast.success("Run details copied.")
    } catch {
      toast.error("Clipboard is unavailable in this browser.")
    }
  }

  async function emailReport(run: RunListItem) {
    setEmailingRunId(run.id)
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
      setEmailingRunId(null)
    }
  }

  async function deleteRun(run: RunListItem) {
    setDeleting(true)
    try {
      const res = await fetch(`/api/runs/${run.id}`, { method: "DELETE" })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json.error ?? "Could not delete the run.")
        return
      }
      toast.success("Run deleted. Saved leads are untouched.")
      setDeleteTarget(null)
      router.refresh()
    } catch {
      toast.error("Network error while deleting the run.")
    } finally {
      setDeleting(false)
    }
  }

  return (
    <PageContainer
      title="Runs"
      description="Every hunt is a resumable job with a full event log. Open any run to replay the stage, copy its details, download its JSON log or delete it."
      actions={
        <Button asChild size="sm">
          <Link href="/">
            <PlusIcon strokeWidth={1.25} className="size-3.5" /> New hunt
          </Link>
        </Button>
      }
    >
      {runs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-hairline px-6 py-16 text-center">
          <p className="font-serif text-2xl font-light text-ink-2">No runs yet.</p>
          <p className="mt-2 text-sm text-ink-3">Start your first hunt from the Agent stage.</p>
          <Button asChild variant="outline" size="sm" className="mt-5 border-hairline">
            <Link href="/">Open Agent stage</Link>
          </Button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {runs.map((run) => {
            const active = run.status === "RUNNING" || run.status === "QUEUED"
            return (
              <Card key={run.id} className="transition-colors hover:border-ink-3/30">
                <CardContent className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedRunId(run.id)}
                        className="font-medium text-ink hover:underline"
                      >
                        {run.mode === "BOTH"
                          ? "Businesses + buyers"
                          : run.mode === "BUYERS"
                            ? "Buyer hunt"
                            : "Business hunt"}
                      </button>
                      <Badge
                        variant="outline"
                        className={`text-[10px] uppercase tracking-wider ${STATUS_CLASS[run.status] ?? ""}`}
                      >
                        {run.status.toLowerCase()}
                      </Badge>
                      <span className="font-label !text-[10px]">{run.trigger.toLowerCase()}</span>
                    </div>
                    <p className="mt-1 text-xs text-ink-3">
                      {run.params.locations?.join(", ") || "Kenya"} · {formatDateTime(run.createdAt)}
                      {run.startedAt ? ` · ${runDuration(run)}` : ""}
                      {run.cursor?.finishedReason ? ` · ${run.cursor.finishedReason.slice(0, 110)}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="mono hidden items-center gap-3 text-[11px] text-ink-3 sm:flex">
                      <span>{run.stats.leads} leads</span>
                      <span>{run.stats.contacts} contacts</span>
                      <span>{run.stats.searches} searches</span>
                      <span>{run.stats.pages} pages</span>
                      {run.stats.errors > 0 && <span className="text-error">{run.stats.errors} errors</span>}
                    </div>
                    <Button
                      variant="outline"
                      size="xs"
                      className="border-hairline"
                      onClick={() => setSelectedRunId(run.id)}
                    >
                      <EyeIcon strokeWidth={1.25} className="size-3.5" /> View
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Actions for run ${run.id}`}>
                          <MoreHorizontalIcon strokeWidth={1.5} />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-48">
                        <DropdownMenuLabel className="font-normal text-ink-3">Run actions</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onSelect={() => setSelectedRunId(run.id)}>
                          <EyeIcon strokeWidth={1.25} /> Open run replay
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => void copyRun(run)}>
                          <CopyIcon strokeWidth={1.25} /> Copy details
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={active || emailingRunId === run.id}
                          onSelect={() => void emailReport(run)}
                        >
                          {emailingRunId === run.id ? (
                            <Loader2Icon strokeWidth={1.25} className="animate-spin" />
                          ) : (
                            <MailIcon strokeWidth={1.25} />
                          )}
                          {active ? "Email report (finish run first)" : "Email report"}
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                          <a href={`/api/runs/${run.id}/log`}>
                            <DownloadIcon strokeWidth={1.25} /> Download log (JSON)
                          </a>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          variant="destructive"
                          disabled={active}
                          onSelect={() => {
                            if (!active) setDeleteTarget(run)
                          }}
                        >
                          <Trash2Icon strokeWidth={1.25} />
                          {active ? "Delete (cancel first)" : "Delete run"}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-serif text-2xl font-normal">Delete this run?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the run and its event log from history. Leads and drafts saved by the run stay in your leads.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault()
                if (deleteTarget) void deleteRun(deleteTarget)
              }}
            >
              {deleting ? <Loader2Icon className="size-3.5 animate-spin" /> : <Trash2Icon strokeWidth={1.25} className="size-3.5" />}
              Delete run
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <RunReplayDialog
        runId={selectedRunId}
        initialSpeed={initialSpeed}
        onClose={closeReplay}
        onDeleted={closeReplay}
      />
    </PageContainer>
  )
}
