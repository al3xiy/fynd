import { and, eq, sql } from "drizzle-orm"
import { createId } from "@paralleldrive/cuid2"
import { db } from "@/db"
import { searchUsage, userSettings } from "@/db/schema"
import { appLocalDate, monthKeyInTz } from "@/lib/time"
import { tavilySearch } from "@/lib/search/tavily"
import { exaSearch } from "@/lib/search/exa"
import { serperSearch } from "@/lib/search/serper"
import type { SearchResponse, SearchResult } from "@/lib/search/types"

export type SearchProviderKey = "tavily" | "exa" | "serper"

export const MONTHLY_ALLOWANCES: Record<SearchProviderKey, number> = {
  tavily: 1000,
  exa: 1000,
  serper: 2500,
}

const RESERVE_FRACTION = 0.1
const RL_DAILY_SEARCHES = 120

async function getPeriodCount(provider: SearchProviderKey, period: string) {
  const rows = await db
    .select({ count: searchUsage.count })
    .from(searchUsage)
    .where(and(eq(searchUsage.provider, provider), eq(searchUsage.period, period)))
    .limit(1)
  return rows[0]?.count ?? 0
}

async function getDailyCount() {
  const day = `day:${appLocalDate()}`
  const rows = await db
    .select({ count: searchUsage.count })
    .from(searchUsage)
    .where(eq(searchUsage.period, day))
  return rows.reduce((sum, r) => sum + r.count, 0)
}

async function incrementUsage(provider: SearchProviderKey, period: string) {
  await db
    .insert(searchUsage)
    .values({ id: createId(), provider, period, count: 1 })
    .onConflictDoUpdate({
      target: [searchUsage.provider, searchUsage.period],
      set: { count: sql`${searchUsage.count} + 1` },
    })
}

export async function getUserDailySearchBudget(userId: string): Promise<number> {
  const row = await db
    .select({ limits: userSettings.limits })
    .from(userSettings)
    .where(eq(userSettings.userId, userId))
    .limit(1)
  return row[0]?.limits?.dailySearches ?? RL_DAILY_SEARCHES
}

export async function getSearchGovernorStatus(userId: string) {
  const month = `month:${monthKeyInTz(new Date())}`
  const dayKey = `day:${appLocalDate()}`
  const providers: SearchProviderKey[] = ["tavily", "exa", "serper"]
  const dailyCount = await getDailyCount()
  const dailyLimit = await getUserDailySearchBudget(userId)
  const status = []
  for (const provider of providers) {
    const monthly = await getPeriodCount(provider, month)
    const daily = await getPeriodCount(provider, dayKey)
    const allowance = MONTHLY_ALLOWANCES[provider]
    const cap = Math.floor(allowance * (1 - RESERVE_FRACTION))
    status.push({
      provider,
      monthly,
      allowance,
      usableCap: cap,
      remaining: Math.max(0, cap - monthly),
      daily,
      dailyLimit,
      dailyCount,
      exhausted: monthly >= cap || dailyCount >= dailyLimit,
    })
  }
  return { providers: status, dailyCount, dailyLimit, reserveFraction: RESERVE_FRACTION }
}

async function canUseProvider(provider: SearchProviderKey, userId: string): Promise<{ ok: boolean; reason?: string }> {
  const month = `month:${monthKeyInTz(new Date())}`
  const monthly = await getPeriodCount(provider, month)
  const cap = Math.floor(MONTHLY_ALLOWANCES[provider] * (1 - RESERVE_FRACTION))
  if (monthly >= cap) return { ok: false, reason: `${provider} monthly allowance reserve reached` }
  const daily = await getDailyCount()
  const dailyBudget = await getUserDailySearchBudget(userId)
  if (daily >= dailyBudget) return { ok: false, reason: `daily search budget (${dailyBudget}) reached` }
  return { ok: true }
}

export async function recordSearchUsage(provider: SearchProviderKey) {
  await incrementUsage(provider, `month:${monthKeyInTz(new Date())}`)
  await incrementUsage(provider, `day:${appLocalDate()}`)
}

export async function searchWeb(input: {
  userId: string
  query: string
  freshnessDays?: number
  sites?: string[]
  maxResults?: number
}): Promise<SearchResponse> {
  const hasSiteRestriction = input.sites?.length || /site:/i.test(input.query)
  const order: SearchProviderKey[] = hasSiteRestriction
    ? ["serper", "tavily", "exa"]
    : ["tavily", "exa", "serper"]

  const query =
    input.sites?.length && !/site:/i.test(input.query)
      ? input.sites.length === 1
        ? `site:${input.sites[0]} ${input.query}`
        : `(${input.sites.map((s) => `site:${s}`).join(" OR ")}) ${input.query}`
      : input.query

  const failures: string[] = []
  let anyQuotaSkip = false

  for (const provider of order) {
    const quota = await canUseProvider(provider, input.userId)
    if (!quota.ok) {
      failures.push(quota.reason ?? "quota")
      anyQuotaSkip = true
      continue
    }
    const res =
      provider === "tavily"
        ? await tavilySearch({ query, freshnessDays: input.freshnessDays, maxResults: input.maxResults })
        : provider === "exa"
          ? await exaSearch({ query, freshnessDays: input.freshnessDays, maxResults: input.maxResults })
          : await serperSearch({ query, freshnessDays: input.freshnessDays, maxResults: input.maxResults })
    if (res.skipped === "NO_KEY") {
      failures.push(`${provider}: no key`)
      continue
    }
    if (res.ok) {
      await recordSearchUsage(provider)
      return res
    }
    failures.push(`${provider}: ${res.error ?? "failed"}`)
  }

  const allSkipped = failures.every((f) => /no key|quota|reserve|budget/i.test(f))
  return {
    ok: false,
    provider: order[0],
    results: [],
    error: failures.join("; ") || "No search providers configured",
    skipped: allSkipped ? (anyQuotaSkip ? "QUOTA" : "NO_KEY") : undefined,
  }
}

export function filterResultsBySites(results: SearchResult[], sites?: string[]) {
  if (!sites?.length) return results
  return results.filter((r) =>
    sites.some((s) => {
      try {
        const host = new URL(r.url).hostname.replace(/^www\./, "")
        return host === s || host.endsWith(`.${s}`)
      } catch {
        return false
      }
    })
  )
}
