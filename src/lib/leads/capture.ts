import { createHash } from "node:crypto"
import { and, eq } from "drizzle-orm"
import { createId } from "@paralleldrive/cuid2"
import { db } from "@/db"
import { contacts, leads, offerProfiles } from "@/db/schema"
import { env } from "@/lib/env"
import { classifyIntentHeuristic } from "@/lib/intent/classify"
import { KENYA_LOCATIONS } from "@/fixtures/intentPhrases"
import {
  emailLabel,
  isValidEmail,
  normalizeEmail,
  normalizePhone,
} from "@/lib/crawl/normalize"
import { checkSuppression } from "@/lib/policy/suppression"

export async function quickCaptureLead(input: { userId: string; text: string; location?: string }) {
  const text = input.text.trim()
  if (text.length < 8) throw new Error("Paste a longer message to capture a lead.")
  const id = createId()
  const sourceUrl = `${env.NEXT_PUBLIC_APP_URL}/leads#paste-${id}`
  const [profile] = await db
    .select()
    .from(offerProfiles)
    .where(eq(offerProfiles.userId, input.userId))
    .limit(1)
  const offerText = profile
    ? `${profile.businessName} ${profile.offers.map((o) => `${o.name} ${o.valueProp}`).join(" ")} ${profile.targetNotes}`
    : "business websites, WhatsApp AI agents, M-Pesa reconciliation, workflow automation"

  const classification = classifyIntentHeuristic({ text, offerText })
  const emails = [...text.matchAll(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g)]
    .map((m) => normalizeEmail(m[0]))
    .filter(isValidEmail)
  const phones = [...text.matchAll(/(?:\+?254[\s.-]?|0)(?:7\d{2}|1\d{2})[\s.-]?\d{3}[\s.-]?\d{3}\b/g)]
    .map((m) => normalizePhone(m[0].replace(/[\s.-]/g, "")))
    .filter(Boolean)

  const contactInput: Array<{
    kind: "EMAIL" | "PHONE" | "WHATSAPP" | "PLATFORM_DM"
    value: string
    normalized: string
    label: "generic" | "sales" | "owner" | "unknown"
    sourceUrl: string
    confidence: number
  }> = []
  for (const e of [...new Set(emails)]) {
    contactInput.push({ kind: "EMAIL", value: e, normalized: e, label: emailLabel(e), sourceUrl, confidence: 4 })
  }
  for (const p of phones) {
    if (!p) continue
    if (!contactInput.some((c) => c.normalized === p.e164)) {
      contactInput.push({ kind: "PHONE", value: p.e164, normalized: p.e164, label: "unknown", sourceUrl, confidence: 4 })
      if (p.kind === "mobile") {
        contactInput.push({ kind: "WHATSAPP", value: p.e164, normalized: p.e164, label: "unknown", sourceUrl, confidence: 4 })
      }
    }
  }
  if (contactInput.length === 0) {
    contactInput.push({
      kind: "PLATFORM_DM",
      value: "Pasted message — reply on WhatsApp",
      normalized: "whatsapp-paste",
      label: "unknown",
      sourceUrl,
      confidence: 3,
    })
  }

  const sup = await checkSuppression(input.userId, {
    emails: emails,
    phones: phones.map((p) => p?.e164 ?? "").filter(Boolean),
  })
  if (sup.suppressed) {
    throw new Error(`Suppressed: matches ${sup.matched?.kind} ${sup.matched?.value}. Lead not saved.`)
  }

  const firstLine = text.split(/\r?\n/)[0].trim()
  const nameMatch = text.match(/name\s*[:\-]\s*([^\n,]{2,60})/i)
  const name = (nameMatch?.[1] ?? firstLine).replace(/\s+/g, " ").slice(0, 80)
  const foundLocation =
    input.location?.trim() ||
    classification.location ||
    KENYA_LOCATIONS.find((l) => text.toLowerCase().includes(l.toLowerCase())) ||
    "Kenya"

  const hash = createHash("sha1").update(text).digest("hex").slice(0, 24)
  const dedupeKey = `intent:paste:${hash}`
  const existing = await db
    .select({ id: leads.id })
    .from(leads)
    .where(and(eq(leads.userId, input.userId), eq(leads.dedupeKey, dedupeKey)))
    .limit(1)
  if (existing[0]) {
    return { duplicate: true as const, leadId: existing[0].id }
  }

  const score = Math.max(60, classification.score)
  await db.insert(leads).values({
    id,
    userId: input.userId,
    runId: null,
    type: "INTENT",
    name: name || "WhatsApp lead",
    category: classification.service || "WhatsApp request",
    description: text.slice(0, 1000),
    locationText: foundLocation,
    website: null,
    sourceUrl,
    sourceKind: "MANUAL",
    platform: "WHATSAPP_PASTE",
    postUrl: sourceUrl,
    postExcerpt: text.slice(0, 500),
    authorHandle: null,
    fitScore: 70,
    intentScore: score,
    findings: [
      {
        code: "WHATSAPP_PASTE",
        label: "Forwarded or pasted message captured by user",
        evidenceUrl: sourceUrl,
      },
    ],
    whyFit: `Pasted WhatsApp request${foundLocation ? ` (${foundLocation})` : ""}: ${classification.reason}`,
    status: "NEW",
    dedupeKey,
  })
  await db.insert(contacts).values(
    contactInput.map((c) => ({
      id: createId(),
      leadId: id,
      kind: c.kind,
      value: c.value,
      normalized: c.normalized,
      label: c.label,
      sourceUrl: c.sourceUrl,
      confidence: c.confidence,
    }))
  )
  return { duplicate: false as const, leadId: id }
}
