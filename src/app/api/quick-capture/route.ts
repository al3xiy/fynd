import { NextResponse } from "next/server"
import { z } from "zod"
import { getApiUser } from "@/lib/auth"
import { ensureUserDefaults } from "@/db/seed"
import { quickCaptureLead } from "@/lib/leads/capture"
import { friendlyError } from "@/lib/errors"

const schema = z.object({
  text: z.string().min(8).max(5000),
  location: z.string().max(80).optional(),
})

export async function POST(request: Request) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = await request.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Paste a message to capture.", issues: parsed.error.issues }, { status: 400 })
  }
  try {
    await ensureUserDefaults(user.id, user.email)
    const result = await quickCaptureLead({
      userId: user.id,
      text: parsed.data.text,
      location: parsed.data.location,
    })
    return NextResponse.json(result, { status: result.duplicate ? 200 : 201 })
  } catch (err) {
    return NextResponse.json({ error: friendlyError(err, "Could not capture that message.") }, { status: 400 })
  }
}
