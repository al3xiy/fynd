import { afterAll, describe, expect, it } from "vitest"
import { createId } from "@paralleldrive/cuid2"
import { eq } from "drizzle-orm"
import { db } from "@/db"
import { contacts, leads, suppressions, user } from "@/db/schema"
import { getFilteredLeads, getPaginatedLeads } from "@/lib/leads/queries"

const testUserId = createId()
const base = new Date("2026-12-16T10:00:00.000Z")

describe("paginated leads with SQL filters (Neon integration)", () => {
  it("seeds 30 leads plus one suppressed lead contact", async () => {
    await db.insert(user).values({ id: testUserId, name: "Pagination Test", email: `pagination-${Date.now()}@example.com` })
    const rows = []
    const contactRows = []
    for (let i = 0; i < 30; i++) {
      const id = createId()
      rows.push({
        id,
        userId: testUserId,
        type: "BUSINESS" as const,
        name: `Test Bakery ${i}`,
        category: i % 2 === 0 ? "Bakery" : "Cafe",
        locationText: ["Nakuru", "Eldoret", "Kisumu"][i % 3],
        website: i < 20 ? `https://example${i}.co.ke` : null,
        sourceUrl: `https://example${i}.co.ke`,
        sourceKind: "SEARCH" as const,
        fitScore: 80,
        whyFit: "Pagination integration fixture lead with a specific fit reason",
        dedupeKey: `test-page:${testUserId}:${i}`,
        firstSeenAt: new Date(base.getTime() - i * 60_000),
      })
      if (i < 15) {
        contactRows.push({
          id: createId(),
          leadId: id,
          kind: "EMAIL" as const,
          value: `hello${i}@example.co.ke`,
          normalized: `hello${i}@example.co.ke`,
          label: "generic" as const,
          sourceUrl: `https://example${i}.co.ke/contact`,
          confidence: 4,
        })
      } else if (i < 20) {
        contactRows.push({
          id: createId(),
          leadId: id,
          kind: "WHATSAPP" as const,
          value: `+2547123456${String(i).padStart(2, "0")}`,
          normalized: `+2547123456${String(i).padStart(2, "0")}`,
          label: "unknown" as const,
          sourceUrl: `https://example${i}.co.ke/contact`,
          confidence: 4,
        })
      }
    }
    await db.insert(leads).values(rows)
    // Lead 29 gets a suppressed email contact, so every query must exclude it.
    if (rows[29]) {
      contactRows.push({
        id: createId(),
        leadId: rows[29].id,
        kind: "EMAIL" as const,
        value: "suppressed@example.co.ke",
        normalized: "suppressed@example.co.ke",
        label: "generic" as const,
        sourceUrl: "https://example29.co.ke/contact",
        confidence: 4,
      })
    }
    await db.insert(contacts).values(contactRows)
    await db.insert(suppressions).values({
      id: createId(),
      userId: testUserId,
      kind: "EMAIL",
      value: "suppressed@example.co.ke",
      reason: "test suppression",
    })
    expect(rows).toHaveLength(30)
  })

  it("paginates with a correct total and no overlap between pages", async () => {
    const page1 = await getPaginatedLeads(testUserId, { type: "BUSINESS" }, 1, 25)
    expect(page1.total).toBe(29)
    expect(page1.totalPages).toBe(2)
    expect(page1.leads).toHaveLength(25)
    expect(page1.leads[0].name).toBe("Test Bakery 0")
    const page2 = await getPaginatedLeads(testUserId, { type: "BUSINESS" }, 2, 25)
    expect(page2.leads).toHaveLength(4)
    const ids1 = new Set(page1.leads.map((l) => l.id))
    expect(page2.leads.every((l) => !ids1.has(l.id))).toBe(true)
  })

  it("applies contact and website filters in SQL", async () => {
    expect((await getPaginatedLeads(testUserId, { type: "BUSINESS", hasEmail: true })).total).toBe(15)
    expect((await getPaginatedLeads(testUserId, { type: "BUSINESS", hasWhatsapp: true })).total).toBe(5)
    expect((await getPaginatedLeads(testUserId, { type: "BUSINESS", noWebsite: true })).total).toBe(9)
  })

  it("searches contacts and escapes LIKE wildcards", async () => {
    const byContact = await getPaginatedLeads(testUserId, { type: "BUSINESS", search: "hello3@example" })
    expect(byContact.total).toBe(1)
    expect(byContact.leads[0].name).toBe("Test Bakery 3")
    const wildcard = await getPaginatedLeads(testUserId, { type: "BUSINESS", search: "%" })
    expect(wildcard.total).toBe(0)
  })

  it("filters by location text and returns all rows unpaginated", async () => {
    expect((await getPaginatedLeads(testUserId, { type: "BUSINESS", location: "Nakuru" })).total).toBe(10)
    const all = await getFilteredLeads(testUserId, { type: "BUSINESS" })
    expect(all).toHaveLength(29)
  })
})

afterAll(async () => {
  await db.delete(user).where(eq(user.id, testUserId))
})
