import { describe, expect, it } from "vitest"
import { TokenBucketLimiter, dailyGuard, parseRetryAfterMs } from "@/lib/llm/limiter"
import { parseJsonLoose, parseWithSchema } from "@/lib/llm/json"
import { checkRunBudget, DEFAULT_LIMITS } from "@/lib/engine/budget"
import { appLocalDate, appLocalTime, formatShortDate, last24Hours } from "@/lib/time"
import { parseWithSchema as parseSchema } from "@/lib/llm/json"
import { z } from "zod"
import { isWatchDue } from "@/lib/engine/scheduler"
import type { RunParams, RunStats } from "@/db/schema"

const stats: RunStats = {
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
}

const params: RunParams = { mode: "BUSINESSES", locations: ["Nakuru"], categories: [] }

describe("token bucket limiter", () => {
  it("consumes tokens and reports wait time", () => {
    const limiter = new TokenBucketLimiter()
    const t0 = 1_000_000
    expect(limiter.check("m", 60, 1, t0)).toBe(0)
    for (let i = 0; i < 59; i++) expect(limiter.check("m", 60, 1, t0)).toBe(0)
    const wait = limiter.check("m", 60, 1, t0)
    expect(wait).toBeGreaterThanOrEqual(950)
    expect(wait).toBeLessThanOrEqual(1001)
    // After one second one token should be available again
    expect(limiter.check("m", 60, 1, t0 + 1000)).toBe(0)
  })

  it("parses retry-after headers and daily guard at 85%", () => {
    expect(parseRetryAfterMs({ "retry-after": "12" })).toBe(12000)
    expect(parseRetryAfterMs(undefined)).toBeNull()
    expect(dailyGuard({ requestsToday: 850, requestsLimit: 1000, fraction: 0.85, nearDailyCap: false })).toBe(true)
    expect(dailyGuard({ requestsToday: 100, requestsLimit: 1000, fraction: 0.1, nearDailyCap: false })).toBe(false)
  })
})

describe("JSON repair", () => {
  it("parses fenced JSON and trailing commas", () => {
    expect(parseJsonLoose('```json\n{"a": 1, "b": [1,2,],}\n```')).toEqual({ a: 1, b: [1, 2] })
    expect(parseJsonLoose("no json here")).toBeNull()
    const schema = z.object({ ok: z.boolean() })
    expect(parseWithSchema('{"ok":true}', schema)).toEqual({ ok: true, data: { ok: true } })
    expect(parseSchema('{"ok":"yes"}', schema).ok).toBe(false)
  })
})

describe("run budget enforcement", () => {
  const base = { limits: DEFAULT_LIMITS, params, startedAt: new Date(), now: new Date() }
  it("stops on each cap", () => {
    expect(checkRunBudget({ ...base, stats: { ...stats, steps: 40 } })?.reason).toBe("max_steps")
    expect(checkRunBudget({ ...base, stats: { ...stats, searches: 25 } })?.reason).toBe("max_searches")
    expect(checkRunBudget({ ...base, stats: { ...stats, pages: 60 } })?.reason).toBe("max_pages")
    expect(checkRunBudget({ ...base, stats: { ...stats, llmCalls: 80 } })?.reason).toBe("max_llm_calls")
    const started = new Date(Date.now() - 13 * 60_000)
    expect(checkRunBudget({ ...base, startedAt: started, stats })?.reason).toBe("max_wall_time")
    expect(
      checkRunBudget({ ...base, params: { ...params, targetLeads: 5 }, stats: { ...stats, leads: 5 } })?.reason
    ).toBe("target_leads")
    expect(checkRunBudget({ ...base, stats })).toBeNull()
  })
})

describe("EAT time helpers and digest windows", () => {
  it("computes local date at the EAT boundary", () => {
    const utcLate = new Date("2026-12-15T21:30:00.000Z") // 00:30 on 16 Dec in Nairobi
    expect(appLocalDate(utcLate)).toBe("2026-12-16")
    expect(appLocalTime(utcLate)).toBe("00:30")
    expect(formatShortDate(utcLate)).toBe("Wed 16 Dec")
    const { from, to } = last24Hours(utcLate)
    expect(to.getTime() - from.getTime()).toBe(24 * 60 * 60 * 1000)
  })

  it("watch due maths is stable", () => {
    const now = new Date("2026-12-16T04:00:00.000Z")
    expect(isWatchDue({ lastRunAt: null, frequency: "DAILY" }, now)).toBe(true)
    expect(isWatchDue({ lastRunAt: new Date(now.getTime() - 60_000), frequency: "DAILY" }, now)).toBe(false)
    expect(isWatchDue({ lastRunAt: new Date(now.getTime() - 23 * 3600_000), frequency: "DAILY" }, now)).toBe(true)
    expect(isWatchDue({ lastRunAt: new Date(now.getTime() - 11 * 3600_000), frequency: "TWICE_DAILY" }, now)).toBe(true)
    expect(isWatchDue({ lastRunAt: new Date(now.getTime() - 7 * 24 * 3600_000), frequency: "WEEKLY" }, now)).toBe(true)
  })
})
