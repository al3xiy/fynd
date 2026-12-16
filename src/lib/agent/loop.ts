import { and, asc, eq } from "drizzle-orm"
import { z } from "zod"
import * as cheerio from "cheerio"
import { db } from "@/db"
import {
  contacts,
  drafts,
  leadDiscoveryLog,
  leads,
  offerProfiles,
  pages,
  type BusinessCandidate,
  type IntentCandidate,
  type RunCursor,
  type RunParams,
  type RunStats,
} from "@/db/schema"
import { DEMO_OFFER } from "@/fixtures/demoOffer"
import { categoriesForOffer, getCategory, TAXONOMY } from "@/fixtures/taxonomy"
import { callLLM } from "@/lib/llm/registry"
import { parseWithSchema } from "@/lib/llm/json"
import { executeTool } from "@/lib/agent/tools"
import type { ToolContext } from "@/lib/agent/tools/types"
import type { EmitEventInput } from "@/lib/engine/events"
import { incrementStats } from "@/lib/engine/events"
import {
  dedupeKeyForBusiness,
  dedupeKeyForIntent,
  domainOf,
  emailLabel,
  isValidEmail,
  locationSlug,
  normalizeEmail,
  normalizePhone,
  normalizeUrl,
  slugify,
  titleCase,
} from "@/lib/crawl/normalize"
import { isForbiddenUrl, hostOf, platformFromUrl } from "@/lib/policy/sourcePolicy"
import { reasonForFit, scoreFit, siteAuditFromMetadata } from "@/lib/crawl/audit"
import { buildIntentQueries } from "@/lib/intent/queries"
import { normalizeSuppressionValue } from "@/lib/policy/suppression"
import { BRAND } from "@/lib/brand"
import { RUN_POLICY } from "@/lib/engine/run-policy"

type ExistingLeadIndex = {
  keys: Set<string>
  domains: Set<string>
  names: Set<string>
  postUrls: Set<string>
}

async function loadExistingLeadIndex(userId: string): Promise<ExistingLeadIndex> {
  const index: ExistingLeadIndex = { keys: new Set(), domains: new Set(), names: new Set(), postUrls: new Set() }
  const addRow = (row: {
    dedupeKey: string | null
    website: string | null
    name: string
    locationText: string | null
    postUrl?: string | null
  }) => {
    if (row.dedupeKey) index.keys.add(row.dedupeKey)
    const domain = domainOf(row.website)
    if (domain) index.domains.add(domain)
    index.names.add(`${slugify(row.name)}|${locationSlug(row.locationText || "")}`)
    if ("postUrl" in row && row.postUrl) {
      index.keys.add(dedupeKeyForIntent({ postUrl: row.postUrl }))
      index.postUrls.add(dedupeKeyForIntent({ postUrl: row.postUrl }))
    }
  }
  try {
    const rows = await db
      .select({
        dedupeKey: leads.dedupeKey,
        website: leads.website,
        name: leads.name,
        locationText: leads.locationText,
        postUrl: leads.postUrl,
      })
      .from(leads)
      .where(eq(leads.userId, userId))
      .limit(3000)
    for (const row of rows) {
      addRow(row)
      if (row.postUrl) index.postUrls.add(normalizeUrl(row.postUrl))
    }
  } catch {
    // If the lookup fails, save_lead still performs its own suppression/dedupe check.
  }
  try {
    const logged = await db
      .select({
        dedupeKey: leadDiscoveryLog.dedupeKey,
        website: leadDiscoveryLog.website,
        name: leadDiscoveryLog.name,
        locationText: leadDiscoveryLog.locationText,
      })
      .from(leadDiscoveryLog)
      .where(eq(leadDiscoveryLog.userId, userId))
      .limit(5000)
    for (const row of logged) addRow(row)
  } catch {
    // optional memory enhancement
  }
  return index
}

type DiscoveryEntry = {
  dedupeKey: string
  name: string
  website?: string | null
  locationText?: string
  sourceKind: string
}

async function logDiscoveredLeads(userId: string, runId: string, entries: DiscoveryEntry[]) {
  if (entries.length === 0) return
  const unique = new Map(entries.map((e) => [e.dedupeKey, e]))
  try {
    await db
      .insert(leadDiscoveryLog)
      .values(
        [...unique.values()].map((e) => ({
          userId,
          runId,
          dedupeKey: e.dedupeKey,
          name: e.name.slice(0, 240),
          website: e.website ?? null,
          locationText: e.locationText ?? "",
          sourceKind: e.sourceKind,
          outcome: "DISCOVERED",
        }))
      )
      .onConflictDoUpdate({
        target: [leadDiscoveryLog.userId, leadDiscoveryLog.dedupeKey],
        set: { lastSeenAt: new Date(), runId },
      })
  } catch {
    // The save_lead step still dedupes against the leads table.
  }
}

function isKnownBusiness(
  index: ExistingLeadIndex,
  input: { name: string; locationText?: string; website?: string | null }
) {
  if (
    index.keys.has(
      dedupeKeyForBusiness({
        name: input.name,
        location: input.locationText,
        website: input.website,
      })
    )
  ) {
    return true
  }
  const domain = domainOf(input.website)
  if (domain && index.domains.has(domain)) return true
  return index.names.has(`${slugify(input.name)}|${locationSlug(input.locationText || "")}`)
}

async function countRunLeads(runId: string, userId: string) {
  try {
    const rows = await db
      .select({ id: leads.id })
      .from(leads)
      .where(and(eq(leads.userId, userId), eq(leads.runId, runId)))
    return rows.length
  } catch {
    return 0
  }
}

export type AgentStepInput = {
  runId: string
  userId: string
  params: RunParams
  cursor: RunCursor
  stats: RunStats
  emit: (event: EmitEventInput) => Promise<void>
}

export type AgentStepResult = {
  cursor: RunCursor
  done: boolean
  status?: "DONE" | "FAILED" | "CANCELLED"
}

const planSchema = z.object({
  rationale: z.string().default(""),
  categories: z.array(z.string()).default([]),
  locations: z.array(z.string()).default([]),
})

async function loadOffer(userId: string) {
  const [profile] = await db
    .select()
    .from(offerProfiles)
    .where(eq(offerProfiles.userId, userId))
    .limit(1)
  if (profile) return profile
  return {
    id: "demo",
    userId,
    ...DEMO_OFFER,
    updatedAt: new Date(),
  }
}

function offerTextOf(profile: Awaited<ReturnType<typeof loadOffer>>) {
  return [
    profile.businessName,
    ...profile.offers.map((o) => `${o.name} ${o.valueProp} ${o.typicalCustomer}`),
    profile.targetNotes,
  ]
    .filter(Boolean)
    .join(" ")
}

const STAGE_PHASE: Record<string, EmitEventInput["phase"]> = {
  plan: "PLAN",
  business_osm: "SEARCH",
  business_search: "SEARCH",
  business_enrich: "SCRAPE",
  business_save: "COMPILE",
  intent_search: "SEARCH",
  intent_analyze: "ANALYZE",
  intent_save: "COMPILE",
  drafts_prep: "DRAFT",
  drafts: "DRAFT",
  critic: "ANALYZE",
  finish: "SYSTEM",
}

const PHASE_LABEL: Record<string, string> = {
  plan: "Planning queries",
  business_osm: "Searching OpenStreetMap",
  business_search: "Searching the web for businesses",
  business_enrich: "Reading public business pages",
  business_save: "Compiling business leads",
  intent_search: "Searching for public requests",
  intent_analyze: "Classifying buyer intent",
  intent_save: "Compiling buyer leads",
  drafts_prep: "Preparing drafts",
  drafts: "Drafting email and WhatsApp messages",
  critic: "Checking evidence and duplicates",
  finish: "Finishing run",
}

async function transition(
  cursor: RunCursor,
  stage: string,
  emit: (event: EmitEventInput) => Promise<void>
) {
  if (cursor.stage !== stage) {
    cursor.stage = stage
    cursor.phase = STAGE_PHASE[stage] ?? "SYSTEM"
    await emit({
      phase: STAGE_PHASE[stage] ?? "SYSTEM",
      kind: "STAGE_START",
      level: "INFO",
      message: PHASE_LABEL[stage] ?? stage,
      meta: { stage },
    })
  }
}

function mergeContacts(
  existing: BusinessCandidate["contacts"],
  incoming: NonNullable<BusinessCandidate["contacts"]>
): NonNullable<BusinessCandidate["contacts"]> {
  const map = new Map<string, NonNullable<BusinessCandidate["contacts"]>[number]>()
  for (const c of [...(existing ?? []), ...incoming]) {
    if (!c.sourceUrl || !c.normalized) continue
    const key = `${c.kind}:${c.normalized}`
    if (!map.has(key)) map.set(key, c)
  }
  return [...map.values()]
}

function contactsFromSnippet(text: string, sourceUrl: string): NonNullable<BusinessCandidate["contacts"]> {
  const out: NonNullable<BusinessCandidate["contacts"]> = []
  for (const m of text.matchAll(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g)) {
    const email = normalizeEmail(m[0])
    if (!isValidEmail(email)) continue
    out.push({
      kind: "EMAIL",
      value: email,
      normalized: email,
      label: emailLabel(email),
      sourceUrl,
      confidence: 2,
    })
  }
  for (const m of text.matchAll(/(?:\+?254[\s.-]?|0)(?:7\d{2}|1\d{2})[\s.-]?\d{3}[\s.-]?\d{3}\b/g)) {
    const phone = normalizePhone(m[0].replace(/[\s.-]/g, ""))
    if (!phone) continue
    out.push({
      kind: "PHONE",
      value: phone.e164,
      normalized: phone.e164,
      label: "unknown",
      sourceUrl,
      confidence: 2,
    })
    if (phone.kind === "mobile") {
      out.push({
        kind: "WHATSAPP",
        value: phone.e164,
        normalized: phone.e164,
        label: "unknown",
        sourceUrl,
        confidence: 2,
      })
    }
  }
  return out
}

function osmContacts(r: {
  phone?: string | null
  email?: string | null
  website?: string | null
  sourceUrl: string
}): NonNullable<BusinessCandidate["contacts"]> {
  const out: NonNullable<BusinessCandidate["contacts"]> = []
  if (r.phone) {
    const phone = normalizePhone(r.phone)
    if (phone) {
      out.push({
        kind: "PHONE",
        value: phone.e164,
        normalized: phone.e164,
        label: "unknown",
        sourceUrl: r.sourceUrl,
        confidence: 3,
      })
      if (phone.kind === "mobile") {
        out.push({
          kind: "WHATSAPP",
          value: phone.e164,
          normalized: phone.e164,
          label: "unknown",
          sourceUrl: r.sourceUrl,
          confidence: 3,
        })
      }
    }
  }
  if (r.email) {
    const email = normalizeEmail(r.email)
    if (isValidEmail(email)) {
      out.push({
        kind: "EMAIL",
        value: email,
        normalized: email,
        label: emailLabel(email),
        sourceUrl: r.sourceUrl,
        confidence: 3,
      })
    }
  }
  if (r.website) {
    const normalized = normalizeUrl(r.website)
    out.push({
      kind: "WEBSITE",
      value: normalized,
      normalized,
      label: "unknown",
      sourceUrl: r.sourceUrl,
      confidence: 4,
    })
  }
  return out
}

async function planStage(input: AgentStepInput, cursor: RunCursor, emit: ToolContext["emit"]) {
  await emit({
    phase: "PLAN",
    kind: "STAGE_START",
    level: "INFO",
    message: PHASE_LABEL.plan,
    meta: { stage: "plan" },
  })
  const offer = await loadOffer(input.userId)
  const offerText = offerTextOf(offer)
  const locations =
    input.params.locations.map((l) => l.trim()).filter(Boolean).length > 0
      ? input.params.locations.map((l) => l.trim()).filter(Boolean)
      : [offer.defaultLocation || "Nairobi"]
  const wantsBusinesses = input.params.mode === "BUSINESSES" || input.params.mode === "BOTH"
  const wantsBuyers = input.params.mode === "BUYERS" || input.params.mode === "BOTH"

  let categories: string[] = []
  if (input.params.categories.length > 0) {
    categories = input.params.categories
      .map((c) => getCategory(c)?.slug ?? TAXONOMY.find((t) => t.slug === slugify(c))?.slug)
      .filter(Boolean) as string[]
  }
  if (categories.length === 0) {
    const offered = categoriesForOffer(offerText)
    categories = offered.slice(0, 8).map((c) => c.slug)
  }

  let rationale = `Look for ${categories.length} categor${categories.length === 1 ? "y" : "ies"} across ${locations.join(" and ")}${wantsBuyers ? ", plus public posts asking for help" : ""}.`
  let llmCategories: string[] | null = null
  try {
    const taxonomyPreview = categoriesForOffer(offerText)
      .slice(0, 30)
      .map((c) => `${c.slug} (${c.name})`)
      .join(", ")
    const res = await callLLM({
      role: "planner",
      userId: input.userId,
      runId: input.runId,
      emit,
      json: true,
      maxTokens: 500,
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content:
            "You are the planning step of a lead-finding agent in Kenya. Return JSON {\"rationale\": string (one sentence), \"categories\": string[] (6 to 8 slugs), \"locations\": string[]}. Only use slugs from the provided taxonomy. Prefer categories that fit the offer profile. Keep the rationale plain and specific.",
        },
        {
          role: "user",
          content: `OFFER: ${offerText.slice(0, 1500)}\n\nMODE: ${input.params.mode}\nLOCATIONS: ${locations.join(", ")}\nFOCUS: ${input.params.focus ?? ""}\nTAXONOMY: ${taxonomyPreview}`,
        },
      ],
    })
    const parsed = parseWithSchema(res.content, planSchema)
    if (parsed.ok) {
      const valid = parsed.data.categories.filter((slug) => Boolean(getCategory(slug)))
      if (valid.length >= 3) llmCategories = valid.slice(0, 8)
      if (parsed.data.rationale) rationale = parsed.data.rationale
    }
  } catch {
    cursor.fallback = true
  }
  if (llmCategories && input.params.categories.length === 0) categories = llmCategories

  const cappedLocations = locations.slice(0, 2)
  const businessQueue: Array<{ category: string; location: string }> = []
  if (wantsBusinesses) {
    const perLocation = cappedLocations.length > 1 ? 4 : 8
    for (const loc of cappedLocations) {
      for (const slug of categories.slice(0, perLocation)) {
        if (businessQueue.length >= 8) break
        businessQueue.push({ category: slug, location: loc })
      }
    }
  }

  const searchQueue: Array<{ query: string; category: string; location: string }> = []
  if (wantsBusinesses) {
    const perLocation = cappedLocations.length > 1 ? 4 : 8
    for (const loc of cappedLocations) {
      for (const slug of categories.slice(0, perLocation)) {
        if (searchQueue.length >= 8) break
        const cat = getCategory(slug)
        if (!cat) continue
        const isKenya = loc.trim().toLowerCase() === "kenya"
        searchQueue.push({
          query: isKenya
            ? `${cat.name.split("/")[0].trim().toLowerCase()} Kenya contact`
            : `${cat.name.split("/")[0].trim().toLowerCase()} in ${loc} Kenya contact`,
          category: slug,
          location: loc,
        })
      }
    }
  }

  const intentQueue = wantsBuyers
    ? buildIntentQueries({
        offerText,
        locations: input.params.locations,
        intentKeywords: input.params.intentKeywords,
      })
        .slice(0, 10)
        .map((q) => ({
          query: q.query,
          site: q.site,
          freshnessDays: q.freshnessDays,
        }))
    : []

  cursor.plan = {
    categories: categories.slice(0, 8),
    locations: cappedLocations,
    queries: searchQueue.map((q) => q.query),
    intentQueries: intentQueue.map((q) => `${q.site ? `site:${q.site} ` : ""}${q.query}`),
    rationale,
    businessQueue,
    searchQueue,
    intentQueue,
  }
  cursor.businessQueue = businessQueue
  cursor.businessIdx = 0
  cursor.searchQueue = searchQueue
  cursor.searchIdx = 0
  cursor.candidates = []
  cursor.enrichIdx = 0
  cursor.intentQueue = intentQueue
  cursor.intentIdx = 0
  cursor.intentCandidates = []
  cursor.intentAnalyzeIdx = 0
  cursor.intentSaveDone = false
  cursor.draftQueue = []
  cursor.draftIdx = 0
  cursor.criticDone = false
  cursor.criticRounds = 0

  await emit({
    phase: "PLAN",
    kind: "THOUGHT",
    level: "INFO",
    message: rationale,
    meta: { categories: categories.slice(0, 8), locations: cappedLocations, fallback: Boolean(cursor.fallback) },
  })

  const nextStage = businessQueue.length > 0 ? "business_osm" : intentQueue.length > 0 ? "intent_search" : "drafts_prep"
  await transition(cursor, nextStage, emit)
  return cursor
}

async function businessOsmStage(input: AgentStepInput, cursor: RunCursor, ctx: ToolContext) {
  const queue = cursor.businessQueue ?? []
  const idx = cursor.businessIdx ?? 0
  if (idx >= queue.length) {
    await incrementStats(input.runId, {})
    const next = (cursor.searchQueue?.length ?? 0) > 0 ? "business_search" : "business_enrich"
    await transition(cursor, next, ctx.emit)
    return cursor
  }
  const item = queue[idx]
  const res = (await executeTool("osm_search", ctx, {
    category: item.category,
    place: item.location,
    limit: 25,
  })) as {
    ok: boolean
    error?: string
    results: Array<{
      osmId: string
      name: string
      category: string
      categorySlug: string
      locationText: string
      lat: number | null
      lng: number | null
      website?: string | null
      phone?: string | null
      email?: string | null
      address?: string | null
      sourceUrl: string
    }>
  }
  const candidates = cursor.candidates ?? []
  let found = 0
  let knownSkipped = 0
  if (!res.ok) {
    cursor.businessIdx = idx + 1
    if (cursor.businessIdx >= queue.length) {
      const next = (cursor.searchQueue?.length ?? 0) > 0 ? "business_search" : "business_enrich"
      await transition(cursor, next, ctx.emit)
    }
    return cursor
  }
  const discovered: DiscoveryEntry[] = []
  if (res.ok) {
    const existingIndex = await loadExistingLeadIndex(input.userId)
    for (const r of res.results) {
      if (!r.name || candidates.length >= 80) continue
      const locationText = titleCase(r.locationText || item.location)
      const key = r.website
        ? `business:${domainOf(r.website) ?? normalizeUrl(r.website)}`
        : `business:${slugify(r.name)}:${slugify(item.location)}`
      if (
        candidates.some(
          (c) =>
            c.key === key ||
            (c.name.toLowerCase() === r.name.toLowerCase() &&
              (c.locationText || "").toLowerCase() === item.location.toLowerCase())
        )
      ) {
        continue
      }
      if (
        isKnownBusiness(existingIndex, {
          name: r.name,
          locationText,
          website: r.website ?? null,
        }) ||
        isKnownBusiness(existingIndex, {
          name: r.name,
          locationText: item.location,
          website: r.website ?? null,
        })
      ) {
        knownSkipped++
        continue
      }
      const contactsList = osmContacts(r)
      candidates.push({
        key,
        name: r.name,
        category: r.category || getCategory(item.category)?.name || item.category,
        categorySlug: item.category,
        locationText: titleCase(r.locationText || item.location),
        lat: r.lat,
        lng: r.lng,
        website: r.website ? normalizeUrl(r.website) : null,
        phone: r.phone ?? null,
        email: r.email ?? null,
        address: r.address ?? null,
        sourceUrl: r.sourceUrl,
        sourceKind: "OSM",
        contacts: contactsList,
      })
      discovered.push({
        dedupeKey: dedupeKeyForBusiness({
          name: r.name,
          location: locationText,
          website: r.website ?? null,
        }),
        name: r.name,
        website: r.website ?? null,
        locationText,
        sourceKind: "OSM",
      })
      found++
    }
    await logDiscoveredLeads(input.userId, input.runId, discovered)
  }
  if (knownSkipped > 0) {
    await incrementStats(input.runId, { duplicates: knownSkipped })
    await ctx.emit({
      phase: "SEARCH",
      kind: "DUPLICATE",
      level: "INFO",
      message: `Already saved · ${knownSkipped} known business${knownSkipped === 1 ? "" : "es"} skipped before scraping`,
      meta: { tool: "osm_search", skippedKnown: knownSkipped, category: item.category, place: item.location },
    })
  }
  cursor.candidates = candidates
  cursor.businessIdx = idx + 1
  if (found > 0) {
    await incrementStats(input.runId, { found })
    const key = `${getCategory(item.category)?.name ?? item.category} · ${item.location}`
    cursor.coverage[key] = {
      leads: (cursor.coverage[key]?.leads ?? 0) + found,
      buyers: cursor.coverage[key]?.buyers ?? 0,
      contacts: cursor.coverage[key]?.contacts ?? 0,
    }
  }
  if (cursor.businessIdx >= queue.length) {
    const next = (cursor.searchQueue?.length ?? 0) > 0 ? "business_search" : "business_enrich"
    await transition(cursor, next, ctx.emit)
  }
  return cursor
}

const DIRECTORY_PATTERN =
  /(yellowpages|yellow pages|tripadvisor|booking\.com|safaribookings|wikipedia|yelp|glovo|jumia|kilimall|hotels\.com|expedia|facebook|instagram|linkedin|twitter|x\.com|pinterest|youtube|tiktok|businesslist|business-directory|business directory|kenyabizlist|kenya-yp|cylex|infoisinfo|justdial|foursquare|mapcarta|trip\.com|airbnb|directory|bizgo|shopika|more\.co\.ke|cottlink|kupi\.|medpages|kmhfr|ubereats|rentechdigital|estateops|yandex|kayak|quora|tiktok|google\.com\/goto|google\.com\/search|google\.co\.ke|jamii|\.co\.tz|\.co\.ug|\.rw)/i

async function businessSearchStage(input: AgentStepInput, cursor: RunCursor, ctx: ToolContext) {
  const queue = cursor.searchQueue ?? []
  const idx = cursor.searchIdx ?? 0
  if (idx >= queue.length) {
    await transition(cursor, "business_enrich", ctx.emit)
    return cursor
  }
  const item = queue[idx]
  const res = (await executeTool("search_web", ctx, {
    query: item.query,
    sites: ["co.ke"],
    maxResults: 8,
  })) as {
    ok: boolean
    results?: Array<{ title: string; url: string; snippet: string; publishedAt?: string | null }>
  }
  const candidates = cursor.candidates ?? []
  let found = 0
  let knownSkipped = 0
  const discovered: DiscoveryEntry[] = []
  if (res.ok && res.results) {
    const existingIndex = await loadExistingLeadIndex(input.userId)
    for (const r of res.results) {
      if (candidates.length >= 80) break
      if (isForbiddenUrl(r.url).forbidden) continue
      if (DIRECTORY_PATTERN.test(`${r.url} ${r.title}`)) continue
      const normalized = normalizeUrl(r.url)
      const host = domainOf(normalized)
      if (!host || candidates.some((c) => c.key === `business:${host}` || c.website === normalized)) continue
      const name =
        r.title
          .split(/\s[|\-–—]\s/)[0]
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 90) || titleCase(host.split(".")[0])
      const cat = getCategory(item.category)
      if (
        isKnownBusiness(existingIndex, {
          name,
          locationText: titleCase(item.location),
          website: normalized,
        })
      ) {
        knownSkipped++
        continue
      }
      const snippetContacts = contactsFromSnippet(r.snippet ?? "", normalized)
      candidates.push({
        key: `business:${host}`,
        name,
        category: cat?.name ?? item.category,
        categorySlug: item.category,
        locationText: titleCase(item.location),
        website: normalized,
        sourceUrl: normalized,
        sourceKind: "SEARCH",
        contacts: snippetContacts,
      })
      discovered.push({
        dedupeKey: dedupeKeyForBusiness({
          name,
          location: titleCase(item.location),
          website: normalized,
        }),
        name,
        website: normalized,
        locationText: titleCase(item.location),
        sourceKind: "SEARCH",
      })
      found++
    }
    await logDiscoveredLeads(input.userId, input.runId, discovered)
  }
  if (knownSkipped > 0) {
    await incrementStats(input.runId, { duplicates: knownSkipped })
    await ctx.emit({
      phase: "SEARCH",
      kind: "DUPLICATE",
      level: "INFO",
      message: `Already saved · ${knownSkipped} known website${knownSkipped === 1 ? "" : "s"} skipped before scraping`,
      meta: { tool: "search_web", skippedKnown: knownSkipped, category: item.category, location: item.location },
    })
  }
  cursor.candidates = candidates
  cursor.searchIdx = idx + 1
  if (found > 0) await incrementStats(input.runId, { found })
  if (cursor.searchIdx >= queue.length) {
    await transition(cursor, "business_enrich", ctx.emit)
  }
  return cursor
}

const EXTRA_PAGE_PATTERN = /(contact|about|reach|find-us|get-in-touch|our-story|team|location)/i

async function findExtraPages(pageId: string, baseUrl: string): Promise<string[]> {
  let page: typeof pages.$inferSelect | undefined
  try {
    const rows = await db.select().from(pages).where(eq(pages.id, pageId)).limit(1)
    page = rows[0]
  } catch {
    return []
  }
  if (!page) return []
  const $ = cheerio.load(page.html)
  const base = new URL(baseUrl)
  const baseHost = base.hostname.replace(/^www\./, "")
  const seen = new Set<string>()
  const contactLinks: string[] = []
  const aboutLinks: string[] = []
  $("a[href]").each((_, el) => {
    if (contactLinks.length >= 1 && aboutLinks.length >= 1) return
    const href = $(el).attr("href") ?? ""
    const label = `${$(el).text()} ${href}`
    if (!EXTRA_PAGE_PATTERN.test(label)) return
    try {
      const abs = new URL(href, baseUrl)
      if (abs.hostname.replace(/^www\./, "") !== baseHost) return
      if (/[?&](start|page|p)=\d+/i.test(abs.search)) return
      const clean = normalizeUrl(abs.toString())
      if (clean === normalizeUrl(baseUrl) || seen.has(clean)) return
      if (!/^https?:/.test(clean)) return
      seen.add(clean)
      if (/contact|reach|get-in-touch|find-us|location/i.test(label) && contactLinks.length < 1) contactLinks.push(clean)
      else if (aboutLinks.length < 1) aboutLinks.push(clean)
    } catch {
      // ignore bad link
    }
  })
  return [contactLinks[0], aboutLinks[0]].filter(Boolean) as string[]
}

const MAX_SITES_ENRICHED = 10

async function businessEnrichStage(input: AgentStepInput, cursor: RunCursor, ctx: ToolContext) {
  const candidates = cursor.candidates ?? []
  let idx = cursor.enrichIdx ?? 0
  let websiteSitesTouched = candidates.filter((c) => c.homeDone).length

  // Skip candidates that don't need web enrichment.
  while (idx < candidates.length) {
    const c = candidates[idx]
    if (!c.website || c.enriched) {
      if (!c.enriched) c.enriched = true
      idx++
      continue
    }
    if (websiteSitesTouched >= MAX_SITES_ENRICHED) {
      c.enriched = true
      idx++
      continue
    }
    break
  }
  if (idx >= candidates.length) {
    cursor.enrichIdx = candidates.length
    await transition(cursor, "business_save", ctx.emit)
    return cursor
  }

  const candidate = candidates[idx]
  if (!candidate.homeDone) websiteSitesTouched++
  const url = candidate.website!
  const fetchRes = (await executeTool("fetch_page", ctx, { url })) as {
    ok: boolean
    pageId?: string
    url?: string
    title?: string
    preview?: string
    error?: string
  }
  if (fetchRes.ok && fetchRes.pageId) {
    const checkRes = (await executeTool("check_site", ctx, { url: fetchRes.url || url })) as {
      ok: boolean
      findings?: Array<{ code: string; label: string; evidenceUrl?: string }>
    }
    const contactsRes = (await executeTool("extract_contacts", ctx, { pageId: fetchRes.pageId })) as {
      ok: boolean
      contacts?: NonNullable<BusinessCandidate["contacts"]>
    }
    candidate.contacts = mergeContacts(candidate.contacts, contactsRes.contacts ?? [])
    if (checkRes.ok && checkRes.findings) candidate.findings = checkRes.findings
    candidate.homeDone = true
    if ((candidate.contacts?.length ?? 0) === 0) {
      const extra = await findExtraPages(fetchRes.pageId, fetchRes.url || url)
      if (extra[0]) {
        const extraRes = (await executeTool("fetch_page", ctx, { url: extra[0] })) as {
          ok: boolean
          pageId?: string
        }
        if (extraRes.ok && extraRes.pageId) {
          const extraContacts = (await executeTool("extract_contacts", ctx, { pageId: extraRes.pageId })) as {
            ok: boolean
            contacts?: NonNullable<BusinessCandidate["contacts"]>
          }
          candidate.contacts = mergeContacts(candidate.contacts, extraContacts.contacts ?? [])
        }
      }
    }
  } else {
    candidate.homeDone = true
    candidate.findings = [
      {
        code: "SITE_UNREACHABLE",
        label: `Website could not be read (${fetchRes.error ?? "failed"})`,
        evidenceUrl: url,
      },
    ]
  }
  candidate.enriched = true
  cursor.enrichIdx = idx + 1
  cursor.candidates = candidates
  const qualityTarget = input.params.targetLeads ?? RUN_POLICY.qualityLeadTarget
  const contactable = candidates.filter((c) => (c.contacts?.length ?? 0) > 0).length
  if ((cursor.enrichIdx ?? 0) >= candidates.length || contactable >= qualityTarget) {
    if (contactable >= qualityTarget && (cursor.enrichIdx ?? 0) < candidates.length) {
      await ctx.emit({
        phase: "SCRAPE",
        kind: "THOUGHT",
        level: "INFO",
        message: `Target reached · ${contactable} contactable leads ready · moving to compile and save`,
        meta: { contactable, target: qualityTarget },
      })
    }
    await transition(cursor, "business_save", ctx.emit)
  }
  return cursor
}

async function businessSaveStage(input: AgentStepInput, cursor: RunCursor, ctx: ToolContext) {
  const offer = await loadOffer(input.userId)
  const offerText = offerTextOf(offer)
  const candidates = cursor.candidates ?? []

  let savedBefore = 0
  try {
    const existing = await db
      .select({ id: leads.id })
      .from(leads)
      .where(and(eq(leads.userId, input.userId), eq(leads.runId, input.runId)))
    savedBefore = existing.length
  } catch {
    savedBefore = candidates.filter((c) => c.saved && c.leadId).length
  }

  const orderedCandidates = [...candidates].sort(
    (a, b) => Number(Boolean(b.contacts?.length)) - Number(Boolean(a.contacts?.length))
  )

  const saveOne = async (candidate: (typeof candidates)[number]) => {
    if (candidate.saved || candidate.duplicate || candidate.suppressed) return
    const findings =
      candidate.findings && candidate.findings.length > 0
        ? candidate.findings
        : siteAuditFromMetadata({ url: candidate.sourceUrl, website: candidate.website })
    const contactsList = candidate.contacts ?? []
    const fitScore = scoreFit({
      findings,
      offerText,
      category: candidate.category,
      hasWebsite: Boolean(candidate.website),
      hasContact: contactsList.length > 0,
    })
    const whyFit = reasonForFit({
      findings,
      category: candidate.category,
      location: candidate.locationText,
      hasWebsite: Boolean(candidate.website),
      hasContact: contactsList.length > 0,
      offerText,
    })
    candidate.fitScore = fitScore
    candidate.whyFit = whyFit
    const res = (await executeTool("save_lead", ctx, {
      type: "BUSINESS",
      name: candidate.name,
      category: candidate.category,
      description: candidate.address ?? "",
      locationText: candidate.locationText,
      lat: candidate.lat ?? null,
      lng: candidate.lng ?? null,
      website: candidate.website ?? null,
      sourceUrl: candidate.sourceUrl,
      sourceKind: candidate.sourceKind,
      fitScore,
      intentScore: 0,
      findings,
      whyFit,
      contacts: contactsList.map((c) => ({
        kind: c.kind,
        value: c.value,
        normalized: c.normalized,
        label: c.label,
        sourceUrl: c.sourceUrl,
        confidence: c.confidence,
      })),
      dedupeKey: dedupeKeyForBusiness({
        name: candidate.name,
        location: candidate.locationText,
        website: candidate.website,
      }),
    })) as { ok: boolean; leadId?: string; duplicate?: boolean; suppressed?: boolean }
    candidate.saved = true
    if (res.duplicate) candidate.duplicate = true
    if (res.suppressed) candidate.suppressed = true
    if (res.ok && res.leadId) {
      candidate.leadId = res.leadId
      savedBefore++
    }
  }

  const qualityTarget = input.params.targetLeads ?? RUN_POLICY.qualityLeadTarget
  // Prefer actionable leads with a sourced contact, stopping discovery at the quality target.
  for (const candidate of orderedCandidates) {
    if ((candidate.contacts?.length ?? 0) === 0) continue
    if (savedBefore >= qualityTarget) break
    await saveOne(candidate)
  }
  // Never finish a hunt empty just because no contacts were found: keep the best businesses with honest "no contact found".
  if (savedBefore === 0) {
    for (const candidate of orderedCandidates) {
      if ((candidate.contacts?.length ?? 0) > 0) continue
      await saveOne(candidate)
      if (savedBefore >= Math.min(5, qualityTarget)) break
    }
  }

  cursor.candidates = candidates
  if (savedBefore >= qualityTarget) {
    await ctx.emit({
      phase: "COMPILE",
      kind: "THOUGHT",
      level: "SUCCESS",
      message: `Target reached · ${savedBefore} qualified leads saved · stopping discovery`,
      meta: { qualifiedLeads: savedBefore, target: qualityTarget },
    })
  }
  const callIntent =
    (input.params.mode === "BUYERS" || input.params.mode === "BOTH") &&
    (cursor.intentQueue?.length ?? 0) > 0 &&
    (input.params.mode === "BUYERS" || savedBefore < qualityTarget)
  if (callIntent) {
    await transition(cursor, "intent_search", ctx.emit)
  } else {
    await transition(cursor, "drafts_prep", ctx.emit)
  }
  return cursor
}

const INTENT_SKIP_PATTERN =
  /(yellowpages|yellow pages|tripadvisor|booking\.com|wikipedia|yelp|glovo|jumia|kilimall|hotels\.com|expedia|facebook\.com\/pages|instagram|pinterest|youtube|tiktok|businesslist|business-directory|business directory|kenyabizlist|kenya-yp|cylex|infoisinfo|justdial|foursquare|mapcarta|trip\.com|airbnb|directory|bizgo|shopika|more\.co\.ke|cottlink|kupi\.|medpages|kmhfr|ubereats|rentechdigital|estateops|upwork|fiverr|freelancer|indeed|brightermonday|fuzu|glassdoor|linkedin\.com\/jobs|google\.com\/goto|google\.com\/search|google\.co\.ke|jamii|\.co\.tz|\.co\.ug|\.rw)/i

function looksLikePublicPost(platform: string, url: string, title: string) {
  if (/\b(top \d+|best \d+|list of|\d+ best|\d+ top|companies in|developers in|agencies in)\b/i.test(title)) return false
  if (INTENT_SKIP_PATTERN.test(url)) return false
  if (platform === "X") return /\/status\//i.test(url)
  if (platform === "FACEBOOK") return /\/(posts|permalink|groups\/[^/]+\/(posts|permalink))\//i.test(url) || /story\.php|watch\/\?v=/i.test(url)
  if (platform === "REDDIT") return /\/comments\//i.test(url)
  if (platform === "LINKEDIN") return /\/(posts|feed\/update|pulse)\//i.test(url)
  if (platform === "WEB") {
    if (
      /\b(why |how to|guide|top \d+|best \d+|list of|pricing|price list|near me|for small businesses|company|agency|services|review|in \d{4}|vs)\b/i.test(
        `${title} ${url}`
      )
    ) {
      return false
    }
  }
  return true
}

async function intentSearchStage(input: AgentStepInput, cursor: RunCursor, ctx: ToolContext) {
  const queue = cursor.intentQueue ?? []
  const idx = cursor.intentIdx ?? 0
  if (idx >= queue.length) {
    await transition(cursor, "intent_analyze", ctx.emit)
    return cursor
  }
  const batch = queue.slice(idx, idx + 2)
  const candidates = cursor.intentCandidates ?? []
  const existingIndex = await loadExistingLeadIndex(input.userId)
  let knownSkipped = 0
  let found = 0
  const discovered: DiscoveryEntry[] = []
  for (const item of batch) {
    const res = (await executeTool("search_web", ctx, {
      query: item.query,
      sites: item.site ? [item.site] : undefined,
      freshnessDays: item.freshnessDays ?? 7,
      maxResults: 6,
    })) as {
      ok: boolean
      results?: Array<{ title: string; url: string; snippet: string; publishedAt?: string | null }>
    }
    if (!res.ok || !res.results) continue
    let addedForQuery = 0
    for (const r of res.results) {
      if (addedForQuery >= 4 || candidates.length >= 24) break
      const url = normalizeUrl(r.url)
      if (candidates.some((c) => c.url === url)) continue
      const platform = platformFromUrl(url)
      const snippet = (r.snippet || r.title || "").slice(0, 600)
      if (!snippet.trim()) continue
      if (!looksLikePublicPost(platform, url, r.title || "")) continue
      const knownKey = dedupeKeyForIntent({ postUrl: url, excerpt: snippet, handle: extractHandle(`${r.title} ${snippet}`), platform })
      if (
        existingIndex.keys.has(knownKey) ||
        existingIndex.postUrls.has(url) ||
        existingIndex.postUrls.has(dedupeKeyForIntent({ postUrl: url }))
      ) {
        knownSkipped++
        continue
      }
      candidates.push({
        key: `intent:${url}`,
        title: (r.title || "Public post").slice(0, 180),
        snippet,
        url,
        platform,
        postedAt: parseDateSafe(r.publishedAt),
      })
      discovered.push({
        dedupeKey: knownKey,
        name: (r.title || "Public post").slice(0, 180),
        website: null,
        locationText: "",
        sourceKind: "SEARCH",
      })
      addedForQuery++
      found++
    }
  }
  await logDiscoveredLeads(input.userId, input.runId, discovered)
  if (knownSkipped > 0) {
    await incrementStats(input.runId, { duplicates: knownSkipped })
    await ctx.emit({
      phase: "SEARCH",
      kind: "DUPLICATE",
      level: "INFO",
      message: `Already saved · ${knownSkipped} known public post${knownSkipped === 1 ? "" : "s"} skipped before classifying`,
      meta: { tool: "search_web", skippedKnown: knownSkipped },
    })
  }
  cursor.intentIdx = idx + batch.length
  cursor.intentCandidates = candidates
  if (found > 0) await incrementStats(input.runId, { found })
  if ((cursor.intentIdx ?? 0) >= queue.length) {
    await transition(cursor, "intent_analyze", ctx.emit)
  }
  return cursor
}

function parseDateSafe(value?: string | null): string | null {
  if (!value) return null
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return null
  return d.toISOString()
}

async function intentAnalyzeStage(input: AgentStepInput, cursor: RunCursor, ctx: ToolContext) {
  const candidates = cursor.intentCandidates ?? []
  let idx = cursor.intentAnalyzeIdx ?? 0
  while (idx < candidates.length && candidates[idx].analyzed) idx++
  if (idx >= candidates.length) {
    cursor.intentAnalyzeIdx = candidates.length
    await transition(cursor, "intent_save", ctx.emit)
    return cursor
  }
  const batch = candidates.slice(idx, idx + 4)
  for (const candidate of batch) {
    if (candidate.analyzed) continue
    const classification = (await executeTool("classify_intent", ctx, {
      text: `${candidate.title}. ${candidate.snippet}`,
      url: candidate.url,
      platform: candidate.platform,
      postedAt: candidate.postedAt,
    })) as {
      ok: boolean
      seeking?: boolean
      service?: string
      location?: string
      urgency?: "low" | "medium" | "high"
      score?: number
      reason?: string
      isProvider?: boolean
    }
    candidate.analyzed = true
    candidate.classification = {
      seeking: Boolean(classification.seeking),
      service: classification.service ?? "",
      location: classification.location ?? "",
      urgency: classification.urgency ?? "medium",
      score: classification.score ?? 0,
      reason: classification.reason ?? "",
      isProvider: Boolean(classification.isProvider),
    }
    candidate.accepted =
      Boolean(candidate.classification.seeking) &&
      !candidate.classification.isProvider &&
      candidate.classification.score >= 60
  }
  cursor.intentCandidates = candidates
  cursor.intentAnalyzeIdx = idx + batch.length
  if ((cursor.intentAnalyzeIdx ?? 0) >= candidates.length) {
    await transition(cursor, "intent_save", ctx.emit)
  }
  return cursor
}

function extractHandle(text: string): string | null {
  const m = text.match(/@([A-Za-z0-9_]{2,30})/)
  return m ? m[1] : null
}

async function intentSaveStage(input: AgentStepInput, cursor: RunCursor, ctx: ToolContext) {
  const candidates = cursor.intentCandidates ?? []
  let qualified = await countRunLeads(input.runId, input.userId)
  const qualityTarget = input.params.targetLeads ?? RUN_POLICY.qualityLeadTarget
  for (const candidate of candidates) {
    if (!candidate.accepted || candidate.saved) continue
    if (qualified >= qualityTarget) break
    const cls = candidate.classification!
    const combined = `${candidate.title}. ${candidate.snippet}`
    const handle = extractHandle(combined)
    const postContacts = contactsFromSnippet(combined, candidate.url)
    const contactsInput =
      postContacts.length > 0
        ? postContacts
        : [
            {
              kind: "PLATFORM_DM" as const,
              value: candidate.url,
              normalized: candidate.url,
              label: "unknown" as const,
              sourceUrl: candidate.url,
              confidence: 4,
            },
          ]
    const platformName = candidate.platform.replace("_", " ").toLowerCase()
    const name =
      handle
        ? `@${handle}`
        : candidate.title.replace(/\s+/g, " ").trim().slice(0, 90) || `Post on ${platformName}`
    const locationText = cls.location || input.params.locations[0] || "Kenya"
    const fitScore = 70
    const whyFit = `Public request seen on ${platformName}${cls.location ? ` (${cls.location})` : ""}: ${cls.reason}`
    const res = (await executeTool("save_lead", ctx, {
      type: "INTENT",
      name,
      category: cls.service || "Service request",
      description: candidate.snippet,
      locationText,
      website: null,
      sourceUrl: candidate.url,
      sourceKind: "SEARCH",
      platform: candidate.platform,
      postUrl: candidate.url,
      postExcerpt: candidate.snippet.slice(0, 500),
      postedAt: candidate.postedAt ?? null,
      authorHandle: handle,
      fitScore,
      intentScore: Math.round(cls.score),
      findings: [
        {
          code: "PUBLIC_REQUEST",
          label: cls.reason || "Publicly asking for a service like the offer",
          evidenceUrl: candidate.url,
        },
      ],
      whyFit,
      contacts: contactsInput,
      dedupeKey: dedupeKeyForIntent({
        postUrl: candidate.url,
        excerpt: candidate.snippet,
        handle,
        platform: candidate.platform,
      }),
    })) as { ok: boolean; leadId?: string; duplicate?: boolean; suppressed?: boolean }
    candidate.saved = true
    if (res.ok && res.leadId) {
      candidate.leadId = res.leadId
      qualified++
    }
  }
  cursor.intentCandidates = candidates
  cursor.intentSaveDone = true
  if (qualified >= qualityTarget) {
    await ctx.emit({
      phase: "COMPILE",
      kind: "THOUGHT",
      level: "SUCCESS",
      message: `Target reached · ${qualified} qualified leads saved · stopping discovery`,
      meta: { qualifiedLeads: qualified, target: qualityTarget },
    })
  }
  await transition(cursor, "drafts_prep", ctx.emit)
  return cursor
}

async function draftsPrepStage(input: AgentStepInput, cursor: RunCursor, ctx: ToolContext) {
  const leadRows = await db
    .select({ id: leads.id, type: leads.type, createdAt: leads.firstSeenAt })
    .from(leads)
    .where(and(eq(leads.userId, input.userId), eq(leads.runId, input.runId)))
    .orderBy(asc(leads.firstSeenAt))
  const queue = leadRows.map((l) => l.id)
  cursor.draftQueue = queue
  cursor.draftIdx = 0
  if (queue.length === 0) {
    await transition(cursor, "critic", ctx.emit)
    return cursor
  }
  await transition(cursor, "drafts", ctx.emit)
  return cursor
}

async function draftsStage(input: AgentStepInput, cursor: RunCursor, ctx: ToolContext) {
  const queue = cursor.draftQueue ?? []
  const idx = cursor.draftIdx ?? 0
  if (idx >= queue.length) {
    await transition(cursor, "critic", ctx.emit)
    return cursor
  }
  const batch = queue.slice(idx, idx + 2)
  for (const leadId of batch) {
    const existing = await db
      .select({ id: drafts.id })
      .from(drafts)
      .where(eq(drafts.leadId, leadId))
      .limit(1)
    if (existing.length > 0) continue
    await executeTool("draft_messages", ctx, { leadId })
  }
  cursor.draftIdx = idx + batch.length
  if ((cursor.draftIdx ?? 0) >= queue.length) {
    await transition(cursor, "critic", ctx.emit)
  }
  return cursor
}

async function criticStage(input: AgentStepInput, cursor: RunCursor, ctx: ToolContext) {
  if (cursor.criticDone) {
    await transition(cursor, "finish", ctx.emit)
    return cursor
  }
  const leadRows = await db
    .select()
    .from(leads)
    .where(and(eq(leads.userId, input.userId), eq(leads.runId, input.runId)))
  const issues: string[] = []
  let contactsSourced = 0
  let businessWithContact = 0
  let businessCount = 0
  for (const lead of leadRows) {
    const cs = await db.select().from(contacts).where(eq(contacts.leadId, lead.id))
    if (cs.length > 0) contactsSourced++
    if (lead.type === "BUSINESS") {
      businessCount++
      if (cs.length > 0) businessWithContact++
    }
    if (cs.some((c) => !c.sourceUrl)) issues.push(`${lead.name} has a contact without a source URL`)
    if (!lead.whyFit || lead.whyFit.length < 15) issues.push(`${lead.name} is missing a specific fit reason`)
    if (lead.type === "INTENT") {
      if (!lead.postUrl) issues.push(`${lead.name} intent lead is missing a post URL`)
      if (lead.intentScore < 60) issues.push(`${lead.name} intent score below 60`)
    }
  }
  const rounds = (cursor.criticRounds ?? 0) + 1
  cursor.criticRounds = rounds

  const contactRatio = businessCount > 0 ? businessWithContact / businessCount : 1
  if (
    issues.length > 0 &&
    rounds <= 2 &&
    businessCount > 0 &&
    contactRatio < 0.5 &&
    (cursor.candidates ?? []).some((c) => c.website && !c.enriched)
  ) {
    await ctx.emit({
      phase: "ANALYZE",
      kind: "CRITIC_VERDICT",
      level: "WARN",
      message: `Critic · ${issues.length} issue${issues.length === 1 ? "" : "s"} · returning for another contact pass`,
      meta: { round: rounds, issues },
    })
    await transition(cursor, "business_enrich", ctx.emit)
    return cursor
  }

  await ctx.emit({
    phase: "ANALYZE",
    kind: "CRITIC_VERDICT",
    level: issues.length ? "WARN" : "SUCCESS",
    message:
      issues.length > 0
        ? `Critic · ${issues.length} issue${issues.length === 1 ? "" : "s"} noted · ${businessWithContact}/${businessCount} businesses have sourced contacts`
        : `Critic · OK · ${leadRows.length} leads checked · every contact has a source · no suppressed or duplicate leads`,
    meta: {
      round: rounds,
      leads: leadRows.length,
      contactsSourced,
      businessWithContact,
      businessCount,
      issues: issues.slice(0, 10),
    },
  })
  cursor.criticDone = true
  await transition(cursor, "finish", ctx.emit)
  return cursor
}

async function finishStage(input: AgentStepInput, cursor: RunCursor, ctx: ToolContext) {
  const leadRows = await db
    .select({ type: leads.type })
    .from(leads)
    .where(and(eq(leads.userId, input.userId), eq(leads.runId, input.runId)))
  const businesses = leadRows.filter((l) => l.type === "BUSINESS").length
  const buyers = leadRows.filter((l) => l.type === "INTENT").length
  const summary =
    leadRows.length === 0
      ? `No matching leads were found in this run. Sources were checked; try another location or broader categories.`
      : `Run complete · ${businesses} business lead${businesses === 1 ? "" : "s"} · ${buyers} buyer lead${buyers === 1 ? "" : "s"} · ${input.stats.searches} searches · ${input.stats.pages} pages read${input.stats.errors ? ` · ${input.stats.errors} errors` : ""}.`
  cursor.finishedReason = summary
  await ctx.emit({
    phase: "SYSTEM",
    kind: "RUN_DONE",
    level: leadRows.length > 0 ? "SUCCESS" : "EMPTY",
    message: summary,
    meta: {
      businesses,
      buyers,
      leads: leadRows.length,
      stats: input.stats,
      coverage: cursor.coverage,
      fallback: Boolean(cursor.fallback),
      at: new Date().toISOString(),
    },
  })
  return { cursor, done: true, status: "DONE" as const }
}

export async function runAgentStep(input: AgentStepInput): Promise<AgentStepResult> {
  const cursor: RunCursor = structuredClone(input.cursor)
  const ctx: ToolContext = {
    runId: input.runId,
    userId: input.userId,
    emit: input.emit,
  }
  switch (cursor.stage) {
    case "plan":
      await planStage(input, cursor, ctx.emit)
      return { cursor, done: false }
    case "business_osm":
      await businessOsmStage(input, cursor, ctx)
      return { cursor, done: false }
    case "business_search":
      await businessSearchStage(input, cursor, ctx)
      return { cursor, done: false }
    case "business_enrich":
      await businessEnrichStage(input, cursor, ctx)
      return { cursor, done: false }
    case "business_save":
      await businessSaveStage(input, cursor, ctx)
      return { cursor, done: false }
    case "intent_search":
      await intentSearchStage(input, cursor, ctx)
      return { cursor, done: false }
    case "intent_analyze":
      await intentAnalyzeStage(input, cursor, ctx)
      return { cursor, done: false }
    case "intent_save":
      await intentSaveStage(input, cursor, ctx)
      return { cursor, done: false }
    case "drafts_prep":
      await draftsPrepStage(input, cursor, ctx)
      return { cursor, done: false }
    case "drafts":
      await draftsStage(input, cursor, ctx)
      return { cursor, done: false }
    case "critic":
      await criticStage(input, cursor, ctx)
      return { cursor, done: false }
    case "finish":
      return finishStage(input, cursor, ctx)
    default:
      await transition(cursor, "plan", ctx.emit)
      return { cursor, done: false }
  }
}

export function normalizeBusinessCandidateKey(c: BusinessCandidate) {
  return dedupeKeyForBusiness({ name: c.name, location: c.locationText, website: c.website })
}

export function normalizeSuppressionForTest(kind: "DOMAIN" | "EMAIL" | "PHONE" | "HANDLE", value: string) {
  return normalizeSuppressionValue(kind, value)
}

export function parseIntentCandidateForTest(c: IntentCandidate) {
  return { platform: platformFromUrl(c.url), host: hostOf(c.url), brand: BRAND.name }
}
