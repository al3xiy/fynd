import { NextResponse } from "next/server"
import { z } from "zod"
import { createId } from "@paralleldrive/cuid2"
import { db } from "@/db"
import { suppressions } from "@/db/schema"
import { normalizeSuppressionValue } from "@/lib/policy/suppression"

const schema = z.object({
  kind: z.enum(["DOMAIN", "EMAIL", "PHONE", "HANDLE"]),
  value: z.string().min(2).max(200),
  reason: z.string().max(500).optional(),
})

export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid email, phone, domain or handle." }, { status: 400 })
  }
  const normalized = normalizeSuppressionValue(parsed.data.kind, parsed.data.value)
  if (!normalized) return NextResponse.json({ error: "Invalid value." }, { status: 400 })
  await db.insert(suppressions).values({
    id: createId(),
    userId: null,
    kind: parsed.data.kind,
    value: normalized,
    reason: parsed.data.reason || "Public removal request",
  })
  return NextResponse.json({ ok: true }, { status: 201 })
}
