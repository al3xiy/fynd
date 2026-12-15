import Link from "next/link"
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm"
import { AlertTriangleIcon, ArrowRightIcon, BugIcon, CheckCircle2Icon, LightbulbIcon } from "lucide-react"
import { requireUser } from "@/lib/auth"
import { db } from "@/db"
import { contacts, leadDiscoveryLog, leads, runEvents, runs } from "@/db/schema"
import { PageContainer } from "@/components/shell/PageContainer"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatDateTime, nowMs } from "@/lib/time"
import { friendlyError } from "@/lib/errors"
import { RUN_POLICY } from "@/lib/engine/run-policy"
import { cn } from "@/lib/utils"

export const metadata = { title: "Errors" }

type IssueRow = {
  key: string
  title: string
  category: string
  severity: "error" | "warn"
  suggestion: string
  count: number
  errors: number
  warnings: number
  lastSeen: Date
  sample: string
  sampleRunId: string
  runIds: Set<string>
}

function normalizeMessage(message: string) {
  return message
    .replace(/https?:\/\/\S+/gi, "<url>")
    .replace(/\b\d{3,}\b/g, "<n>")
    .replace(/"([^"]{18})[^"]*"/g, '"…"')
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160)
}

function classifyIssue(row: {
  kind: string
  level: string
  phase: string
  message: string
  meta: Record<string, unknown>
}) {
  const meta = row.meta ?? {}
  const tool = typeof meta.tool === "string" ? meta.tool : ""
  const rawError =
    typeof meta.error === "string"
      ? meta.error
      : typeof meta.reason === "string"
        ? meta.reason
        : row.message
  const severity: "error" | "warn" = row.level === "ERROR" ? "error" : "warn"

  if (row.kind === "RATE_LIMITED") {
    if (/pacing tokens|waiting/i.test(row.message)) {
      return {
        key: "rate_limit_pacing",
        title: "Rate-limit pacing waits",
        category: "Rate limit",
        severity,
        suggestion:
          "The local RPM/TPM bucket delayed a model call. Fynd waits at most 4 seconds then falls back to the next model or safe template. Add a second provider/model if this repeats often.",
      }
    }
    if (/local TPM|local RPM/i.test(row.message)) {
      return {
        key: "rate_limit_local_bucket",
        title: "Local token bucket hit → model fallback",
        category: "Rate limit",
        severity,
        suggestion:
          "The model chain switched models because the per-minute bucket was full. Check Settings → Models and keep a fast fallback model enabled.",
      }
    }
    return {
      key: "rate_limit_provider",
      title: "Provider returned 429 / rate limited",
      category: "Rate limit",
      severity,
      suggestion:
        "Groq or another provider rate-limited a request. Fynd waits briefly or falls back; if frequent, spread calls over more free models or reduce batch size.",
    }
  }

  if (row.kind === "MODEL_FALLBACK") {
    return {
      key: "model_fallback",
      title: "Model fallback triggered",
      category: "Models",
      severity,
      suggestion:
        "A preferred model was unavailable, rate-limited or rejected JSON. Open Settings → Models → Refresh from provider, test each chain entry, and keep at least two healthy models per role.",
    }
  }

  if (row.kind === "TOOL_FAIL") {
    const err = `${rawError} ${row.message}`
    const toolLabel = tool || row.phase.toLowerCase()
    if (/Failed query|NeonDbError|database|invalid byte sequence/i.test(err)) {
      return {
        key: `db:${toolLabel}`,
        title: `${toolLabel} · database lookup failed`,
        category: "Database",
        severity,
        suggestion:
          "A transient database error occurred during a tool call. Tools now catch this, emit a friendly error, and keep the run moving. Check Neon status if it becomes persistent.",
      }
    }
    if (/timeout|timed out|ETIMEDOUT|aborted/i.test(err)) {
      return {
        key: `timeout:${toolLabel}`,
        title: `${toolLabel} · source timed out`,
        category: "Network",
        severity,
        suggestion:
          "The website did not respond within 6 seconds. Fynd skipped it and continued with other sources. No action is usually needed.",
      }
    }
    if (/HTTP 404/i.test(err)) {
      return {
        key: `http404:${toolLabel}`,
        title: `${toolLabel} · 404 page not found`,
        category: "Network",
        severity,
        suggestion: "The discovered link was dead. Fynd skipped that page and continued.",
      }
    }
    if (/HTTP 5\d\d/i.test(err)) {
      return {
        key: `http5xx:${toolLabel}`,
        title: `${toolLabel} · target server error`,
        category: "Network",
        severity,
        suggestion: "The target website returned a server error. Fynd skipped it without failing the run.",
      }
    }
    if (/robots/i.test(err)) {
      return {
        key: `robots:${toolLabel}`,
        title: `${toolLabel} · blocked by robots.txt`,
        category: "Compliance",
        severity,
        suggestion: "Respecting robots.txt is intentional. No fix needed.",
      }
    }
    if (/policy/i.test(err)) {
      return {
        key: `policy:${toolLabel}`,
        title: `${toolLabel} · blocked by source policy`,
        category: "Compliance",
        severity,
        suggestion: "Hard-blocked social/map/login hosts are never fetched. Expected behavior.",
      }
    }
    if (/rate.?limit|429|quota/i.test(err)) {
      return {
        key: `tool_rate:${toolLabel}`,
        title: `${toolLabel} · provider heat/rate limit`,
        category: "Rate limit",
        severity,
        suggestion: "The provider is busy or out of free quota; Fynd tries the next source automatically.",
      }
    }
    return {
      key: `tool_other:${toolLabel}:${normalizeMessage(friendlyError(rawError)).slice(0, 50)}`,
      title: `${toolLabel} · tool failed`,
      category: "Tools",
      severity,
      suggestion:
        "Inspect the sample message. If it repeats, check the tool's external service or the site being visited.",
    }
  }

  if (row.kind === "SKIPPED_QUOTA") {
    return {
      key: "skipped_quota",
      title: "Search provider unavailable / quota exhausted",
      category: "Search",
      severity,
      suggestion:
        "Check the search API keys and monthly usage in Settings → Metrics. Fynd automatically tries the next configured provider.",
    }
  }
  if (row.kind === "SKIPPED_ROBOTS") {
    return {
      key: "skipped_robots",
      title: "Skipped by robots.txt",
      category: "Compliance",
      severity,
      suggestion: "Compliance behaviour; no fix needed.",
    }
  }
  if (row.kind === "SKIPPED_POLICY") {
    return {
      key: "skipped_policy",
      title: "Blocked by source policy",
      category: "Compliance",
      severity,
      suggestion: "Social networks, maps and login pages are blocked by policy; expected behaviour.",
    }
  }
  if (row.kind === "RUN_FAIL") {
    return {
      key: "run_fail",
      title: "Run failed",
      category: "Run engine",
      severity,
      suggestion:
        "Open the latest failed run replay. Per-tool failures are now caught and the run skips to a safe next stage; stale leases are protected by ownership tokens.",
    }
  }
  if (row.kind === "BUDGET_HIT") {
    return {
      key: "budget_hit_legacy",
      title: "Legacy budget stop event",
      category: "Legacy",
      severity,
      suggestion: "Budgets were removed; new runs only stop at the quality target or safety wrap-up.",
    }
  }

  const friendly = friendlyError(rawError)
  return {
    key: `${row.kind}:${normalizeMessage(friendly).slice(0, 70)}`,
    title: `${row.kind.replace(/_/g, " ")} · ${normalizeMessage(friendly).slice(0, 80)}`,
    category: row.phase === "ANALYZE" ? "Analyze" : row.phase === "DRAFT" ? "Draft" : "Other",
    severity,
    suggestion: "Inspect the sample message and run replay to identify the source.",
  }
}

const WINDOWS = [
  { days: 1, label: "24h" },
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 0, label: "All time" },
]

export default async function ErrorsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>
}) {
  const user = await requireUser()
  const sp = await searchParams
  const windowDays = sp.days === undefined ? 7 : Math.max(0, Number(sp.days) || 0)
  const cutoff = windowDays > 0 ? new Date(nowMs() - windowDays * 86400_000) : new Date(0)

  let events: Array<{
    runId: string
    at: Date
    phase: string
    kind: string
    level: string
    message: string
    meta: Record<string, unknown>
  }> = []
  try {
    const rows = await db
      .select({
        runId: runEvents.runId,
        at: runEvents.at,
        phase: runEvents.phase,
        kind: runEvents.kind,
        level: runEvents.level,
        message: runEvents.message,
        tool: sql<string | null>`${runEvents.meta} ->> 'tool'`,
        error: sql<string | null>`${runEvents.meta} ->> 'error'`,
        reason: sql<string | null>`${runEvents.meta} ->> 'reason'`,
      })
      .from(runEvents)
      .innerJoin(runs, eq(runs.id, runEvents.runId))
      .where(
        and(
          eq(runs.userId, user.id),
          inArray(runEvents.level, ["ERROR", "WARN"]),
          gte(runEvents.at, cutoff)
        )
      )
      .orderBy(desc(runEvents.at))
      .limit(30000)
    events = rows.map((r) => ({
      runId: r.runId,
      at: r.at,
      phase: r.phase,
      kind: r.kind,
      level: r.level,
      message: r.message,
      meta: {
        ...(r.tool ? { tool: r.tool } : {}),
        ...(r.error ? { error: r.error } : {}),
        ...(r.reason ? { reason: r.reason } : {}),
      },
    }))
  } catch {
    events = []
  }

  const issues = new Map<string, IssueRow>()
  for (const event of events) {
    if (event.kind === "DUPLICATE" || event.kind === "SUPPRESSED") continue
    const info = classifyIssue(event)
    const existing = issues.get(info.key)
    if (existing) {
      existing.count++
      existing.errors += info.severity === "error" ? 1 : 0
      existing.warnings += info.severity === "warn" ? 1 : 0
      if (info.severity === "error") existing.severity = "error"
      existing.runIds.add(event.runId)
      if (event.at.getTime() > existing.lastSeen.getTime()) {
        existing.lastSeen = event.at
        existing.sampleRunId = event.runId
      }
    } else {
      const meta = event.meta ?? {}
      const rawSample =
        typeof meta.error === "string"
          ? meta.error
          : typeof meta.reason === "string"
            ? meta.reason
            : event.message
      issues.set(info.key, {
        ...info,
        count: 1,
        errors: info.severity === "error" ? 1 : 0,
        warnings: info.severity === "warn" ? 1 : 0,
        lastSeen: event.at,
        sample: friendlyError(rawSample).slice(0, 220),
        sampleRunId: event.runId,
        runIds: new Set([event.runId]),
      })
    }
  }
  const issueList = [...issues.values()].sort((a, b) => b.count - a.count || b.lastSeen.getTime() - a.lastSeen.getTime())
  const totalIssues = issueList.reduce((sum, i) => sum + i.count, 0)
  const totalErrors = issueList.reduce((sum, i) => sum + i.errors, 0)
  const totalWarnings = issueList.reduce((sum, i) => sum + i.warnings, 0)
  const affectedRuns = new Set(issueList.flatMap((i) => [...i.runIds])).size

  let duplicateSkips = 0
  try {
    const dup = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(runEvents)
      .innerJoin(runs, eq(runs.id, runEvents.runId))
      .where(
        and(
          eq(runs.userId, user.id),
          eq(runEvents.kind, "DUPLICATE"),
          gte(runEvents.at, cutoff)
        )
      )
    duplicateSkips = dup[0]?.count ?? 0
  } catch {
    duplicateSkips = 0
  }

  let recentLeads: Array<{
    id: string
    name: string
    locationText: string
    website: string | null
    sourceKind: string
    firstSeenAt: Date
    contactCount: number
  }> = []
  try {
    const leadRows = await db
      .select({
        id: leads.id,
        name: leads.name,
        locationText: leads.locationText,
        website: leads.website,
        sourceKind: leads.sourceKind,
        firstSeenAt: leads.firstSeenAt,
      })
      .from(leads)
      .where(eq(leads.userId, user.id))
      .orderBy(desc(leads.firstSeenAt))
      .limit(10)
    const ids = leadRows.map((l) => l.id)
    const contactCounts = ids.length
      ? await db
          .select({ leadId: contacts.leadId })
          .from(contacts)
          .where(inArray(contacts.leadId, ids))
      : []
    const countMap = new Map<string, number>()
    for (const c of contactCounts) countMap.set(c.leadId, (countMap.get(c.leadId) ?? 0) + 1)
    recentLeads = leadRows.map((l) => ({ ...l, contactCount: countMap.get(l.id) ?? 0 }))
  } catch {
    recentLeads = []
  }

  let knownLeadCount = 0
  let discoveryLogCount = 0
  try {
    const count = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(leads)
      .where(eq(leads.userId, user.id))
    knownLeadCount = count[0]?.count ?? 0
    const logged = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(leadDiscoveryLog)
      .where(eq(leadDiscoveryLog.userId, user.id))
    discoveryLogCount = logged[0]?.count ?? 0
  } catch {
    knownLeadCount = 0
  }

  return (
    <PageContainer
      title="Errors & agent health"
      description="Every recurring failure from your run event log, grouped into plain-language issues with a suggested fix. Use this to make the agent loop flawless."
      actions={
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-hairline bg-card p-0.5">
          {WINDOWS.map((w) => (
            <Button
              key={w.days}
              asChild
              size="xs"
              variant={windowDays === w.days ? "default" : "ghost"}
              className={windowDays === w.days ? "" : "text-ink-3"}
            >
              <Link href={`/errors?days=${w.days}`}>{w.label}</Link>
            </Button>
          ))}
        </div>
      }
    >
      <div className="space-y-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="px-4 py-3.5">
              <div className="font-label !text-[10px]">Issues in window</div>
              <div className="mono mt-1 text-2xl text-ink">{totalIssues.toLocaleString()}</div>
              <div className="text-[11px] text-ink-3">{issueList.length} distinct recurring pattern{issueList.length === 1 ? "" : "s"}</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="px-4 py-3.5">
              <div className="font-label !text-[10px]">Errors</div>
              <div className="mono mt-1 text-2xl text-error">{totalErrors.toLocaleString()}</div>
              <div className="text-[11px] text-ink-3">Tool failures & failed steps</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="px-4 py-3.5">
              <div className="font-label !text-[10px]">Warnings / skips / pacing</div>
              <div className="mono mt-1 text-2xl text-warn">{totalWarnings.toLocaleString()}</div>
              <div className="text-[11px] text-ink-3">Rate limits, fallbacks, compliance skips</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="px-4 py-3.5">
              <div className="font-label !text-[10px]">Affected runs</div>
              <div className="mono mt-1 text-2xl text-ink">{affectedRuns}</div>
              <div className="text-[11px] text-ink-3">Dedupe skips: {duplicateSkips.toLocaleString()}</div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-serif text-xl font-normal">
              {issueList.length === 0 ? (
                <CheckCircle2Icon strokeWidth={1.25} className="size-4 text-ok" />
              ) : (
                <BugIcon strokeWidth={1.25} className="size-4 text-damson" />
              )}
              Recurring issues
            </CardTitle>
            <p className="text-xs text-ink-3">
              Sorted by frequency. Raw SQL and stack traces are never shown; messages are sanitised.
            </p>
          </CardHeader>
          <CardContent>
            {issueList.length === 0 ? (
              <div className="rounded-xl border border-dashed border-hairline px-6 py-12 text-center">
                <p className="font-serif text-2xl text-ink-2">No errors or warnings in this window.</p>
                <p className="mt-2 text-sm text-ink-3">
                  Your agent loop is running cleanly. Try another time window if you expected historical issues.
                </p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Issue</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Count</TableHead>
                    <TableHead>Runs</TableHead>
                    <TableHead>Last seen</TableHead>
                    <TableHead>Example & suggested fix</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {issueList.slice(0, 50).map((issue) => (
                    <TableRow key={issue.key} className="align-top">
                      <TableCell className="min-w-[220px]">
                        <div className="flex items-start gap-2">
                          <Badge
                            variant="outline"
                            className={cn(
                              "mt-0.5 shrink-0 text-[10px] uppercase tracking-wider",
                              issue.severity === "error"
                                ? "border-error/30 text-error"
                                : "border-warn/40 text-warn"
                            )}
                          >
                            {issue.severity}
                          </Badge>
                          <span className="text-sm text-ink">{issue.title}</span>
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-ink-2">{issue.category}</TableCell>
                      <TableCell className="mono whitespace-nowrap text-sm text-ink">
                        {issue.count.toLocaleString()}
                        <div className="text-[10px] text-ink-3">
                          {issue.errors} err · {issue.warnings} warn
                        </div>
                      </TableCell>
                      <TableCell className="mono text-xs text-ink-2">{issue.runIds.size}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-ink-3">{formatDateTime(issue.lastSeen)}</TableCell>
                      <TableCell className="min-w-[320px]">
                        <p className="text-xs leading-relaxed text-ink-2">{issue.sample}</p>
                        <p className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-ink-2">
                          <LightbulbIcon strokeWidth={1.25} className="mt-0.5 size-3.5 shrink-0 text-damson" />
                          {issue.suggestion}
                        </p>
                        <Button asChild variant="ghost" size="xs" className="mt-1 -ml-1.5 text-damson">
                          <Link href={`/runs?run=${issue.sampleRunId}`}>
                            Open example run <ArrowRightIcon strokeWidth={1.25} className="size-3" />
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-serif text-xl font-normal">
              <AlertTriangleIcon strokeWidth={1.25} className="size-4" /> Stopping rules & lead memory
            </CardTitle>
            <p className="text-xs text-ink-3">
              Discovery stops at {RUN_POLICY.qualityLeadTarget} qualified leads (saved with a sourced contact), or
              wraps up safely after {RUN_POLICY.safetyWallMinutes} minutes / {RUN_POLICY.safetyMaxSteps} steps so the run always reaches drafts, critic and finish.
              Known leads are checked before scraping/searching and deduped by website, name+location and post URL.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2 text-xs text-ink-2">
              <Badge variant="outline" className="border-hairline">Known leads: {knownLeadCount}</Badge>
              <Badge variant="outline" className="border-hairline">Discovery log: {discoveryLogCount}</Badge>
              <Badge variant="outline" className="border-hairline">Duplicate skips in window: {duplicateSkips.toLocaleString()}</Badge>
              <Badge variant="outline" className="border-hairline">Target: {RUN_POLICY.qualityLeadTarget} qualified leads</Badge>
              <Badge variant="outline" className="border-hairline">Safety: {RUN_POLICY.safetyWallMinutes} min / {RUN_POLICY.safetyMaxSteps} steps</Badge>
            </div>
            {recentLeads.length === 0 ? (
              <p className="rounded-xl border border-dashed border-hairline px-4 py-6 text-sm text-ink-3">
                No leads saved yet. Once saved, they become the agent&apos;s memory so future hunts skip them before scraping.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Known lead</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Website</TableHead>
                    <TableHead>Source</TableHead>
                    <TableHead>Contacts</TableHead>
                    <TableHead>Found</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentLeads.map((lead) => (
                    <TableRow key={lead.id}>
                      <TableCell>
                        <Link href={`/leads?lead=${lead.id}`} className="text-sm text-ink underline-offset-4 hover:underline">
                          {lead.name}
                        </Link>
                      </TableCell>
                      <TableCell className="text-xs text-ink-2">{lead.locationText || "Kenya"}</TableCell>
                      <TableCell className="mono max-w-[240px] truncate text-xs text-ink-2">{lead.website || "—"}</TableCell>
                      <TableCell className="text-xs text-ink-3">{lead.sourceKind.toLowerCase()}</TableCell>
                      <TableCell className="mono text-xs text-ink-2">{lead.contactCount}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-ink-3">{formatDateTime(lead.firstSeenAt)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  )
}
