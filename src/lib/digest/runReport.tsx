import { render } from "@react-email/components"
import { Resend } from "resend"
import { and, eq, inArray } from "drizzle-orm"
import { db } from "@/db"
import { contacts, leads, runs, user } from "@/db/schema"
import { env } from "@/lib/env"
import { BRAND } from "@/lib/brand"
import { formatDuration, formatShortDate } from "@/lib/time"
import { RunReportEmail, runReportPlainText, type RunReportData } from "@/emails/RunReport"

export type RunReportSendResult = {
  runId: string
  status: "SENT" | "FAILED" | "SKIPPED"
  leadCount: number
  resendId?: string | null
  error?: string
}

async function buildRunReportData(runId: string, userId: string): Promise<{
  data: RunReportData
  userEmail: string
} | null> {
  const [run] = await db
    .select()
    .from(runs)
    .where(and(eq(runs.id, runId), eq(runs.userId, userId)))
    .limit(1)
  if (!run) return null
  const [u] = await db.select().from(user).where(eq(user.id, userId)).limit(1)
  if (!u) return null
  const leadRows = await db
    .select()
    .from(leads)
    .where(and(eq(leads.runId, runId), eq(leads.userId, userId)))
  const ids = leadRows.map((l) => l.id)
  const contactRows = ids.length
    ? await db.select().from(contacts).where(inArray(contacts.leadId, ids))
    : []
  const byLead = new Map<string, typeof contactRows[number][]>()
  for (const c of contactRows) {
    const arr = byLead.get(c.leadId) ?? []
    arr.push(c)
    byLead.set(c.leadId, arr)
  }
  const mapLead = (l: (typeof leadRows)[number]) => ({
    id: l.id,
    name: l.name,
    category: l.category,
    locationText: l.locationText,
    whyFit: l.whyFit,
    fitScore: l.fitScore,
    intentScore: l.intentScore,
    website: l.website,
    postUrl: l.postUrl,
    postExcerpt: l.postExcerpt,
    platform: l.platform,
    contacts: (byLead.get(l.id) ?? []).map((c) => ({
      kind: c.kind,
      value: c.normalized || c.value,
      sourceUrl: c.sourceUrl,
    })),
  })
  const buyers = leadRows
    .filter((l) => l.type === "INTENT")
    .sort((a, b) => b.intentScore - a.intentScore)
    .slice(0, 25)
    .map(mapLead)
  const businesses = leadRows
    .filter((l) => l.type === "BUSINESS")
    .sort((a, b) => b.fitScore - a.fitScore)
    .slice(0, 25)
    .map(mapLead)
  const end = run.finishedAt ?? new Date()
  const durationSeconds = run.startedAt
    ? Math.max(0, Math.floor((end.getTime() - new Date(run.startedAt).getTime()) / 1000))
    : 0
  const data: RunReportData = {
    runId: run.id,
    trigger: run.trigger,
    mode: run.mode,
    status: run.status,
    dateLabel: formatShortDate(end),
    durationLabel: formatDuration(durationSeconds),
    locations: run.params.locations ?? [],
    leadCount: leadRows.length,
    buyerCount: leadRows.filter((l) => l.type === "INTENT").length,
    businessCount: leadRows.filter((l) => l.type === "BUSINESS").length,
    contactCount: contactRows.length,
    buyers,
    businesses,
    stats: {
      runs: 1,
      searches: run.stats.searches,
      pages: run.stats.pages,
      errors: run.stats.errors,
      skipped: run.stats.skipped,
      rateLimited: run.stats.rateLimited,
      modelFallbacks: run.stats.modelFallbacks,
      steps: run.stats.steps,
      llmCalls: run.stats.llmCalls,
      tokens: run.stats.tokens,
      duplicates: run.stats.duplicates,
    },
    finishedReason: run.cursor.finishedReason ?? "",
    appUrl: env.NEXT_PUBLIC_APP_URL,
    runUrl: `${env.NEXT_PUBLIC_APP_URL}/runs/${run.id}`,
  }
  return { data, userEmail: u.email }
}

/** Emails the run owner a report for one finished run (manual runs auto-send on completion). */
export async function sendRunReportEmail(runId: string, userId: string): Promise<RunReportSendResult> {
  try {
    const built = await buildRunReportData(runId, userId)
    if (!built) return { runId, status: "FAILED", leadCount: 0, error: "Run not found" }
    const { data, userEmail } = built
    const html = await render(<RunReportEmail data={data} />)
    const text = runReportPlainText(data)
    const subject = `${BRAND.name} · Run report · ${data.leadCount} ${data.leadCount === 1 ? "lead" : "leads"} · ${data.dateLabel}`

    const isSandbox = /onboarding@resend\.dev/i.test(env.EMAIL_FROM)
    const recipient = isSandbox ? env.OWNER_EMAIL : userEmail
    if (isSandbox && userEmail.toLowerCase() !== env.OWNER_EMAIL.toLowerCase()) {
      return {
        runId,
        status: "SKIPPED",
        leadCount: data.leadCount,
        error: "Resend sandbox only delivers to OWNER_EMAIL",
      }
    }
    if (!env.RESEND_API_KEY || !recipient) {
      return { runId, status: "FAILED", leadCount: data.leadCount, error: "Resend is not configured or recipient missing" }
    }
    const resend = new Resend(env.RESEND_API_KEY)
    const { data: sent, error } = await resend.emails.send({
      from: env.EMAIL_FROM,
      to: [recipient],
      subject,
      html,
      text,
    })
    if (error) return { runId, status: "FAILED", leadCount: data.leadCount, error: error.message }
    return { runId, status: "SENT", leadCount: data.leadCount, resendId: sent?.id ?? null }
  } catch (err) {
    return { runId, status: "FAILED", leadCount: 0, error: (err as Error).message }
  }
}
