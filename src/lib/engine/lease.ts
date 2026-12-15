import { and, eq, isNull, lt, or, sql } from "drizzle-orm"
import { db } from "@/db"
import { runs } from "@/db/schema"
import { createId } from "@paralleldrive/cuid2"

const LEASE_MINUTES = 15

/** Returns an ownership token when the lease was acquired, otherwise null. */
export async function acquireLease(runId: string): Promise<string | null> {
  const token = createId()
  const updated = await db
    .update(runs)
    .set({
      lockedUntil: sql`now() + interval '15 minutes'`,
      leaseId: token,
    })
    .where(
      and(
        eq(runs.id, runId),
        or(isNull(runs.lockedUntil), lt(runs.lockedUntil, sql`now()`))
      )
    )
    .returning({ id: runs.id })
  return updated.length > 0 ? token : null
}

/** Only clears the lease if this worker still owns the current token. */
export async function releaseLease(runId: string, token: string) {
  await db
    .update(runs)
    .set({ lockedUntil: null, leaseId: null })
    .where(and(eq(runs.id, runId), eq(runs.leaseId, token)))
    .catch(() => {})
}

export async function renewLease(runId: string, token: string) {
  await db
    .update(runs)
    .set({ lockedUntil: sql`now() + interval '15 minutes'` })
    .where(and(eq(runs.id, runId), eq(runs.leaseId, token)))
    .catch(() => {})
}

export { LEASE_MINUTES }
