import { NextResponse } from "next/server"
import { z } from "zod"
import { eq } from "drizzle-orm"
import { getApiUser } from "@/lib/auth"
import { db } from "@/db"
import { userSettings } from "@/db/schema"
import { ensureUserDefaults } from "@/db/seed"
import { getUserLimits } from "@/lib/engine/budget"

const limitsSchema = z.object({
  manualRunsPerDay: z.number().int().min(1).max(100).optional(),
  activeRuns: z.number().int().min(1).max(5).optional(),
  maxStepsPerRun: z.number().int().min(5).max(200).optional(),
  maxSearchesPerRun: z.number().int().min(1).max(200).optional(),
  maxPagesPerRun: z.number().int().min(1).max(300).optional(),
  maxLlmCallsPerRun: z.number().int().min(1).max(500).optional(),
  maxWallMinutesPerRun: z.number().int().min(1).max(60).optional(),
  draftGenerationsPerDay: z.number().int().min(1).max(500).optional(),
  dailySearches: z.number().int().min(1).max(2000).optional(),
})

export async function GET() {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const limits = await getUserLimits(user.id)
  return NextResponse.json({ limits })
}

export async function PUT(request: Request) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = await request.json().catch(() => null)
  const parsed = limitsSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid limits", issues: parsed.error.issues }, { status: 400 })
  }
  await ensureUserDefaults(user.id, user.email)
  const current = await getUserLimits(user.id)
  const merged = { ...current, ...parsed.data }
  await db
    .update(userSettings)
    .set({ limits: merged, updatedAt: new Date() })
    .where(eq(userSettings.userId, user.id))
  return NextResponse.json({ limits: merged })
}
