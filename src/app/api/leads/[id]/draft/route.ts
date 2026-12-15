import { NextResponse } from "next/server"
import { z } from "zod"
import { getApiUser } from "@/lib/auth"
import { generateDraftsForLead } from "@/lib/drafts/generate"

const schema = z.object({
  language: z.string().max(10).optional(),
  tone: z.enum(["warm", "direct", "formal"]).optional(),
  instruction: z.string().max(200).optional(),
})

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await params
  const body = await request.json().catch(() => ({}))
  const parsed = schema.safeParse(body ?? {})
  if (!parsed.success) return NextResponse.json({ error: "Invalid payload" }, { status: 400 })
  const result = await generateDraftsForLead({
    userId: user.id,
    leadId: id,
    languages: parsed.data.language ? [parsed.data.language] : undefined,
    tone: parsed.data.tone,
    instruction: parsed.data.instruction,
  })
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 404 })
  return NextResponse.json({ ok: true, result })
}
