import { afterAll, describe, expect, it } from "vitest"
import { createId } from "@paralleldrive/cuid2"
import { eq } from "drizzle-orm"
import { db } from "@/db"
import { digests, leads, user, userSettings } from "@/db/schema"
import { buildDigestData } from "@/lib/digest/build"
import { sendDigestForUser } from "@/lib/digest/send"

const testUserId = createId()
const email = `digest-integration-${Date.now()}@example.com`

describe("digest idempotency and 24h window (Neon integration)", () => {
  it("sets up a temporary user", async () => {
    await db.insert(user).values({ id: testUserId, name: "Digest Test", email })
    await db.insert(userSettings).values({
      userId: testUserId,
      digestEnabled: true,
      digestSkipIfEmpty: true,
      timezone: "Africa/Nairobi",
      digestLocalTime: "07:00",
    })
    expect(testUserId).toBeTruthy()
  })

  it("skips empty digest, logs one row, and is idempotent per local day", async () => {
    const now = new Date("2026-12-16T04:00:00.000Z") // 07:00 EAT
    const first = await sendDigestForUser(testUserId, { now, ignoreTime: true })
    expect(first.status).toBe("SKIPPED")
    const second = await sendDigestForUser(testUserId, { now, ignoreTime: true })
    expect(second.status).toBe("EXISTS")
    const rows = await db.select().from(digests).where(eq(digests.userId, testUserId))
    expect(rows).toHaveLength(1)
    expect(rows[0].localDate).toBe("2026-12-16")
    expect(rows[0].status).toBe("SKIPPED")
  })

  it("includes leads from the last 24 hours only, in EAT", async () => {
    const now = new Date("2026-12-17T04:00:00.000Z") // next day 07:00 EAT
    await db.insert(leads).values([
      {
        id: createId(),
        userId: testUserId,
        type: "BUSINESS",
        name: "Old Bakery",
        category: "Bakery",
        locationText: "Nakuru",
        sourceUrl: "https://example.co.ke/old",
        sourceKind: "SEARCH",
        fitScore: 80,
        whyFit: "Old lead outside window",
        dedupeKey: `test:old:${testUserId}`,
        firstSeenAt: new Date(now.getTime() - 48 * 3600_000),
      },
      {
        id: createId(),
        userId: testUserId,
        type: "BUSINESS",
        name: "Fresh Bakery",
        category: "Bakery",
        locationText: "Nakuru",
        sourceUrl: "https://example.co.ke/fresh",
        sourceKind: "SEARCH",
        fitScore: 90,
        whyFit: "Fresh lead inside the last 24 hours in Nakuru",
        dedupeKey: `test:fresh:${testUserId}`,
        firstSeenAt: new Date(now.getTime() - 2 * 3600_000),
      },
    ])
    const built = await buildDigestData(testUserId, now)
    expect(built).not.toBeNull()
    expect(built!.data.leadCount).toBe(1)
    expect(built!.data.businesses).toHaveLength(1)
    expect(built!.data.businesses[0].name).toBe("Fresh Bakery")
    expect(built!.localDate).toBe("2026-12-17")
  })
})

afterAll(async () => {
  await db.delete(user).where(eq(user.id, testUserId))
})
