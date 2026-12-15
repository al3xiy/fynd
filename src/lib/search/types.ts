export type SearchResult = {
  title: string
  url: string
  snippet: string
  publishedAt?: string | null
  provider: "tavily" | "exa" | "serper"
}

export type SearchResponse = {
  ok: boolean
  provider: "tavily" | "exa" | "serper"
  results: SearchResult[]
  error?: string
  skipped?: "NO_KEY" | "QUOTA"
  status?: number
}

export function cleanText(input: unknown): string {
  if (typeof input !== "string") return ""
  return input.replace(/\s+/g, " ").trim()
}

export async function safeJson(res: Response): Promise<unknown> {
  try {
    return await res.json()
  } catch {
    return null
  }
}
