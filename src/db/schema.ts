import {
  bigserial,
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core"
import { createId } from "@paralleldrive/cuid2"

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => createId())

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()

/* ----------------------------- Better Auth ----------------------------- */

export const user = pgTable("user", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const session = pgTable("session", {
  id: id(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
})

export const account = pgTable("account", {
  id: id(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  password: text("password"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const verification = pgTable("verification", {
  id: id(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

/* ----------------------------- Product ----------------------------- */

export type OfferService = {
  name: string
  valueProp: string
  typicalCustomer: string
  priceHint?: string
}

export const offerProfiles = pgTable(
  "offer_profiles",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    displayName: text("display_name").notNull().default(""),
    businessName: text("business_name").notNull().default(""),
    offers: jsonb("offers").$type<OfferService[]>().notNull().default([]),
    targetNotes: text("target_notes").notNull().default(""),
    tone: text("tone").$type<"warm" | "direct" | "formal">().notNull().default("warm"),
    languages: text("languages").array().notNull().default(["en"]),
    signature: text("signature").notNull().default(""),
    defaultLocation: text("default_location").notNull().default("Nairobi"),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("offer_profiles_user_idx").on(t.userId)]
)

export const watches = pgTable("watches", {
  id: id(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  mode: text("mode").$type<"BUSINESSES" | "BUYERS" | "BOTH">().notNull().default("BOTH"),
  locations: text("locations").array().notNull().default([]),
  categories: text("categories").array().notNull().default([]),
  focusText: text("focus_text").notNull().default(""),
  intentKeywords: text("intent_keywords").array().notNull().default([]),
  enabled: boolean("enabled").notNull().default(true),
  frequency: text("frequency")
    .$type<"DAILY" | "TWICE_DAILY" | "WEEKLY">()
    .notNull()
    .default("DAILY"),
  lastRunAt: timestamp("last_run_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export type RunStats = {
  steps: number
  searches: number
  pages: number
  leads: number
  contacts: number
  errors: number
  llmCalls: number
  tokens: number
  skipped: number
  duplicates: number
  found: number
  read: number
  hasContact: number
  deduped: number
  saved: number
  rateLimited: number
  modelFallbacks: number
}

export type RunParams = {
  locations: string[]
  categories: string[]
  focus?: string
  targetLeads?: number
  mode: "BUSINESSES" | "BUYERS" | "BOTH"
  intentKeywords?: string[]
}

export type AgentMessage = {
  role: "system" | "user" | "assistant" | "tool"
  content: string
  tool_call_id?: string
  name?: string
  tool_calls?: Array<{
    id: string
    type: "function"
    function: { name: string; arguments: string }
  }>
}

export type BusinessCandidate = {
  key: string
  name: string
  category: string
  categorySlug: string
  locationText: string
  lat?: number | null
  lng?: number | null
  website?: string | null
  phone?: string | null
  email?: string | null
  address?: string | null
  sourceUrl: string
  sourceKind: "OSM" | "PLACES" | "SEARCH" | "SITE" | "MANUAL"
  contacts?: Array<{
    kind: "EMAIL" | "PHONE" | "WHATSAPP" | "WEBSITE" | "FACEBOOK" | "INSTAGRAM" | "X" | "LINKEDIN" | "FORM" | "PLATFORM_DM"
    value: string
    normalized: string
    label: "generic" | "sales" | "owner" | "unknown"
    sourceUrl: string
    confidence: number
  }>
  findings?: Finding[]
  fitScore?: number
  whyFit?: string
  enriched?: boolean
  homeDone?: boolean
  sitePages?: string[]
  saved?: boolean
  leadId?: string
  duplicate?: boolean
  suppressed?: boolean
}

export type IntentCandidate = {
  key: string
  title: string
  snippet: string
  url: string
  platform: "X" | "FACEBOOK" | "REDDIT" | "LINKEDIN" | "WEB" | "WHATSAPP_PASTE" | "OTHER"
  postedAt?: string | null
  analyzed?: boolean
  classification?: {
    seeking: boolean
    service: string
    location: string
    urgency: "low" | "medium" | "high"
    score: number
    reason: string
    isProvider: boolean
  }
  accepted?: boolean
  saved?: boolean
  leadId?: string
}

export type RunCursor = {
  messages: AgentMessage[]
  plan?: {
    categories: string[]
    locations: string[]
    queries: string[]
    intentQueries: string[]
    rationale?: string
    businessQueue?: Array<{ category: string; location: string }>
    searchQueue?: Array<{ query: string; category: string; location: string }>
    intentQueue?: Array<{ query: string; site?: string; freshnessDays: number }>
  }
  stage: string
  phase?: string
  step: number
  toolCalls: number
  coverage: Record<string, { leads: number; buyers: number; contacts: number }>
  businessQueue?: Array<{ category: string; location: string }>
  businessIdx?: number
  searchQueue?: Array<{ query: string; category: string; location: string }>
  searchIdx?: number
  candidates?: BusinessCandidate[]
  enrichIdx?: number
  detailIdx?: number
  intentQueue?: Array<{ query: string; site?: string; freshnessDays: number }>
  intentIdx?: number
  intentCandidates?: IntentCandidate[]
  intentAnalyzeIdx?: number
  intentSaveDone?: boolean
  draftQueue?: string[]
  draftIdx?: number
  criticDone?: boolean
  currentLeadId?: string
  criticRounds?: number
  retries?: Record<string, number>
  fallback?: boolean
  startedAt?: string
  finishedReason?: string
  lastBudget?: string
}

export const runs = pgTable(
  "runs",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    watchId: text("watch_id").references(() => watches.id, { onDelete: "set null" }),
    trigger: text("trigger").$type<"MANUAL" | "WATCH" | "TICK">().notNull().default("MANUAL"),
    mode: text("mode").$type<"BUSINESSES" | "BUYERS" | "BOTH">().notNull().default("BUSINESSES"),
    params: jsonb("params").$type<RunParams>().notNull(),
    status: text("status")
      .$type<"QUEUED" | "RUNNING" | "DONE" | "FAILED" | "CANCELLED">()
      .notNull()
      .default("QUEUED"),
    cursor: jsonb("cursor").$type<RunCursor>().notNull().default({
      messages: [],
      stage: "plan",
      step: 0,
      toolCalls: 0,
      coverage: {},
    }),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    leaseId: text("lease_id"),
    nextSeq: integer("next_seq").notNull().default(0),
    stats: jsonb("stats").$type<RunStats>().notNull().default({
      steps: 0,
      searches: 0,
      pages: 0,
      leads: 0,
      contacts: 0,
      errors: 0,
      llmCalls: 0,
      tokens: 0,
      skipped: 0,
      duplicates: 0,
      found: 0,
      read: 0,
      hasContact: 0,
      deduped: 0,
      saved: 0,
      rateLimited: 0,
      modelFallbacks: 0,
    }),
    error: text("error"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("runs_user_status_idx").on(t.userId, t.status)]
)

export const runEvents = pgTable(
  "run_events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    runId: text("run_id")
      .notNull()
      .references(() => runs.id, { onDelete: "cascade" }),
    seq: integer("seq").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    phase: text("phase")
      .$type<"PLAN" | "SEARCH" | "SCRAPE" | "ANALYZE" | "COMPILE" | "DRAFT" | "SYSTEM">()
      .notNull(),
    kind: text("kind").notNull(),
    level: text("level").$type<"INFO" | "SUCCESS" | "EMPTY" | "WARN" | "ERROR">().notNull(),
    message: text("message").notNull(),
    meta: jsonb("meta").$type<Record<string, unknown>>().notNull().default({}),
  },
  (t) => [
    uniqueIndex("run_events_run_seq_idx").on(t.runId, t.seq),
    index("run_events_run_idx").on(t.runId, t.seq),
  ]
)

export type Finding = { code: string; label: string; evidenceUrl?: string }

export const leads = pgTable(
  "leads",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    runId: text("run_id").references(() => runs.id, { onDelete: "set null" }),
    type: text("type").$type<"BUSINESS" | "INTENT">().notNull(),
    name: text("name").notNull(),
    category: text("category").notNull().default(""),
    description: text("description").notNull().default(""),
    locationText: text("location_text").notNull().default(""),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    website: text("website"),
    sourceUrl: text("source_url").notNull(),
    sourceKind: text("source_kind")
      .$type<"OSM" | "PLACES" | "SEARCH" | "SITE" | "MANUAL">()
      .notNull(),
    platform: text("platform")
      .$type<"X" | "FACEBOOK" | "REDDIT" | "LINKEDIN" | "WEB" | "WHATSAPP_PASTE" | "OTHER">(),
    postUrl: text("post_url"),
    postExcerpt: text("post_excerpt"),
    postedAt: timestamp("posted_at", { withTimezone: true }),
    authorHandle: text("author_handle"),
    fitScore: integer("fit_score").notNull().default(0),
    intentScore: integer("intent_score").notNull().default(0),
    findings: jsonb("findings").$type<Finding[]>().notNull().default([]),
    whyFit: text("why_fit").notNull().default(""),
    status: text("status")
      .$type<"NEW" | "DRAFTED" | "CONTACTED" | "REPLIED" | "WON" | "SKIP">()
      .notNull()
      .default("NEW"),
    notes: text("notes").notNull().default(""),
    dedupeKey: text("dedupe_key").notNull(),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("leads_user_dedupe_idx").on(t.userId, t.dedupeKey),
    index("leads_user_type_idx").on(t.userId, t.type),
    index("leads_run_idx").on(t.runId),
  ]
)

export const leadDiscoveryLog = pgTable(
  "lead_discovery_log",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    dedupeKey: text("dedupe_key").notNull(),
    name: text("name").notNull(),
    website: text("website"),
    locationText: text("location_text").notNull().default(""),
    sourceKind: text("source_kind").notNull().default("SEARCH"),
    outcome: text("outcome").notNull().default("DISCOVERED"),
    runId: text("run_id"),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("lead_discovery_user_dedupe_idx").on(t.userId, t.dedupeKey),
    index("lead_discovery_user_idx").on(t.userId),
  ]
)

export const contacts = pgTable("contacts", {
  id: id(),
  leadId: text("lead_id")
    .notNull()
    .references(() => leads.id, { onDelete: "cascade" }),
  kind: text("kind")
    .$type<
      "EMAIL" | "PHONE" | "WHATSAPP" | "WEBSITE" | "FACEBOOK" | "INSTAGRAM" | "X" | "LINKEDIN" | "FORM" | "PLATFORM_DM"
    >()
    .notNull(),
  value: text("value").notNull(),
  normalized: text("normalized").notNull(),
  label: text("label").$type<"generic" | "sales" | "owner" | "unknown">().notNull().default("unknown"),
  sourceUrl: text("source_url").notNull(),
  confidence: integer("confidence").notNull().default(3),
  foundAt: timestamp("found_at", { withTimezone: true }).notNull().defaultNow(),
})

export const drafts = pgTable(
  "drafts",
  {
    id: id(),
    leadId: text("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    channel: text("channel").$type<"EMAIL" | "WHATSAPP">().notNull(),
    language: text("language").notNull().default("en"),
    tone: text("tone").notNull().default("warm"),
    subject: text("subject"),
    body: text("body").notNull(),
    model: text("model").notNull().default("template"),
    version: integer("version").notNull().default(1),
    createdAt: createdAt(),
  },
  (t) => [index("drafts_lead_idx").on(t.leadId)]
)

export const leadEvents = pgTable("lead_events", {
  id: id(),
  leadId: text("lead_id")
    .notNull()
    .references(() => leads.id, { onDelete: "cascade" }),
  from: text("from"),
  to: text("to").notNull(),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  note: text("note"),
})

export const suppressions = pgTable("suppressions", {
  id: id(),
  userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
  kind: text("kind").$type<"DOMAIN" | "EMAIL" | "PHONE" | "HANDLE">().notNull(),
  value: text("value").notNull(),
  reason: text("reason").notNull().default(""),
  createdAt: createdAt(),
})

export const modelProviders = pgTable("model_providers", {
  id: id(),
  key: text("key").notNull().unique(),
  label: text("label").notNull(),
  baseUrl: text("base_url").notNull(),
  apiKeyEnv: text("api_key_env").notNull(),
  supportsTools: boolean("supports_tools").notNull().default(true),
  supportsJson: boolean("supports_json").notNull().default(true),
  enabled: boolean("enabled").notNull().default(true),
})

export type FreeLimits = {
  rpm?: number
  rpd?: number
  tpm?: number
  tpd?: number
}

export const modelRegistry = pgTable(
  "model_registry",
  {
    id: id(),
    provider: text("provider").notNull(),
    modelId: text("model_id").notNull(),
    label: text("label").notNull(),
    enabled: boolean("enabled").notNull().default(true),
    supportsTools: boolean("supports_tools").notNull().default(true),
    supportsJson: boolean("supports_json").notNull().default(true),
    context: integer("context").notNull().default(131072),
    freeLimits: jsonb("free_limits").$type<FreeLimits>().notNull().default({}),
    notes: text("notes").notNull().default(""),
    lastTestedAt: timestamp("last_tested_at", { withTimezone: true }),
    lastStatus: text("last_status").notNull().default("untested"),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("model_registry_provider_model_idx").on(t.provider, t.modelId)]
)

export const modelUsage = pgTable(
  "model_usage",
  {
    id: id(),
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    day: text("day").notNull(),
    requests: integer("requests").notNull().default(0),
    tokensIn: integer("tokens_in").notNull().default(0),
    tokensOut: integer("tokens_out").notNull().default(0),
    rateLimited: integer("rate_limited").notNull().default(0),
    failures: integer("failures").notNull().default(0),
  },
  (t) => [uniqueIndex("model_usage_unique_idx").on(t.userId, t.provider, t.model, t.day)]
)

export const searchUsage = pgTable(
  "search_usage",
  {
    id: id(),
    provider: text("provider").notNull(),
    period: text("period").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [uniqueIndex("search_usage_unique_idx").on(t.provider, t.period)]
)

export const userSettings = pgTable("user_settings", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  digestEnabled: boolean("digest_enabled").notNull().default(true),
  digestLocalTime: text("digest_local_time").notNull().default("07:00"),
  digestSkipIfEmpty: boolean("digest_skip_if_empty").notNull().default(true),
  timezone: text("timezone").notNull().default("Africa/Nairobi"),
  limits: jsonb("limits").$type<UserLimits>().notNull().default({
    manualRunsPerDay: 10,
    activeRuns: 1,
    maxStepsPerRun: 40,
    maxSearchesPerRun: 25,
    maxPagesPerRun: 60,
    maxLlmCallsPerRun: 80,
    maxWallMinutesPerRun: 12,
    draftGenerationsPerDay: 40,
    dailySearches: 120,
  }),
  animationSpeed: text("animation_speed").$type<"1x" | "2x" | "off">().notNull().default("1x"),
  modelRoles: jsonb("model_roles").$type<Record<string, string[]>>().notNull().default({}),
  updatedAt: updatedAt(),
})

export type UserLimits = {
  manualRunsPerDay: number
  activeRuns: number
  maxStepsPerRun: number
  maxSearchesPerRun: number
  maxPagesPerRun: number
  maxLlmCallsPerRun: number
  maxWallMinutesPerRun: number
  draftGenerationsPerDay: number
  dailySearches: number
}

export const digests = pgTable(
  "digests",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    localDate: text("local_date").notNull(),
    leadCount: integer("lead_count").notNull().default(0),
    status: text("status")
      .$type<"SENT" | "SKIPPED" | "FAILED" | "PREVIEW">()
      .notNull()
      .default("SENT"),
    resendId: text("resend_id"),
    recipient: text("recipient"),
    reportData: jsonb("report_data").$type<unknown>(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("digests_user_date_idx").on(t.userId, t.localDate)]
)

/* ----------------------------- Engine support ----------------------------- */

export const pages = pgTable("pages", {
  id: id(),
  runId: text("run_id").references(() => runs.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  title: text("title").notNull().default(""),
  text: text("text").notNull().default(""),
  html: text("html").notNull().default(""),
  status: integer("status").notNull().default(200),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
})

export const sourceCache = pgTable(
  "source_cache",
  {
    key: text("key").primaryKey(),
    payload: jsonb("payload").$type<unknown>().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("source_cache_expires_idx").on(t.expiresAt)]
)

export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<unknown>().notNull(),
  updatedAt: updatedAt(),
})

export const taxonomy = pgTable("taxonomy", {
  slug: text("slug").primaryKey(),
  name: text("name").notNull(),
  group: text("group").notNull(),
  osmTags: jsonb("osm_tags").$type<Record<string, string>>().notNull().default({}),
  searchPhrases: jsonb("search_phrases").$type<string[]>().notNull().default([]),
  fitKeywords: jsonb("fit_keywords").$type<string[]>().notNull().default([]),
})

export const intentPhrases = pgTable("intent_phrases", {
  id: id(),
  language: text("language").notNull(),
  phrase: text("phrase").notNull(),
  serviceHint: text("service_hint").notNull().default(""),
})
