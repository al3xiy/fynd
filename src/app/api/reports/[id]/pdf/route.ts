import { NextResponse } from "next/server"
import { getApiUser } from "@/lib/auth"
import { getReportForUser } from "@/lib/digest/reports"
import { buildReportPdf } from "@/lib/pdf"

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await params
  const detail = await getReportForUser(user.id, id)
  if (!detail) return NextResponse.json({ error: "Report not found" }, { status: 404 })
  const bytes = await buildReportPdf({
    data: detail.data,
    subject: detail.subject,
    status: detail.report.status,
    recipient: detail.report.recipient,
    resendId: detail.report.resendId,
    localDate: detail.report.localDate,
    sentAt: detail.report.sentAt,
  })
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="fynd-report-${detail.report.localDate}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  })
}
