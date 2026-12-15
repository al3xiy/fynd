import { env } from "@/lib/env"
import { cleanText, safeJson, type SearchResponse, type SearchResult } from "@/lib/search/types"

export async function tavilySearch(input: {
  query: string
  freshnessDays?: number
  maxResults?: number
}): Promise<SearchResponse> {
  if (!env.TAVILY_API_KEY) {
    return { ok: false, provider: "tavily", results: [], skipped: "NO_KEY" }
  }
  try {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.TAVILY_API_KEY}`,
      },
      body: JSON.stringify({
        api_key: env.TAVILY_API_KEY,
        query: input.query,
        max_results: input.maxResults ?? 8,
        search_depth: "basic",
        include_answer: false,
        ...(input.freshnessDays ? { days: Math.max(1, Math.min(7, input.freshnessDays)) } : {}),
      }),
      signal: AbortSignal.timeout(18_000),
      cache: "no-store",
    })
    if (!res.ok) {
      return { ok: false, provider: "tavily", results: [], error: `HTTP ${res.status}`, status: res.status }
    }
    const json = (await safeJson(res)) as {
      results?: Array<{ title?: string; url?: string; content?: string; published_date?: string }>
    } | null
    const results: SearchResult[] = (json?.results ?? [])
      .filter((r) => r.url)
      .map((r) => ({
        title: cleanText(r.title),
        url: r.url!,
        snippet: cleanText(r.content).slice(0, 500),
        publishedAt: r.published_date ?? null,
        provider: "tavily" as const,
      }))
    return { ok: true, provider: "tavily", results }
  } catch (err) {
    return { ok: false, provider: "tavily", results: [], error: (err as Error).message }
  }
}
