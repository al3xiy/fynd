import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeftIcon, DownloadIcon, MailIcon } from "lucide-react"
import { requireUser } from "@/lib/auth"
import { getReportForUser } from "@/lib/digest/reports"
import { PageContainer } from "@/components/shell/PageContainer"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { formatDateTime, formatShortDate } from "@/lib/time"

export const metadata = { title: "Report detail" }

export default async function ReportDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser()
  const { id } = await params
  const detail = await getReportForUser(user.id, id)
  if (!detail) notFound()
  const { report, data, subject, html } = detail
  const dateLabel = data.dateLabel || formatShortDate(report.sentAt ?? report.createdAt)

  return (
    <PageContainer
      title={`Daily Intelligence Brief · ${dateLabel}`}
      description={subject}
      actions={
        <>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/reports">
              <ArrowLeftIcon strokeWidth={1.25} className="size-3.5" /> All reports
            </Link>
          </Button>
          <Button variant="outline" size="sm" className="border-hairline" asChild>
            <a href={`/api/reports/${report.id}/pdf`}>
              <DownloadIcon strokeWidth={1.25} className="size-3.5" /> Download PDF
            </a>
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <Card>
          <CardContent className="grid gap-4 px-5 py-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <div className="font-label !text-[10px]">Status</div>
              <div className="mt-1">
                <Badge variant="outline" className="border-hairline text-[10px] uppercase tracking-wider">
                  {report.status.toLowerCase()}
                </Badge>
              </div>
            </div>
            <div>
              <div className="font-label !text-[10px]">Local date</div>
              <div className="mono mt-1 text-sm text-ink">{report.localDate}</div>
            </div>
            <div>
              <div className="font-label !text-[10px]">Leads in brief</div>
              <div className="mono mt-1 text-sm text-ink">
                {data.leadCount} ({data.buyerCount} buyers · {data.businessCount} businesses)
              </div>
            </div>
            <div>
              <div className="font-label !text-[10px]">Delivered</div>
              <div className="mt-1 text-sm text-ink-2">
                {report.sentAt ? formatDateTime(report.sentAt) : "Not sent"}
                {report.recipient && (
                  <div className="mt-0.5 inline-flex items-center gap-1 text-xs text-ink-3">
                    <MailIcon strokeWidth={1.25} className="size-3" /> {report.recipient}
                  </div>
                )}
              </div>
            </div>
            <div>
              <div className="font-label !text-[10px]">Resend ID</div>
              <div className="mono mt-1 break-all text-[11px] text-ink-3">{report.resendId ?? "—"}</div>
            </div>
          </CardContent>
        </Card>

        <div className="overflow-hidden rounded-xl border border-hairline bg-card">
          <div className="flex items-center justify-between border-b border-hairline px-4 py-2.5">
            <span className="font-label !text-[10px]">Email report · as sent</span>
            <span className="text-[11px] text-ink-3">{data.dateLabel}</span>
          </div>
          <iframe
            title={`Daily Intelligence Brief · ${dateLabel}`}
            srcDoc={html}
            className="h-[980px] w-full bg-vellum"
            sandbox=""
          />
        </div>
      </div>
    </PageContainer>
  )
}
