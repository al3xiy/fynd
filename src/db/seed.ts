import "dotenv/config"
import { desc, eq } from "drizzle-orm"
import { createId } from "@paralleldrive/cuid2"
import { db } from "@/db"
import {
  appSettings,
  intentPhrases,
  modelProviders,
  modelRegistry,
  offerProfiles,
  taxonomy,
  user,
  userSettings,
  watches,
} from "@/db/schema"
import { TAXONOMY } from "@/fixtures/taxonomy"
import { INTENT_PHRASES } from "@/fixtures/intentPhrases"
import { DEMO_OFFER } from "@/fixtures/demoOffer"

export const DEFAULT_PROVIDERS = [
  {
    key: "groq",
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    apiKeyEnv: "GROQ_API_KEY",
    supportsTools: true,
    supportsJson: true,
    enabled: true,
  },
  {
    key: "openrouter",
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    apiKeyEnv: "OPENROUTER_API_KEY",
    supportsTools: true,
    supportsJson: true,
    enabled: true,
  },
  {
    key: "ollama",
    label: "Ollama (local)",
    baseUrl: process.env.OLLAMA_BASE_URL || "http://localhost:11434/v1",
    apiKeyEnv: "OLLAMA_BASE_URL",
    supportsTools: true,
    supportsJson: true,
    enabled: false,
  },
]

export const DEFAULT_MODELS = [
  {
    provider: "groq",
    modelId: "openai/gpt-oss-120b",
    label: "GPT-OSS 120B (Groq)",
    enabled: true,
    supportsTools: true,
    supportsJson: true,
    context: 131072,
    freeLimits: { rpm: 30, rpd: 1000, tpm: 8000, tpd: 200000 },
    notes: "Default planner and drafter chain head. Verify availability with Refresh.",
  },
  {
    provider: "groq",
    modelId: "openai/gpt-oss-20b",
    label: "GPT-OSS 20B (Groq)",
    enabled: true,
    supportsTools: true,
    supportsJson: true,
    context: 131072,
    freeLimits: { rpm: 30, rpd: 1000, tpm: 8000, tpd: 200000 },
    notes: "Fast extractor, classifier and critic fallback.",
  },
  {
    provider: "openrouter",
    modelId: "meta-llama/llama-3.3-70b-instruct:free",
    label: "Llama 3.3 70B (OpenRouter free)",
    enabled: true,
    supportsTools: false,
    supportsJson: true,
    context: 131072,
    freeLimits: { rpm: 20, rpd: 50 },
    notes: "Optional free fallback provider. Availability changes often; refresh to verify.",
  },
]

export const DEFAULT_MODEL_ROLES: Record<string, string[]> = {
  planner: ["groq:openai/gpt-oss-120b", "groq:openai/gpt-oss-20b"],
  extractor: ["groq:openai/gpt-oss-20b", "groq:openai/gpt-oss-120b"],
  drafter: ["groq:openai/gpt-oss-120b", "groq:openai/gpt-oss-20b"],
  critic: ["groq:openai/gpt-oss-20b", "groq:openai/gpt-oss-120b"],
  fallback: [
    "groq:openai/gpt-oss-20b",
    "openrouter:meta-llama/llama-3.3-70b-instruct:free",
  ],
}

export async function seedCatalog() {
  for (const p of DEFAULT_PROVIDERS) {
    await db.insert(modelProviders).values(p).onConflictDoNothing()
  }
  for (const m of DEFAULT_MODELS) {
    await db
      .insert(modelRegistry)
      .values(m)
      .onConflictDoUpdate({
        target: [modelRegistry.provider, modelRegistry.modelId],
        set: {
          label: m.label,
          context: m.context,
          freeLimits: m.freeLimits,
          notes: m.notes,
        },
      })
  }
  for (const t of TAXONOMY) {
    await db.insert(taxonomy).values(t).onConflictDoUpdate({
      target: taxonomy.slug,
      set: {
        name: t.name,
        group: t.group,
        osmTags: t.osmTags,
        searchPhrases: t.searchPhrases,
        fitKeywords: t.fitKeywords,
      },
    })
  }
  const existingPhrases = await db.select({ id: intentPhrases.id }).from(intentPhrases).limit(1)
  if (existingPhrases.length === 0) {
    await db.insert(intentPhrases).values(
      INTENT_PHRASES.map((p) => ({ id: createId(), ...p }))
    )
  }
  await db
    .insert(appSettings)
    .values({ key: "kill_switch", value: { paused: false } })
    .onConflictDoNothing()
  console.log(
    `Seeded ${TAXONOMY.length} categories, ${INTENT_PHRASES.length} intent phrases, ${DEFAULT_MODELS.length} models.`
  )
}

export const GLOBAL_WATCH_NAME = "Kenya daily hunt"

/**
 * One automatic global watch per user: empty locations means the whole of
 * Kenya (all business types, businesses + buyers), not a single town.
 * Focus text and buyer keywords are carried over from the newest existing
 * watch, and saved per-location watches are disabled so automation does not
 * spend free-tier quota on redundant town-by-town hunts. Manual per-location
 * hunts from the Agent Stage are unaffected.
 */
export async function ensureGlobalWatch(userId: string) {
  const existing = await db
    .select()
    .from(watches)
    .where(eq(watches.userId, userId))
    .orderBy(desc(watches.createdAt))
  const global = existing.find((w) => !(w.locations?.length ?? 0))
  if (global) return global
  const source = existing[0]
  const [created] = await db
    .insert(watches)
    .values({
      id: createId(),
      userId,
      name: GLOBAL_WATCH_NAME,
      mode: "BOTH",
      locations: [],
      categories: [],
      focusText: source?.focusText ?? "",
      intentKeywords: source?.intentKeywords ?? [],
      frequency: "DAILY",
      enabled: true,
    })
    .returning()
  for (const w of existing) {
    if (w.enabled) {
      await db
        .update(watches)
        .set({ enabled: false, updatedAt: new Date() })
        .where(eq(watches.id, w.id))
        .catch(() => {})
    }
  }
  return created
}

export async function ensureUserDefaults(userId: string, email?: string) {
  await db
    .insert(userSettings)
    .values({
      userId,
      modelRoles: DEFAULT_MODEL_ROLES,
      digestEnabled: true,
      digestLocalTime: "07:00",
      digestSkipIfEmpty: false,
      timezone: "Africa/Nairobi",
    })
    .onConflictDoNothing()
  await ensureGlobalWatch(userId).catch((err) => {
    console.error("ensureGlobalWatch failed", (err as Error).message)
  })
  const existingOffer = await db
    .select({ id: offerProfiles.id })
    .from(offerProfiles)
    .where(eq(offerProfiles.userId, userId))
    .limit(1)
  if (existingOffer.length === 0) {
    await db.insert(offerProfiles).values({
      id: createId(),
      userId,
      ...DEMO_OFFER,
    })
  }
  if (email && process.env.OWNER_EMAIL === email) {
    // The demo offer is already created for the owner; keep it editable.
  }
}

async function main() {
  await seedCatalog()
  if (process.env.SEED_DEMO_EMAIL) {
    const found = await db
      .select()
      .from(user)
      .where(eq(user.email, process.env.SEED_DEMO_EMAIL))
      .limit(1)
    if (found[0]) {
      await ensureUserDefaults(found[0].id, found[0].email)
      console.log("Ensured demo offer for", found[0].email)
    }
  }
}

if (process.argv[1]?.includes("seed")) {
  main()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err)
      process.exit(1)
    })
}
