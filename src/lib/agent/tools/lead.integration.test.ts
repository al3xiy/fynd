import { afterAll, describe, expect, it } from "vitest"
import { createId } from "@paralleldrive/cuid2"
import { eq } from "drizzle-orm"
import { db } from "@/db"
import { leads, runs, user } from "@/db/schema"
import { toolSaveLead } from "@/lib/agent/tools/lead"
import type { ToolContext } from "@/lib/agent/tools/types"

const testUserId = createId()
const runId = createId()
const ctx: ToolContext = { runId, userId: testUserId, emit: async () => {} }

const businessInput = {
  type: "BUSINESS" as const,
  category: "Bakery",
  description: "",
  sourceKind: "OSM" as const,
  fitScore: 80,
  intentScore: 0,
  findings: [],
  contacts: [],
}

describe("cross-run duplicate gate in save_lead (Neon integration)", () => {
  it("seeds a previous run's business and intent leads under old-style keys", async () => {
    await db.insert(user).values({ id: testUserId, name: "Dedupe Test", email: `dedupe-${Date.now()}@example.com` })
    await db.insert(runs).values({
      id: runId,
      userId: testUserId,
      trigger: "MANUAL",
      mode: "BOTH",
      params: { mode: "BOTH", locations: ["Kenya"], categories: [], targetLeads: 20 },
      status: "DONE",
    })
    await db.insert(leads).values([
      {
        id: createId(),
        userId: testUserId,
        runId,
        type: "BUSINESS",
        name: "Mama Pima Bakery",
        category: "Bakery",
        locationText: "Kenya",
        website: "https://mamapima.co.ke",
        sourceUrl: "https://mamapima.co.ke",
        sourceKind: "SEARCH",
        fitScore: 85,
        whyFit: "Seeded from an earlier run with a website domain",
        dedupeKey: "business:mamapima.co.ke",
      },
      {
        id: createId(),
        userId: testUserId,
        runId,
        type: "BUSINESS",
        name: "Safari Salon",
        category: "Salon",
        locationText: "Nakuru",
        website: null,
        sourceUrl: "https://www.openstreetmap.org/node/42",
        sourceKind: "OSM",
        fitScore: 70,
        whyFit: "Seeded salon in Nakuru from an earlier run",
        dedupeKey: "business:safari-salon:nakuru",
      },
      {
        id: createId(),
        userId: testUserId,
        runId,
        type: "INTENT",
        name: "@jane",
        category: "Website",
        locationText: "Kenya",
        sourceUrl: "https://twitter.com/jane/status/555",
        sourceKind: "SEARCH",
        platform: "X",
        postUrl: "https://twitter.com/jane/status/555",
        fitScore: 70,
        intentScore: 90,
        whyFit: "Seeded public request from an earlier run",
        dedupeKey: "intent:https://twitter.com/jane/status/555",
      },
    ])
    expect(runId).toBeTruthy()
  })

  it("rejects the same business found again without a website or town", async () => {
    const res = await toolSaveLead(ctx, {
      ...businessInput,
      name: "Mama Pima Bakery",
      locationText: "Nakuru",
      website: null,
      sourceUrl: "https://www.openstreetmap.org/node/777",
    })
    expect(res.ok).toBe(false)
    expect(res).toMatchObject({ duplicate: true })
  })

  it("rejects the same business by website domain under a different name form", async () => {
    const res = await toolSaveLead(ctx, {
      ...businessInput,
      name: "Mama Pima",
      locationText: "Eldoret",
      website: "https://www.mamapima.co.ke/contact",
      sourceUrl: "https://www.mamapima.co.ke/contact",
      sourceKind: "SEARCH",
    })
    expect(res).toMatchObject({ ok: false, duplicate: true })
  })

  it("rejects the same intent post under its x.com/photo URL variant", async () => {
    const res = await toolSaveLead(ctx, {
      type: "INTENT",
      name: "@jane",
      category: "Website",
      description: "need a website for my bakery",
      locationText: "Kenya",
      sourceUrl: "https://x.com/jane/status/555/photo/1",
      sourceKind: "SEARCH",
      platform: "X",
      postUrl: "https://x.com/jane/status/555/photo/1",
      fitScore: 70,
      intentScore: 90,
      findings: [],
      whyFit: "Same public request, canonical URL variant",
      contacts: [],
    })
    expect(res).toMatchObject({ ok: false, duplicate: true })
  })

  it("still saves a same-named business in a different known town", async () => {
    const res = await toolSaveLead(ctx, {
      ...businessInput,
      name: "Safari Salon",
      category: "Salon",
      locationText: "Eldoret",
      website: null,
      sourceUrl: "https://www.openstreetmap.org/node/999",
    })
    expect(res.ok).toBe(true)
  })
})

afterAll(async () => {
  await db.delete(user).where(eq(user.id, testUserId))
})
