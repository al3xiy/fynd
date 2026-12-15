import { NextResponse } from "next/server"
import { eq, or, isNull } from "drizzle-orm"
import { z } from "zod"
import { getApiUser } from "@/lib/auth"
import { db } from "@/db"
import { suppressions, userSettings } from "@/db/schema"
import { ensureUserDefaults } from "@/db/seed"
import { isKillSwitchPaused, setKillSwitch } from "@/lib/engine/budget"
import { updateUserSettings } from "@/lib/engine/run"

const patchSchema = z.object({
  digestEnabled: z.boolean().optional(),
  digestLocalTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  digestSkipIfEmpty: z.boolean().optional(),
  timezone: z.string().max(60).optional(),
  animationSpeed: z.enum(["1x", "2x", "off"]).optional(),
  killSwitch: z.boolean().optional(),
})

export async function GET() {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  await ensureUserDefaults(user.id, user.email)
  const [row] = await db
    .select()
    .from(userSettings)
    .where(eq(userSettings.userId, user.id))
    .limit(1)
  const settings = row
    ? {
        userId: row.userId,
        digestEnabled: row.digestEnabled,
        digestLocalTime: row.digestLocalTime,
        digestSkipIfEmpty: row.digestSkipIfEmpty,
        timezone: row.timezone,
        animationSpeed: row.animationSpeed,
      }
    : null
  const sup = await db
    .select()
    .from(suppressions)
    .where(or(eq(suppressions.userId, user.id), isNull(suppressions.userId)))
  const paused = await isKillSwitchPaused()
  return NextResponse.json({ settings, suppressions: sup, killSwitch: paused, user })
}

export async function PATCH(request: Request) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = await request.json().catch(() => null)
  const parsed = patchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid settings", issues: parsed.error.issues }, { status: 400 })
  }
  const { killSwitch, ...settingsPatch } = parsed.data
  await ensureUserDefaults(user.id, user.email)
  if (killSwitch !== undefined) await setKillSwitch(killSwitch)
  await updateUserSettings(user.id, settingsPatch)
  return NextResponse.json({ ok: true })
}
