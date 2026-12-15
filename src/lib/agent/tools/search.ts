import { incrementStats } from "@/lib/engine/events"
import { friendlyError } from "@/lib/errors"
import { searchWeb } from "@/lib/search/governor"
import { osmSearch } from "@/lib/sources/osm"
import { searchWebSchema, osmSearchSchema } from "@/lib/agent/schemas"
import type { ToolContext } from "@/lib/agent/tools/types"

export async function toolSearchWeb(ctx: ToolContext, rawInput: unknown) {
  const input = searchWebSchema.parse(rawInput)
  const display = `search_web · "${input.query}"${input.sites?.length ? ` · site:${input.sites.join(",")}` : ""}`
  await ctx.emit({
    phase: "SEARCH",
    kind: "TOOL_CALL",
    message: display,
    meta: { tool: "search_web", query: input.query, sites: input.sites },
  })
  const res = await searchWeb({
    userId: ctx.userId,
    query: input.query,
    sites: input.sites,
    freshnessDays: input.freshnessDays,
    maxResults: input.maxResults,
  })
  await incrementStats(ctx.runId, { searches: 1 })
  if (res.ok) {
    if (res.results.length === 0) {
      await ctx.emit({
        phase: "SEARCH",
        kind: "TOOL_EMPTY",
        level: "EMPTY",
        message: `${res.provider} · "${input.query}" · no results`,
        meta: { tool: "search_web", provider: res.provider, query: input.query },
      })
      return { ok: true, provider: res.provider, results: [] }
    }
    await ctx.emit({
      phase: "SEARCH",
      kind: "TOOL_OK",
      level: "SUCCESS",
      message: `${res.provider} · "${input.query}" · ${res.results.length} results`,
      meta: {
        tool: "search_web",
        provider: res.provider,
        query: input.query,
        count: res.results.length,
        results: res.results.slice(0, 8),
      },
    })
    return { ok: true, provider: res.provider, results: res.results.slice(0, 8) }
  }
  if (res.skipped === "QUOTA") {
    await incrementStats(ctx.runId, { skipped: 1 })
    await ctx.emit({
      phase: "SEARCH",
      kind: "SKIPPED_QUOTA",
      level: "WARN",
      message: `Search quota · ${res.error ?? "provider reserve reached"}`,
      meta: { tool: "search_web", query: input.query, reason: res.error },
    })
    return { ok: false, skipped: "QUOTA", results: [], error: res.error }
  }
  if (res.skipped === "NO_KEY") {
    await incrementStats(ctx.runId, { skipped: 1 })
    await ctx.emit({
      phase: "SEARCH",
      kind: "SKIPPED_QUOTA",
      level: "WARN",
      message: `Web search unavailable · ${res.error ?? "no provider keys configured"}`,
      meta: { tool: "search_web", query: input.query, reason: res.error },
    })
    return { ok: false, skipped: "NO_KEY", results: [], error: res.error }
  }
  const friendly = /no key|quota|budget|reserve/i.test(res.error ?? "")
    ? "Web search is not available right now. Fynd will continue with other sources."
    : friendlyError(new Error(res.error ?? "search failed"), "Web search providers could not answer this query right now.")
  await ctx.emit({
    phase: "SEARCH",
    kind: "TOOL_FAIL",
    level: "ERROR",
    message: `search_web · "${input.query.slice(0, 50)}" · ${friendly}`,
    meta: { tool: "search_web", query: input.query, error: friendly },
  })
  return { ok: false, error: friendly, results: [] }
}

export async function toolOsmSearch(ctx: ToolContext, rawInput: unknown) {
  const input = osmSearchSchema.parse(rawInput)
  await ctx.emit({
    phase: "SEARCH",
    kind: "TOOL_CALL",
    message: `osm_search · ${input.category} · ${input.place}`,
    meta: { tool: "osm_search", category: input.category, place: input.place },
  })
  const res = await osmSearch({
    categorySlug: input.category,
    place: input.place,
    limit: input.limit ?? 30,
  })
  await incrementStats(ctx.runId, { searches: 1 })
  if (!res.ok) {
    const friendly = "OpenStreetMap results are temporarily unavailable for this category. Fynd will continue with web search."
    await ctx.emit({
      phase: "SEARCH",
      kind: "TOOL_FAIL",
      level: "ERROR",
      message: `osm_search · ${input.category} · ${friendly}`,
      meta: { tool: "osm_search", category: input.category, place: input.place, error: friendly },
    })
    return { ok: false, results: [], error: friendly }
  }
  if (res.results.length === 0) {
    await ctx.emit({
      phase: "SEARCH",
      kind: "TOOL_EMPTY",
      level: "EMPTY",
      message: `osm · ${input.category} · ${input.place} · no results`,
      meta: { tool: "osm_search", category: input.category, place: input.place },
    })
    return { ok: true, results: [] }
  }
  await ctx.emit({
    phase: "SEARCH",
    kind: "TOOL_OK",
    level: "SUCCESS",
    message: `osm · ${input.category} · ${input.place} · ${res.results.length} results${res.cached ? " · cached" : ""}`,
    meta: {
      tool: "osm_search",
      category: input.category,
      place: input.place,
      count: res.results.length,
      cached: res.cached,
    },
  })
  return { ok: true, results: res.results.slice(0, input.limit ?? 30) }
}
