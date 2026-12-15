import { describe, expect, it } from "vitest"
import { extractContactsFromHtml } from "@/lib/crawl/extractContacts"
import { FIXTURE_HTML } from "@/fixtures/html"

describe("extractContactsFromHtml", () => {
  const contacts = extractContactsFromHtml(FIXTURE_HTML, "https://mamapima.co.ke/contact")

  it("extracts emails from mailto, JSON-LD and obfuscated text", () => {
    const emails = contacts.filter((c) => c.kind === "EMAIL").map((c) => c.normalized)
    expect(emails).toContain("hello@mamapima.co.ke")
    expect(emails).toContain("sales@mamapima.co.ke")
    expect(emails).toContain("orders@mamapima.co.ke")
  })

  it("normalises phones and creates WhatsApp contacts for mobiles", () => {
    const phones = contacts.filter((c) => c.kind === "PHONE").map((c) => c.normalized)
    expect(phones).toContain("+254722123456")
    expect(phones).toContain("+254712345678")
    expect(phones).toContain("+254711000111")
    expect(phones).toContain("+254201234567")
    expect(phones).toContain("+254733123456")
    const whatsapp = contacts.filter((c) => c.kind === "WHATSAPP")
    expect(whatsapp.find((c) => c.normalized === "+254733123456")?.confidence).toBe(5)
    expect(whatsapp.some((c) => c.normalized === "+254722123456")).toBe(true)
    // landline has no WhatsApp contact
    expect(whatsapp.some((c) => c.normalized === "+254201234567")).toBe(false)
  })

  it("extracts social links and forms", () => {
    const kinds = contacts.map((c) => c.kind)
    expect(kinds).toContain("FACEBOOK")
    expect(kinds).toContain("INSTAGRAM")
    expect(kinds).toContain("LINKEDIN")
    expect(kinds).toContain("FORM")
    expect(contacts.find((c) => c.kind === "FORM")?.sourceUrl).toBe("https://mamapima.co.ke/contact")
  })

  it("every contact carries a source URL", () => {
    expect(contacts.length).toBeGreaterThan(8)
    expect(contacts.every((c) => c.sourceUrl === "https://mamapima.co.ke/contact")).toBe(true)
  })
})
