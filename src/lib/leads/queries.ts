import { and, desc, eq, gte, ilike, inArray, lte, or, sql } from "drizzle-orm"
import { createId } from "@paralleldrive/cuid2"
import { db } from "@/db"
import {
  contacts,
  drafts,
  leadEvents,
  leads,
  runEvents,
  runs,
  suppressions,
  type Finding,
} from "@/db/schema"
import { getSuppressionList, matchesSuppressionList } from "@/lib/policy/suppression"
import { domainOf } from "@/lib/crawl/normalize"

export type LeadFilters = {
  type?: "BUSINESS" | "INTENT"
  status?: string
  search?: string
  location?: string
  category?: string
  runId?: string
  hasEmail?: boolean
  hasWhatsapp?: boolean
  noWebsite?: boolean
  from?: string
  to?: string
}

export type ContactRow = typeof contacts.$inferSelect
export type LeadRow = typeof leads.$inferSelect
export type LeadWithContacts = LeadRow & { contacts: ContactRow[] }

export async function getSuppressedLeadIds(userId: string, rows: Array<LeadRow & { contacts: ContactRow[] }>) {
  const sup = await getSuppressionList(userId)
  const hidden = new Set<string>()
  for (const lead of rows) {
    const match = matchesSuppressionList(sup, {
      emails: lead.contacts.filter((c) => c.kind === "EMAIL").map((c) => c.value),
      phones: lead.contacts.filter((c) => c.kind === "PHONE" || c.kind === "WHATSAPP").map((c) => c.value),
      handles: lead.authorHandle ? [lead.authorHandle] : [],
      websites: [lead.website ?? "", ...lead.contacts.filter((c) => c.kind === "WEBSITE").map((c) => c.value)].filter(Boolean),
    })
    if (match.suppressed) hidden.add(lead.id)
  }
  return hidden
}

export async function getFilteredLeads(userId: string, filters: LeadFilters = {}): Promise<LeadWithContacts[]> {
  const conditions = [eq(leads.userId, userId)]
  if (filters.type) conditions.push(eq(leads.type, filters.type))
  if (filters.status) conditions.push(eq(leads.status, filters.status as LeadRow["status"]))
  if (filters.runId) conditions.push(eq(leads.runId, filters.runId))
  if (filters.location) conditions.push(ilike(leads.locationText, `%${filters.location}%`))
  if (filters.category) conditions.push(ilike(leads.category, `%${filters.category}%`))
  if (filters.search) {
    const p = `%${filters.search}%`
    conditions.push(
      or(
        ilike(leads.name, p),
        ilike(leads.category, p),
        ilike(leads.locationText, p),
        ilike(leads.description, p),
        ilike(leads.whyFit, p)
      )!
    )
  }
  if (filters.from) conditions.push(gte(leads.firstSeenAt, new Date(filters.from)))
  if (filters.to) conditions.push(lte(leads.firstSeenAt, new Date(filters.to)))

  const rows = await db
    .select()
    .from(leads)
    .where(and(...conditions))
    .orderBy(desc(leads.firstSeenAt))
    .limit(500)
  if (rows.length === 0) return []
  const ids = rows.map((r) => r.id)
  const contactRows = await db.select().from(contacts).where(inArray(contacts.leadId, ids))
  const byLead = new Map<string, ContactRow[]>()
  for (const c of contactRows) {
    const arr = byLead.get(c.leadId) ?? []
    arr.push(c)
    byLead.set(c.leadId, arr)
  }
  let hydrated: LeadWithContacts[] = rows.map((r) => ({ ...r, contacts: byLead.get(r.id) ?? [] }))
  const hidden = await getSuppressedLeadIds(userId, hydrated)
  hydrated = hydrated.filter((l) => !hidden.has(l.id))

  if (filters.hasEmail) hydrated = hydrated.filter((l) => l.contacts.some((c) => c.kind === "EMAIL"))
  if (filters.hasWhatsapp) hydrated = hydrated.filter((l) => l.contacts.some((c) => c.kind === "WHATSAPP"))
  if (filters.noWebsite) hydrated = hydrated.filter((l) => !l.website)
  return hydrated
}

export async function getLeadDetail(userId: string, leadId: string) {
  const [lead] = await db
    .select()
    .from(leads)
    .where(and(eq(leads.id, leadId), eq(leads.userId, userId)))
    .limit(1)
  if (!lead) return null
  const leadContacts = await db.select().from(contacts).where(eq(contacts.leadId, lead.id))
  const hidden = await getSuppressedLeadIds(userId, [{ ...lead, contacts: leadContacts }])
  if (hidden.has(lead.id)) return null
  const leadDrafts = await db
    .select()
    .from(drafts)
    .where(eq(drafts.leadId, lead.id))
    .orderBy(desc(drafts.version), desc(drafts.createdAt))
  const history = await db
    .select()
    .from(leadEvents)
    .where(eq(leadEvents.leadId, lead.id))
    .orderBy(desc(leadEvents.at))
  return {
    ...lead,
    contacts: leadContacts,
    drafts: leadDrafts,
    history,
  }
}

export type LeadDetail = NonNullable<Awaited<ReturnType<typeof getLeadDetail>>>

export async function updateLeadStatus(
  userId: string,
  leadId: string,
  status: NonNullable<LeadRow["status"]>,
  note?: string
) {
  const [lead] = await db
    .select()
    .from(leads)
    .where(and(eq(leads.id, leadId), eq(leads.userId, userId)))
    .limit(1)
  if (!lead) return null
  if (lead.status !== status) {
    await db.update(leads).set({ status }).where(eq(leads.id, leadId))
    await db.insert(leadEvents).values({
      id: createId(),
      leadId,
      from: lead.status,
      to: status,
      note: note ?? null,
    })
  }
  return { ...lead, status }
}

export async function markLeadDoNotContact(userId: string, leadId: string, reason = "Marked do not contact by user") {
  const detail = await getLeadDetail(userId, leadId)
  if (!detail) return false
  const toAdd: Array<{ kind: "DOMAIN" | "EMAIL" | "PHONE" | "HANDLE"; value: string }> = []
  for (const c of detail.contacts) {
    if (c.kind === "EMAIL") toAdd.push({ kind: "EMAIL", value: c.normalized })
    if (c.kind === "PHONE" || c.kind === "WHATSAPP") toAdd.push({ kind: "PHONE", value: c.normalized })
    if (["FACEBOOK", "INSTAGRAM", "X", "LINKEDIN"].includes(c.kind)) {
      const handle = c.normalized.split("/").filter(Boolean).pop()
      if (handle) toAdd.push({ kind: "HANDLE", value: handle })
    }
  }
  const domain = domainOf(detail.website)
  if (domain) toAdd.push({ kind: "DOMAIN", value: domain })
  if (detail.authorHandle) toAdd.push({ kind: "HANDLE", value: detail.authorHandle })
  const seen = new Set<string>()
  for (const item of toAdd) {
    const key = `${item.kind}:${item.value.toLowerCase()}`
    if (seen.has(key) || !item.value) continue
    seen.add(key)
    await db.insert(suppressions).values({
      id: createId(),
      userId,
      kind: item.kind,
      value: item.value,
      reason,
    })
  }
  await updateLeadStatus(userId, leadId, "SKIP", "Added to do-not-contact list")
  return true
}

export async function getRunHealthForUser(userId: string, from: Date, to: Date) {
  const runRows = await db
    .select()
    .from(runs)
    .where(and(eq(runs.userId, userId), gte(runs.createdAt, from), lte(runs.createdAt, to)))
  const totals = {
    runs: runRows.length,
    searches: 0,
    pages: 0,
    errors: 0,
    skipped: 0,
    rateLimited: 0,
    modelFallbacks: 0,
    searchesSourceErrors: 0,
  }
  for (const r of runRows) {
    totals.searches += r.stats.searches
    totals.pages += r.stats.pages
    totals.errors += r.stats.errors
    totals.skipped += r.stats.skipped
    totals.rateLimited += r.stats.rateLimited
    totals.modelFallbacks += r.stats.modelFallbacks
  }
  const failedSources = await db
    .select({ kind: runEvents.kind, count: sql<number>`count(*)::int` })
    .from(runEvents)
    .where(
      and(
        inArray(
          runEvents.runId,
          runRows.map((r) => r.id).length ? runRows.map((r) => r.id) : ["__none__"]
        ),
        inArray(runEvents.kind, ["TOOL_FAIL", "SKIPPED_QUOTA", "SKIPPED_ROBOTS", "SKIPPED_POLICY"])
      )
    )
    .groupBy(runEvents.kind)
  return { ...totals, failedSources }
}

export type DigestLeadDTO = {
  id: string
  type: "BUSINESS" | "INTENT"
  name: string
  category: string
  locationText: string
  website: string | null
  whyFit: string
  findings: Finding[]
  fitScore: number
  intentScore: number
  postUrl: string | null
  postExcerpt: string | null
  platform: string | null
  contacts: Array<{ kind: string; value: string; sourceUrl: string }>
}
