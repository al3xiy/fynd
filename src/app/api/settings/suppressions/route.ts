import { NextResponse } from "next/server"
import { and, eq, or, isNull } from "drizzle-orm"
import { z } from "zod"
import { createId } from "@paralleldrive/cuid2"
import { getApiUser } from "@/lib/auth"
import { db } from "@/db"
import { suppressions } from "@/db/schema"
import { normalizeSuppressionValue } from "@/lib/policy/suppression"
import { env } from "@/lib/env"

const createSchema = z.object({
  kind: z.enum(["DOMAIN", "EMAIL", "PHONE", "HANDLE"]),
  value: z.string().min(1).max(200),
  reason: z.string().max(300).default(""),
})

export async function GET() {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const rows = await db
    .select()
    .from(suppressions)
    .where(or(eq(suppressions.userId, user.id), isNull(suppressions.userId)))
  return NextResponse.json({ suppressions: rows })
}

export async function POST(request: Request) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = await request.json().catch(() => null)
  const parsed = createSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid suppression", issues: parsed.error.issues }, { status: 400 })
  }
  const normalized = normalizeSuppressionValue(parsed.data.kind, parsed.data.value)
  if (!normalized) return NextResponse.json({ error: "Invalid value" }, { status: 400 })
  const [row] = await db
    .insert(suppressions)
    .values({
      id: createId(),
      userId: user.id,
      kind: parsed.data.kind,
      value: normalized,
      reason: parsed.data.reason || "Added in settings",
    })
    .returning()
  return NextResponse.json({ suppression: row }, { status: 201 })
}

export async function DELETE(request: Request) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const id = new URL(request.url).searchParams.get("id")
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 })
  const isOwner = env.OWNER_EMAIL && user.email.toLowerCase() === env.OWNER_EMAIL.toLowerCase()
  const [deleted] = await db
    .delete(suppressions)
    .where(
      and(
        eq(suppressions.id, id),
        isOwner
          ? or(eq(suppressions.userId, user.id), isNull(suppressions.userId))
          : eq(suppressions.userId, user.id)
      )
    )
    .returning({ id: suppressions.id })
  if (!deleted) return NextResponse.json({ error: "Not found" }, { status: 404 })
  return NextResponse.json({ ok: true })
}
