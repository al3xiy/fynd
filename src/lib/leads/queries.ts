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
import { getSuppressionList, matchesSuppressionList, normalizeSuppressionValue } from "@/lib/policy/suppression"
import { domainOf, normalizeEmail, normalizeHandle } from "@/lib/crawl/normalize"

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

function escapeLike(term: string) {
  return term.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_")
}

/** SQL domain of a leads.website expression, without scheme/www/path/port. */
const leadDomainExpr = sql`split_part(split_part(regexp_replace(lower(coalesce(leads.website, '')), '^https?://(www\\.)?', ''), '/', 1), ':', 1)`
const contactDomainExpr = sql`split_part(split_part(regexp_replace(lower(c2.normalized), '^https?://(www\\.)?', ''), '/', 1), ':', 1)`

async function suppressionConditions(userId: string) {
  const rows = await getSuppressionList(userId)
  const conditions = []
  for (const row of rows) {
    if (row.kind === "EMAIL") {
      const norm = normalizeEmail(row.value)
      if (norm) {
        conditions.push(
          sql`not exists (select 1 from contacts c where c.lead_id = leads.id and c.kind = 'EMAIL' and lower(c.normalized) = ${norm})`
        )
      }
    } else if (row.kind === "PHONE") {
      const norm = normalizeSuppressionValue("PHONE", row.value)
      if (norm) {
        conditions.push(
          sql`not exists (select 1 from contacts c where c.lead_id = leads.id and c.kind in ('PHONE', 'WHATSAPP') and c.normalized = ${norm})`
        )
      }
    } else if (row.kind === "HANDLE") {
      const norm = normalizeHandle(row.value)
      if (norm) {
        conditions.push(sql`(leads.author_handle is null or ltrim(lower(leads.author_handle), '@') <> ${norm})`)
      }
    } else if (row.kind === "DOMAIN") {
      const norm = domainOf(row.value) ?? row.value.toLowerCase().replace(/^www\./, "")
      if (norm) {
        conditions.push(
          sql`(${leadDomainExpr} <> ${norm} and ${leadDomainExpr} not like ${`%.${norm}`} and not exists (select 1 from contacts c2 where c2.lead_id = leads.id and c2.kind = 'WEBSITE' and (${contactDomainExpr} = ${norm} or ${contactDomainExpr} like ${`%.${norm}`})))`
        )
      }
    }
  }
  return conditions
}

async function queryLeadsPage(
  userId: string,
  filters: LeadFilters,
  limit: number,
  offset: number
): Promise<{ leads: LeadWithContacts[]; total: number }> {
  const conditions = [eq(leads.userId, userId)]
  if (filters.type) conditions.push(eq(leads.type, filters.type))
  if (filters.status) conditions.push(eq(leads.status, filters.status as LeadRow["status"]))
  if (filters.runId) conditions.push(eq(leads.runId, filters.runId))
  if (filters.location) conditions.push(ilike(leads.locationText, `%${escapeLike(filters.location)}%`))
  if (filters.category) conditions.push(ilike(leads.category, `%${escapeLike(filters.category)}%`))
  if (filters.search?.trim()) {
    const p = `%${escapeLike(filters.search.trim())}%`
    conditions.push(
      or(
        ilike(leads.name, p),
        ilike(leads.category, p),
        ilike(leads.locationText, p),
        ilike(leads.description, p),
        ilike(leads.whyFit, p),
        ilike(leads.website, p),
        ilike(leads.authorHandle, p),
        ilike(leads.postExcerpt, p),
        sql`exists (select 1 from contacts c where c.lead_id = leads.id and (c.normalized ilike ${p} or c.value ilike ${p}))`
      )!
    )
  }
  if (filters.from) conditions.push(gte(leads.firstSeenAt, new Date(filters.from)))
  if (filters.to) conditions.push(lte(leads.firstSeenAt, new Date(filters.to)))
  if (filters.hasEmail) {
    conditions.push(sql`exists (select 1 from contacts c where c.lead_id = leads.id and c.kind = 'EMAIL')`)
  }
  if (filters.hasWhatsapp) {
    conditions.push(sql`exists (select 1 from contacts c where c.lead_id = leads.id and c.kind = 'WHATSAPP')`)
  }
  if (filters.noWebsite) {
    conditions.push(sql`(leads.website is null or leads.website = '')`)
  }
  conditions.push(...(await suppressionConditions(userId)))

  const [countRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(leads)
    .where(and(...conditions))
  const total = countRow?.count ?? 0
  const rows = await db
    .select()
    .from(leads)
    .where(and(...conditions))
    .orderBy(desc(leads.firstSeenAt), desc(leads.id))
    .limit(limit)
    .offset(offset)
  if (rows.length === 0) return { leads: [], total }
  const ids = rows.map((r) => r.id)
  const contactRows = await db.select().from(contacts).where(inArray(contacts.leadId, ids))
  const byLead = new Map<string, ContactRow[]>()
  for (const c of contactRows) {
    const arr = byLead.get(c.leadId) ?? []
    arr.push(c)
    byLead.set(c.leadId, arr)
  }
  return { leads: rows.map((r) => ({ ...r, contacts: byLead.get(r.id) ?? [] })), total }
}

export type PaginatedLeads = {
  leads: LeadWithContacts[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export async function getPaginatedLeads(
  userId: string,
  filters: LeadFilters = {},
  page = 1,
  pageSize = 25
): Promise<PaginatedLeads> {
  const safePageSize = Math.min(100, Math.max(1, Math.floor(pageSize) || 25))
  const safePage = Math.max(1, Math.floor(page) || 1)
  const { leads, total } = await queryLeadsPage(
    userId,
    filters,
    safePageSize,
    (safePage - 1) * safePageSize
  )
  return {
    leads,
    total,
    page: safePage,
    pageSize: safePageSize,
    totalPages: Math.max(1, Math.ceil(total / safePageSize)),
  }
}

/** All matching leads (digest/export), fetched in pages so nothing is silently cut at 500. */
export async function getFilteredLeads(userId: string, filters: LeadFilters = {}): Promise<LeadWithContacts[]> {
  const out: LeadWithContacts[] = []
  const batch = 500
  for (let offset = 0; offset < 10000; offset += batch) {
    const { leads, total } = await queryLeadsPage(userId, filters, batch, offset)
    out.push(...leads)
    if (out.length >= total || leads.length === 0) break
  }
  return out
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
