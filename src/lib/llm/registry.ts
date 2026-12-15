import { and, eq, sql } from "drizzle-orm"
import { createId } from "@paralleldrive/cuid2"
import type OpenAI from "openai"
import { db } from "@/db"
import {
  modelProviders,
  modelRegistry,
  modelUsage,
  userSettings,
  type FreeLimits,
} from "@/db/schema"
import { DEFAULT_MODEL_ROLES } from "@/db/seed"
import { appLocalDate } from "@/lib/time"
import {
  BUILTIN_PROVIDERS,
  createClient,
  getApiKey,
  getProviderConfig,
} from "@/lib/llm/providers"
import { estimateTokens, limiter, parseRetryAfterMs } from "@/lib/llm/limiter"
import { incrementStats } from "@/lib/engine/events"

export type LlmRole = "planner" | "extractor" | "drafter" | "critic" | "fallback"

export type EmitFn = (event: {
  phase: "PLAN" | "SEARCH" | "SCRAPE" | "ANALYZE" | "COMPILE" | "DRAFT" | "SYSTEM"
  kind: string
  level?: "INFO" | "SUCCESS" | "EMPTY" | "WARN" | "ERROR"
  message: string
  meta?: Record<string, unknown>
}) => Promise<void> | void

export type RegistryRow = typeof modelRegistry.$inferSelect

export function entryKey(provider: string, modelId: string) {
  return `${provider}:${modelId}`
}

export function parseEntryKey(key: string) {
  const idx = key.indexOf(":")
  if (idx < 0) return null
  return { provider: key.slice(0, idx), modelId: key.slice(idx + 1) }
}

export async function getModelRoles(userId: string): Promise<Record<LlmRole, string[]>> {
  const row = await db
    .select({ modelRoles: userSettings.modelRoles })
    .from(userSettings)
    .where(eq(userSettings.userId, userId))
    .limit(1)
  const stored = row[0]?.modelRoles ?? {}
  const roles: LlmRole[] = ["planner", "extractor", "drafter", "critic", "fallback"]
  const result = {} as Record<LlmRole, string[]>
  for (const role of roles) {
    result[role] = stored[role]?.length ? stored[role] : [...DEFAULT_MODEL_ROLES[role]]
  }
  return result
}

export async function resolveChain(role: LlmRole, userId: string): Promise<RegistryRow[]> {
  const roles = await getModelRoles(userId)
  const chainKeys = [...(roles[role] ?? [])]
  if (role !== "fallback") chainKeys.push(...(roles.fallback ?? []))
  const unique = [...new Set(chainKeys)]
  const all = await db.select().from(modelRegistry)
  const map = new Map(all.map((m) => [entryKey(m.provider, m.modelId), m]))
  const result: RegistryRow[] = []
  for (const key of unique) {
    const row = map.get(key)
    if (!row) continue
    if (!row.enabled) continue
    result.push(row)
  }
  return result
}

export async function recordUsage(input: {
  userId?: string | null
  provider: string
  model: string
  tokensIn?: number
  tokensOut?: number
  rateLimited?: boolean
  failed?: boolean
}) {
  const day = appLocalDate()
  const values = {
    userId: input.userId ?? null,
    provider: input.provider,
    model: input.model,
    day,
    requests: 1,
    tokensIn: input.tokensIn ?? 0,
    tokensOut: input.tokensOut ?? 0,
    rateLimited: input.rateLimited ? 1 : 0,
    failures: input.failed ? 1 : 0,
  }
  await db
    .insert(modelUsage)
    .values({ id: createId(), ...values })
    .onConflictDoUpdate({
      target: [modelUsage.userId, modelUsage.provider, modelUsage.model, modelUsage.day],
      set: {
        requests: sql`${modelUsage.requests} + 1`,
        tokensIn: sql`${modelUsage.tokensIn} + ${values.tokensIn}`,
        tokensOut: sql`${modelUsage.tokensOut} + ${values.tokensOut}`,
        rateLimited: sql`${modelUsage.rateLimited} + ${values.rateLimited}`,
        failures: sql`${modelUsage.failures} + ${input.failed ? 1 : 0}`,
      },
    })
    .catch((err) => {
      console.error("recordUsage failed", err)
    })
}

export type ChatMessage = {
  role: "system" | "user" | "assistant" | "tool"
  content: string | null
  tool_call_id?: string
  name?: string
  tool_calls?: Array<{
    id: string
    type: "function"
    function: { name: string; arguments: string }
  }>
}

export type LlmTool = {
  type: "function"
  function: { name: string; description: string; parameters: Record<string, unknown> }
}

export type CallLLMInput = {
  role: LlmRole
  userId: string
  runId?: string
  messages: ChatMessage[]
  tools?: LlmTool[]
  toolChoice?: "auto" | "required" | "none"
  json?: boolean
  maxTokens?: number
  temperature?: number
  emit?: EmitFn
  allowOptional?: boolean
}

export type CallLLMResult = {
  content: string
  toolCalls: Array<{ id: string; name: string; arguments: string }>
  provider: string
  model: string
  usage: { tokensIn: number; tokensOut: number }
  latencyMs: number
  usedFallback: boolean
}

export class LlmUnavailableError extends Error {
  attempts: Array<{ provider: string; model: string; error: string }>
  constructor(attempts: Array<{ provider: string; model: string; error: string }>) {
    super(`All models failed: ${attempts.map((a) => `${a.model} (${a.error})`).join(", ")}`)
    this.attempts = attempts
  }
}

export function isModelMissingError(err: unknown) {
  const e = err as { status?: number; message?: string; code?: string }
  const msg = `${e.message ?? ""} ${e.code ?? ""}`.toLowerCase()
  return (
    e.status === 404 ||
    msg.includes("model_not_found") ||
    msg.includes("does not exist") ||
    msg.includes("decommissioned") ||
    msg.includes("no longer supported") ||
    (e.status === 400 && msg.includes("model"))
  )
}

export function isRateLimitError(err: unknown) {
  const e = err as { status?: number; message?: string }
  return e.status === 429 || /rate.?limit|too many requests|quota/i.test(e.message ?? "")
}

async function markMissing(row: RegistryRow) {
  await db
    .update(modelRegistry)
    .set({ lastStatus: "missing", updatedAt: new Date() })
    .where(eq(modelRegistry.id, row.id))
    .catch(() => {})
}

export async function callLLM(input: CallLLMInput): Promise<CallLLMResult> {
  const chain = await resolveChain(input.role, input.userId)
  if (chain.length === 0) throw new LlmUnavailableError([{ provider: "none", model: "none", error: "No models in role chain" }])

  const attempts: Array<{ provider: string; model: string; error: string }> = []
  let fallbackAnnounced = false

  for (let i = 0; i < chain.length; i++) {
    const row = chain[i]
    const provider = await getProviderConfig(row.provider)
    if (!provider || !provider.enabled) {
      attempts.push({ provider: row.provider, model: row.modelId, error: "provider disabled" })
      continue
    }
    const client = createClient(provider)
    if (!client) {
      attempts.push({ provider: row.provider, model: row.modelId, error: "missing API key" })
      continue
    }
    const limits: FreeLimits = row.freeLimits ?? {}
    const waitMs = limiter.check(entryKey(row.provider, row.modelId), limits.rpm ?? 30)
    if (waitMs > 20_000) {
      attempts.push({ provider: row.provider, model: row.modelId, error: "local rate limit" })
      await recordUsage({ userId: input.userId, provider: row.provider, model: row.modelId, rateLimited: true, failed: true })
      await input.emit?.({
        phase: "ANALYZE",
        kind: "RATE_LIMITED",
        level: "WARN",
        message: `${provider.label} ${row.label} · local RPM limit reached · switching model`,
        meta: { provider: row.provider, model: row.modelId, waitMs },
      })
      if (input.runId) await incrementStats(input.runId, { rateLimited: 1 }).catch(() => {})
      continue
    }
    if (waitMs > 0) {
      await input.emit?.({
        phase: "ANALYZE",
        kind: "RATE_LIMITED",
        level: "WARN",
        message: `${provider.label} ${row.label} · waiting ${Math.ceil(waitMs / 1000)}s`,
        meta: { provider: row.provider, model: row.modelId, waitMs },
      })
      await new Promise((r) => setTimeout(r, waitMs))
    }
    const tpm = limits.tpm ?? 0
    if (tpm > 0) {
      const estTokens = Math.min(
        Math.max(400, Math.floor(tpm * 0.7)),
        estimateTokens(JSON.stringify(input.messages)) + (input.maxTokens ?? 1200)
      )
      const tpmKey = `${entryKey(row.provider, row.modelId)}:tpm`
      const tpmWait = limiter.check(tpmKey, tpm, estTokens)
      if (tpmWait > 20_000) {
        attempts.push({ provider: row.provider, model: row.modelId, error: "local TPM limit" })
        await recordUsage({ userId: input.userId, provider: row.provider, model: row.modelId, rateLimited: true, failed: true })
        await input.emit?.({
          phase: "ANALYZE",
          kind: "RATE_LIMITED",
          level: "WARN",
          message: `${provider.label} ${row.label} · local TPM budget reached · switching model`,
          meta: { provider: row.provider, model: row.modelId, waitMs: tpmWait, tpm },
        })
        if (input.runId) await incrementStats(input.runId, { rateLimited: 1 }).catch(() => {})
        continue
      }
      if (tpmWait > 0) {
        await input.emit?.({
          phase: "ANALYZE",
          kind: "RATE_LIMITED",
          level: "WARN",
          message: `${provider.label} ${row.label} · pacing tokens · waiting ${Math.ceil(tpmWait / 1000)}s`,
          meta: { provider: row.provider, model: row.modelId, waitMs: tpmWait, tpm },
        })
        await new Promise((r) => setTimeout(r, tpmWait))
      }
    }

    if (i > 0 && !fallbackAnnounced) {
      fallbackAnnounced = true
      await input.emit?.({
        phase: "ANALYZE",
        kind: "MODEL_FALLBACK",
        level: "WARN",
        message: `${chain[0].label} unavailable → ${row.label}`,
        meta: { from: chain[0].modelId, to: row.modelId, provider: row.provider },
      })
      if (input.runId) await incrementStats(input.runId, { modelFallbacks: 1 }).catch(() => {})
    }

    for (let tries = 0; tries < 2; tries++) {
      const started = Date.now()
      const body: OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming = {
        model: row.modelId,
        messages: input.messages as OpenAI.Chat.Completions.ChatCompletionMessageParam[],
        max_tokens: input.maxTokens ?? 1200,
        temperature: input.temperature ?? 0.2,
      }
      try {
        if (input.tools?.length && row.supportsTools && provider.supportsTools) {
          body.tools = input.tools as unknown as OpenAI.Chat.Completions.ChatCompletionTool[]
          body.tool_choice = input.toolChoice ?? "auto"
        }
        if (input.json && row.supportsJson && provider.supportsJson) {
          body.response_format = { type: "json_object" }
        }
        if (input.runId) await incrementStats(input.runId, { llmCalls: 1 }).catch(() => {})
        const completion = await client.chat.completions.create(body)
        const choice = completion.choices[0]?.message
        const content = choice?.content ?? ""
        const toolCalls =
          choice?.tool_calls
            ?.filter((t) => t.type === "function")
            .map((t) => ({
              id: t.id,
              name: t.function.name,
              arguments: t.function.arguments,
            })) ?? []
        const usage = {
          tokensIn: completion.usage?.prompt_tokens ?? 0,
          tokensOut: completion.usage?.completion_tokens ?? 0,
        }
        await recordUsage({
          userId: input.userId,
          provider: row.provider,
          model: row.modelId,
          tokensIn: usage.tokensIn,
          tokensOut: usage.tokensOut,
        })
        if (input.runId) {
          await incrementStats(input.runId, { tokens: usage.tokensIn + usage.tokensOut }).catch(() => {})
        }
        await db
          .update(modelRegistry)
          .set({ lastStatus: "ok", updatedAt: new Date() })
          .where(eq(modelRegistry.id, row.id))
          .catch(() => {})
        return {
          content,
          toolCalls,
          provider: row.provider,
          model: row.modelId,
          usage,
          latencyMs: Date.now() - started,
          usedFallback: i > 0,
        }
      } catch (err) {
        const e = err as { status?: number; headers?: Headers; message?: string }
        if (
          input.json &&
          body.response_format &&
          /failed to validate json|json_validate_failed/i.test(e.message ?? "") &&
          tries === 0
        ) {
          delete body.response_format
          continue
        }
        if (isRateLimitError(err)) {
          await recordUsage({
            userId: input.userId,
            provider: row.provider,
            model: row.modelId,
            rateLimited: true,
            failed: true,
          })
          const retryAfter = parseRetryAfterMs(e.headers) ?? 10_000
          await input.emit?.({
            phase: "ANALYZE",
            kind: "RATE_LIMITED",
            level: "WARN",
            message: `${provider.label} ${row.label} · rate limited · ${retryAfter <= 20_000 ? `waiting ${Math.ceil(retryAfter / 1000)}s` : "falling back"}`,
            meta: { provider: row.provider, model: row.modelId, retryAfter },
          })
          if (input.runId) await incrementStats(input.runId, { rateLimited: 1 }).catch(() => {})
          if (retryAfter <= 20_000 && tries === 0) {
            await new Promise((r) => setTimeout(r, retryAfter))
            continue
          }
          attempts.push({ provider: row.provider, model: row.modelId, error: "rate limited" })
          break
        }
        if (isModelMissingError(err)) {
          await markMissing(row)
          attempts.push({ provider: row.provider, model: row.modelId, error: "model not found" })
          await input.emit?.({
            phase: "ANALYZE",
            kind: "MODEL_FALLBACK",
            level: "WARN",
            message: `${row.label} not available · marked missing · trying next model`,
            meta: { provider: row.provider, model: row.modelId },
          })
          if (input.runId) await incrementStats(input.runId, { modelFallbacks: 1 }).catch(() => {})
          break
        }
        await recordUsage({
          userId: input.userId,
          provider: row.provider,
          model: row.modelId,
          failed: true,
        })
        attempts.push({ provider: row.provider, model: row.modelId, error: (err as Error).message.slice(0, 160) })
        break
      }
    }
  }
  throw new LlmUnavailableError(attempts)
}

export async function testModel(providerKey: string, modelId: string) {
  const provider = await getProviderConfig(providerKey)
  if (!provider) return { ok: false, error: "Unknown provider" }
  const client = createClient(provider)
  if (!client) return { ok: false, error: `Missing ${provider.apiKeyEnv}` }
  const started = Date.now()
  let supportsJson = false
  let supportsTools = false
  let error: string | null = null
  const errors: string[] = []
  try {
    const jsonRes = await client.chat.completions.create({
      model: modelId,
      messages: [
        { role: "system", content: "Reply with JSON only." },
        { role: "user", content: 'Return {"ok": true}' },
      ],
      response_format: { type: "json_object" },
      max_tokens: 256,
      temperature: 0,
    })
    const content = jsonRes.choices[0]?.message?.content ?? ""
    supportsJson = /ok/.test(content) && content.includes("{")
  } catch (err) {
    errors.push((err as Error).message.slice(0, 120))
    try {
      const plain = await client.chat.completions.create({
        model: modelId,
        messages: [{ role: "user", content: 'Reply with JSON {"ok": true}' }],
        max_tokens: 256,
        temperature: 0,
      })
      const content = plain.choices[0]?.message?.content ?? ""
      supportsJson = /ok/.test(content)
    } catch (err2) {
      errors.push((err2 as Error).message.slice(0, 120))
    }
  }
  try {
    const toolRes = await client.chat.completions.create({
      model: modelId,
      messages: [{ role: "user", content: "Call the ping tool with value 'hello'." }],
      tools: [
        {
          type: "function",
          function: {
            name: "ping",
            description: "Ping test",
            parameters: {
              type: "object",
              properties: { value: { type: "string" } },
              required: ["value"],
            },
          },
        },
      ],
      tool_choice: "auto",
      max_tokens: 300,
      temperature: 0,
    })
    supportsTools = Boolean(toolRes.choices[0]?.message?.tool_calls?.length)
    if (!supportsTools) {
      supportsTools = /ping/i.test(toolRes.choices[0]?.message?.content ?? "")
    }
  } catch (err) {
    errors.push((err as Error).message.slice(0, 120))
  }
  const latencyMs = Date.now() - started
  const ok = supportsJson || supportsTools
  if (!ok) error = errors.join("; ") || "Model returned neither JSON nor tool calls"
  const existing = await db
    .select()
    .from(modelRegistry)
    .where(and(eq(modelRegistry.provider, providerKey), eq(modelRegistry.modelId, modelId)))
    .limit(1)
  if (existing[0]) {
    await db
      .update(modelRegistry)
      .set({
        supportsTools,
        supportsJson,
        lastTestedAt: new Date(),
        lastStatus: ok ? "ok" : "error",
        updatedAt: new Date(),
      })
      .where(eq(modelRegistry.id, existing[0].id))
  } else {
    await db.insert(modelRegistry).values({
      provider: providerKey,
      modelId,
      label: modelId,
      supportsTools,
      supportsJson,
      lastTestedAt: new Date(),
      lastStatus: ok ? "ok" : "error",
    })
  }
  return { ok, supportsJson, supportsTools, latencyMs, error }
}

const NON_CHAT_PATTERN =
  /(whisper|tts|speech|audio|embed|embedding|guard|moderation|rerank|vision-only|transcribe|playai|bark|stable-diffusion|flux|reranker|orpheus|canopylabs)/i

export async function refreshProviderModels(providerKey: string, userId: string) {
  const provider = await getProviderConfig(providerKey)
  if (!provider) return { ok: false, error: "Unknown provider", models: [], missing: [], suggestions: {} }
  const apiKey = getApiKey(provider.apiKeyEnv)
  if (!apiKey) return { ok: false, error: `Missing ${provider.apiKeyEnv}`, models: [], missing: [], suggestions: {} }
  try {
    const res = await fetch(`${provider.baseUrl}/models`, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        ...(provider.key === "openrouter"
          ? { "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000", "X-Title": "Fynd" }
          : {}),
      },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    })
    if (!res.ok) {
      return { ok: false, error: `Provider returned HTTP ${res.status}`, models: [], missing: [], suggestions: {} }
    }
    const json = (await res.json()) as { data?: Array<{ id: string; context_length?: number; context_window?: number; pricing?: Record<string, string>; prompt?: string }> }
    const live = (json.data ?? [])
      .map((m) => ({
        id: m.id,
        context: m.context_length ?? m.context_window ?? null,
        free: provider.key !== "openrouter" || m.id.endsWith(":free") || m.pricing?.prompt === "0",
      }))
      .filter((m) => !NON_CHAT_PATTERN.test(m.id))
      .filter((m) => m.free)
    const liveIds = new Set(live.map((m) => m.id))
    const registryRows = await db
      .select()
      .from(modelRegistry)
      .where(eq(modelRegistry.provider, providerKey))
    const missing: Array<{ modelId: string; label: string }> = []
    const suggestions: Record<string, string[]> = {}
    const fallbackPool = live
      .filter((m) => /gpt-oss|llama|qwen|mistral|gemma|deepseek/i.test(m.id))
      .map((m) => m.id)
    for (const row of registryRows) {
      if (liveIds.has(row.modelId)) {
        if (row.lastStatus === "missing") {
          await db
            .update(modelRegistry)
            .set({ lastStatus: "available", updatedAt: new Date() })
            .where(eq(modelRegistry.id, row.id))
        }
      } else {
        missing.push({ modelId: row.modelId, label: row.label })
        await db
          .update(modelRegistry)
          .set({ lastStatus: "missing", updatedAt: new Date() })
          .where(eq(modelRegistry.id, row.id))
        const family = row.modelId.includes("gpt-oss")
          ? (s: string) => /gpt-oss/i.test(s)
          : row.modelId.includes("llama")
            ? (s: string) => /llama/i.test(s)
            : (s: string) => s !== row.modelId
        suggestions[row.modelId] = fallbackPool.filter(family).slice(0, 3)
      }
    }
    await recordProviderRefresh(providerKey, userId)
    return { ok: true, models: live, missing, suggestions }
  } catch (err) {
    return {
      ok: false,
      error: (err as Error).message,
      models: [],
      missing: [],
      suggestions: {},
    }
  }
}

async function recordProviderRefresh(providerKey: string, userId: string) {
  // no-op placeholder for audit; provider refresh timestamps are visible via lastStatus
  void userId
  void providerKey
}

export async function getTodayUsage(userId: string) {
  const day = appLocalDate()
  const rows = await db.select().from(modelUsage)
  return rows.filter((r) => r.day === day && (r.userId === userId || r.userId === null))
}

export async function getAllProviders() {
  const rows = await db.select().from(modelProviders).catch(() => [])
  return rows.length ? rows : BUILTIN_PROVIDERS.map((p) => ({ ...p, id: p.key, supportsTools: p.supportsTools, supportsJson: p.supportsJson }))
}

export { BUILTIN_PROVIDERS }
export { createId }
