import { Resend } from "resend"
import { TZDate } from "@date-fns/tz"
import { format } from "date-fns"
import { and, desc, eq } from "drizzle-orm"
import { createId } from "@paralleldrive/cuid2"
import { db } from "@/db"
import { digests, user, userSettings } from "@/db/schema"
import { env } from "@/lib/env"
import { appLocalDate } from "@/lib/time"
import { buildDigestData, renderDigest } from "@/lib/digest/build"

export type DigestSendResult = {
  userId: string
  localDate: string
  status: "SENT" | "SKIPPED" | "FAILED" | "EXISTS" | "NOT_DUE"
  leadCount: number
  resendId?: string | null
  error?: string
}

export async function sendDigestForUser(
  userId: string,
  opts: { now?: Date; ignoreTime?: boolean } = {}
): Promise<DigestSendResult> {
  const now = opts.now ?? new Date()
  const localDate = appLocalDate(now)
  const [existing] = await db
    .select()
    .from(digests)
    .where(and(eq(digests.userId, userId), eq(digests.localDate, localDate)))
    .limit(1)
  if (existing) {
    return {
      userId,
      localDate,
      status: "EXISTS",
      leadCount: existing.leadCount,
      resendId: existing.resendId,
    }
  }

  const [settings] = await db
    .select()
    .from(userSettings)
    .where(eq(userSettings.userId, userId))
    .limit(1)
  if (!opts.ignoreTime && settings) {
    const tz = settings.timezone || "Africa/Nairobi"
    const localTime = format(new TZDate(now.getTime(), tz), "HH:mm")
    const [lh, lm] = localTime.split(":").map(Number)
    const [th, tm] = (settings.digestLocalTime || "07:00").split(":").map(Number)
    const localMinutes = (lh || 0) * 60 + (lm || 0)
    const targetMinutes = (th || 7) * 60 + (tm || 0)
    // 10-minute grace window so a 07:00 cron firing a few seconds early still sends.
    if (localMinutes < targetMinutes - 10) {
      return { userId, localDate, status: "NOT_DUE", leadCount: 0 }
    }
  }

  const built = await buildDigestData(userId, now)
  if (!built) return { userId, localDate, status: "FAILED", leadCount: 0, error: "User not found" }
  const { data, userEmail, digestSkipIfEmpty } = built

  const isSandbox = /onboarding@resend\.dev/i.test(env.EMAIL_FROM)
  const recipient = isSandbox ? env.OWNER_EMAIL : userEmail
  const reportData = data as unknown as Record<string, unknown>

  if (data.leadCount === 0 && digestSkipIfEmpty) {
    await db
      .insert(digests)
      .values({
        id: createId(),
        userId,
        localDate,
        leadCount: 0,
        status: "SKIPPED",
        reportData,
        recipient: null,
      })
      .onConflictDoNothing()
    return { userId, localDate, status: "SKIPPED", leadCount: 0 }
  }

  // Claim the (user, localDate) row first for idempotency.
  const [claimed] = await db
    .insert(digests)
    .values({
      id: createId(),
      userId,
      localDate,
      leadCount: data.leadCount,
      status: "FAILED",
      reportData,
      recipient: null,
    })
    .onConflictDoNothing()
    .returning()
  if (!claimed) return { userId, localDate, status: "EXISTS", leadCount: data.leadCount }

  if (isSandbox && userEmail.toLowerCase() !== env.OWNER_EMAIL.toLowerCase()) {
    await db.update(digests).set({ status: "SKIPPED" }).where(eq(digests.id, claimed.id))
    return {
      userId,
      localDate,
      status: "SKIPPED",
      leadCount: data.leadCount,
      error: "Resend sandbox only delivers to OWNER_EMAIL",
    }
  }
  // Release the claim on any failure below so a later tick (or manual send)
  // can retry the same local date instead of being blocked by EXISTS.
  const releaseClaim = async () => {
    await db.delete(digests).where(eq(digests.id, claimed.id)).catch(() => {})
  }
  if (!env.RESEND_API_KEY || !recipient) {
    await releaseClaim()
    return {
      userId,
      localDate,
      status: "FAILED",
      leadCount: data.leadCount,
      error: "Resend is not configured or recipient missing",
    }
  }
  try {
    const rendered = await renderDigest(data, now)
    const resend = new Resend(env.RESEND_API_KEY)
    const { data: sent, error } = await resend.emails.send({
      from: env.EMAIL_FROM,
      to: [recipient],
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    })
    if (error) {
      await releaseClaim()
      return { userId, localDate, status: "FAILED", leadCount: data.leadCount, error: error.message }
    }
    await db
      .update(digests)
      .set({ status: "SENT", resendId: sent?.id ?? null, sentAt: now, recipient })
      .where(eq(digests.id, claimed.id))
    return {
      userId,
      localDate,
      status: "SENT",
      leadCount: data.leadCount,
      resendId: sent?.id ?? null,
    }
  } catch (err) {
    await releaseClaim()
    return {
      userId,
      localDate,
      status: "FAILED",
      leadCount: data.leadCount,
      error: (err as Error).message,
    }
  }
}

export async function sendAllDueDigests(now = new Date()): Promise<DigestSendResult[]> {
  const rows = await db
    .select({ userId: user.id, settings: userSettings })
    .from(user)
    .leftJoin(userSettings, eq(userSettings.userId, user.id))
  const results: DigestSendResult[] = []
  for (const row of rows) {
    if (row.settings && !row.settings.digestEnabled) continue
    const res = await sendDigestForUser(row.userId, { now, ignoreTime: false })
    if (res.status !== "NOT_DUE") results.push(res)
  }
  return results
}

export async function listDigestsForUser(userId: string, limit = 10) {
  return db
    .select()
    .from(digests)
    .where(eq(digests.userId, userId))
    .orderBy(desc(digests.createdAt))
    .limit(limit)
}
