import { NextResponse } from "next/server"
import { and, desc, eq, gte, sql } from "drizzle-orm"
import { getApiUser } from "@/lib/auth"
import { db } from "@/db"
import { drafts, leads, runs } from "@/db/schema"
import { featureFlags } from "@/lib/env"
import { isKillSwitchPaused } from "@/lib/engine/budget"
import { getSearchGovernorStatus } from "@/lib/search/governor"

export async function GET() {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const paused = await isKillSwitchPaused()
  const governor = await getSearchGovernorStatus(user.id)
  const dayStart = sql`(date_trunc('day', now() AT TIME ZONE 'Africa/Nairobi') AT TIME ZONE 'Africa/Nairobi')`
  const manualRuns = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(runs)
    .where(and(eq(runs.userId, user.id), eq(runs.trigger, "MANUAL"), sql`${runs.createdAt} >= ${dayStart}`))
  const draftsToday = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(drafts)
    .innerJoin(leads, eq(drafts.leadId, leads.id))
    .where(and(eq(leads.userId, user.id), gte(drafts.createdAt, sql`${dayStart}`)))
  const recentRuns = await db
    .select({
      id: runs.id,
      mode: runs.mode,
      trigger: runs.trigger,
      status: runs.status,
      params: runs.params,
      stats: runs.stats,
      createdAt: runs.createdAt,
      startedAt: runs.startedAt,
      finishedAt: runs.finishedAt,
    })
    .from(runs)
    .where(eq(runs.userId, user.id))
    .orderBy(desc(runs.createdAt))
    .limit(12)
  return NextResponse.json({
    killSwitch: paused,
    governor,
    manualRunsToday: manualRuns[0]?.count ?? 0,
    draftsToday: draftsToday[0]?.count ?? 0,
    recentRuns,
    services: {
      groq: featureFlags.groq,
      openrouter: featureFlags.openrouter,
      resend: featureFlags.resend,
      tavily: featureFlags.tavily,
      serper: featureFlags.serper,
      exa: featureFlags.exa,
      googlePlaces: featureFlags.googlePlaces,
      googleOAuth: featureFlags.googleOAuth,
      cron: featureFlags.cron,
    },
  })
}
