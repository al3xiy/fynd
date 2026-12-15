export function estimateTokens(text: string) {
  return Math.ceil(text.length / 4)
}

export type BucketState = { tokens: number; lastRefill: number }

export class TokenBucketLimiter {
  private buckets = new Map<string, BucketState>()

  /** Returns 0 if allowed, or ms to wait before enough tokens exist. */
  check(key: string, rpm: number, cost = 1, now = Date.now()): number {
    if (!rpm || rpm <= 0) return 0
    const bucket = this.buckets.get(key) ?? { tokens: rpm, lastRefill: now }
    const elapsed = Math.max(0, now - bucket.lastRefill)
    const refill = (elapsed / 60_000) * rpm
    bucket.tokens = Math.min(rpm, bucket.tokens + refill)
    bucket.lastRefill = now
    this.buckets.set(key, bucket)
    if (bucket.tokens >= cost) {
      bucket.tokens -= cost
      return 0
    }
    const missing = cost - bucket.tokens
    return Math.ceil((missing / rpm) * 60_000)
  }

  peek(key: string, rpm: number): number {
    if (!rpm || rpm <= 0) return 0
    const bucket = this.buckets.get(key)
    if (!bucket) return 0
    const elapsed = Math.max(0, Date.now() - bucket.lastRefill)
    const tokens = Math.min(rpm, bucket.tokens + (elapsed / 60_000) * rpm)
    return Math.max(0, rpm - tokens)
  }

  reset() {
    this.buckets.clear()
  }
}

export const limiter = new TokenBucketLimiter()

export type RateLimitSnapshot = {
  requestsToday: number
  requestsLimit: number
  fraction: number
  nearDailyCap: boolean
}

export function dailyGuard(snapshot: RateLimitSnapshot) {
  return snapshot.requestsLimit > 0 && snapshot.fraction >= 0.85
}

export function parseRetryAfterMs(headers: Headers | Record<string, string | undefined> | undefined): number | null {
  if (!headers) return null
  const get = (name: string) =>
    typeof (headers as Headers).get === "function"
      ? (headers as Headers).get(name)
      : (headers as Record<string, string | undefined>)[name] ?? null
  const raw = get("retry-after")
  if (!raw) return null
  const seconds = Number(raw)
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000)
  const date = Date.parse(raw)
  if (!Number.isNaN(date)) return Math.max(0, date - Date.now())
  return null
}

export function parseRateLimitHeaders(headers: Headers | undefined) {
  if (!headers) return null
  const remaining = headers.get("x-ratelimit-remaining-requests") ?? headers.get("x-ratelimit-remaining-tokens")
  const reset = headers.get("x-ratelimit-reset-requests") ?? headers.get("x-ratelimit-reset-tokens")
  if (!remaining && !reset) return null
  return { remaining, reset }
}
