import { desc, eq } from "drizzle-orm"
import { requireUser } from "@/lib/auth"
import { db } from "@/db"
import { digests } from "@/db/schema"
import { reportDataOf, reportSubjectForRow } from "@/lib/digest/reports"
import { ReportsClient, type ReportListItem } from "@/components/reports/ReportsClient"

export const metadata = { title: "Reports" }

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ report?: string }>
}) {
  const user = await requireUser()
  const sp = await searchParams
  const rows = await db
    .select()
    .from(digests)
    .where(eq(digests.userId, user.id))
    .orderBy(desc(digests.createdAt))
    .limit(60)

  const reports: ReportListItem[] = rows.map((report) => {
    const data = reportDataOf(report)
    return {
      id: report.id,
      status: report.status,
      localDate: report.localDate,
      leadCount: report.leadCount,
      subject: reportSubjectForRow(report, data),
      dateLabel: data?.dateLabel ?? report.localDate,
      buyerCount: data ? data.buyerCount : null,
      businessCount: data ? data.businessCount : null,
      contactCount: data ? data.contactCount : null,
      sentAt: report.sentAt?.toISOString() ?? null,
      createdAt: report.createdAt.toISOString(),
      recipient: report.recipient,
      resendId: report.resendId,
    }
  })

  return <ReportsClient reports={reports} initialReportId={sp.report ?? null} />
}
