import type { Finding } from "@/db/schema"

export type DraftLead = {
  id?: string
  name: string
  type: "BUSINESS" | "INTENT"
  category?: string | null
  locationText?: string | null
  website?: string | null
  sourceUrl?: string | null
  postUrl?: string | null
  postExcerpt?: string | null
  platform?: string | null
  authorHandle?: string | null
  whyFit?: string | null
  findings?: Finding[]
  contacts?: Array<{ kind: string; value: string; normalized: string; sourceUrl: string; label?: string }>
}

export type DraftOffer = {
  displayName?: string
  businessName?: string
  offers?: Array<{ name: string; valueProp: string; typicalCustomer?: string; priceHint?: string }>
  tone?: string
  signature?: string
}

export type DraftValidation = { ok: boolean; issues: string[] }

function collectAllowed(lead: DraftLead, offer?: DraftOffer) {
  const urls = new Set<string>()
  const phones = new Set<string>()
  const addUrl = (v?: string | null) => {
    if (!v) return
    try {
      const host = new URL(v.startsWith("http") ? v : `https://${v}`).hostname.replace(/^www\./, "")
      urls.add(host.toLowerCase())
    } catch {
      // ignore
    }
  }
  addUrl(lead.website)
  addUrl(lead.sourceUrl)
  addUrl(lead.postUrl)
  for (const c of lead.contacts ?? []) {
    if (["WEBSITE", "FACEBOOK", "INSTAGRAM", "X", "LINKEDIN"].includes(c.kind)) addUrl(c.value)
    if (["PHONE", "WHATSAPP"].includes(c.kind)) {
      const digits = c.normalized.replace(/\D/g, "")
      phones.add(digits)
      if (digits.startsWith("254")) phones.add(`0${digits.slice(3)}`)
    }
  }
  for (const o of offer?.offers ?? []) {
    if (o.priceHint) {
      for (const m of o.priceHint.matchAll(/\d[\d,]*/g)) phones.add(`num:${m[0].replace(/,/g, "")}`)
    }
  }
  return { urls, phones }
}

function extractUrls(text: string) {
  const out: string[] = []
  const re = /\b(?:https?:\/\/|www\.)[^\s)]+/gi
  for (const m of text.matchAll(re)) {
    try {
      out.push(new URL(m[0].startsWith("http") ? m[0] : `https://${m[0]}`).hostname.replace(/^www\./, "").toLowerCase())
    } catch {
      // ignore
    }
  }
  return out
}

function extractBareDomains(text: string) {
  const out: string[] = []
  for (const m of text.matchAll(/\b([a-z0-9-]+\.(?:co\.ke|com|ke|org|net|io|app|shop|africa))\b/gi)) {
    out.push(m[1].toLowerCase().replace(/^www\./, ""))
  }
  return out
}

function extractPhones(text: string) {
  const out: string[] = []
  for (const m of text.matchAll(/(?:\+?254|0)\s?(?:7\d{2}|1\d{2})[\s.-]?\d{3}[\s.-]?\d{3}\b/g)) {
    out.push(m[0].replace(/\D/g, ""))
  }
  return out
}

function extractCurrencyAmounts(text: string) {
  const out: string[] = []
  for (const m of text.matchAll(/(?:kes|ksh|shs?\.?|\$)\s?([\d,]+(?:\.\d+)?)/gi)) {
    out.push(m[1].replace(/,/g, ""))
  }
  return out
}

export function validateEmailDraft(
  input: { subject: string; body: string },
  lead: DraftLead,
  offer?: DraftOffer
): DraftValidation {
  const issues: string[] = []
  const subject = input.subject.trim()
  const body = input.body.trim()
  const subjectWords = subject.split(/\s+/).filter(Boolean)
  if (!subject) issues.push("Subject is empty")
  if (subjectWords.length > 8) issues.push(`Subject is ${subjectWords.length} words (max 8)`)
  if (/!{2,}|act now|urgent|don't miss|last chance/i.test(subject)) issues.push("Subject looks like clickbait")
  const words = body.split(/\s+/).filter(Boolean)
  if (words.length < 80) issues.push(`Email is too short (${words.length} words, need 80–120)`)
  if (words.length > 120) issues.push(`Email is too long (${words.length} words, need 80–120)`)
  if (!/(isn't relevant|is not relevant|won't write again|opt out|unsubscribe)/i.test(body)) {
    issues.push("Email is missing a plain opt-out line")
  }

  const allowed = collectAllowed(lead, offer)
  for (const host of [...extractUrls(body), ...extractUrls(subject), ...extractBareDomains(body)]) {
    if (!allowed.urls.has(host)) issues.push(`Mentions URL not in lead record: ${host}`)
  }
  for (const phone of extractPhones(`${subject}\n${body}`)) {
    if (!allowed.phones.has(phone)) issues.push(`Mentions phone number not in lead record: ${phone}`)
  }
  for (const amount of extractCurrencyAmounts(`${body}`)) {
    if (!allowed.phones.has(`num:${amount}`)) issues.push(`Mentions price not in offer profile: ${amount}`)
  }
  // Reject invented numeric claims like "10+ years", "100 clients".
  const numericClaims =
    body.match(
      /\b\d[\d,]*\+?\s+(?:years?|clients?|customers?|businesses|projects|companies|websites?|apps?|leads?|stores?|branches|%)\b/gi
    ) ?? []
  for (const claim of numericClaims) {
    if (!body.toLowerCase().includes((offer?.offers ?? []).map((o) => (o.priceHint ?? "").toLowerCase()).join(" "))) {
      issues.push(`Possible invented numeric claim: ${claim}`)
    }
  }
  return { ok: issues.length === 0, issues: [...new Set(issues)] }
}

export function validateWhatsAppDraft(
  input: { body: string },
  lead: DraftLead,
  offer?: DraftOffer
): DraftValidation {
  const issues: string[] = []
  const body = input.body.trim()
  const words = body.split(/\s+/).filter(Boolean)
  if (words.length > 60) issues.push(`WhatsApp message is ${words.length} words (max 60)`)
  if (words.length < 5) issues.push("WhatsApp message is too short")
  if (!body.includes("?")) issues.push("WhatsApp message needs one clear question")
  const allowed = collectAllowed(lead, offer)
  for (const host of [...extractUrls(body), ...extractBareDomains(body)]) {
    if (!allowed.urls.has(host)) issues.push(`Mentions URL not in lead record: ${host}`)
  }
  for (const phone of extractPhones(body)) {
    if (!allowed.phones.has(phone)) issues.push(`Mentions phone number not in lead record: ${phone}`)
  }
  for (const amount of extractCurrencyAmounts(body)) {
    if (!allowed.phones.has(`num:${amount}`)) issues.push(`Mentions price not in offer profile: ${amount}`)
  }
  if (!lead.website && extractUrls(body).length > 0) {
    issues.push("Links are only allowed when the lead already has a public website")
  }
  return { ok: issues.length === 0, issues: [...new Set(issues)] }
}
