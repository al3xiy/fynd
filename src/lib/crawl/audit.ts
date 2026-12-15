import * as cheerio from "cheerio"
import type { Finding } from "@/db/schema"
import { domainOf } from "@/lib/crawl/normalize"

export type AuditInput = {
  html: string
  url: string
  loadMs?: number
}

export function auditSite({ html, url, loadMs = 0 }: AuditInput): Finding[] {
  const findings: Finding[] = []
  const $ = cheerio.load(html || "")
  const lower = (html || "").toLowerCase()
  const currentYear = new Date().getFullYear()
  const evidenceUrl = url

  if (url.startsWith("http://")) {
    findings.push({ code: "NO_HTTPS", label: "Site is served over plain HTTP", evidenceUrl })
  }

  const viewport = $('meta[name="viewport"]').attr("content") ?? ""
  if (!viewport) {
    findings.push({ code: "NOT_MOBILE_FRIENDLY", label: "No mobile viewport meta tag", evidenceUrl })
  }

  if (loadMs > 4000) {
    findings.push({ code: "SLOW_SITE", label: `Slow response (${Math.round(loadMs)}ms)`, evidenceUrl })
  }

  const hasWhatsApp = /wa\.me\/|api\.whatsapp\.com|whatsapp\.com\/send/.test(lower)
  if (!hasWhatsApp) {
    findings.push({ code: "NO_WHATSAPP_BUTTON", label: "No WhatsApp contact button on the site", evidenceUrl })
  }

  const hasOrdering = /(book now|book online|order now|order online|add to cart|checkout|reserv|appointment)/i.test(
    lower
  )
  if (!hasOrdering) {
    findings.push({ code: "NO_BOOKING_OR_ORDERING", label: "No online booking or ordering path", evidenceUrl })
  }

  const hasMpesa = /(m-?pesa|mpesa|till number|buy goods|paybill)/i.test(lower)
  if (!hasMpesa) {
    findings.push({ code: "NO_MPESA_PAYMENT_MENTION", label: "No M-Pesa payment mention", evidenceUrl })
  }

  const years = [...lower.matchAll(/(?:©|&copy;|copyright)[^0-9]{0,20}(20\d{2})/g)].map((m) => Number(m[1]))
  if (years.length > 0 && Math.max(...years) < currentYear - 1) {
    findings.push({
      code: "OUTDATED_COPYRIGHT_YEAR",
      label: `Copyright year is ${Math.max(...years)}`,
      evidenceUrl,
    })
  }

  const title = $("title").text().trim()
  const desc = $('meta[name="description"]').attr("content")?.trim() ?? ""
  if (!title || !desc) {
    findings.push({ code: "NO_SEO_BASICS", label: "Missing page title or meta description", evidenceUrl })
  }

  const bodyText = $("body").text().replace(/\s+/g, " ").trim()
  if (bodyText.length < 150) {
    findings.push({ code: "THIN_CONTENT", label: "Very little public content on the homepage", evidenceUrl })
  }

  return findings
}

export function siteAuditFromMetadata(input: {
  url?: string | null
  website?: string | null
  hasContacts?: boolean
}): Finding[] {
  if (!input.website) {
    return [
      {
        code: "NO_WEBSITE",
        label: "No website found in public sources",
        evidenceUrl: input.url ?? undefined,
      },
    ]
  }
  return []
}

export function scoreFit(input: {
  findings: Finding[]
  offerText: string
  category?: string
  hasWebsite?: boolean
  hasContact?: boolean
}): number {
  let score = 50
  const codes = new Set(input.findings.map((f) => f.code))
  const offer = input.offerText.toLowerCase()

  if (codes.has("NO_WEBSITE")) score += 20
  if (codes.has("NOT_MOBILE_FRIENDLY")) score += 10
  if (codes.has("NO_WHATSAPP_BUTTON") && /(whatsapp|chatbot|agent)/.test(offer)) score += 12
  else if (codes.has("NO_WHATSAPP_BUTTON")) score += 5
  if (codes.has("NO_BOOKING_OR_ORDERING") && /(website|order|booking|ecommerce|shop)/.test(offer)) score += 8
  if (codes.has("NO_MPESA_PAYMENT_MENTION") && /(m-?pesa|reconcil|payment|automation|invoice)/.test(offer)) score += 10
  if (codes.has("SLOW_SITE")) score += 5
  if (codes.has("NO_HTTPS")) score += 4
  if (codes.has("NO_SEO_BASICS")) score += 4
  if (codes.has("OUTDATED_COPYRIGHT_YEAR")) score += 3
  if (input.hasWebsite && input.findings.length === 0) score -= 15
  if (input.hasContact) score += 5
  if (input.category && offer.includes(input.category.toLowerCase().split("/")[0].trim())) score += 4
  return Math.max(5, Math.min(98, score))
}

export function reasonForFit(input: {
  findings: Finding[]
  category?: string
  location?: string
  hasWebsite?: boolean
  hasContact?: boolean
  offerText?: string
}): string {
  const top = input.findings.find((f) =>
    ["NO_WEBSITE", "NO_WHATSAPP_BUTTON", "NO_MPESA_PAYMENT_MENTION", "NO_BOOKING_OR_ORDERING", "NOT_MOBILE_FRIENDLY"].includes(
      f.code
    )
  )
  const where = input.location ? ` in ${input.location}` : ""
  const what = input.category ? input.category.toLowerCase() : "business"
  if (top) {
    if (top.code === "NO_WEBSITE") {
      return `${capitalize(what)}${where} with public listings but no website — a clear fit for a simple site and WhatsApp enquiries.`
    }
    if (top.code === "NO_WHATSAPP_BUTTON") {
      return `${capitalize(what)}${where} has a web presence but no WhatsApp button, so enquiries depend on phone calls.`
    }
    if (top.code === "NO_MPESA_PAYMENT_MENTION") {
      return `${capitalize(what)}${where} does not mention M-Pesa online, suggesting manual payment reconciliation.`
    }
    if (top.code === "NO_BOOKING_OR_ORDERING") {
      return `${capitalize(what)}${where} shows no online booking or ordering path.`
    }
    return `${capitalize(what)}${where}: ${top.label.toLowerCase()} (${domainOf(top.evidenceUrl) ?? "own site"}).`
  }
  if (input.hasContact) {
    return `${capitalize(what)}${where} with a public contact route and a usable web presence.`
  }
  return `${capitalize(what)}${where} found in public sources.`
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1)
}
