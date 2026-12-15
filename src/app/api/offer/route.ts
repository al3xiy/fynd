import { NextResponse } from "next/server"
import { eq } from "drizzle-orm"
import { z } from "zod"
import { getApiUser } from "@/lib/auth"
import { db } from "@/db"
import { offerProfiles } from "@/db/schema"
import { ensureUserDefaults } from "@/db/seed"

const schema = z.object({
  displayName: z.string().max(120).default(""),
  businessName: z.string().max(160).default(""),
  offers: z
    .array(
      z.object({
        name: z.string().min(1).max(120),
        valueProp: z.string().min(1).max(400),
        typicalCustomer: z.string().max(400).default(""),
        priceHint: z.string().max(120).optional(),
      })
    )
    .max(10)
    .default([]),
  targetNotes: z.string().max(1200).default(""),
  tone: z.enum(["warm", "direct", "formal"]).default("warm"),
  languages: z.array(z.enum(["en", "sw", "sheng"])).default(["en"]),
  signature: z.string().max(500).default(""),
  defaultLocation: z.string().max(100).default("Nairobi"),
})

export async function GET() {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  await ensureUserDefaults(user.id, user.email)
  const [profile] = await db
    .select()
    .from(offerProfiles)
    .where(eq(offerProfiles.userId, user.id))
    .limit(1)
  return NextResponse.json({ offer: profile })
}

export async function PUT(request: Request) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = await request.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid offer profile", issues: parsed.error.issues }, { status: 400 })
  }
  await ensureUserDefaults(user.id, user.email)
  const [updated] = await db
    .update(offerProfiles)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(offerProfiles.userId, user.id))
    .returning()
  return NextResponse.json({ offer: updated })
}
