import { render } from "@react-email/components"
import { eq } from "drizzle-orm"
import { db } from "@/db"
import { user, userSettings } from "@/db/schema"
import { env } from "@/lib/env"
import { BRAND } from "@/lib/brand"
import { appLocalDate, formatShortDate, last24Hours } from "@/lib/time"
import { getFilteredLeads, getRunHealthForUser } from "@/lib/leads/queries"
import { DigestEmail, digestPlainText, type DigestEmailData } from "@/emails/Digest"

export async function buildDigestData(userId: string, now = new Date()): Promise<{
  data: DigestEmailData
  userEmail: string
  digestSkipIfEmpty: boolean
  localDate: string
} | null> {
  const [u] = await db.select().from(user).where(eq(user.id, userId)).limit(1)
  if (!u) return null
  const [settings] = await db
    .select()
    .from(userSettings)
    .where(eq(userSettings.userId, userId))
    .limit(1)
  const { from, to } = last24Hours(now)
  const allLeads = await getFilteredLeads(userId, {
    from: from.toISOString(),
    to: to.toISOString(),
  })
  const mapLead = (l: (typeof allLeads)[number]) => ({
    id: l.id,
    name: l.name,
    category: l.category,
    locationText: l.locationText,
    whyFit: l.whyFit,
    fitScore: l.fitScore,
    intentScore: l.intentScore,
    postUrl: l.postUrl,
    postExcerpt: l.postExcerpt,
    platform: l.platform,
    website: l.website,
    contacts: l.contacts.map((c) => ({
      kind: c.kind,
      value: c.normalized || c.value,
      sourceUrl: c.sourceUrl,
    })),
  })
  const allBuyers = allLeads
    .filter((l) => l.type === "INTENT")
    .sort((a, b) => b.intentScore - a.intentScore || b.fitScore - a.fitScore)
  const allBusinesses = allLeads
    .filter((l) => l.type === "BUSINESS")
    .sort((a, b) => b.fitScore - a.fitScore)
  const buyers = allBuyers.slice(0, 8).map(mapLead)
  const businesses = allBusinesses.slice(0, 12).map(mapLead)
  const health = await getRunHealthForUser(userId, from, to)
  const contactCount = allLeads.reduce((sum, l) => sum + l.contacts.length, 0)
  const data: DigestEmailData = {
    userName: u.name || "",
    localDate: appLocalDate(now),
    dateLabel: formatShortDate(now),
    leadCount: allLeads.length,
    buyerCount: allBuyers.length,
    businessCount: allBusinesses.length,
    contactCount,
    buyers,
    businesses,
    runHealth: {
      runs: health.runs,
      searches: health.searches,
      pages: health.pages,
      errors: health.errors,
      skipped: health.skipped,
      rateLimited: health.rateLimited,
      modelFallbacks: health.modelFallbacks,
    },
    appUrl: env.NEXT_PUBLIC_APP_URL,
  }
  return {
    data,
    userEmail: u.email,
    digestSkipIfEmpty: settings?.digestSkipIfEmpty ?? true,
    localDate: appLocalDate(now),
  }
}

export function digestSubject(data: DigestEmailData, now = new Date()) {
  const count = data.leadCount
  return `${BRAND.name} · ${count} new lead${count === 1 ? "" : "s"} · ${formatShortDate(now)}`
}

export async function renderDigest(
  data: DigestEmailData,
  now = new Date(),
  opts: { fullWidth?: boolean } = {}
) {
  const html = await render(<DigestEmail data={data} fullWidth={opts.fullWidth} />)
  const text = digestPlainText(data)
  return { html, text, subject: digestSubject(data, now) }
}

export async function buildDigestPreview(userId: string, now = new Date()) {
  const result = await buildDigestData(userId, now)
  if (!result) return null
  const rendered = await renderDigest(result.data, now, { fullWidth: true })
  return { ...rendered, data: result.data, skipIfEmpty: result.digestSkipIfEmpty }
}
