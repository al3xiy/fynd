import { NextResponse } from "next/server"
import { getApiUser } from "@/lib/auth"
import { getLeadDetail } from "@/lib/leads/queries"
import { buildLeadPdf, type PdfLead } from "@/lib/pdf"
import { appLocalDate } from "@/lib/time"

function csvCell(value: unknown) {
  const s = value === null || value === undefined ? "" : String(value)
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

function slug(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await params
  const detail = await getLeadDetail(user.id, id)
  if (!detail) return NextResponse.json({ error: "Lead not found" }, { status: 404 })
  const url = new URL(request.url)
  const format = url.searchParams.get("format") === "pdf" ? "pdf" : "csv"
  const stamp = appLocalDate()
  const base = `fynd-lead-${slug(detail.name) || detail.id}`

  if (format === "pdf") {
    const bytes = await buildLeadPdf(detail as unknown as PdfLead)
    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${base}-${stamp}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    })
  }

  const headers = [
    "Name",
    "Type",
    "Category",
    "Location",
    "Website",
    "Status",
    "FitScore",
    "IntentScore",
    "WhyFit",
    "SourceURL",
    "SourceKind",
    "Platform",
    "PostURL",
    "PostExcerpt",
    "PostedAt",
    "AuthorHandle",
    "Notes",
    "Contacts",
    "Findings",
    "FirstSeenAt",
  ]
  const row = [
    detail.name,
    detail.type,
    detail.category,
    detail.locationText,
    detail.website ?? "",
    detail.status,
    detail.fitScore,
    detail.intentScore,
    detail.whyFit,
    detail.sourceUrl,
    detail.sourceKind,
    detail.platform ?? "",
    detail.postUrl ?? "",
    detail.postExcerpt ?? "",
    detail.postedAt?.toISOString() ?? "",
    detail.authorHandle ?? "",
    detail.notes,
    detail.contacts
      .map((c) => `${c.kind.toLowerCase()}:${c.normalized} (${c.sourceUrl})`)
      .join("; "),
    detail.findings.map((f) => `${f.code}:${f.label}${f.evidenceUrl ? ` (${f.evidenceUrl})` : ""}`).join("; "),
    detail.firstSeenAt.toISOString(),
  ]
  return new Response(
    [headers.join(","), row.map(csvCell).join(",")].join("\r\n"),
    {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${base}-${stamp}.csv"`,
      },
    }
  )
}
