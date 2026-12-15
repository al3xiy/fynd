import { NextResponse } from "next/server"
import { z } from "zod"
import { eq, and } from "drizzle-orm"
import { getApiUser } from "@/lib/auth"
import { db } from "@/db"
import { leads } from "@/db/schema"
import { getLeadDetail, markLeadDoNotContact, updateLeadStatus } from "@/lib/leads/queries"

const patchSchema = z.object({
  status: z.enum(["NEW", "DRAFTED", "CONTACTED", "REPLIED", "WON", "SKIP"]).optional(),
  notes: z.string().max(4000).optional(),
  doNotContact: z.boolean().optional(),
})

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await params
  const detail = await getLeadDetail(user.id, id)
  if (!detail) return NextResponse.json({ error: "Not found" }, { status: 404 })
  return NextResponse.json({ lead: detail })
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await params
  const body = await request.json().catch(() => null)
  const parsed = patchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload", issues: parsed.error.issues }, { status: 400 })
  }
  if (parsed.data.doNotContact) {
    const ok = await markLeadDoNotContact(user.id, id)
    if (!ok) return NextResponse.json({ error: "Not found" }, { status: 404 })
    return NextResponse.json({ ok: true, suppressed: true })
  }
  const [existing] = await db
    .select()
    .from(leads)
    .where(and(eq(leads.id, id), eq(leads.userId, user.id)))
    .limit(1)
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 })
  if (parsed.data.notes !== undefined) {
    await db.update(leads).set({ notes: parsed.data.notes }).where(eq(leads.id, id))
  }
  if (parsed.data.status) {
    await updateLeadStatus(user.id, id, parsed.data.status)
  }
  const detail = await getLeadDetail(user.id, id)
  return NextResponse.json({ lead: detail })
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await params
  const [deleted] = await db
    .delete(leads)
    .where(and(eq(leads.id, id), eq(leads.userId, user.id)))
    .returning({ id: leads.id })
  if (!deleted) return NextResponse.json({ error: "Lead not found" }, { status: 404 })
  return NextResponse.json({ ok: true, id: deleted.id })
}
