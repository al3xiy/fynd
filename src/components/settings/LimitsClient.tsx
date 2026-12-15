"use client"

import Link from "next/link"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { AlertTriangleIcon, ArrowRightIcon, CpuIcon } from "lucide-react"
import { PageContainer } from "@/components/shell/PageContainer"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { formatDateTime, formatDuration } from "@/lib/time"
import { cn } from "@/lib/utils"
import type { RunStats } from "@/db/schema"

type MetricsResponse = {
  killSwitch: boolean
  manualRunsToday: number
  draftsToday: number
  governor: {
    dailyCount: number
    dailyLimit: number
    reserveFraction: number
    providers: Array<{
      provider: string
      monthly: number
      allowance: number
      usableCap: number
      remaining: number
      daily: number
      dailyLimit: number
      dailyCount: number
      exhausted: boolean
    }>
  }
  recentRuns: Array<{
    id: string
    mode: "BUSINESSES" | "BUYERS" | "BOTH"
    trigger: string
    status: string
    params: { locations?: string[] }
    stats: RunStats
    createdAt: string
    startedAt: string | null
    finishedAt: string | null
  }>
  services: Record<string, boolean>
}

function runDuration(run: MetricsResponse["recentRuns"][number]) {
  if (!run.startedAt) return "not started"
  const end = run.finishedAt ? new Date(run.finishedAt).getTime() : Date.now()
  const start = new Date(run.startedAt).getTime()
  const sec = Math.max(0, Math.floor((end - start) / 1000))
  return formatDuration(sec)
}

export function LimitsClient() {
  const queryClient = useQueryClient()
  const { data, isLoading, isError, refetch } = useQuery<MetricsResponse>({
    queryKey: ["metrics"],
    queryFn: async () => {
      const res = await fetch("/api/limits/status")
      if (!res.ok) throw new Error("Could not load metrics")
      return res.json()
    },
    refetchInterval: 3000,
  })

  async function toggleKillSwitch(paused: boolean) {
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ killSwitch: paused }),
    })
    if (!res.ok) {
      toast.error("Could not update the kill switch.")
      return
    }
    toast.success(paused ? "All agents paused." : "Agents resumed.")
    await queryClient.invalidateQueries({ queryKey: ["metrics"] })
  }

  return (
    <PageContainer
      title="Metrics"
      description="Live counters for runs, models and search providers. A hunt stops discovery after 20 qualified leads (or safely wraps up after 15 minutes / 200 steps) and always finishes save, drafts, critic and finish."
      actions={
        <Button variant="outline" size="sm" className="border-hairline" asChild>
          <Link href="/settings/models">
            <CpuIcon strokeWidth={1.25} className="size-3.5" /> Models & usage
          </Link>
        </Button>
      }
    >
      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : isError || !data ? (
        <div className="rounded-xl border border-hairline px-6 py-12 text-center">
          <p className="text-sm text-ink-2">Could not load metrics.</p>
          <Button variant="outline" size="sm" className="mt-3 border-hairline" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : (
        <div className="space-y-6">
          <Card className={cn(data.killSwitch && "border-warn/40 bg-warn/5")}>
            <CardContent className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
              <div className="flex items-start gap-3">
                <AlertTriangleIcon strokeWidth={1.25} className={cn("mt-0.5 size-4", data.killSwitch ? "text-warn" : "text-ink-3")} />
                <div>
                  <div className="text-sm text-ink">Pause all agents</div>
                  <p className="text-xs text-ink-3">
                    Temporarily stop the cron tick and advance calls. Nothing is lost; resume whenever you are ready.
                  </p>
                </div>
              </div>
              <Switch checked={data.killSwitch} onCheckedChange={toggleKillSwitch} aria-label="Pause all agents" />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="font-serif text-xl font-light">Today at a glance</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-hairline bg-card px-4 py-3">
                <div className="font-label !text-[10px]">Manual runs today</div>
                <div className="mono mt-1 text-2xl text-ink">{data.manualRunsToday}</div>
                <div className="text-[11px] text-ink-3">No daily cap applied</div>
              </div>
              <div className="rounded-xl border border-hairline bg-card px-4 py-3">
                <div className="font-label !text-[10px]">Draft generations today</div>
                <div className="mono mt-1 text-2xl text-ink">{data.draftsToday}</div>
                <div className="text-[11px] text-ink-3">No daily cap applied</div>
              </div>
              <div className="rounded-xl border border-hairline bg-card px-4 py-3">
                <div className="font-label !text-[10px]">Search calls today</div>
                <div className="mono mt-1 text-2xl text-ink">{data.governor.dailyCount}</div>
                <div className="text-[11px] text-ink-3">No daily cap applied</div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="font-serif text-xl font-light">Recent run metrics</CardTitle>
              <p className="text-xs text-ink-3">
                Stopping rules: 20 qualified leads with sourced contacts, or a soft safety wrap-up at 15 minutes / 200 steps. Every run still finishes drafts, critic and finish. Counters are for visibility only.
              </p>
            </CardHeader>
            <CardContent className="space-y-3">
              {data.recentRuns.length === 0 ? (
                <p className="rounded-xl border border-dashed border-hairline px-4 py-6 text-sm text-ink-3">
                  No runs yet. Start a hunt from the Agent stage.
                </p>
              ) : (
                data.recentRuns.map((run) => (
                  <div key={run.id} className="rounded-xl border border-hairline bg-card p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-ink">
                          {run.mode === "BOTH" ? "Businesses + buyers" : run.mode === "BUYERS" ? "Buyer hunt" : "Business hunt"}
                        </span>
                        <Badge variant="outline" className="border-hairline text-[10px] uppercase tracking-wider">
                          {run.status.toLowerCase()}
                        </Badge>
                        <span className="text-xs text-ink-3">
                          {run.params.locations?.join(", ") || "Kenya"} · {formatDateTime(run.createdAt)}
                        </span>
                      </div>
                      <Button variant="ghost" size="xs" asChild>
                        <Link href={`/runs?run=${run.id}`}>
                          Replay <ArrowRightIcon strokeWidth={1.25} className="size-3" />
                        </Link>
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
                      {[
                        ["Steps", run.stats.steps],
                        ["Searches", run.stats.searches],
                        ["Pages", run.stats.pages],
                        ["LLM calls", run.stats.llmCalls],
                        ["Tokens", run.stats.tokens],
                        ["Leads", run.stats.leads],
                        ["Contacts", run.stats.contacts],
                        ["Errors", run.stats.errors],
                      ].map(([label, value]) => (
                        <div key={String(label)} className="rounded-lg border border-hairline bg-vellum px-2.5 py-1.5">
                          <div className="font-label !text-[9px]">{label}</div>
                          <div className="mono text-sm text-ink">{Number(value).toLocaleString()}</div>
                        </div>
                      ))}
                    </div>
                    <div className="mono mt-2 text-[10px] text-ink-3">Duration {runDuration(run)}</div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="font-serif text-xl font-light">Search provider usage</CardTitle>
              <p className="text-xs text-ink-3">
                Usage is tracked per provider to help you watch free tiers. Calls are never skipped by a budget; if a provider fails or has no key, Fynd tries the next configured provider.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              {data.governor.providers.map((p) => {
                const pct = p.allowance ? Math.min(100, Math.round((p.monthly / p.allowance) * 100)) : 0
                return (
                  <div key={p.provider} className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="capitalize text-ink-2">{p.provider}</span>
                      <span className="mono text-ink-3">
                        {p.monthly} used this month · nominal allowance {p.allowance}
                      </span>
                    </div>
                    <Progress value={pct} className="h-1.5 bg-wash [&>div]:bg-brand" />
                  </div>
                )
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="font-serif text-xl font-light">Configured services</CardTitle>
              <p className="text-xs text-ink-3">Keys are read server-side only and never sent to the browser. Missing optional services degrade gracefully.</p>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {Object.entries(data.services).map(([key, enabled]) => (
                <Badge
                  key={key}
                  variant="outline"
                  className={cn("text-[11px]", enabled ? "border-ok/30 text-ok" : "border-hairline text-ink-3")}
                >
                  {key} · {enabled ? "configured" : "disabled"}
                </Badge>
              ))}
            </CardContent>
          </Card>
          {data.recentRuns.some((r) => r.stats.errors > 0) && (
            <p className="text-xs text-ink-3">
              Tip: open a run replay to inspect plain-language error messages and skipped sources.
            </p>
          )}
        </div>
      )}
    </PageContainer>
  )
}
