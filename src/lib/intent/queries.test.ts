import { describe, expect, it } from "vitest"
import { buildIntentQueries } from "@/lib/intent/queries"

describe("intent query building", () => {
  it("uses Kenya-wide queries for the global hunt", () => {
    const queries = buildIntentQueries({
      offerText: "We build websites for businesses",
      locations: ["Kenya"],
      intentKeywords: ["website"],
    })
    expect(queries.some((q) => q.query === "need website Kenya")).toBe(true)
    expect(queries.some((q) => /Nairobi/.test(q.query) && /need website/.test(q.query))).toBe(false)
    expect(queries.filter((q) => q.site).length).toBeGreaterThan(0)
  })

  it("keeps the chosen town for location hunts", () => {
    const queries = buildIntentQueries({
      offerText: "We build websites for businesses",
      locations: ["Nakuru"],
      intentKeywords: ["website"],
    })
    expect(queries.some((q) => q.query === "need website Nakuru")).toBe(true)
  })

  it("defaults to Kenya when no locations are given", () => {
    const queries = buildIntentQueries({ offerText: "websites", locations: [] })
    expect(queries.some((q) => /Kenya/.test(q.query))).toBe(true)
  })
})
