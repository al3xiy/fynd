import OpenAI from "openai"
import { eq } from "drizzle-orm"
import { db } from "@/db"
import { modelProviders } from "@/db/schema"
import { env } from "@/lib/env"

export type ProviderConfig = {
  key: string
  label: string
  baseUrl: string
  apiKeyEnv: string
  enabled: boolean
  supportsTools: boolean
  supportsJson: boolean
}

export const BUILTIN_PROVIDERS: ProviderConfig[] = [
  {
    key: "groq",
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    apiKeyEnv: "GROQ_API_KEY",
    enabled: true,
    supportsTools: true,
    supportsJson: true,
  },
  {
    key: "openrouter",
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    apiKeyEnv: "OPENROUTER_API_KEY",
    enabled: true,
    supportsTools: true,
    supportsJson: true,
  },
  {
    key: "ollama",
    label: "Ollama (local)",
    baseUrl: env.OLLAMA_BASE_URL || "http://localhost:11434/v1",
    apiKeyEnv: "OLLAMA_BASE_URL",
    enabled: false,
    supportsTools: true,
    supportsJson: true,
  },
]

export function getApiKey(apiKeyEnv: string): string | undefined {
  const envRecord = env as unknown as Record<string, string | undefined>
  const value = envRecord[apiKeyEnv] ?? process.env[apiKeyEnv]
  if (!value || value.startsWith("#")) return undefined
  if (apiKeyEnv === "OLLAMA_BASE_URL") return "ollama"
  return value
}

export async function getProviderConfig(key: string): Promise<ProviderConfig | null> {
  const rows = await db
    .select()
    .from(modelProviders)
    .where(eq(modelProviders.key, key))
    .limit(1)
    .catch(() => [])
  if (rows[0]) {
    return {
      key: rows[0].key,
      label: rows[0].label,
      baseUrl: rows[0].baseUrl,
      apiKeyEnv: rows[0].apiKeyEnv,
      enabled: rows[0].enabled,
      supportsTools: rows[0].supportsTools,
      supportsJson: rows[0].supportsJson,
    }
  }
  return BUILTIN_PROVIDERS.find((p) => p.key === key) ?? null
}

export async function getAllProviderConfigs(): Promise<ProviderConfig[]> {
  const rows = await db.select().from(modelProviders).catch(() => [])
  if (rows.length === 0) return BUILTIN_PROVIDERS
  return rows.map((r) => ({
    key: r.key,
    label: r.label,
    baseUrl: r.baseUrl,
    apiKeyEnv: r.apiKeyEnv,
    enabled: r.enabled,
    supportsTools: r.supportsTools,
    supportsJson: r.supportsJson,
  }))
}

export function createClient(provider: ProviderConfig) {
  const apiKey = getApiKey(provider.apiKeyEnv)
  if (!apiKey) return null
  return new OpenAI({
    apiKey,
    baseURL: provider.baseUrl,
    timeout: 30_000,
    maxRetries: 0,
    defaultHeaders:
      provider.key === "openrouter"
        ? {
            "HTTP-Referer": env.NEXT_PUBLIC_APP_URL,
            "X-Title": "Fynd",
          }
        : undefined,
  })
}

export function providerStatus(provider: ProviderConfig) {
  const key = getApiKey(provider.apiKeyEnv)
  return {
    configured: Boolean(key),
    enabled: provider.enabled && Boolean(key),
    label: provider.label,
    key: provider.key,
    apiKeyEnv: provider.apiKeyEnv,
  }
}
