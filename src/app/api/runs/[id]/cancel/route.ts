import { NextResponse } from "next/server"
import { getApiUser } from "@/lib/auth"
import { cancelRun } from "@/lib/engine/run"

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await params
  const ok = await cancelRun(id, user.id)
  if (!ok) return NextResponse.json({ error: "Run is not active" }, { status: 409 })
  return NextResponse.json({ ok: true })
}
