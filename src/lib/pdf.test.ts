import { describe, expect, it } from "vitest"
import { PDFDocument } from "pdf-lib"
import { buildLeadPdf, buildLeadsPdf, buildReportPdf } from "@/lib/pdf"
import { formatLeadDetails, formatRunDetails } from "@/lib/format-details"
import type { DigestEmailData } from "@/emails/Digest"

const lead = {
  id: "l1",
  name: "Mama Pima Bakery",
  type: "BUSINESS" as const,
  category: "Bakery",
  locationText: "Nakuru",
  website: "https://mamapima.co.ke",
  status: "DRAFTED",
  fitScore: 82,
  intentScore: 0,
  whyFit: "Bakery in Nakuru with no website and 2 sourced contacts.",
  sourceUrl: "https://www.openstreetmap.org/node/1",
  sourceKind: "OSM" as const,
  firstSeenAt: new Date("2026-12-15T10:00:00Z"),
  findings: [{ code: "NO_WEBSITE", label: "No website found", evidenceUrl: "https://www.openstreetmap.org/node/1" }],
  contacts: [
    { kind: "PHONE", value: "+254712345678", normalized: "+254712345678", sourceUrl: "https://www.openstreetmap.org/node/1" },
    { kind: "EMAIL", value: "hello@mamapima.co.ke", normalized: "hello@mamapima.co.ke", sourceUrl: "https://mamapima.co.ke/contact" },
  ],
}

const reportData: DigestEmailData = {
  userName: "Alex",
  localDate: "2026-12-16",
  dateLabel: "Wed 16 Dec",
  leadCount: 1,
  buyerCount: 0,
  businessCount: 1,
  contactCount: 2,
  buyers: [],
  businesses: [
    {
      id: "l1",
      name: "Mama Pima Bakery",
      category: "Bakery",
      locationText: "Nakuru",
      whyFit: "Bakery with no website.",
      fitScore: 82,
      website: "https://mamapima.co.ke",
      contacts: [
        { kind: "PHONE", value: "+254712345678", sourceUrl: "https://mamapima.co.ke/contact" },
        { kind: "EMAIL", value: "hello@mamapima.co.ke", sourceUrl: "https://mamapima.co.ke/contact" },
      ],
    },
  ],
  runHealth: { runs: 1, searches: 4, pages: 3, errors: 0, skipped: 0, rateLimited: 1, modelFallbacks: 0 },
  appUrl: "http://localhost:3000",
}

describe("PDF exports", () => {
  it("builds valid multi-page leads, single lead and report PDFs", async () => {
    const many = Array.from({ length: 18 }, (_, i) => ({ ...lead, id: `l${i}`, name: `${lead.name} ${i + 1}` }))
    const leadsPdf = await buildLeadsPdf({ leads: many, filterSummary: "view: businesses" })
    expect(Buffer.from(leadsPdf.slice(0, 5)).toString()).toBe("%PDF-")
    const leadsDoc = await PDFDocument.load(leadsPdf)
    expect(leadsDoc.getPageCount()).toBeGreaterThan(1)

    const leadPdf = await buildLeadPdf(lead)
    expect(Buffer.from(leadPdf.slice(0, 5)).toString()).toBe("%PDF-")
    expect((await PDFDocument.load(leadPdf)).getPageCount()).toBeGreaterThanOrEqual(1)

    const reportPdf = await buildReportPdf({
      data: reportData,
      subject: "Fynd · 1 new lead · Wed 16 Dec",
      status: "SENT",
      recipient: "owner@example.com",
    })
    expect(Buffer.from(reportPdf.slice(0, 5)).toString()).toBe("%PDF-")
    expect((await PDFDocument.load(reportPdf)).getPageCount()).toBeGreaterThanOrEqual(1)
  })

  it("formats lead and run details for copy actions", () => {
    const leadText = formatLeadDetails(lead)
    expect(leadText).toContain("Mama Pima Bakery")
    expect(leadText).toContain("phone +254712345678")
    expect(leadText).toContain("source: https://mamapima.co.ke/contact")
    const runText = formatRunDetails({
      id: "run1",
      mode: "BUSINESSES",
      status: "DONE",
      params: { mode: "BUSINESSES", locations: ["Nakuru"], categories: ["bakery"] },
      stats: {
        steps: 4,
        searches: 2,
        pages: 1,
        leads: 2,
        contacts: 5,
        errors: 0,
        llmCalls: 1,
        tokens: 100,
        skipped: 0,
        duplicates: 1,
        found: 4,
        read: 1,
        hasContact: 2,
        deduped: 2,
        saved: 2,
        rateLimited: 0,
        modelFallbacks: 0,
      },
      cursor: { messages: [], stage: "done", step: 4, toolCalls: 0, coverage: {}, finishedReason: "Run complete" },
      startedAt: new Date("2026-12-16T04:00:00Z"),
      finishedAt: new Date("2026-12-16T04:01:05Z"),
    })
    expect(runText).toContain("Fynd run · run1")
    expect(runText).toContain("Results: 2 leads")
    expect(runText).toContain("Duration: 1m 5s")
  })
})
