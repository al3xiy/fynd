import { and, eq, or, isNull, lt, sql } from "drizzle-orm"
import { db } from "@/db"
import { runs } from "@/db/schema"

const LEASE_MINUTES = 5

export async function acquireLease(runId: string): Promise<boolean> {
  const updated = await db
    .update(runs)
    .set({ lockedUntil: sql`now() + interval '5 minutes'` })
    .where(
      and(
        eq(runs.id, runId),
        or(isNull(runs.lockedUntil), lt(runs.lockedUntil, sql`now()`))
      )
    )
    .returning({ id: runs.id })
  return updated.length > 0
}

export async function releaseLease(runId: string) {
  await db.update(runs).set({ lockedUntil: null }).where(eq(runs.id, runId))
}

export async function renewLease(runId: string) {
  await db
    .update(runs)
    .set({ lockedUntil: sql`now() + interval '5 minutes'` })
    .where(eq(runs.id, runId))
}

export { LEASE_MINUTES }
