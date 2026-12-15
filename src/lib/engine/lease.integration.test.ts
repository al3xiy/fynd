import { afterAll, describe, expect, it } from "vitest"
import { createId } from "@paralleldrive/cuid2"
import { eq } from "drizzle-orm"
import { db } from "@/db"
import { runs, user } from "@/db/schema"
import { acquireLease, releaseLease } from "@/lib/engine/lease"

const userId = createId()
const runId = createId()

describe("run lease ownership (Neon integration)", () => {
  it("creates a temporary run", async () => {
    await db.insert(user).values({ id: userId, name: "Lease Test", email: `lease-${Date.now()}@example.com` })
    await db.insert(runs).values({
      id: runId,
      userId,
      mode: "BUSINESSES",
      params: { mode: "BUSINESSES", locations: ["Nairobi"], categories: [] },
      status: "QUEUED",
    })
  })

  it("never lets two workers own a run and ignores stale release tokens", async () => {
    const token1 = await acquireLease(runId)
    expect(token1).toBeTruthy()
    expect(await acquireLease(runId)).toBeNull()

    // A stale worker finishing late must not clear the current owner's lease.
    await releaseLease(runId, "wrong-worker-token")
    const stillLocked = await db.select().from(runs).where(eq(runs.id, runId)).limit(1)
    expect(stillLocked[0]?.leaseId).toBe(token1)
    expect(stillLocked[0]?.lockedUntil).toBeTruthy()

    await releaseLease(runId, token1!)
    const unlocked = await db.select().from(runs).where(eq(runs.id, runId)).limit(1)
    expect(unlocked[0]?.leaseId).toBeNull()
    expect(unlocked[0]?.lockedUntil).toBeNull()

    const token2 = await acquireLease(runId)
    expect(token2).toBeTruthy()
    expect(token2).not.toBe(token1)
    await releaseLease(runId, token2!)
  })
})

afterAll(async () => {
  await db.delete(user).where(eq(user.id, userId))
})
