import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
  type RGB,
} from "pdf-lib"
import type { DigestEmailData } from "@/emails/Digest"
import { BRAND } from "@/lib/brand"

const PAGE_W = 595.28
const PAGE_H = 841.89
const MARGIN = 44
const CONTENT_W = PAGE_W - MARGIN * 2

const hex = (value: string): RGB => {
  const clean = value.replace("#", "")
  return rgb(
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255
  )
}

const DAMSON = hex("#3a1230")
const VELLUM = hex("#f5efdb")
const CARD = hex("#fbf7ea")
const HAIRLINE = hex("#ded3b9")
const INK2 = hex("#5c3850")
const INK3 = hex("#715a69")
const CHARTREUSE = hex("#c9f24b")

type FontKey = "sans" | "sansBold" | "serif" | "serifBold" | "serifItalic"

type Fonts = Record<FontKey, PDFFont>

function wrapLines(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const clean = (text ?? "").replace(/\r\n/g, "\n")
  if (!clean.trim()) return [""]
  const lines: string[] = []
  for (const paragraph of clean.split("\n")) {
    if (!paragraph.trim()) {
      lines.push("")
      continue
    }
    const words = paragraph.trim().split(/\s+/)
    let current = ""
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate
      } else {
        if (current) lines.push(current)
        if (font.widthOfTextAtSize(word, size) > maxWidth) {
          let chunk = ""
          for (const ch of word) {
            if (font.widthOfTextAtSize(chunk + ch, size) > maxWidth) {
              lines.push(chunk)
              chunk = ch
            } else {
              chunk += ch
            }
          }
          current = chunk
        } else {
          current = word
        }
      }
    }
    if (current) lines.push(current)
  }
  return lines
}

export class PdfBuilder {
  private doc: PDFDocument
  private fonts: Fonts
  private page!: PDFPage
  private pages: PDFPage[] = []
  private y = MARGIN
  private footerLabel: string

  private constructor(doc: PDFDocument, fonts: Fonts, footerLabel: string) {
    this.doc = doc
    this.fonts = fonts
    this.footerLabel = footerLabel
    this.addPage()
  }

  static async create(footerLabel = "Fynd report") {
    const doc = await PDFDocument.create()
    const fonts: Fonts = {
      sans: await doc.embedFont(StandardFonts.Helvetica),
      sansBold: await doc.embedFont(StandardFonts.HelveticaBold),
      serif: await doc.embedFont(StandardFonts.TimesRoman),
      serifBold: await doc.embedFont(StandardFonts.TimesRomanBold),
      serifItalic: await doc.embedFont(StandardFonts.TimesRomanItalic),
    }
    return new PdfBuilder(doc, fonts, footerLabel)
  }

  private addPage() {
    this.page = this.doc.addPage([PAGE_W, PAGE_H])
    this.page.drawRectangle({ x: 0, y: 0, width: PAGE_W, height: PAGE_H, color: VELLUM })
    this.pages.push(this.page)
    this.y = MARGIN
  }

  private font(key: FontKey) {
    return this.fonts[key]
  }

  private drawText(
    text: string,
    x: number,
    top: number,
    size: number,
    fontKey: FontKey,
    color: RGB
  ) {
    const font = this.font(fontKey)
    this.page.drawText(text, {
      x,
      y: PAGE_H - top - size,
      size,
      font,
      color,
    })
  }

  private drawTextRight(
    text: string,
    right: number,
    top: number,
    size: number,
    fontKey: FontKey,
    color: RGB
  ) {
    const font = this.font(fontKey)
    const width = font.widthOfTextAtSize(text, size)
    this.drawText(text, right - width, top, size, fontKey, color)
  }

  ensureSpace(height: number) {
    if (this.y + height > PAGE_H - 64) {
      this.addPage()
    }
  }

  cover(input: {
    kicker: string
    title: string
    subtitle?: string
    meta?: string[]
  }) {
    const titleLines = wrapLines(input.title, this.font("serifBold"), 32, CONTENT_W)
    const subtitleLines = input.subtitle
      ? wrapLines(input.subtitle, this.font("sans"), 10, CONTENT_W - 10)
      : []
    const metaLines = input.meta ?? []
    const headerH =
      116 + titleLines.length * 38 + (subtitleLines.length ? subtitleLines.length * 15 + 14 : 0) + metaLines.length * 13 + 26

    this.page.drawRectangle({
      x: 0,
      y: PAGE_H - headerH,
      width: PAGE_W,
      height: headerH,
      color: DAMSON,
    })
    this.page.drawRectangle({
      x: 0,
      y: PAGE_H - headerH,
      width: PAGE_W,
      height: 4,
      color: CHARTREUSE,
    })

    this.drawText(BRAND.name, MARGIN, 30, 26, "serifBold", VELLUM)
    const brandWidth = this.font("serifBold").widthOfTextAtSize(BRAND.name, 26)
    this.page.drawCircle({
      x: MARGIN + brandWidth + 7,
      y: PAGE_H - 30 - 23,
      size: 3,
      color: CHARTREUSE,
    })

    this.drawText(input.kicker.toUpperCase(), MARGIN, 74, 8, "sansBold", CHARTREUSE)
    const ruleY = HEADER_RULE_TOP
    this.page.drawRectangle({
      x: MARGIN,
      y: PAGE_H - ruleY,
      width: 36,
      height: 3,
      color: CHARTREUSE,
    })

    let top = 94
    for (const line of titleLines) {
      this.drawText(line, MARGIN, top, 32, "serifBold", VELLUM)
      top += 38
    }
    top += 4
    for (const line of subtitleLines) {
      this.drawText(line, MARGIN, top, 10, "sans", hex("#ded3b9"))
      top += 15
    }
    if (metaLines.length) {
      top += 6
      for (const line of metaLines) {
        this.drawText(line, MARGIN, top, 8, "sans", CHARTREUSE)
        top += 13
      }
    }
    // Use actual content bottom for y cursor so variable cover heights work.
    this.y = headerH + 26
  }

  sectionLabel(label: string, right?: string) {
    this.ensureSpace(34)
    this.page.drawRectangle({
      x: MARGIN,
      y: PAGE_H - this.y - 7,
      width: 16,
      height: 3,
      color: CHARTREUSE,
    })
    this.drawText(label.toUpperCase(), MARGIN + 23, this.y - 2, 8, "sansBold", DAMSON)
    if (right) {
      this.drawTextRight(right, PAGE_W - MARGIN, this.y - 2, 8, "sans", INK3)
    }
    this.y += 20
  }

  heading(text: string, opts: { size?: number; color?: RGB; spaceAfter?: number } = {}) {
    const size = opts.size ?? 18
    const color = opts.color ?? DAMSON
    const lines = wrapLines(text, this.font("serifBold"), size, CONTENT_W)
    for (const line of lines) {
      this.ensureSpace(size * 1.35)
      this.drawText(line, MARGIN, this.y, size, "serifBold", color)
      this.y += size * 1.3
    }
    this.y += opts.spaceAfter ?? 5
  }

  paragraph(
    text: string,
    opts: {
      size?: number
      font?: FontKey
      color?: RGB
      x?: number
      maxWidth?: number
      spaceAfter?: number
      lineHeight?: number
    } = {}
  ) {
    const size = opts.size ?? 9.5
    const fontKey = opts.font ?? "sans"
    const color = opts.color ?? INK2
    const x = opts.x ?? MARGIN
    const maxWidth = opts.maxWidth ?? CONTENT_W - (x - MARGIN)
    const lineH = size * (opts.lineHeight ?? 1.45)
    const lines = wrapLines(text, this.font(fontKey), size, maxWidth)
    for (const line of lines) {
      this.ensureSpace(lineH)
      if (line) this.drawText(line, x, this.y, size, fontKey, color)
      this.y += lineH
    }
    this.y += opts.spaceAfter ?? 7
  }

  divider() {
    this.ensureSpace(16)
    this.page.drawLine({
      start: { x: MARGIN, y: PAGE_H - this.y },
      end: { x: PAGE_W - MARGIN, y: PAGE_H - this.y },
      thickness: 0.7,
      color: HAIRLINE,
    })
    this.y += 12
  }

  statRow(items: Array<{ label: string; value: string | number; hint?: string }>) {
    const gap = 9
    const colW = (CONTENT_W - gap * (items.length - 1)) / items.length
    this.ensureSpace(70)
    items.forEach((item, i) => {
      const x = MARGIN + i * (colW + gap)
      this.page.drawRectangle({
        x,
        y: PAGE_H - this.y - 58,
        width: colW,
        height: 58,
        color: CARD,
        borderColor: HAIRLINE,
        borderWidth: 0.8,
      })
      this.drawText(item.label.toUpperCase(), x + 10, this.y + 10, 6.5, "sansBold", INK3)
      this.drawText(String(item.value), x + 10, this.y + 23, 22, "serifBold", DAMSON)
      if (item.hint) this.drawText(item.hint, x + 10, this.y + 48, 6.5, "sans", INK3)
    })
    this.y += 70
  }

  pill(text: string, x: number, top: number, bg: RGB = CHARTREUSE, fg: RGB = DAMSON) {
    const size = 6.8
    const font = this.font("sansBold")
    const w = font.widthOfTextAtSize(text, size) + 12
    this.page.drawRectangle({
      x,
      y: PAGE_H - top - 14,
      width: w,
      height: 14,
      color: bg,
    })
    this.drawText(text, x + 6, top + 2, size, "sansBold", fg)
    return w
  }

  pillRight(text: string, right: number, top: number, bg: RGB = CHARTREUSE, fg: RGB = DAMSON) {
    const size = 6.8
    const font = this.font("sansBold")
    const w = font.widthOfTextAtSize(text, size) + 12
    this.pill(text, right - w, top, bg, fg)
    return w
  }

  spacer(height = 8) {
    this.y += height
  }

  async save(): Promise<Uint8Array> {
    const total = this.pages.length
    this.pages.forEach((page, index) => {
      const lineY = PAGE_H - 46
      page.drawLine({
        start: { x: MARGIN, y: lineY },
        end: { x: PAGE_W - MARGIN, y: lineY },
        thickness: 0.7,
        color: HAIRLINE,
      })
      const footerFont = this.font("sans")
      const left = `${BRAND.name} · ${this.footerLabel}`
      page.drawText(left, {
        x: MARGIN,
        y: PAGE_H - 58,
        size: 7,
        font: footerFont,
        color: INK3,
      })
      const pageLabel = `${index + 1} / ${total}`
      const w = footerFont.widthOfTextAtSize(pageLabel, 7)
      page.drawText(pageLabel, {
        x: PAGE_W - MARGIN - w,
        y: PAGE_H - 58,
        size: 7,
        font: footerFont,
        color: INK3,
      })
    })
    return this.doc.save()
  }
}

const HEADER_RULE_TOP = 86

export type PdfLeadContact = {
  kind: string
  value: string
  normalized?: string
  sourceUrl: string
  label?: string
}

export type PdfLead = {
  id?: string
  name: string
  type: "BUSINESS" | "INTENT"
  category?: string | null
  locationText?: string | null
  website?: string | null
  status?: string | null
  fitScore: number
  intentScore: number
  whyFit: string
  sourceUrl?: string | null
  sourceKind?: string | null
  platform?: string | null
  postUrl?: string | null
  postExcerpt?: string | null
  postedAt?: string | Date | null
  authorHandle?: string | null
  notes?: string | null
  dedupeKey?: string
  firstSeenAt?: string | Date | null
  findings?: Array<{ code: string; label: string; evidenceUrl?: string }>
  contacts: PdfLeadContact[]
  drafts?: Array<{
    channel: string
    subject?: string | null
    body: string
    version?: number
    model?: string
    createdAt?: string | Date
  }>
}

function formatWhen(value?: string | Date | null) {
  if (!value) return ""
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ""
  return d.toLocaleString("en-KE", {
    timeZone: "Africa/Nairobi",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function contactLine(contacts: PdfLeadContact[], max = 4) {
  if (!contacts.length) return "No public contact found"
  return contacts
    .slice(0, max)
    .map((c) => `${c.kind.toLowerCase()} ${c.normalized || c.value}`)
    .join("  ·  ")
}

export async function buildLeadsPdf(input: {
  leads: PdfLead[]
  filterSummary?: string
  generatedAt?: Date
}): Promise<Uint8Array> {
  const { leads } = input
  const generated = input.generatedAt ?? new Date()
  const pdf = await PdfBuilder.create("Leads export")
  const businesses = leads.filter((l) => l.type === "BUSINESS").length
  const buyers = leads.filter((l) => l.type === "INTENT").length
  const contacts = leads.reduce((sum, l) => sum + l.contacts.length, 0)

  pdf.cover({
    kicker: "Leads report",
    title:
      leads.length > 0
        ? `${leads.length} lead${leads.length === 1 ? "" : "s"} in your pipeline.`
        : "No leads match these filters.",
    subtitle:
      "A clean export of your Fynd lead database. Every contact carries a public source link and every reason is grounded in evidence.",
    meta: [
      `GENERATED ${formatWhen(generated).toUpperCase()}`,
      ...(input.filterSummary ? [input.filterSummary.toUpperCase()] : []),
    ],
  })

  pdf.statRow([
    { label: "Total leads", value: leads.length, hint: "Included in this export" },
    { label: "Businesses", value: businesses, hint: "Scored by fit" },
    { label: "Buyers", value: buyers, hint: "Public requests" },
    { label: "Contacts", value: contacts, hint: "Every one sourced" },
  ])

  if (leads.length === 0) {
    pdf.sectionLabel("Result")
    pdf.heading("Nothing matched this view", { size: 20 })
    pdf.paragraph(
      "No leads matched the current search, tab and filters. Adjust the filters on the Leads page or run a new hunt from the Agent stage."
    )
    return pdf.save()
  }

  pdf.sectionLabel("Lead register", `${leads.length} ${leads.length === 1 ? "entry" : "entries"}`)
  leads.forEach((lead, index) => {
    pdf.ensureSpace(106)
    pdf.paragraph(`${String(index + 1).padStart(2, "0")}  ${lead.name}`, {
      size: 13.5,
      font: "serifBold",
      color: DAMSON,
      spaceAfter: 1,
    })
    pdf.paragraph(
      [
        lead.category || (lead.type === "INTENT" ? "Buyer request" : "Business"),
        lead.locationText || "Kenya",
        lead.status ? lead.status.toLowerCase() : null,
        lead.website ? lead.website.replace(/^https?:\/\//, "").replace(/\/$/, "") : null,
        formatWhen(lead.firstSeenAt) ? `found ${formatWhen(lead.firstSeenAt)}` : null,
      ]
        .filter(Boolean)
        .join("  ·  "),
      { size: 8, color: INK3, spaceAfter: 4 }
    )
    pdf.paragraph(
      `SCORE  ${lead.type === "INTENT" ? `INTENT ${lead.intentScore}` : `FIT ${lead.fitScore}`}   ·   CONTACTS ${lead.contacts.length}`,
      { size: 7.5, font: "sansBold", color: DAMSON, spaceAfter: 4 }
    )
    if (lead.whyFit) {
      pdf.paragraph(lead.whyFit, { size: 9, color: INK2, spaceAfter: 3 })
    }
    if (lead.type === "INTENT" && lead.postExcerpt) {
      pdf.paragraph(`“${lead.postExcerpt.slice(0, 240)}”`, {
        size: 8.5,
        font: "serifItalic",
        color: INK2,
        spaceAfter: 3,
      })
    }
    pdf.paragraph(`Contacts: ${contactLine(lead.contacts)}`, {
      size: 8,
      color: INK2,
      spaceAfter: lead.type === "INTENT" && lead.postUrl ? 2 : 6,
    })
    if (lead.type === "INTENT" && lead.postUrl) {
      pdf.paragraph(`Post: ${lead.postUrl}`, { size: 7.5, color: INK3, spaceAfter: 6 })
    }
    if (lead.website) {
      pdf.paragraph(`Website: ${lead.website}`, { size: 7.5, color: INK3, spaceAfter: 6 })
    }
    pdf.divider()
  })
  return pdf.save()
}

export async function buildLeadPdf(lead: PdfLead, generatedAt = new Date()): Promise<Uint8Array> {
  const pdf = await PdfBuilder.create("Lead brief")
  pdf.cover({
    kicker: lead.type === "INTENT" ? "Buyer brief" : "Lead brief",
    title: lead.name,
    subtitle: [lead.category, lead.locationText, lead.website?.replace(/^https?:\/\//, "").replace(/\/$/, "")]
      .filter(Boolean)
      .join("  ·  "),
    meta: [
      `GENERATED ${formatWhen(generatedAt).toUpperCase()}`,
      `SOURCE ${(lead.sourceKind ?? "SEARCH").toUpperCase()}`,
      lead.status ? `STATUS ${lead.status.toUpperCase()}` : "",
    ].filter(Boolean),
  })

  pdf.statRow([
    { label: "Fit score", value: lead.fitScore, hint: "Offer relevance" },
    { label: "Intent score", value: lead.intentScore, hint: "Buyer signal" },
    { label: "Contacts", value: lead.contacts.length, hint: "Public & sourced" },
    { label: "Status", value: (lead.status ?? "NEW").toLowerCase(), hint: "Pipeline stage" },
  ])

  pdf.sectionLabel("Why this lead fits")
  pdf.paragraph(lead.whyFit || "No fit reason recorded.", { size: 11, color: DAMSON, font: "serif" })

  if (lead.type === "INTENT") {
    pdf.sectionLabel("Public request")
    pdf.paragraph(
      [
        lead.platform ? `Platform: ${lead.platform.replace("_", " ").toLowerCase()}` : null,
        lead.postedAt ? `Posted: ${formatWhen(lead.postedAt)}` : null,
        lead.authorHandle ? `Author: @${lead.authorHandle}` : null,
      ]
        .filter(Boolean)
        .join("  ·  ") || "Public request captured by the agent.",
      { size: 9, color: INK2, spaceAfter: 4 }
    )
    if (lead.postExcerpt) {
      pdf.paragraph(`“${lead.postExcerpt}”`, { size: 10, font: "serifItalic", color: DAMSON, spaceAfter: 5 })
    }
    if (lead.postUrl) pdf.paragraph(`Public post: ${lead.postUrl}`, { size: 8, color: INK3 })
  }

  if (lead.findings && lead.findings.length > 0) {
    pdf.sectionLabel("Findings with evidence")
    for (const finding of lead.findings) {
      pdf.ensureSpace(30)
      pdf.paragraph(`${finding.code}  ·  ${finding.label}`, { size: 8.5, color: INK2, spaceAfter: 1 })
      if (finding.evidenceUrl) {
        pdf.paragraph(finding.evidenceUrl, { size: 7.5, color: INK3, spaceAfter: 4 })
      }
    }
    pdf.spacer(3)
  }

  pdf.sectionLabel("Contacts · every one has a source", `${lead.contacts.length}`)
  if (lead.contacts.length === 0) {
    pdf.paragraph("No public contact was found. Nothing has been guessed.", {
      size: 9.5,
      color: INK3,
    })
  } else {
    for (const contact of lead.contacts) {
      pdf.ensureSpace(34)
      pdf.paragraph(`${contact.kind.toLowerCase()}  ${contact.normalized || contact.value}`, {
        size: 9.5,
        font: "sansBold",
        color: DAMSON,
        spaceAfter: 1,
      })
      pdf.paragraph(
        `${contact.label ? `${contact.label} · ` : ""}source: ${contact.sourceUrl}`,
        { size: 7.5, color: INK3, spaceAfter: 4 }
      )
    }
  }

  if (lead.notes && lead.notes.trim()) {
    pdf.sectionLabel("Notes")
    pdf.paragraph(lead.notes, { size: 9.5, color: INK2 })
  }

  const latestEmail = lead.drafts?.find((d) => d.channel === "EMAIL")
  const latestWa = lead.drafts?.find((d) => d.channel === "WHATSAPP")
  if (latestEmail || latestWa) {
    pdf.sectionLabel("Outreach drafts")
    if (latestEmail) {
      pdf.paragraph(`EMAIL · ${latestEmail.subject ?? "Email draft"}`, {
        size: 9.5,
        font: "sansBold",
        color: DAMSON,
        spaceAfter: 2,
      })
      pdf.paragraph(latestEmail.body, { size: 9, color: INK2, spaceAfter: 8 })
    }
    if (latestWa) {
      pdf.paragraph("WHATSAPP", { size: 9.5, font: "sansBold", color: DAMSON, spaceAfter: 2 })
      pdf.paragraph(latestWa.body, { size: 9, color: INK2, spaceAfter: 8 })
    }
  }

  if (lead.sourceUrl) {
    pdf.sectionLabel("Source record")
    pdf.paragraph(lead.sourceUrl, { size: 8, color: INK3, spaceAfter: 2 })
    if (lead.website) pdf.paragraph(lead.website, { size: 8, color: INK3, spaceAfter: 2 })
  }

  pdf.paragraph(
    `${BRAND.name} drafts only. Review every message before sending; you stay in control. Confirmed ${formatWhen(generatedAt)}.`,
    { size: 8, color: INK3, spaceAfter: 0 }
  )
  return pdf.save()
}

export async function buildReportPdf(input: {
  data: DigestEmailData
  subject: string
  status?: string
  recipient?: string | null
  resendId?: string | null
  localDate?: string
  sentAt?: Date | string | null
}): Promise<Uint8Array> {
  const { data } = input
  const pdf = await PdfBuilder.create("Daily Intelligence Brief")
  const dateLabel = data.dateLabel || data.localDate
  pdf.cover({
    kicker: "Daily intelligence brief",
    title:
      data.leadCount > 0
        ? `${data.leadCount} new ${data.leadCount === 1 ? "opportunity" : "opportunities"} in the last 24 hours.`
        : "A quiet day on the board.",
    subtitle:
      data.leadCount > 0
        ? `Your private market brief for ${dateLabel}. Sourced contacts, fit scores and ready-to-review outreach.`
        : "No new leads matched your offer in this 24-hour window. Agent performance shows what was checked.",
    meta: [
      dateLabel.toUpperCase(),
      input.status ? `STATUS ${input.status.toUpperCase()}` : "",
      input.recipient ? `DELIVERED TO ${input.recipient.toUpperCase()}` : "",
    ].filter(Boolean),
  })

  pdf.statRow([
    { label: "New leads", value: data.leadCount, hint: "Last 24 hours" },
    { label: "Buyers", value: data.buyerCount, hint: "Public requests" },
    { label: "Businesses", value: data.businessCount, hint: "Scored by fit" },
    { label: "Contacts", value: data.contactCount, hint: "Every one sourced" },
  ])

  if (data.buyers.length > 0) {
    pdf.sectionLabel("Buyer signals", `${data.buyerCount} ${data.buyerCount === 1 ? "request" : "requests"}`)
    data.buyers.forEach((lead, index) => {
      pdf.ensureSpace(100)
      pdf.paragraph(`${String(index + 1).padStart(2, "0")}  ${lead.name}`, {
        size: 14,
        font: "serifBold",
        color: DAMSON,
        spaceAfter: 1,
      })
      pdf.paragraph(
        `${(lead.platform || "WEB").replace("_", " ")}  ·  ${[lead.category, lead.locationText].filter(Boolean).join("  ·  ")}  ·  INTENT ${lead.intentScore}`,
        { size: 7.5, font: "sansBold", color: INK3, spaceAfter: 4 }
      )
      pdf.paragraph(lead.whyFit, { size: 9, color: INK2, spaceAfter: 3 })
      if (lead.postExcerpt) {
        pdf.paragraph(`“${lead.postExcerpt.slice(0, 240)}”`, {
          size: 8.5,
          font: "serifItalic",
          color: INK2,
          spaceAfter: 3,
        })
      }
      pdf.paragraph(`Contacts: ${contactLine(lead.contacts)}`, { size: 8, color: INK2, spaceAfter: 2 })
      if (lead.postUrl) pdf.paragraph(`Post: ${lead.postUrl}`, { size: 7.5, color: INK3, spaceAfter: 5 })
      pdf.divider()
    })
  }

  if (data.businesses.length > 0) {
    pdf.sectionLabel(
      "Business opportunities",
      `${data.businessCount} ${data.businessCount === 1 ? "business" : "businesses"}`
    )
    data.businesses.forEach((lead, index) => {
      pdf.ensureSpace(98)
      pdf.paragraph(`${String(index + 1).padStart(2, "0")}  ${lead.name}`, {
        size: 13.5,
        font: "serifBold",
        color: DAMSON,
        spaceAfter: 1,
      })
      pdf.paragraph(
        `${[lead.category, lead.locationText].filter(Boolean).join("  ·  ")}  ·  FIT ${lead.fitScore}${lead.website ? `  ·  ${lead.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}` : ""}`,
        { size: 7.5, font: "sansBold", color: INK3, spaceAfter: 4 }
      )
      pdf.paragraph(lead.whyFit, { size: 9, color: INK2, spaceAfter: 3 })
      pdf.paragraph(`Contacts: ${contactLine(lead.contacts)}`, { size: 8, color: INK2, spaceAfter: 5 })
      pdf.divider()
    })
    const shown = data.buyers.length + data.businesses.length
    if (shown < data.leadCount) {
      pdf.paragraph(
        `Showing top ${shown} of ${data.leadCount} leads found in this window. Open ${data.appUrl}/leads for the complete list.`,
        { size: 8, color: INK3, spaceAfter: 8 }
      )
    }
  }

  if (data.buyers.length === 0 && data.businesses.length === 0) {
    pdf.sectionLabel("Result")
    pdf.heading("No new leads in this window", { size: 20 })
    pdf.paragraph(
      "Fynd found no new businesses or buyer requests matching your offer in the last 24 hours. The agent performance below shows what was searched and read."
    )
  }

  pdf.sectionLabel("Agent performance · 24h")
  pdf.statRow([
    { label: "Runs", value: data.runHealth.runs, hint: "Hunt jobs" },
    { label: "Searches", value: data.runHealth.searches, hint: "Web + OSM" },
    { label: "Pages read", value: data.runHealth.pages, hint: "Public sites" },
    { label: "Errors", value: data.runHealth.errors, hint: "Logged & handled" },
  ])
  pdf.paragraph(
    `SKIPPED ${data.runHealth.skipped}  ·  RATE LIMITS ${data.runHealth.rateLimited}  ·  MODEL FALLBACKS ${data.runHealth.modelFallbacks}`,
    { size: 8, font: "sansBold", color: INK3, spaceAfter: 12 }
  )

  pdf.paragraph(
    `Open results: ${data.appUrl}/leads`,
    { size: 9, font: "sansBold", color: DAMSON, spaceAfter: 4 }
  )
  pdf.paragraph(
    `${BRAND.name} drafts only. Review every message before sending; you stay in control. Every contact carries its public source.`,
    { size: 8, color: INK3, spaceAfter: 0 }
  )
  return pdf.save()
}
