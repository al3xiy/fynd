import { getApiUser } from "@/lib/auth"
import { getFilteredLeads } from "@/lib/leads/queries"

function csvCell(value: unknown) {
  const s = value === null || value === undefined ? "" : String(value)
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

export async function GET(request: Request) {
  const user = await getApiUser()
  if (!user) return new Response("Unauthorized", { status: 401 })
  const url = new URL(request.url)
  const p = url.searchParams
  const leads = await getFilteredLeads(user.id, {
    type: (p.get("type") as "BUSINESS" | "INTENT" | null) ?? undefined,
    status: p.get("status") ?? undefined,
    search: p.get("search") ?? undefined,
    location: p.get("location") ?? undefined,
    category: p.get("category") ?? undefined,
    runId: p.get("runId") ?? undefined,
    hasEmail: p.get("hasEmail") === "1" ? true : undefined,
    hasWhatsapp: p.get("hasWhatsapp") === "1" ? true : undefined,
    noWebsite: p.get("noWebsite") === "1" ? true : undefined,
    from: p.get("from") ?? undefined,
    to: p.get("to") ?? undefined,
  })
  const headers = [
    "Name",
    "Type",
    "Category",
    "Location",
    "Website",
    "Emails",
    "Phones",
    "WhatsApp",
    "FitScore",
    "IntentScore",
    "Status",
    "SourceURL",
    "PostURL",
    "WhyFit",
    "FoundAt",
  ]
  const rows = leads.map((l) =>
    [
      l.name,
      l.type,
      l.category,
      l.locationText,
      l.website ?? "",
      l.contacts.filter((c) => c.kind === "EMAIL").map((c) => c.normalized).join("; "),
      l.contacts.filter((c) => c.kind === "PHONE").map((c) => c.normalized).join("; "),
      l.contacts.filter((c) => c.kind === "WHATSAPP").map((c) => c.normalized).join("; "),
      l.fitScore,
      l.intentScore,
      l.status,
      l.sourceUrl,
      l.postUrl ?? "",
      l.whyFit,
      l.firstSeenAt.toISOString(),
    ]
      .map(csvCell)
      .join(",")
  )
  const csv = [headers.join(","), ...rows].join("\r\n")
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="fynd-leads.csv"`,
    },
  })
}
