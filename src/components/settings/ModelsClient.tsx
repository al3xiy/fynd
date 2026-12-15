/* eslint-disable react-hooks/set-state-in-effect */
"use client"

import { useEffect, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import {
  AlertTriangleIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  CheckCircle2Icon,
  CpuIcon,
  GripVerticalIcon,
  Loader2Icon,
  PlusIcon,
  RefreshCwIcon,
  Trash2Icon,
  XCircleIcon,
} from "lucide-react"
import { PageContainer } from "@/components/shell/PageContainer"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

type ModelRow = {
  id: string
  provider: string
  modelId: string
  label: string
  enabled: boolean
  supportsTools: boolean
  supportsJson: boolean
  context: number
  freeLimits: { rpm?: number; rpd?: number; tpm?: number; tpd?: number }
  notes: string
  lastTestedAt: string | null
  lastStatus: string
}

type UsageRow = {
  provider: string
  model: string
  day: string
  requests: number
  tokensIn: number
  tokensOut: number
  rateLimited: number
  failures: number
}

type ModelsResponse = {
  models: ModelRow[]
  roles: Record<string, string[]>
  providers: Array<{ key: string; label: string; configured: boolean; enabled: boolean; apiKeyEnv: string }>
  usage: UsageRow[]
}

type RefreshProviderResult = {
  provider: string
  ok: boolean
  error?: string
  models: Array<{ id: string; context: number | null; free: boolean }>
  missing: Array<{ modelId: string; label: string }>
  suggestions: Record<string, string[]>
}

const ROLES = [
  { key: "planner", label: "Planner", description: "The agent loop: chooses queries, tools and stopping." },
  { key: "extractor", label: "Extractor", description: "Contact cleanup and intent classification JSON." },
  { key: "drafter", label: "Drafter", description: "Email and WhatsApp copy, validated in code." },
  { key: "critic", label: "Critic", description: "Checks evidence, duplicates and fit reasons before finishing." },
  { key: "fallback", label: "Fallback", description: "Appended to every role chain when the head model fails." },
] as const

function entryKey(provider: string, modelId: string) {
  return `${provider}:${modelId}`
}

function RoleEditor({
  label,
  description,
  chain,
  models,
  onSave,
}: {
  label: string
  description: string
  chain: string[]
  models: ModelRow[]
  onSave: (next: string[]) => Promise<void>
}) {
  const [addValue, setAddValue] = useState("")
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const modelMap = new Map(models.map((m) => [entryKey(m.provider, m.modelId), m]))
  const available = models.filter((m) => !chain.includes(entryKey(m.provider, m.modelId)))

  async function save(next: string[]) {
    setSaving(true)
    await onSave(next)
    setSaving(false)
  }

  function move(index: number, direction: -1 | 1) {
    const next = [...chain]
    const target = index + direction
    if (target < 0 || target >= next.length) return
    const [item] = next.splice(index, 1)
    next.splice(target, 0, item)
    void save(next)
  }

  function handleDrop(index: number) {
    if (dragIndex === null || dragIndex === index) return
    const next = [...chain]
    const [item] = next.splice(dragIndex, 1)
    next.splice(index, 0, item)
    setDragIndex(null)
    void save(next)
  }

  return (
    <div className="rounded-xl border border-hairline bg-vellum p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-normal text-ink">{label}</span>
            {saving && <Loader2Icon className="size-3.5 animate-spin text-ink-3" />}
          </div>
          <p className="text-xs text-ink-3">{description}</p>
        </div>
        <div className="flex items-center gap-1.5">
          <Select value={addValue} onValueChange={setAddValue}>
            <SelectTrigger size="sm" className="w-52">
              <SelectValue placeholder="Add model…" />
            </SelectTrigger>
            <SelectContent>
              {available.length === 0 ? (
                <div className="px-2 py-1.5 text-xs text-ink-3">All models are in this chain</div>
              ) : (
                available.map((m) => (
                  <SelectItem key={m.id} value={entryKey(m.provider, m.modelId)}>
                    {m.label}
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="sm"
            className="border-hairline"
            disabled={!addValue}
            onClick={() => {
              const next = [...chain, addValue]
              setAddValue("")
              void save(next)
            }}
          >
            <PlusIcon strokeWidth={1.25} className="size-3.5" /> Add
          </Button>
        </div>
      </div>

      {chain.length === 0 ? (
        <p className="rounded-lg border border-dashed border-hairline px-3 py-4 text-xs text-ink-3">
          No models in this chain yet. Add one above.
        </p>
      ) : (
        <ul className="space-y-1.5">
          {chain.map((key, index) => {
            const row = modelMap.get(key)
            const missing = !row
            const disabled = row && !row.enabled
            const stale = row && row.lastStatus === "missing"
            return (
              <li
                key={key}
                draggable
                onDragStart={() => setDragIndex(index)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDrop(index)}
                onDragEnd={() => setDragIndex(null)}
                className={cn(
                  "flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-2",
                  missing || stale ? "border-warn/40 bg-warn/5" : "border-hairline bg-wash/40",
                  dragIndex === index && "opacity-50"
                )}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <GripVerticalIcon strokeWidth={1.25} className="size-3.5 shrink-0 cursor-grab text-ink-3" />
                  <span className="mono w-5 text-center text-[11px] text-ink-3">{index + 1}</span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm text-ink">{row?.label ?? key}</span>
                      {missing && (
                        <Badge variant="outline" className="border-warn/40 text-[10px] text-warn">
                          not in registry
                        </Badge>
                      )}
                      {stale && (
                        <Badge variant="outline" className="border-warn/40 text-[10px] text-warn">
                          missing at provider — refresh
                        </Badge>
                      )}
                      {disabled && (
                        <Badge variant="outline" className="border-hairline text-[10px] text-ink-3">
                          disabled
                        </Badge>
                      )}
                    </div>
                    <div className="mono truncate text-[10px] text-ink-3">
                      {key} {row ? `· tools ${row.supportsTools ? "yes" : "no"} · json ${row.supportsJson ? "yes" : "no"}` : ""}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-0.5">
                  <Button variant="ghost" size="icon-xs" onClick={() => move(index, -1)} disabled={index === 0} aria-label="Move up">
                    <ArrowUpIcon strokeWidth={1.25} />
                  </Button>
                  <Button variant="ghost" size="icon-xs" onClick={() => move(index, 1)} disabled={index === chain.length - 1} aria-label="Move down">
                    <ArrowDownIcon strokeWidth={1.25} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => void save(chain.filter((_, i) => i !== index))}
                    aria-label="Remove from chain"
                  >
                    <Trash2Icon strokeWidth={1.25} />
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export function ModelsClient() {
  const queryClient = useQueryClient()
  const { data, isLoading, isError, refetch } = useQuery<ModelsResponse>({
    queryKey: ["models"],
    queryFn: async () => {
      const res = await fetch("/api/models")
      if (!res.ok) throw new Error("Could not load models")
      return res.json()
    },
  })
  const [roles, setRoles] = useState<Record<string, string[]>>({})
  const [refreshing, setRefreshing] = useState(false)
  const [refreshReport, setRefreshReport] = useState<RefreshProviderResult[] | null>(null)
  const [testingId, setTestingId] = useState<string | null>(null)

  useEffect(() => {
    if (data?.roles) setRoles(data.roles)
  }, [data?.roles])

  async function saveRole(roleKey: string, next: string[]) {
    const nextRoles = { ...roles, [roleKey]: next }
    setRoles(nextRoles)
    try {
      const res = await fetch("/api/settings/models", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modelRoles: nextRoles }),
      })
      if (!res.ok) {
        toast.error("Could not save the model chain.")
        return
      }
      toast.success("Model chain saved. The next call uses this order.")
      await queryClient.invalidateQueries({ queryKey: ["models"] })
    } catch {
      toast.error("Network error while saving the model chain.")
    }
  }

  async function toggleModel(row: ModelRow, enabled: boolean) {
    const res = await fetch("/api/models/registry", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: row.id, enabled }),
    })
    if (!res.ok) {
      toast.error("Could not update the model.")
      return
    }
    toast.success(enabled ? `${row.label} enabled.` : `${row.label} disabled.`)
    await queryClient.invalidateQueries({ queryKey: ["models"] })
  }

  async function refreshFromProvider() {
    setRefreshing(true)
    try {
      const res = await fetch("/api/models/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error ?? "Refresh failed.")
        return
      }
      const results = (json.results ?? []) as RefreshProviderResult[]
      setRefreshReport(results)
      const missingCount = results.reduce((sum, r) => sum + (r.missing?.length ?? 0), 0)
      const okCount = results.filter((r) => r.ok).length
      toast.success(
        `Refreshed ${okCount} provider${okCount === 1 ? "" : "s"}.${missingCount ? ` ${missingCount} model${missingCount === 1 ? "" : "s"} missing.` : ""}`
      )
      await queryClient.invalidateQueries({ queryKey: ["models"] })
    } catch {
      toast.error("Network error while refreshing models.")
    } finally {
      setRefreshing(false)
    }
  }

  async function test(row: ModelRow) {
    setTestingId(row.id)
    try {
      const res = await fetch("/api/models/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: row.provider, modelId: row.modelId }),
      })
      const json = await res.json()
      if (json.ok) {
        toast.success(
          `${row.label}: JSON ${json.supportsJson ? "yes" : "no"} · tools ${json.supportsTools ? "yes" : "no"} · ${json.latencyMs}ms`
        )
      } else {
        toast.error(`${row.label}: ${json.error ?? "test failed"}`)
      }
      await queryClient.invalidateQueries({ queryKey: ["models"] })
    } catch {
      toast.error("Network error while testing the model.")
    } finally {
      setTestingId(null)
    }
  }

  const models = data?.models ?? []
  const usage = data?.usage ?? []
  const usageMap = new Map(usage.map((u) => [entryKey(u.provider, u.model), u]))

  return (
    <PageContainer
      title="Models"
      description="Free models churn often. Keep an ordered chain per role, refresh the live provider list, test capabilities and watch today's usage against free limits."
      actions={
        <Button variant="outline" size="sm" className="border-hairline" onClick={refreshFromProvider} disabled={refreshing}>
          {refreshing ? <Loader2Icon className="size-3.5 animate-spin" /> : <RefreshCwIcon strokeWidth={1.25} className="size-3.5" />}
          Refresh from provider
        </Button>
      }
    >
      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : isError || !data ? (
        <div className="rounded-xl border border-hairline px-6 py-12 text-center">
          <p className="text-sm text-ink-2">Could not load the model registry.</p>
          <Button variant="outline" size="sm" className="mt-3 border-hairline" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : (
        <div className="space-y-8">
          <section className="grid gap-3 sm:grid-cols-3">
            {data.providers.map((p) => (
              <Card key={p.key}>
                <CardContent className="flex items-center justify-between gap-2 px-4 py-3.5">
                  <div>
                    <div className="text-sm text-ink">{p.label}</div>
                    <div className="mono text-[10px] text-ink-3">{p.apiKeyEnv}</div>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-[10px]",
                      p.configured && p.enabled
                        ? "border-ok/30 text-ok"
                        : p.configured
                          ? "border-hairline text-ink-3"
                          : "border-hairline text-ink-3"
                    )}
                  >
                    {p.configured ? (p.enabled ? "configured" : "disabled") : "missing key"}
                  </Badge>
                </CardContent>
              </Card>
            ))}
          </section>

          {refreshReport && (
            <section className="rounded-xl border border-hairline bg-wash/50 p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-label">Last provider refresh</span>
                <Button variant="ghost" size="xs" onClick={() => setRefreshReport(null)}>
                  Dismiss
                </Button>
              </div>
              <div className="space-y-2 text-xs">
                {refreshReport.map((r) => (
                  <div key={r.provider} className="flex flex-wrap items-start gap-2">
                    <Badge variant="outline" className={cn("text-[10px]", r.ok ? "border-ok/30 text-ok" : "border-error/30 text-error")}>
                      {r.provider}
                    </Badge>
                    {r.ok ? (
                      <span className="text-ink-2">
                        {r.models.length} live chat models found.
                        {r.missing.length > 0 && (
                          <span className="text-warn">
                            {" "}
                            Missing:{" "}
                            {r.missing
                              .map(
                                (m) =>
                                  `${m.modelId}${r.suggestions[m.modelId]?.length ? ` → try ${r.suggestions[m.modelId].join(", ")}` : ""}`
                              )
                              .join("; ")}
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-error">{r.error ?? "Refresh failed"}</span>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-3">
            <div>
              <span className="font-label">Role chains</span>
              <p className="mt-1 text-xs text-ink-3">
                Drag to reorder or use the arrows. Each role tries its chain in order, then the fallback chain. Missing or disabled models are skipped with a MODEL_FALLBACK event.
              </p>
            </div>
            <div className="space-y-3">
              {ROLES.map((r) => (
                <RoleEditor
                  key={r.key}
                  label={r.label}
                  description={r.description}
                  chain={roles[r.key] ?? []}
                  models={models}
                  onSave={(next) => saveRole(r.key, next)}
                />
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <div>
              <span className="font-label">Registry · test &amp; enable</span>
              <p className="mt-1 text-xs text-ink-3">
                Test sends a tiny JSON and tool-call prompt and stores the result. Missing models are flagged after refresh.
              </p>
            </div>
            <div className="divide-y divide-hairline overflow-hidden rounded-xl border border-hairline bg-vellum">
              {models.map((m) => (
                <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="flex items-center gap-1.5 text-sm text-ink">
                        <CpuIcon strokeWidth={1.25} className="size-3.5 text-ink-3" />
                        {m.label}
                      </span>
                      {m.lastStatus === "missing" && (
                        <Badge variant="outline" className="border-warn/40 text-[10px] text-warn">missing</Badge>
                      )}
                      {m.lastStatus === "error" && (
                        <Badge variant="outline" className="border-error/30 text-[10px] text-error">test failed</Badge>
                      )}
                      {m.lastStatus === "ok" && (
                        <Badge variant="outline" className="border-ok/30 text-[10px] text-ok">ok</Badge>
                      )}
                    </div>
                    <div className="mono mt-0.5 text-[10px] text-ink-3">
                      {m.provider}:{m.modelId} · ctx {Math.round(m.context / 1000)}k · tools {m.supportsTools ? "✓" : "✗"} · json {m.supportsJson ? "✓" : "✗"}
                      {m.freeLimits.rpd ? ` · ${m.freeLimits.rpm ?? "?"} rpm / ${m.freeLimits.rpd} rpd` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="xs" className="border-hairline" onClick={() => test(m)} disabled={testingId === m.id}>
                      {testingId === m.id ? <Loader2Icon className="size-3 animate-spin" /> : <CheckCircle2Icon strokeWidth={1.25} className="size-3" />}
                      Test model
                    </Button>
                    <Switch checked={m.enabled} onCheckedChange={(v) => toggleModel(m, v)} aria-label={`Enable ${m.label}`} />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <div>
              <span className="font-label">Today&apos;s usage against free limits</span>
              <p className="mt-1 text-xs text-ink-3">
                Counters are recorded per user, provider and model for today (Africa/Nairobi). Optional LLM work stops at 85% of a daily cap.
              </p>
            </div>
            <div className="overflow-x-auto rounded-xl border border-hairline bg-vellum">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="border-b border-hairline text-[11px] uppercase tracking-[0.12em] text-ink-3">
                  <tr>
                    <th className="px-4 py-2.5 font-normal">Model</th>
                    <th className="px-3 py-2.5 font-normal">Requests</th>
                    <th className="px-3 py-2.5 font-normal">Tokens in / out</th>
                    <th className="px-3 py-2.5 font-normal">Rate limits</th>
                    <th className="px-3 py-2.5 font-normal">Failures</th>
                    <th className="px-4 py-2.5 font-normal">Daily limits</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {models.map((m) => {
                    const u = usageMap.get(entryKey(m.provider, m.modelId))
                    const requests = u?.requests ?? 0
                    const tokensIn = u?.tokensIn ?? 0
                    const tokensOut = u?.tokensOut ?? 0
                    const totalTokens = tokensIn + tokensOut
                    const rpd = m.freeLimits.rpd ?? 0
                    const tpd = m.freeLimits.tpd ?? 0
                    const reqPct = rpd ? Math.min(100, Math.round((requests / rpd) * 100)) : 0
                    const tokPct = tpd ? Math.min(100, Math.round((totalTokens / tpd) * 100)) : 0
                    return (
                      <tr key={m.id} className="align-top">
                        <td className="px-4 py-3">
                          <div className="text-ink">{m.label}</div>
                          <div className="mono text-[10px] text-ink-3">{m.modelId}</div>
                        </td>
                        <td className="mono px-3 py-3 text-xs text-ink-2">{requests}</td>
                        <td className="mono px-3 py-3 text-xs text-ink-2">
                          {tokensIn.toLocaleString()} / {tokensOut.toLocaleString()}
                        </td>
                        <td className="mono px-3 py-3 text-xs text-ink-2">{u?.rateLimited ?? 0}</td>
                        <td className="mono px-3 py-3 text-xs text-ink-2">{u?.failures ?? 0}</td>
                        <td className="w-52 px-4 py-3">
                          {rpd > 0 ? (
                            <div className="space-y-1.5">
                              <div className="flex justify-between text-[10px] text-ink-3">
                                <span>requests</span>
                                <span className="mono">{requests} / {rpd}</span>
                              </div>
                              <Progress value={reqPct} className="h-1.5 bg-wash [&>div]:bg-brand" />
                            </div>
                          ) : (
                            <span className="text-[10px] text-ink-3">no daily cap set</span>
                          )}
                          {tpd > 0 && (
                            <div className="mt-2 space-y-1.5">
                              <div className="flex justify-between text-[10px] text-ink-3">
                                <span>tokens</span>
                                <span className="mono">{totalTokens.toLocaleString()} / {tpd.toLocaleString()}</span>
                              </div>
                              <Progress value={tokPct} className="h-1.5 bg-wash [&>div]:bg-brand" />
                            </div>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <p className="flex items-start gap-2 text-xs text-ink-3">
            {data.providers.some((p) => p.configured) ? (
              <CheckCircle2Icon strokeWidth={1.25} className="mt-0.5 size-3.5 text-ok" />
            ) : (
              <XCircleIcon strokeWidth={1.25} className="mt-0.5 size-3.5 text-warn" />
            )}
            Keys are read from server environment variables only. Refresh queries the provider&apos;s live /models endpoint and flags any chain entry that disappeared.
          </p>
          {models.some((m) => m.lastStatus === "missing") && (
            <p className="flex items-start gap-2 rounded-xl border border-warn/30 bg-warn/5 px-3.5 py-2.5 text-xs text-warn">
              <AlertTriangleIcon strokeWidth={1.25} className="mt-0.5 size-3.5 shrink-0" />
              Some models are marked missing. Fynd automatically falls back to the next model in the chain and emits MODEL_FALLBACK.
            </p>
          )}
        </div>
      )}
    </PageContainer>
  )
}
