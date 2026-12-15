import { env } from "@/lib/env"
import { cleanText, safeJson, type SearchResponse, type SearchResult } from "@/lib/search/types"

export async function serperSearch(input: {
  query: string
  freshnessDays?: number
  maxResults?: number
}): Promise<SearchResponse> {
  if (!env.SERPER_API_KEY) {
    return { ok: false, provider: "serper", results: [], skipped: "NO_KEY" }
  }
  try {
    const res = await fetch("https://google.serper.dev/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-KEY": env.SERPER_API_KEY,
      },
      body: JSON.stringify({
        q: input.query,
        num: input.maxResults ?? 8,
        gl: "ke",
        hl: "en",
        ...(input.freshnessDays
          ? { tbs: `qdr:${input.freshnessDays <= 1 ? "d" : input.freshnessDays <= 7 ? "w" : "m"}` }
          : {}),
      }),
      signal: AbortSignal.timeout(18_000),
      cache: "no-store",
    })
    if (!res.ok) {
      return { ok: false, provider: "serper", results: [], error: `HTTP ${res.status}`, status: res.status }
    }
    const json = (await safeJson(res)) as {
      organic?: Array<{ title?: string; link?: string; snippet?: string; date?: string }>
    } | null
    const results: SearchResult[] = (json?.organic ?? [])
      .filter((r) => r.link)
      .map((r) => ({
        title: cleanText(r.title),
        url: r.link!,
        snippet: cleanText(r.snippet).slice(0, 500),
        publishedAt: r.date ?? null,
        provider: "serper" as const,
      }))
    return { ok: true, provider: "serper", results }
  } catch (err) {
    return { ok: false, provider: "serper", results: [], error: (err as Error).message }
  }
}
