import RobotsParser from "robots-parser"
import { userAgent } from "@/lib/policy/sourcePolicy"

type RobotsParserInstance = ReturnType<typeof RobotsParser>
type RobotsEntry = {
  parser: RobotsParserInstance | null
  fetchedAt: number
  crawlDelay?: number
}

const cache = new Map<string, RobotsEntry>()
const TTL_MS = 60 * 60 * 1000

export async function getRobotsFor(origin: string): Promise<RobotsEntry> {
  const existing = cache.get(origin)
  if (existing && Date.now() - existing.fetchedAt < TTL_MS) return existing

  const entry: RobotsEntry = { parser: null, fetchedAt: Date.now() }
  try {
    const res = await fetch(`${origin}/robots.txt`, {
      headers: { "User-Agent": userAgent(), Accept: "text/plain,*/*" },
      signal: AbortSignal.timeout(2000),
      redirect: "follow",
      cache: "no-store",
    })
    if (res.ok) {
      const body = (await res.text()).slice(0, 200_000)
      const parser = RobotsParser(`${origin}/robots.txt`, body)
      entry.parser = parser
      const delay = parser.getCrawlDelay(userAgent()) ?? parser.getCrawlDelay("*")
      if (typeof delay === "number" && delay > 0) entry.crawlDelay = delay * 1000
    } else {
      entry.parser = RobotsParser(`${origin}/robots.txt`, "")
    }
  } catch {
    // Missing/unreachable robots.txt: allow, but caller still has timeouts.
    entry.parser = RobotsParser(`${origin}/robots.txt`, "")
  }
  cache.set(origin, entry)
  return entry
}

export async function isUrlAllowedByRobots(url: string): Promise<{ allowed: boolean; crawlDelayMs?: number }> {
  try {
    const u = new URL(url)
    if (u.protocol !== "http:" && u.protocol !== "https:") return { allowed: false }
    const entry = await getRobotsFor(u.origin)
    if (!entry.parser) return { allowed: true }
    const productToken = userAgent().split("/")[0].split(" ")[0]
    const allowed = entry.parser.isAllowed(url, productToken) !== false
    return { allowed, crawlDelayMs: entry.crawlDelay }
  } catch {
    return { allowed: false }
  }
}

export function clearRobotsCache() {
  cache.clear()
}

export function checkRobotsText(robotsTxt: string, url: string, agent = userAgent()) {
  const u = new URL(url)
  const parser = RobotsParser(`${u.origin}/robots.txt`, robotsTxt)
  const productToken = agent.split("/")[0].split(" ")[0]
  const allowed = parser.isAllowed(url, productToken) !== false
  const rawDelay = parser.getCrawlDelay(productToken) ?? parser.getCrawlDelay("*")
  const crawlDelayMs = typeof rawDelay === "number" && rawDelay > 0 ? rawDelay * 1000 : undefined
  return { allowed, crawlDelayMs }
}
