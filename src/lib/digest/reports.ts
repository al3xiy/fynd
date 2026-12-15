import { and, desc, eq } from "drizzle-orm"
import { db } from "@/db"
import { digests } from "@/db/schema"
import { BRAND } from "@/lib/brand"
import { formatShortDate } from "@/lib/time"
import { buildDigestData, renderDigest } from "@/lib/digest/build"
import type { DigestEmailData } from "@/emails/Digest"

export type ReportRow = typeof digests.$inferSelect

function isDigestData(value: unknown): value is DigestEmailData {
  return Boolean(
    value &&
      typeof value === "object" &&
      "leadCount" in value &&
      "buyers" in value &&
      "businesses" in value &&
      "runHealth" in value
  )
}

export function reportDataOf(row: Pick<ReportRow, "reportData">): DigestEmailData | null {
  return isDigestData(row.reportData) ? row.reportData : null
}

export function reportSubjectForRow(row: ReportRow, data?: DigestEmailData | null) {
  const count = data?.leadCount ?? row.leadCount
  const dateLabel = data?.dateLabel ?? formatShortDate(row.sentAt ?? row.createdAt)
  return `${BRAND.name} · ${count} new lead${count === 1 ? "" : "s"} · ${dateLabel}`
}

export async function listReportsForUser(userId: string, limit = 60): Promise<ReportRow[]> {
  return db
    .select()
    .from(digests)
    .where(eq(digests.userId, userId))
    .orderBy(desc(digests.createdAt))
    .limit(limit)
}

export async function getReportForUser(userId: string, reportId: string) {
  const [row] = await db
    .select()
    .from(digests)
    .where(and(eq(digests.id, reportId), eq(digests.userId, userId)))
    .limit(1)
  if (!row) return null
  let data = reportDataOf(row)
  if (!data) {
    const when = row.sentAt ?? row.createdAt
    const built = await buildDigestData(userId, when)
    data = built?.data ?? null
  }
  if (!data) return null
  const rendered = await renderDigest(data, row.sentAt ?? row.createdAt)
  return {
    report: row,
    data,
    subject: reportSubjectForRow(row, data),
    html: rendered.html,
    text: rendered.text,
  }
}
