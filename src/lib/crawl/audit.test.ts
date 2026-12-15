import { describe, expect, it } from "vitest"
import { auditSite, reasonForFit, scoreFit, siteAuditFromMetadata } from "@/lib/crawl/audit"
import { FIXTURE_HTML, MODERN_HTML, THIN_HTML } from "@/fixtures/html"

describe("auditSite", () => {
  it("finds presence issues on a weak site", () => {
    const findings = auditSite({ html: THIN_HTML, url: "http://oldsite.co.ke", loadMs: 5000 })
    const codes = findings.map((f) => f.code)
    expect(codes).toContain("NO_HTTPS")
    expect(codes).toContain("NOT_MOBILE_FRIENDLY")
    expect(codes).toContain("SLOW_SITE")
    expect(codes).toContain("NO_WHATSAPP_BUTTON")
    expect(codes).toContain("NO_BOOKING_OR_ORDERING")
    expect(codes).toContain("NO_MPESA_PAYMENT_MENTION")
    expect(codes).toContain("OUTDATED_COPYRIGHT_YEAR")
    expect(codes).toContain("NO_SEO_BASICS")
    expect(codes).toContain("THIN_CONTENT")
    expect(findings.every((f) => f.evidenceUrl === "http://oldsite.co.ke")).toBe(true)
  })

  it("finds fewer issues on a modern site", () => {
    const findings = auditSite({ html: MODERN_HTML, url: "https://modernclinic.co.ke", loadMs: 400 })
    const codes = findings.map((f) => f.code)
    expect(codes).not.toContain("NOT_MOBILE_FRIENDLY")
    expect(codes).not.toContain("NO_WHATSAPP_BUTTON")
    expect(codes).not.toContain("NO_MPESA_PAYMENT_MENTION")
    expect(codes).not.toContain("NO_BOOKING_OR_ORDERING")
    expect(codes).not.toContain("OUTDATED_COPYRIGHT_YEAR")
  })

  it("flags missing website and scores fit based on offer", () => {
    const findings = siteAuditFromMetadata({ url: "https://www.openstreetmap.org/node/1", website: null })
    expect(findings[0].code).toBe("NO_WEBSITE")
    const score = scoreFit({
      findings,
      offerText: "websites, WhatsApp AI agents, M-Pesa reconciliation, workflow automation",
      category: "Bakery",
      hasContact: true,
    })
    expect(score).toBeGreaterThanOrEqual(75)
    expect(reasonForFit({ findings, category: "Bakery", location: "Nakuru", hasContact: true })).toContain("Nakuru")
    const fixtureFindings = auditSite({ html: FIXTURE_HTML, url: "https://mamapima.co.ke" })
    expect(fixtureFindings.some((f) => f.code === "NO_WHATSAPP_BUTTON")).toBe(false)
  })
})
