import { and, eq, max } from "drizzle-orm"
import { createId } from "@paralleldrive/cuid2"
import { db } from "@/db"
import { contacts, drafts, leadEvents, leads, offerProfiles } from "@/db/schema"
import { DEMO_OFFER } from "@/fixtures/demoOffer"
import { draftEmail } from "@/lib/drafts/email"
import { draftWhatsApp } from "@/lib/drafts/whatsapp"
import type { EmitEventInput } from "@/lib/engine/events"

export async function generateDraftsForLead(input: {
  userId: string
  leadId: string
  runId?: string
  languages?: string[]
  tone?: string
  instruction?: string
  emit?: (event: EmitEventInput) => Promise<void>
}) {
  const [lead] = await db
    .select()
    .from(leads)
    .where(and(eq(leads.id, input.leadId), eq(leads.userId, input.userId)))
    .limit(1)
  if (!lead) return { ok: false as const, error: "Lead not found" }
  const leadContacts = await db.select().from(contacts).where(eq(contacts.leadId, lead.id))
  const [offerRow] = await db
    .select()
    .from(offerProfiles)
    .where(eq(offerProfiles.userId, input.userId))
    .limit(1)
  const offer = offerRow
    ? {
        displayName: offerRow.displayName,
        businessName: offerRow.businessName,
        offers: offerRow.offers,
        tone: offerRow.tone,
        signature: offerRow.signature,
      }
    : {
        displayName: DEMO_OFFER.displayName,
        businessName: DEMO_OFFER.businessName,
        offers: DEMO_OFFER.offers,
        tone: DEMO_OFFER.tone,
        signature: DEMO_OFFER.signature,
      }
  const draftLead = {
    id: lead.id,
    name: lead.name,
    type: lead.type,
    category: lead.category,
    locationText: lead.locationText,
    website: lead.website,
    sourceUrl: lead.sourceUrl,
    postUrl: lead.postUrl,
    postExcerpt: lead.postExcerpt,
    platform: lead.platform,
    authorHandle: lead.authorHandle,
    whyFit: lead.whyFit,
    findings: lead.findings,
    contacts: leadContacts.map((c) => ({
      kind: c.kind,
      value: c.value,
      normalized: c.normalized,
      sourceUrl: c.sourceUrl,
      label: c.label,
    })),
  }
  const language = input.languages?.[0] ?? (offerRow?.languages?.[0] || "en")
  const [maxRow] = await db
    .select({ version: max(drafts.version) })
    .from(drafts)
    .where(eq(drafts.leadId, lead.id))
  const version = (maxRow?.version ?? 0) + 1

  const email = await draftEmail({
    userId: input.userId,
    runId: input.runId,
    lead: draftLead,
    offer,
    language,
    tone: input.tone ?? offer.tone,
    instruction: input.instruction,
    emit: input.emit,
  })
  const wa = await draftWhatsApp({
    userId: input.userId,
    runId: input.runId,
    lead: draftLead,
    offer,
    language,
    tone: input.tone ?? offer.tone,
    instruction: input.instruction,
    emit: input.emit,
  })

  const emailId = createId()
  const waId = createId()
  await db.insert(drafts).values([
    {
      id: emailId,
      leadId: lead.id,
      channel: "EMAIL",
      language,
      tone: input.tone ?? offer.tone ?? "warm",
      subject: email.subject,
      body: email.body,
      model: email.model,
      version,
    },
    {
      id: waId,
      leadId: lead.id,
      channel: "WHATSAPP",
      language,
      tone: input.tone ?? offer.tone ?? "warm",
      body: wa.body,
      model: wa.model,
      version,
    },
  ])
  if (lead.status === "NEW") {
    await db.update(leads).set({ status: "DRAFTED" }).where(eq(leads.id, lead.id))
    await db.insert(leadEvents).values({
      id: createId(),
      leadId: lead.id,
      from: "NEW",
      to: "DRAFTED",
      note: "Drafts generated",
    })
  }
  const meta = {
    leadId: lead.id,
    emailDraftId: emailId,
    whatsappDraftId: waId,
    subject: email.subject,
    emailModel: email.model,
    whatsappModel: wa.model,
    issues: [...(email.issues ?? []), ...(wa.issues ?? [])],
  }
  if (input.runId && input.emit) {
    await input.emit({
      phase: "DRAFT",
      kind: "DRAFT_READY",
      level: "SUCCESS",
      message: `DRAFT_READY ${lead.name} · email + WhatsApp · ${email.model === "template" ? "template fallback" : email.model}`,
      meta: { tool: "draft_messages", ...meta },
    })
  }
  return {
    ok: true as const,
    leadId: lead.id,
    subject: email.subject,
    email: email.body,
    whatsapp: wa.body,
    model: email.model,
    version,
    draftIds: [emailId, waId],
    issues: meta.issues,
  }
}
