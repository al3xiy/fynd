import { NextResponse } from "next/server"
import { and, eq } from "drizzle-orm"
import { getApiUser } from "@/lib/auth"
import { db } from "@/db"
import { watches } from "@/db/schema"
import { watchSchema } from "@/app/api/watches/route"

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await params
  const body = await request.json().catch(() => null)
  const parsed = watchSchema.partial().safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid watch", issues: parsed.error.issues }, { status: 400 })
  }
  const [updated] = await db
    .update(watches)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(and(eq(watches.id, id), eq(watches.userId, user.id)))
    .returning()
  if (!updated) return NextResponse.json({ error: "Not found" }, { status: 404 })
  return NextResponse.json({ watch: updated })
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await params
  const [deleted] = await db
    .delete(watches)
    .where(and(eq(watches.id, id), eq(watches.userId, user.id)))
    .returning({ id: watches.id })
  if (!deleted) return NextResponse.json({ error: "Not found" }, { status: 404 })
  return NextResponse.json({ ok: true })
}
