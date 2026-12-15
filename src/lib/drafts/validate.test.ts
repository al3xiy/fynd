import { describe, expect, it } from "vitest"
import { validateEmailDraft, validateWhatsAppDraft, type DraftLead, type DraftOffer } from "@/lib/drafts/validate"
import { templateEmail } from "@/lib/drafts/email"
import { templateWhatsApp } from "@/lib/drafts/whatsapp"

const lead: DraftLead = {
  id: "lead1",
  name: "Mama Pima Bakery",
  type: "BUSINESS",
  category: "Bakery",
  locationText: "Nakuru",
  website: null,
  sourceUrl: "https://www.openstreetmap.org/node/1",
  whyFit: "Bakery in Nakuru with no website.",
  findings: [{ code: "NO_WEBSITE", label: "No website found in public sources", evidenceUrl: "https://www.openstreetmap.org/node/1" }],
  contacts: [
    { kind: "PHONE", value: "+254712345678", normalized: "+254712345678", sourceUrl: "https://www.openstreetmap.org/node/1" },
  ],
}

const offer: DraftOffer = {
  displayName: "Alex Njoroge",
  businessName: "Alex Digital Works",
  offers: [
    {
      name: "Business websites",
      valueProp: "Fast, mobile-friendly websites that turn visitors into enquiries.",
      typicalCustomer: "Small Kenyan businesses",
      priceHint: "From KES 25,000",
    },
  ],
  tone: "warm",
  signature: "Alex Njoroge\nAlex Digital Works",
}

const validEmailBody = Array.from({ length: 86 }, (_, i) => `word${i + 1}`).join(" ") + "\nIf this isn't relevant, tell me and I won't write again."

describe("draft validators", () => {
  it("accepts a clean email draft", () => {
    const result = validateEmailDraft(
      { subject: "Website idea for Mama Pima", body: validEmailBody },
      lead,
      offer
    )
    expect(result.ok, result.issues.join("; ")).toBe(true)
  })

  it("rejects URLs, phone numbers, prices and numeric claims not in the lead record", () => {
    const bodyWithUrl = validEmailBody.replace("word1", "Visit https://invented.example.com today word1")
    const bodyWithPhone = validEmailBody.replace("word1", "Call 0799 000 000 word1")
    const bodyWithPrice = validEmailBody.replace("word1", "Only KES 9,999 word1")
    const bodyWithClaim = validEmailBody.replace("word1", "We built 100 websites word1")
    expect(validateEmailDraft({ subject: "Website idea", body: bodyWithUrl }, lead, offer).ok).toBe(false)
    expect(validateEmailDraft({ subject: "Website idea", body: bodyWithPhone }, lead, offer).ok).toBe(false)
    expect(validateEmailDraft({ subject: "Website idea", body: bodyWithPrice }, lead, offer).ok).toBe(false)
    expect(validateEmailDraft({ subject: "Website idea", body: bodyWithClaim }, lead, offer).ok).toBe(false)
  })

  it("rejects long subjects, short bodies and missing opt-out", () => {
    expect(
      validateEmailDraft({ subject: "This subject has far too many words for a calm outreach email", body: validEmailBody }, lead, offer).ok
    ).toBe(false)
    expect(validateEmailDraft({ subject: "Website idea", body: "Hello Mama Pima. Can we talk?" }, lead, offer).ok).toBe(false)
    expect(
      validateEmailDraft(
        { subject: "Website idea", body: Array.from({ length: 86 }, (_, i) => `word${i + 1}`).join(" ") },
        lead,
        offer
      ).ok
    ).toBe(false)
  })

  it("validates WhatsApp length, question and URLs", () => {
    const good = "Hi Alex here. I noticed no website listed for Mama Pima Bakery in Nakuru. We help Kenyan businesses with business websites. Would it be useful if I shared one quick idea?"
    expect(validateWhatsAppDraft({ body: good }, lead, offer).ok).toBe(true)
    expect(validateWhatsAppDraft({ body: "Hello there. We can help your business with a website. Interested?" }, { ...lead, website: null }, offer).ok).toBe(true)
    expect(validateWhatsAppDraft({ body: "Visit https://invented.example.com and see our work. Interested?" }, lead, offer).ok).toBe(false)
    expect(validateWhatsAppDraft({ body: "Hello there, we can help with a website." }, lead, offer).ok).toBe(false)
    expect(validateWhatsAppDraft({ body: `${good} ${"extra ".repeat(50)}` }, lead, offer).ok).toBe(false)
  })

  it("template drafts pass the same validators (deterministic fallback)", () => {
    const email = templateEmail({ lead, offer })
    const emailCheck = validateEmailDraft(email, lead, offer)
    expect(emailCheck.ok, emailCheck.issues.join("; ")).toBe(true)
    const wa = templateWhatsApp({ lead, offer })
    const waCheck = validateWhatsAppDraft(wa, lead, offer)
    expect(waCheck.ok, waCheck.issues.join("; ")).toBe(true)
  })
})
