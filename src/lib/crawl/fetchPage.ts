import { Readability } from "@mozilla/readability"
import { parseHTML } from "linkedom"
import { isUrlAllowedByRobots } from "@/lib/crawl/robots"
import { isForbiddenUrl, userAgent } from "@/lib/policy/sourcePolicy"

export type FetchFailureReason = "POLICY" | "ROBOTS" | "TIMEOUT" | "HTTP" | "TOO_LARGE" | "NETWORK" | "BAD_CONTENT"

export type FetchPageResult =
  | {
      ok: true
      url: string
      finalUrl: string
      title: string
      text: string
      html: string
      status: number
      loadMs: number
    }
  | {
      ok: false
      url: string
      reason: FetchFailureReason
      message: string
      status?: number
      loadMs: number
    }

const MAX_BYTES = 1024 * 1024
const TIMEOUT_MS = 6000
const DEFAULT_DOMAIN_DELAY_MS = 2000

const domainState = new Map<string, { lastAt: number; active: number; chain: Promise<void> }>()
const globalActive = { count: 0 }
const MAX_GLOBAL = 4
const MAX_PER_DOMAIN = 2

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function acquireSlot(host: string, delayMs: number) {
  const state =
    domainState.get(host) ??
    ({ lastAt: 0, active: 0, chain: Promise.resolve() } as {
      lastAt: number
      active: number
      chain: Promise<void>
    })
  domainState.set(host, state)

  while (globalActive.count >= MAX_GLOBAL || state.active >= MAX_PER_DOMAIN) {
    await sleep(120)
  }
  globalActive.count++
  state.active++

  // Serialise starts per domain and guarantee a minimum delay between requests.
  const previous = state.chain
  let release!: () => void
  state.chain = new Promise<void>((r) => (release = r))
  await previous
  const wait = Math.max(0, state.lastAt + delayMs - Date.now())
  if (wait > 0) await sleep(wait)
  state.lastAt = Date.now()

  return () => {
    release()
    state.active--
    globalActive.count--
  }
}

export async function fetchPublicPage(
  rawUrl: string,
  opts: { runId?: string; domainDelayMs?: number; skipRobots?: boolean } = {}
): Promise<FetchPageResult> {
  const started = Date.now()
  let url: string
  try {
    url = new URL(rawUrl).toString()
  } catch {
    return { ok: false, url: rawUrl, reason: "POLICY", message: "Invalid URL", loadMs: 0 }
  }

  const policy = isForbiddenUrl(url)
  if (policy.forbidden) {
    return { ok: false, url, reason: "POLICY", message: policy.reason ?? "Blocked by source policy", loadMs: 0 }
  }

  const host = new URL(url).hostname.replace(/^www\./, "")
  let crawlDelayMs = opts.domainDelayMs ?? DEFAULT_DOMAIN_DELAY_MS

  if (!opts.skipRobots) {
    const robots = await isUrlAllowedByRobots(url)
    if (!robots.allowed) {
      return { ok: false, url, reason: "ROBOTS", message: "Disallowed by robots.txt", loadMs: 0 }
    }
    if (robots.crawlDelayMs) crawlDelayMs = Math.max(crawlDelayMs, robots.crawlDelayMs)
  }

  const release = await acquireSlot(host, crawlDelayMs)
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        "User-Agent": userAgent(),
        Accept: "text/html,application/xhtml+xml,text/plain;q=0.8,*/*;q=0.5",
        "Accept-Language": "en-KE,en;q=0.8,sw;q=0.6",
      },
      cache: "no-store",
    })
    const loadMs = Date.now() - started
    if (!res.ok) {
      return {
        ok: false,
        url,
        reason: "HTTP",
        message: `HTTP ${res.status}`,
        status: res.status,
        loadMs,
      }
    }
    const contentType = res.headers.get("content-type") ?? ""
    if (contentType && !/text\/html|application\/xhtml|text\/plain/i.test(contentType)) {
      return { ok: false, url, reason: "BAD_CONTENT", message: `Unsupported content: ${contentType}`, loadMs }
    }
    const reader = res.body?.getReader()
    const chunks: Uint8Array[] = []
    let total = 0
    if (reader) {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        total += value.byteLength
        if (total > MAX_BYTES) {
          const controllerReader = reader
          await controllerReader.cancel().catch(() => {})
          break
        }
        chunks.push(value)
      }
    } else {
      const buf = new Uint8Array(await res.arrayBuffer())
      chunks.push(buf)
    }
    const rawHtml = new TextDecoder("utf-8", { fatal: false })
      .decode(Buffer.concat(chunks))
      .replace(/\u0000/g, "")
    const html = rawHtml.slice(0, MAX_BYTES)
    const finalUrl = res.url || url

    let title = ""
    let text = ""
    try {
      const { document } = parseHTML(html)
      const article = new Readability(document as unknown as Document).parse()
      title = (article?.title?.trim() || document.querySelector("title")?.textContent?.trim() || "")
        .replace(/\u0000/g, "")
        .slice(0, 300)
      text = (article?.textContent || document.body?.textContent || "")
        .replace(/\u0000/g, "")
        .replace(/[ \t]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
        .slice(0, 40_000)
    } catch {
      title = ""
      text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 20_000)
    }

    return {
      ok: true,
      url,
      finalUrl,
      title,
      text,
      html: html.slice(0, 400_000),
      status: res.status,
      loadMs,
    }
  } catch (err) {
    const loadMs = Date.now() - started
    const name = (err as Error).name
    if (name === "TimeoutError" || name === "AbortError") {
      return { ok: false, url, reason: "TIMEOUT", message: `Timeout ${Math.round(TIMEOUT_MS / 1000)}s`, loadMs }
    }
    return { ok: false, url, reason: "NETWORK", message: (err as Error).message, loadMs }
  } finally {
    release()
  }
}

export function resetFetchStateForTests() {
  domainState.clear()
  globalActive.count = 0
}
