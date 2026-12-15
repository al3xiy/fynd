import { NextResponse } from "next/server"
import { z } from "zod"
import { getApiUser } from "@/lib/auth"
import { generateDraftsForLead } from "@/lib/drafts/generate"
import { updateLeadStatus } from "@/lib/leads/queries"

const schema = z.object({
  action: z.enum(["draft", "skip", "status"]),
  ids: z.array(z.string().min(1)).min(1).max(40),
  status: z.enum(["NEW", "DRAFTED", "CONTACTED", "REPLIED", "WON", "SKIP"]).optional(),
})

export async function POST(request: Request) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = await request.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload", issues: parsed.error.issues }, { status: 400 })
  }
  const { action, ids } = parsed.data
  let ok = 0
  let failed = 0
  if (action === "draft") {
    for (const id of ids) {
      try {
        const res = await generateDraftsForLead({ userId: user.id, leadId: id })
        if (res.ok) ok++
        else failed++
      } catch {
        failed++
      }
    }
  } else {
    const status = action === "skip" ? "SKIP" : parsed.data.status
    if (!status) return NextResponse.json({ error: "Status required" }, { status: 400 })
    for (const id of ids) {
      const res = await updateLeadStatus(user.id, id, status, action === "skip" ? "Marked skipped in bulk" : undefined)
      if (res) ok++
      else failed++
    }
  }
  return NextResponse.json({ ok, failed })
}
