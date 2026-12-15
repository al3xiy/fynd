import Link from "next/link"
import { ArrowRightIcon, PlusIcon } from "lucide-react"
import { requireUser } from "@/lib/auth"
import { listRunsForUser } from "@/lib/engine/run"
import { formatDateTime, formatDuration, nowMs } from "@/lib/time"
import { PageContainer } from "@/components/shell/PageContainer"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"

export const metadata = { title: "Runs" }

const STATUS_CLASS: Record<string, string> = {
  DONE: "border-ok/30 text-ok",
  RUNNING: "border-brand/30 text-damson",
  QUEUED: "border-brand/30 text-damson",
  FAILED: "border-error/30 text-error",
  CANCELLED: "border-hairline text-ink-3",
}

export default async function RunsPage() {
  const user = await requireUser()
  const runs = await listRunsForUser(user.id)
  return (
    <PageContainer
      title="Runs"
      description="Every hunt is a resumable job with a full event log. Open any run to replay the stage or download its JSON log."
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
          {runs.map((run) => (
            <Link key={run.id} href={`/runs/${run.id}`} className="block group">
              <Card className="transition-colors group-hover:border-ink-3/30">
                <CardContent className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-ink">
                        {run.mode === "BOTH" ? "Businesses + buyers" : run.mode === "BUYERS" ? "Buyer hunt" : "Business hunt"}
                      </span>
                      <Badge variant="outline" className={`text-[10px] uppercase tracking-wider ${STATUS_CLASS[run.status] ?? ""}`}>
                        {run.status.toLowerCase()}
                      </Badge>
                      <span className="font-label !text-[10px]">{run.trigger.toLowerCase()}</span>
                    </div>
                    <p className="mt-1 text-xs text-ink-3">
                      {run.params.locations?.join(", ") || "Kenya"} · {formatDateTime(run.createdAt)}
                      {run.startedAt
                        ? ` · took ${formatDuration(
                            Math.max(
                              0,
                              Math.floor(
                                ((run.finishedAt ? new Date(run.finishedAt).getTime() : nowMs()) -
                                  new Date(run.startedAt).getTime()) /
                                  1000
                              )
                            )
                          )}`
                        : ""}
                      {run.cursor?.finishedReason ? ` · ${run.cursor.finishedReason.slice(0, 110)}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="mono hidden items-center gap-3 text-[11px] text-ink-3 sm:flex">
                      <span>{run.stats.leads} leads</span>
                      <span>{run.stats.contacts} contacts</span>
                      <span>{run.stats.searches} searches</span>
                      <span>{run.stats.pages} pages</span>
                      {run.stats.errors > 0 && <span className="text-error">{run.stats.errors} errors</span>}
                    </div>
                    <ArrowRightIcon
                      strokeWidth={1.25}
                      className="size-4 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
                    />
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </PageContainer>
  )
}
