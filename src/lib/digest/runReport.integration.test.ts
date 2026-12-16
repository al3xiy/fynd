import { afterAll, describe, expect, it } from "vitest"
import { createId } from "@paralleldrive/cuid2"
import { eq } from "drizzle-orm"
import { db } from "@/db"
import { contacts, leads, runs, user } from "@/db/schema"
import { env } from "@/lib/env"
import { sendRunReportEmail } from "@/lib/digest/runReport"

const testUserId = createId()
const runId = createId()

describe("manual run report email (Neon integration, sandbox-safe)", () => {
  it("seeds a finished manual run with business and buyer leads", async () => {
    await db.insert(user).values({ id: testUserId, name: "Report Test", email: `runreport-${Date.now()}@example.com` })
    const finishedAt = new Date()
    await db.insert(runs).values({
      id: runId,
      userId: testUserId,
      trigger: "MANUAL",
      mode: "BOTH",
      params: { mode: "BOTH", locations: ["Kenya"], categories: [], targetLeads: 20 },
      status: "DONE",
      startedAt: new Date(finishedAt.getTime() - 12 * 60_000),
      finishedAt,
    })
    const businessId = createId()
    await db.insert(leads).values([
      {
        id: businessId,
        userId: testUserId,
        runId,
        type: "BUSINESS",
        name: "Report Bakery",
        category: "Bakery",
        locationText: "Nakuru",
        website: "https://reportbakery.co.ke",
        sourceUrl: "https://reportbakery.co.ke",
        sourceKind: "SEARCH",
        fitScore: 88,
        whyFit: "Seeded business lead for the run report test fixture",
        dedupeKey: `test-report:${testUserId}:business`,
      },
      {
        id: createId(),
        userId: testUserId,
        runId,
        type: "INTENT",
        name: "@buyer",
        category: "Website",
        locationText: "Kenya",
        sourceUrl: "https://x.com/buyer/status/1",
        sourceKind: "SEARCH",
        platform: "X",
        postUrl: "https://x.com/buyer/status/1",
        fitScore: 70,
        intentScore: 95,
        whyFit: "Seeded buyer lead for the run report test fixture",
        dedupeKey: `test-report:${testUserId}:intent`,
      },
    ])
    await db.insert(contacts).values({
      id: createId(),
      leadId: businessId,
      kind: "EMAIL",
      value: "hello@reportbakery.co.ke",
      normalized: "hello@reportbakery.co.ke",
      label: "generic",
      sourceUrl: "https://reportbakery.co.ke/contact",
      confidence: 4,
    })
    expect(runId).toBeTruthy()
  })

  it("builds the report and stops at the Resend sandbox gate without sending", async () => {
    if (!env.OWNER_EMAIL || !/onboarding@resend\.dev/i.test(env.EMAIL_FROM)) return
    const result = await sendRunReportEmail(runId, testUserId)
    expect(result.leadCount).toBe(2)
    expect(result.status).toBe("SKIPPED")
  })
})

afterAll(async () => {
  await db.delete(user).where(eq(user.id, testUserId))
})
