import { env } from "@/lib/env"
import { cleanText, safeJson, type SearchResponse, type SearchResult } from "@/lib/search/types"

export async function exaSearch(input: {
  query: string
  freshnessDays?: number
  maxResults?: number
}): Promise<SearchResponse> {
  if (!env.EXA_API_KEY) {
    return { ok: false, provider: "exa", results: [], skipped: "NO_KEY" }
  }
  try {
    const res = await fetch("https://api.exa.ai/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": env.EXA_API_KEY,
      },
      body: JSON.stringify({
        query: input.query,
        numResults: input.maxResults ?? 8,
        type: "auto",
        contents: { text: { maxCharacters: 500 } },
        ...(input.freshnessDays
          ? { startPublishedDate: new Date(Date.now() - input.freshnessDays * 86400_000).toISOString() }
          : {}),
      }),
      signal: AbortSignal.timeout(18_000),
      cache: "no-store",
    })
    if (!res.ok) {
      return { ok: false, provider: "exa", results: [], error: `HTTP ${res.status}`, status: res.status }
    }
    const json = (await safeJson(res)) as {
      results?: Array<{
        title?: string
        url?: string
        text?: string
        highlights?: string[]
        publishedDate?: string
      }>
    } | null
    const results: SearchResult[] = (json?.results ?? [])
      .filter((r) => r.url)
      .map((r) => ({
        title: cleanText(r.title),
        url: r.url!,
        snippet: cleanText(r.text ?? r.highlights?.join(" ")).slice(0, 500),
        publishedAt: r.publishedDate ?? null,
        provider: "exa" as const,
      }))
    return { ok: true, provider: "exa", results }
  } catch (err) {
    return { ok: false, provider: "exa", results: [], error: (err as Error).message }
  }
}
