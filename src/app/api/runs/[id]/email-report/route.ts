import { NextResponse } from "next/server"
import { getApiUser } from "@/lib/auth"
import { getRunForUser } from "@/lib/engine/run"
import { sendRunReportEmail } from "@/lib/digest/runReport"

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await params
  const run = await getRunForUser(id, user.id)
  if (!run) return NextResponse.json({ error: "Not found" }, { status: 404 })
  if (run.status === "RUNNING" || run.status === "QUEUED") {
    return NextResponse.json({ error: "Run is still in progress — email the report after it finishes." }, { status: 409 })
  }
  const result = await sendRunReportEmail(id, user.id)
  return NextResponse.json(
    { result },
    { status: result.status === "FAILED" ? 502 : 200 }
  )
}
