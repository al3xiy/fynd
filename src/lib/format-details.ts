import { formatDateTime, formatDuration } from "@/lib/time"
import type { RunStats, RunParams, RunCursor } from "@/db/schema"

type LeadLike = {
  id?: string
  name: string
  type: "BUSINESS" | "INTENT"
  category?: string | null
  locationText?: string | null
  website?: string | null
  status?: string | null
  fitScore: number
  intentScore: number
  whyFit: string
  sourceUrl?: string | null
  sourceKind?: string | null
  platform?: string | null
  postUrl?: string | null
  postExcerpt?: string | null
  postedAt?: string | Date | null
  authorHandle?: string | null
  notes?: string | null
  dedupeKey?: string | null
  firstSeenAt?: string | Date | null
  findings?: Array<{ code: string; label: string; evidenceUrl?: string }>
  contacts: Array<{
    kind: string
    value: string
    normalized?: string
    sourceUrl: string
    label?: string
  }>
  drafts?: Array<{
    channel: string
    subject?: string | null
    body: string
    version?: number
  }>
}

function when(value?: string | Date | null) {
  if (!value) return "—"
  return formatDateTime(value)
}

export function formatLeadDetails(lead: LeadLike): string {
  const lines: string[] = []
  lines.push(`Fynd lead · ${lead.name}`)
  lines.push(`Type: ${lead.type === "INTENT" ? "Buyer" : "Business"}`)
  lines.push(`Status: ${(lead.status ?? "NEW").toLowerCase()}`)
  if (lead.category) lines.push(`Category: ${lead.category}`)
  if (lead.locationText) lines.push(`Location: ${lead.locationText}`)
  if (lead.website) lines.push(`Website: ${lead.website}`)
  lines.push(`Score: fit ${lead.fitScore} · intent ${lead.intentScore}`)
  if (lead.whyFit) lines.push(`Why fit: ${lead.whyFit}`)
  if (lead.type === "INTENT") {
    if (lead.platform) lines.push(`Platform: ${lead.platform.replace("_", " ").toLowerCase()}`)
    if (lead.postUrl) lines.push(`Public post: ${lead.postUrl}`)
    if (lead.postedAt) lines.push(`Posted: ${when(lead.postedAt)}`)
    if (lead.authorHandle) lines.push(`Author: @${lead.authorHandle}`)
    if (lead.postExcerpt) lines.push(`Excerpt: ${lead.postExcerpt}`)
  }
  if (lead.sourceUrl) lines.push(`Source: ${lead.sourceUrl}`)
  if (lead.sourceKind) lines.push(`Source kind: ${lead.sourceKind}`)
  if (lead.firstSeenAt) lines.push(`Found: ${when(lead.firstSeenAt)}`)
  if (lead.findings?.length) {
    lines.push("Findings:")
    for (const f of lead.findings) {
      lines.push(`- [${f.code}] ${f.label}${f.evidenceUrl ? ` (${f.evidenceUrl})` : ""}`)
    }
  }
  lines.push("Contacts:")
  if (lead.contacts.length === 0) lines.push("- No public contact found")
  for (const c of lead.contacts) {
    lines.push(
      `- ${c.kind.toLowerCase()} ${c.normalized || c.value}${c.label ? ` (${c.label})` : ""} — source: ${c.sourceUrl}`
    )
  }
  if (lead.notes?.trim()) lines.push(`Notes: ${lead.notes.trim()}`)
  const email = lead.drafts?.find((d) => d.channel === "EMAIL")
  const wa = lead.drafts?.find((d) => d.channel === "WHATSAPP")
  if (email) {
    lines.push("", `Email draft · ${email.subject ?? "Email"}`, email.body)
  }
  if (wa) {
    lines.push("", "WhatsApp draft", wa.body)
  }
  return lines.join("\n")
}

type RunLike = {
  id: string
  mode: "BUSINESSES" | "BUYERS" | "BOTH"
  status: string
  trigger?: string | null
  params: RunParams
  stats: RunStats
  cursor?: RunCursor | null
  error?: string | null
  createdAt?: string | Date | null
  startedAt?: string | Date | null
  finishedAt?: string | Date | null
}

export function formatRunDetails(run: RunLike): string {
  const modeLabel = run.mode === "BOTH" ? "Businesses + buyers" : run.mode === "BUYERS" ? "Buyer hunt" : "Business hunt"
  const start = run.startedAt ? new Date(run.startedAt).getTime() : null
  const end = run.finishedAt ? new Date(run.finishedAt).getTime() : Date.now()
  const duration = start ? formatDuration(Math.max(0, Math.floor((end - start) / 1000))) : "not started"
  const s = run.stats
  return [
    `Fynd run · ${run.id}`,
    `Mode: ${modeLabel}`,
    `Status: ${run.status.toLowerCase()}`,
    `Trigger: ${(run.trigger ?? "MANUAL").toLowerCase()}`,
    `Locations: ${run.params?.locations?.length ? run.params.locations.join(", ") : "Kenya"}`,
    `Categories: ${run.params?.categories?.length ? run.params.categories.join(", ") : "any business"}`,
    run.params?.focus ? `Focus: ${run.params.focus}` : null,
    `Started: ${when(run.startedAt)}`,
    `Finished: ${when(run.finishedAt)}`,
    `Duration: ${duration}`,
    `Created: ${when(run.createdAt)}`,
    `Results: ${s.leads} leads · ${s.contacts} contacts · ${s.hasContact} qualified`,
    `Activity: ${s.steps} steps · ${s.searches} searches · ${s.pages} pages · ${s.llmCalls} LLM calls · ${s.tokens} tokens · ${s.errors} errors`,
    `Discovery: found ${s.found} · read ${s.read} · duplicates ${s.duplicates} · skipped ${s.skipped}`,
    `Rate limits: ${s.rateLimited} · model fallbacks: ${s.modelFallbacks}`,
    run.cursor?.finishedReason ? `Summary: ${run.cursor.finishedReason}` : null,
    run.error ? `Error: ${run.error}` : null,
  ]
    .filter((l): l is string => Boolean(l))
    .join("\n")
}
