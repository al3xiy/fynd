import { NextResponse } from "next/server"
import { desc, eq } from "drizzle-orm"
import { z } from "zod"
import { createId } from "@paralleldrive/cuid2"
import { getApiUser } from "@/lib/auth"
import { db } from "@/db"
import { watches } from "@/db/schema"

export const watchSchema = z.object({
  name: z.string().min(1).max(120),
  mode: z.enum(["BUSINESSES", "BUYERS", "BOTH"]).default("BOTH"),
  locations: z.array(z.string().min(1).max(80)).max(5).default([]),
  categories: z.array(z.string().max(80)).max(20).default([]),
  focusText: z.string().max(500).default(""),
  intentKeywords: z.array(z.string().max(80)).max(10).default([]),
  enabled: z.boolean().default(true),
  frequency: z.enum(["DAILY", "TWICE_DAILY", "WEEKLY"]).default("DAILY"),
})

export async function GET() {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const rows = await db
    .select()
    .from(watches)
    .where(eq(watches.userId, user.id))
    .orderBy(desc(watches.createdAt))
  return NextResponse.json({ watches: rows })
}

export async function POST(request: Request) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = await request.json().catch(() => null)
  const parsed = watchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid watch", issues: parsed.error.issues }, { status: 400 })
  }
  const [row] = await db
    .insert(watches)
    .values({ id: createId(), userId: user.id, ...parsed.data })
    .returning()
  return NextResponse.json({ watch: row }, { status: 201 })
}
