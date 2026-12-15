/* eslint-disable react-hooks/set-state-in-effect */
"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { AlertTriangleIcon, CpuIcon, Loader2Icon, SaveIcon } from "lucide-react"
import { PageContainer } from "@/components/shell/PageContainer"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

type LimitsResponse = {
  limits: Record<string, number>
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
  services: Record<string, boolean>
}

const LIMIT_FIELDS = [
  { key: "manualRunsPerDay", label: "Manual runs per day", hint: "Starts from the Agent stage or ⌘K" },
  { key: "activeRuns", label: "Active runs allowed", hint: "One active run per user by default" },
  { key: "maxStepsPerRun", label: "Steps per run", hint: "Agent loop iterations" },
  { key: "maxSearchesPerRun", label: "Searches per run", hint: "Web search + OSM calls" },
  { key: "maxPagesPerRun", label: "Pages per run", hint: "Public pages fetched" },
  { key: "maxLlmCallsPerRun", label: "LLM calls per run", hint: "Planner, extractor, drafter, critic" },
  { key: "maxWallMinutesPerRun", label: "Wall minutes per run", hint: "Hard time budget" },
  { key: "draftGenerationsPerDay", label: "Draft generations per day", hint: "Bulk and single draft runs" },
  { key: "dailySearches", label: "Daily searches (user)", hint: "Across all search providers" },
] as const

export function LimitsClient() {
  const queryClient = useQueryClient()
  const { data, isLoading, isError, refetch } = useQuery<LimitsResponse>({
    queryKey: ["limits"],
    queryFn: async () => {
      const res = await fetch("/api/limits/status")
      if (!res.ok) throw new Error("Could not load limits")
      return res.json()
    },
  })
  const [limits, setLimits] = useState<Record<string, number>>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (data?.limits) setLimits(data.limits)
  }, [data?.limits])

  async function save() {
    setSaving(true)
    try {
      const numeric = Object.fromEntries(
        Object.entries(limits).map(([k, v]) => [k, Number(v)])
      )
      const res = await fetch("/api/settings/limits", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(numeric),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error ?? "Could not save limits.")
        return
      }
      toast.success("Limits saved.")
      await queryClient.invalidateQueries({ queryKey: ["limits"] })
    } catch {
      toast.error("Network error while saving limits.")
    } finally {
      setSaving(false)
    }
  }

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
    await queryClient.invalidateQueries({ queryKey: ["limits"] })
  }

  return (
    <PageContainer
      title="Limits"
      description="Protect free tiers. These limits are enforced in code and shown as meters; the kill switch pauses every agent."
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
          <p className="text-sm text-ink-2">Could not load limits.</p>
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
                    When paused, cron ticks do not start watches and advance calls do not process runs. Nothing is lost.
                  </p>
                </div>
              </div>
              <Switch checked={data.killSwitch} onCheckedChange={toggleKillSwitch} aria-label="Pause all agents" />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="font-serif text-xl font-light">Budgets today</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-ink-2">Manual runs today (EAT)</span>
                  <span className="mono text-ink-3">
                    {data.manualRunsToday} / {data.limits.manualRunsPerDay}
                  </span>
                </div>
                <Progress
                  value={data.limits.manualRunsPerDay ? Math.min(100, Math.round((data.manualRunsToday / data.limits.manualRunsPerDay) * 100)) : 0}
                  className="h-1.5 bg-wash [&>div]:bg-brand"
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-ink-2">Draft generations today</span>
                  <span className="mono text-ink-3">
                    {data.draftsToday} / {data.limits.draftGenerationsPerDay}
                  </span>
                </div>
                <Progress
                  value={data.limits.draftGenerationsPerDay ? Math.min(100, Math.round((data.draftsToday / data.limits.draftGenerationsPerDay) * 100)) : 0}
                  className="h-1.5 bg-wash [&>div]:bg-brand"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <div className="flex justify-between text-xs">
                  <span className="text-ink-2">Daily searches across providers</span>
                  <span className="mono text-ink-3">
                    {data.governor.dailyCount} / {data.governor.dailyLimit}
                  </span>
                </div>
                <Progress
                  value={data.governor.dailyLimit ? Math.min(100, Math.round((data.governor.dailyCount / data.governor.dailyLimit) * 100)) : 0}
                  className="h-1.5 bg-wash [&>div]:bg-brand"
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="font-serif text-xl font-light">Search quota governor</CardTitle>
              <p className="text-xs text-ink-3">
                Each provider&apos;s monthly allowance keeps a {Math.round(data.governor.reserveFraction * 100)}% reserve. When a provider is exhausted, Fynd skips it with SKIPPED_QUOTA and tries the next.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              {data.governor.providers.map((p) => {
                const pct = p.usableCap ? Math.min(100, Math.round((p.monthly / p.usableCap) * 100)) : 0
                return (
                  <div key={p.provider} className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="capitalize text-ink-2">{p.provider}</span>
                        {p.exhausted && (
                          <Badge variant="outline" className="border-warn/40 text-[10px] text-warn">reserve reached</Badge>
                        )}
                      </div>
                      <span className="mono text-ink-3">
                        {p.monthly} / {p.usableCap} usable · allowance {p.allowance} · {p.remaining} left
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
              <CardTitle className="font-serif text-xl font-light">Per-user and per-run limits</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {LIMIT_FIELDS.map((f) => (
                  <div key={f.key} className="space-y-1.5">
                    <Label htmlFor={`limit-${f.key}`} className="font-label">{f.label}</Label>
                    <Input
                      id={`limit-${f.key}`}
                      type="number"
                      min={1}
                      value={limits[f.key] ?? ""}
                      onChange={(e) => setLimits((prev) => ({ ...prev, [f.key]: Number(e.target.value) }))}
                    />
                    <p className="text-[11px] text-ink-3">{f.hint}</p>
                  </div>
                ))}
              </div>
              <Button onClick={save} disabled={saving} size="sm">
                {saving ? <Loader2Icon className="size-3.5 animate-spin" /> : <SaveIcon strokeWidth={1.25} className="size-3.5" />}
                Save limits
              </Button>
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
        </div>
      )}
    </PageContainer>
  )
}
