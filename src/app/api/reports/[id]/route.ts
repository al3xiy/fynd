import { NextResponse } from "next/server"
import { getApiUser } from "@/lib/auth"
import { getReportForUser } from "@/lib/digest/reports"

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await params
  const detail = await getReportForUser(user.id, id)
  if (!detail) return NextResponse.json({ error: "Report not found" }, { status: 404 })
  const { report, data, subject, html, text } = detail
  return NextResponse.json({
    report: {
      id: report.id,
      status: report.status,
      localDate: report.localDate,
      leadCount: report.leadCount,
      recipient: report.recipient,
      resendId: report.resendId,
      sentAt: report.sentAt?.toISOString() ?? null,
      createdAt: report.createdAt.toISOString(),
    },
    data,
    subject,
    html,
    text,
  })
}
