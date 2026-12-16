import { and, eq, ilike, inArray, or, sql } from "drizzle-orm"
import { createId } from "@paralleldrive/cuid2"
import { db } from "@/db"
import { contacts, leads, runs, suppressions } from "@/db/schema"
import { incrementStats } from "@/lib/engine/events"
import { saveLeadSchema } from "@/lib/agent/schemas"
import {
  dedupeKeyForBusiness,
  dedupeKeyForIntent,
  domainOf,
  locationsEquivalent,
  slugify,
} from "@/lib/crawl/normalize"
import { checkSuppression, normalizeSuppressionValue } from "@/lib/policy/suppression"
import type { ToolContext } from "@/lib/agent/tools/types"

type DuplicateMatch = { id: string; name: string; matchedBy: string }

/**
 * Cross-run duplicate gate beyond the exact dedupeKey: the same business or
 * post found again in a later run often arrives with a different key (domain
 * vs name+town, "Nakuru" vs "Kenya", twitter.com vs x.com, tracking params).
 * Match on website domain, a shared sourced email/phone contact, same name
 * with an equivalent (or unknown) location, or the canonical post URL.
 */
async function findExistingDuplicate(
  userId: string,
  input: ReturnType<typeof saveLeadSchema.parse>,
  dedupeKey: string,
  contactValues: string[]
): Promise<DuplicateMatch | null> {
  if (contactValues.length > 0) {
    const byContact = await db
      .select({ id: leads.id, name: leads.name })
      .from(contacts)
      .innerJoin(leads, eq(contacts.leadId, leads.id))
      .where(
        and(
          eq(leads.userId, userId),
          inArray(contacts.normalized, contactValues),
          inArray(contacts.kind, ["EMAIL", "PHONE", "WHATSAPP"])
        )
      )
      .limit(1)
    if (byContact[0]) return { ...byContact[0], matchedBy: "shared-contact" }
  }

  if (input.type === "BUSINESS") {
    const domain = domainOf(input.website)
    if (domain) {
      const domainExpr = sql`split_part(split_part(regexp_replace(lower(coalesce(${leads.website}, '')), '^https?://(www\\.)?', ''), '/', 1), ':', 1)`
      const byDomain = await db
        .select({ id: leads.id, name: leads.name })
        .from(leads)
        .where(and(eq(leads.userId, userId), eq(leads.type, "BUSINESS"), sql`${domainExpr} = ${domain}`))
        .limit(1)
      if (byDomain[0]) return { ...byDomain[0], matchedBy: "website-domain" }
    }
    const nameSlug = slugify(input.name)
    const firstToken = nameSlug.split("-")[0]
    if (firstToken.length >= 3) {
      const rows = await db
        .select({ id: leads.id, name: leads.name, locationText: leads.locationText })
        .from(leads)
        .where(
          and(
            eq(leads.userId, userId),
            eq(leads.type, "BUSINESS"),
            ilike(leads.name, `%${firstToken}%`)
          )
        )
        .limit(200)
      const byName = rows.find(
        (r) => slugify(r.name) === nameSlug && locationsEquivalent(r.locationText, input.locationText)
      )
      if (byName) return { id: byName.id, name: byName.name, matchedBy: "name-location" }
    }
    return null
  }

  if (input.postUrl) {
    const rows = await db
      .select({ id: leads.id, name: leads.name, postUrl: leads.postUrl })
      .from(leads)
      .where(and(eq(leads.userId, userId), eq(leads.type, "INTENT")))
      .limit(2000)
    const byPost = rows.find(
      (r) => r.postUrl && dedupeKeyForIntent({ postUrl: r.postUrl }) === dedupeKey
    )
    if (byPost) return { id: byPost.id, name: byPost.name, matchedBy: "canonical-post-url" }
  }
  return null
}

export async function toolSaveLead(ctx: ToolContext, rawInput: unknown) {
  const input = saveLeadSchema.parse(rawInput)
  const dedupeKey =
    input.dedupeKey ??
    (input.type === "BUSINESS"
      ? dedupeKeyForBusiness({ name: input.name, location: input.locationText, website: input.website })
      : dedupeKeyForIntent({
          postUrl: input.postUrl,
          excerpt: input.postExcerpt,
          handle: input.authorHandle,
          platform: input.platform,
        }))

  await ctx.emit({
    phase: "COMPILE",
    kind: "TOOL_CALL",
    message: `save_lead · ${input.name}`,
    meta: { tool: "save_lead", name: input.name, type: input.type, dedupeKey },
  })

  const contactsInput = input.contacts.filter((c) => Boolean(c.sourceUrl && c.normalized && c.value))

  const existing = await db
    .select({ id: leads.id, name: leads.name })
    .from(leads)
    .where(and(eq(leads.userId, ctx.userId), eq(leads.dedupeKey, dedupeKey)))
    .limit(1)
  const crossRunDuplicate = existing[0]
    ? { id: existing[0].id, name: existing[0].name, matchedBy: "dedupe-key" }
    : await findExistingDuplicate(
        ctx.userId,
        input,
        dedupeKey,
        contactsInput
          .filter((c) => ["EMAIL", "PHONE", "WHATSAPP"].includes(c.kind))
          .map((c) => c.normalized)
      )
  if (crossRunDuplicate) {
    await incrementStats(ctx.runId, { duplicates: 1, skipped: 1 })
    await ctx.emit({
      phase: "COMPILE",
      kind: "DUPLICATE",
      level: "WARN",
      message: `Duplicate · ${input.name} · already in leads from an earlier run`,
      meta: { tool: "save_lead", existingId: crossRunDuplicate.id, matchedBy: crossRunDuplicate.matchedBy, dedupeKey },
    })
    return { ok: false, duplicate: true, leadId: crossRunDuplicate.id, dedupeKey }
  }
  const suppression = await checkSuppression(ctx.userId, {
    emails: contactsInput.filter((c) => c.kind === "EMAIL").map((c) => c.value),
    phones: contactsInput.filter((c) => c.kind === "PHONE" || c.kind === "WHATSAPP").map((c) => c.value),
    handles: input.authorHandle ? [input.authorHandle] : [],
    websites: [input.website ?? "", ...contactsInput.filter((c) => c.kind === "WEBSITE").map((c) => c.value)].filter(Boolean),
  })
  if (suppression.suppressed && suppression.matched) {
    await incrementStats(ctx.runId, { skipped: 1 })
    await ctx.emit({
      phase: "COMPILE",
      kind: "SUPPRESSED",
      level: "WARN",
      message: `Suppressed · ${input.name} · matches ${suppression.matched.kind} ${suppression.matched.value}`,
      meta: { tool: "save_lead", matched: suppression.matched },
    })
    return { ok: false, suppressed: true, dedupeKey }
  }

  const leadId = createId()
  try {
    await db.insert(leads).values({
      id: leadId,
      userId: ctx.userId,
      runId: ctx.runId,
      type: input.type,
      name: input.name.slice(0, 240),
      category: input.category,
      description: input.description,
      locationText: input.locationText,
      lat: input.lat ?? null,
      lng: input.lng ?? null,
      website: input.website ?? null,
      sourceUrl: input.sourceUrl,
      sourceKind: input.sourceKind,
      platform: input.platform,
      postUrl: input.postUrl ?? null,
      postExcerpt: input.postExcerpt ?? null,
      postedAt: input.postedAt ? new Date(input.postedAt) : null,
      authorHandle: input.authorHandle ?? null,
      fitScore: input.fitScore,
      intentScore: input.intentScore,
      findings: input.findings,
      whyFit: input.whyFit,
      status: "NEW",
      dedupeKey,
    })
  } catch (err) {
    const msg = (err as Error).message
    if (/duplicate|unique/i.test(msg)) {
      await incrementStats(ctx.runId, { duplicates: 1, skipped: 1 })
      await ctx.emit({
        phase: "COMPILE",
        kind: "DUPLICATE",
        level: "WARN",
        message: `Duplicate · ${input.name} · already in leads`,
        meta: { tool: "save_lead", dedupeKey },
      })
      return { ok: false, duplicate: true, dedupeKey }
    }
    throw err
  }

  if (contactsInput.length > 0) {
    await db.insert(contacts).values(
      contactsInput.map((c) => ({
        id: createId(),
        leadId,
        kind: c.kind,
        value: c.value,
        normalized: c.normalized,
        label: c.label,
        sourceUrl: c.sourceUrl,
        confidence: c.confidence,
      }))
    )
  }

  await ctx.emit({
    phase: "COMPILE",
    kind: "LEAD_FOUND",
    level: "SUCCESS",
    message: `${input.name} · ${input.locationText || "Kenya"} · ${contactsInput.length} contact${contactsInput.length === 1 ? "" : "s"} · fit ${input.fitScore}${input.type === "INTENT" ? ` · intent ${input.intentScore}` : ""}`,
    meta: {
      tool: "save_lead",
      leadId,
      name: input.name,
      type: input.type,
      location: input.locationText,
      category: input.category,
      fitScore: input.fitScore,
      intentScore: input.intentScore,
      contacts: contactsInput.length,
      website: input.website ?? null,
      sourceUrl: input.sourceUrl,
      whyFit: input.whyFit,
    },
  })
  for (const c of contactsInput) {
    await ctx.emit({
      phase: "ANALYZE",
      kind: "CONTACT_FOUND",
      level: "INFO",
      message: `${c.kind.toLowerCase()} ${c.normalized} · source ${safeHost(c.sourceUrl)}`,
      meta: { tool: "save_lead", leadId, contact: c },
    })
  }
  await incrementStats(ctx.runId, {
    leads: 1,
    saved: 1,
    contacts: contactsInput.length,
    hasContact: contactsInput.length > 0 ? 1 : 0,
  })

  return {
    ok: true,
    leadId,
    name: input.name,
    contacts: contactsInput.length,
    dedupeKey,
  }
}

function safeHost(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch {
    return "source"
  }
}

export async function toolRecall(ctx: ToolContext, rawInput: unknown) {
  const input = (rawInput ?? {}) as { query?: string }
  const query = String(input.query ?? "").trim()
  if (!query) return { leads: [], suppressions: [] }
  await ctx.emit({
    phase: "COMPILE",
    kind: "TOOL_CALL",
    message: `recall · "${query}"`,
    meta: { tool: "recall", query },
  })
  const pattern = `%${query.replace(/[%_]/g, "\\$&")}%`
  const matchedLeads = await db
    .select({
      id: leads.id,
      name: leads.name,
      website: leads.website,
      dedupeKey: leads.dedupeKey,
    })
    .from(leads)
    .where(
      and(
        eq(leads.userId, ctx.userId),
        or(ilike(leads.name, pattern), ilike(leads.description, pattern), ilike(leads.dedupeKey, pattern))
      )
    )
    .limit(5)
  const sup = await db
    .select()
    .from(suppressions)
    .where(or(eq(suppressions.userId, ctx.userId), sql`${suppressions.userId} is null`))
    .limit(200)
  const suppressionsHit = sup.filter((s) => {
    const norm = normalizeSuppressionValue(s.kind, s.value)
    return norm ? norm.toLowerCase().includes(query.toLowerCase()) : false
  })
  await ctx.emit({
    phase: "COMPILE",
    kind: matchedLeads.length || suppressionsHit.length ? "TOOL_OK" : "TOOL_EMPTY",
    level: matchedLeads.length || suppressionsHit.length ? "SUCCESS" : "EMPTY",
    message: `recall · ${matchedLeads.length} existing leads · ${suppressionsHit.length} suppressions`,
    meta: { tool: "recall", query, leads: matchedLeads.length, suppressions: suppressionsHit.length },
  })
  return { leads: matchedLeads, suppressions: suppressionsHit.map((s) => ({ kind: s.kind, value: s.value })) }
}

export async function toolCoverageStatus(ctx: ToolContext) {
  const [run] = await db.select().from(runs).where(eq(runs.id, ctx.runId)).limit(1)
  const leadRows = await db
    .select({ type: leads.type, locationText: leads.locationText, category: leads.category })
    .from(leads)
    .where(eq(leads.runId, ctx.runId))
  const coverage: Record<string, { leads: number; buyers: number; contacts: number }> = { ...(run?.cursor.coverage ?? {}) }
  for (const l of leadRows) {
    const key = `${l.category || "general"} · ${l.locationText || "Kenya"}`
    coverage[key] = coverage[key] ?? { leads: 0, buyers: 0, contacts: 0 }
    coverage[key].leads += l.type === "BUSINESS" ? 1 : 0
    coverage[key].buyers += l.type === "INTENT" ? 1 : 0
  }
  const result = {
    leads: leadRows.filter((l) => l.type === "BUSINESS").length,
    buyers: leadRows.filter((l) => l.type === "INTENT").length,
    coverage,
  }
  await ctx.emit({
    phase: "PLAN",
    kind: "TOOL_OK",
    level: "INFO",
    message: `coverage_status · ${result.leads} business leads · ${result.buyers} buyer leads`,
    meta: { tool: "coverage_status", ...result },
  })
  return result
}

export async function toolFinish(ctx: ToolContext, rawInput: unknown) {
  const reason = String((rawInput as { reason?: string })?.reason ?? "Done")
  await ctx.emit({
    phase: "PLAN",
    kind: "TOOL_OK",
    level: "INFO",
    message: `finish · ${reason}`,
    meta: { tool: "finish", reason },
  })
  return { finished: true, reason }
}
