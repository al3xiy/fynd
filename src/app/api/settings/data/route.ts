import { NextResponse } from "next/server"
import { eq, inArray } from "drizzle-orm"
import { getApiUser } from "@/lib/auth"
import { db } from "@/db"
import {
  contacts,
  digests,
  drafts,
  leadEvents,
  leads,
  offerProfiles,
  runEvents,
  runs,
  suppressions,
  user,
  userSettings,
  watches,
} from "@/db/schema"

export async function GET() {
  const authUser = await getApiUser()
  if (!authUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const userId = authUser.id
  const userLeads = await db.select().from(leads).where(eq(leads.userId, userId))
  const leadIds = userLeads.map((l) => l.id)
  const userRuns = await db.select().from(runs).where(eq(runs.userId, userId))
  const runIds = userRuns.map((r) => r.id)
  const exportData = {
    exportedAt: new Date().toISOString(),
    account: { id: userId, name: authUser.name, email: authUser.email },
    offerProfiles: await db.select().from(offerProfiles).where(eq(offerProfiles.userId, userId)),
    watches: await db.select().from(watches).where(eq(watches.userId, userId)),
    settings: await db.select().from(userSettings).where(eq(userSettings.userId, userId)),
    suppressions: await db.select().from(suppressions).where(eq(suppressions.userId, userId)),
    digests: await db.select().from(digests).where(eq(digests.userId, userId)),
    leads: userLeads,
    contacts: leadIds.length ? await db.select().from(contacts).where(inArray(contacts.leadId, leadIds)) : [],
    drafts: leadIds.length ? await db.select().from(drafts).where(inArray(drafts.leadId, leadIds)) : [],
    leadEvents: leadIds.length ? await db.select().from(leadEvents).where(inArray(leadEvents.leadId, leadIds)) : [],
    runs: userRuns,
    runEvents: runIds.length ? await db.select().from(runEvents).where(inArray(runEvents.runId, runIds)) : [],
  }
  return new NextResponse(JSON.stringify(exportData, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": 'attachment; filename="fynd-data-export.json"',
    },
  })
}

export async function DELETE() {
  const authUser = await getApiUser()
  if (!authUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  await db.delete(user).where(eq(user.id, authUser.id))
  return NextResponse.json({ ok: true })
}
