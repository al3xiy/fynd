import { NextResponse } from "next/server"
import { z } from "zod"
import { getApiUser } from "@/lib/auth"
import { updateUserSettings } from "@/lib/engine/run"
import { ensureUserDefaults } from "@/db/seed"

const schema = z.object({
  modelRoles: z.record(z.string(), z.array(z.string().min(1).max(200))),
})

export async function PUT(request: Request) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = await request.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid model roles", issues: parsed.error.issues }, { status: 400 })
  }
  await ensureUserDefaults(user.id, user.email)
  const allowed = ["planner", "extractor", "drafter", "critic", "fallback"]
  const cleaned: Record<string, string[]> = {}
  for (const key of allowed) {
    if (parsed.data.modelRoles[key]) cleaned[key] = parsed.data.modelRoles[key]
  }
  await updateUserSettings(user.id, { modelRoles: cleaned })
  return NextResponse.json({ ok: true, modelRoles: cleaned })
}
