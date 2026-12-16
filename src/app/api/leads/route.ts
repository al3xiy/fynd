import { NextResponse } from "next/server"
import { getApiUser } from "@/lib/auth"
import { getPaginatedLeads } from "@/lib/leads/queries"

export async function GET(request: Request) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const url = new URL(request.url)
  const p = url.searchParams
  const page = Math.floor(Number(p.get("page") ?? "1")) || 1
  const pageSize = Math.floor(Number(p.get("pageSize") ?? "25")) || 25
  const result = await getPaginatedLeads(
    user.id,
    {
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
    },
    page,
    pageSize
  )
  return NextResponse.json(result)
}
