import { NextResponse } from "next/server"
import { eq } from "drizzle-orm"
import { z } from "zod"
import { getApiUser } from "@/lib/auth"
import { db } from "@/db"
import { modelRegistry } from "@/db/schema"

const schema = z.object({
  id: z.string().min(1),
  enabled: z.boolean(),
})

export async function PATCH(request: Request) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = await request.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: "Invalid payload" }, { status: 400 })
  const [updated] = await db
    .update(modelRegistry)
    .set({ enabled: parsed.data.enabled, updatedAt: new Date() })
    .where(eq(modelRegistry.id, parsed.data.id))
    .returning()
  if (!updated) return NextResponse.json({ error: "Model not found" }, { status: 404 })
  return NextResponse.json({ model: updated })
}
