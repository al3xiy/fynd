import * as cheerio from "cheerio"
import { promises as dns } from "node:dns"
import {
  emailLabel,
  isValidEmail,
  normalizeEmail,
  normalizePhone,
  normalizeUrl,
} from "@/lib/crawl/normalize"

export type ExtractedContact = {
  kind:
    | "EMAIL"
    | "PHONE"
    | "WHATSAPP"
    | "WEBSITE"
    | "FACEBOOK"
    | "INSTAGRAM"
    | "X"
    | "LINKEDIN"
    | "FORM"
    | "PLATFORM_DM"
  value: string
  normalized: string
  label: "generic" | "sales" | "owner" | "unknown"
  sourceUrl: string
  confidence: number
}

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g
const PHONE_RE = /(?:\+?254[\s.-]?|0)(?:7\d{2}|1\d{2})[\s.-]?\d{3}[\s.-]?\d{3}\b/g
const LANDLINE_RE = /(?:\+?254[\s.-]?|0)(?:20|4\d|5\d|6\d)[\s.-]?\d{3}[\s.-]?\d{4}\b/g

export function extractContactsFromHtml(html: string, pageUrl: string): ExtractedContact[] {
  const $ = cheerio.load(html)
  const out: ExtractedContact[] = []
  const seen = new Set<string>()

  const add = (c: ExtractedContact) => {
    const k = `${c.kind}:${c.normalized}`
    if (seen.has(k)) return
    if (!c.sourceUrl || !c.value || !c.normalized) return
    seen.add(k)
    out.push(c)
  }

  const addEmail = (raw: string, confidence: number) => {
    const email = normalizeEmail(raw)
    if (!isValidEmail(email)) return
    add({
      kind: "EMAIL",
      value: email,
      normalized: email,
      label: emailLabel(email),
      sourceUrl: pageUrl,
      confidence,
    })
  }

  const addPhone = (raw: string, hrefHadWhatsApp: boolean, confidence: number) => {
    const phone = normalizePhone(raw)
    if (!phone) return
    add({
      kind: "PHONE",
      value: phone.e164,
      normalized: phone.e164,
      label: "unknown",
      sourceUrl: pageUrl,
      confidence,
    })
    if (phone.kind === "mobile") {
      add({
        kind: "WHATSAPP",
        value: phone.e164,
        normalized: phone.e164,
        label: "unknown",
        sourceUrl: pageUrl,
        confidence: hrefHadWhatsApp ? 5 : 2,
      })
    }
  }

  // mailto links
  $('a[href^="mailto:"]').each((_, el) => {
    const href = $(el).attr("href") ?? ""
    href
      .replace(/^mailto:/i, "")
      .split(",")
      .forEach((part) => addEmail(part.split("?")[0], 4))
  })

  // tel and WhatsApp links
  $('a[href^="tel:"]').each((_, el) => {
    addPhone(($(el).attr("href") ?? "").replace(/^tel:/i, ""), false, 3)
  })
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href") ?? ""
    if (/wa\.me\/|api\.whatsapp\.com|whatsapp\.com\/send/i.test(href)) {
      const numMatch = href.match(/(?:wa\.me\/|phone=)(\+?\d[\d\s-]{6,})/i)
      if (numMatch) addPhone(decodeURIComponent(numMatch[1]).replace(/\s|-/g, ""), true, 5)
      else add({ kind: "WHATSAPP", value: href, normalized: href, label: "unknown", sourceUrl: pageUrl, confidence: 4 })
    }
  })

  // Social links
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href") ?? ""
    try {
      const abs = new URL(href, pageUrl).toString()
      const host = new URL(abs).hostname.replace(/^www\./, "")
      if (host === "facebook.com" || host.endsWith(".facebook.com")) {
        add({ kind: "FACEBOOK", value: abs, normalized: abs.split("?")[0], label: "unknown", sourceUrl: pageUrl, confidence: 3 })
      } else if (host === "instagram.com") {
        add({ kind: "INSTAGRAM", value: abs, normalized: abs.split("?")[0], label: "unknown", sourceUrl: pageUrl, confidence: 3 })
      } else if (host === "x.com" || host === "twitter.com") {
        add({ kind: "X", value: abs, normalized: abs.split("?")[0], label: "unknown", sourceUrl: pageUrl, confidence: 3 })
      } else if (host === "linkedin.com" || host.endsWith(".linkedin.com")) {
        add({ kind: "LINKEDIN", value: abs, normalized: abs.split("?")[0], label: "unknown", sourceUrl: pageUrl, confidence: 3 })
      }
    } catch {
      // ignore malformed href
    }
  })

  // Forms
  $("form").each((_, el) => {
    const action = $(el).attr("action")
    const abs = action ? new URL(action, pageUrl).toString() : pageUrl
    add({ kind: "FORM", value: abs, normalized: abs, label: "generic", sourceUrl: pageUrl, confidence: 3 })
  })

  // JSON-LD
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const parsed = JSON.parse($(el).text())
      const nodes = Array.isArray(parsed) ? parsed : parsed["@graph"] ? parsed["@graph"] : [parsed]
      for (const node of nodes) {
        if (!node || typeof node !== "object") continue
        if (node.telephone) {
          const phones = Array.isArray(node.telephone) ? node.telephone : [node.telephone]
          phones.forEach((p: string) => addPhone(String(p), false, 4))
        }
        if (node.email) {
          const emails = Array.isArray(node.email) ? node.email : [node.email]
          emails.forEach((e: string) => addEmail(String(e).replace(/^mailto:/i, ""), 4))
        }
        if (Array.isArray(node.sameAs)) {
          for (const link of node.sameAs) {
            const s = String(link)
            const host = new URL(s).hostname.replace(/^www\./, "")
            if (host.includes("facebook.com"))
              add({ kind: "FACEBOOK", value: s, normalized: s, label: "unknown", sourceUrl: pageUrl, confidence: 3 })
            else if (host.includes("instagram.com"))
              add({ kind: "INSTAGRAM", value: s, normalized: s, label: "unknown", sourceUrl: pageUrl, confidence: 3 })
            else if (host === "x.com" || host === "twitter.com")
              add({ kind: "X", value: s, normalized: s, label: "unknown", sourceUrl: pageUrl, confidence: 3 })
            else if (host.includes("linkedin.com"))
              add({ kind: "LINKEDIN", value: s, normalized: s, label: "unknown", sourceUrl: pageUrl, confidence: 3 })
          }
        }
      }
    } catch {
      // ignore invalid JSON-LD
    }
  })

  // Plain text emails and phones
  const text = $.text().replace(/\s+/g, " ")
  const obfuscated = text
    .replace(/\s*[\[(]\s*at\s*[\])]\s*/gi, "@")
    .replace(/\s*[\[(]\s*dot\s*[\])]\s*/gi, ".")
  for (const m of obfuscated.matchAll(EMAIL_RE)) addEmail(m[0], 2)
  for (const m of text.matchAll(PHONE_RE)) addPhone(m[0].replace(/[\s.-]/g, ""), false, 2)
  for (const m of text.matchAll(LANDLINE_RE)) addPhone(m[0].replace(/[\s.-]/g, ""), false, 2)

  return out
}

const mxCache = new Map<string, boolean>()

export async function checkEmailMx(email: string, timeoutMs = 1500): Promise<boolean> {
  const domain = email.split("@")[1]?.toLowerCase()
  if (!domain) return false
  if (mxCache.has(domain)) return mxCache.get(domain)!
  try {
    const result = await Promise.race([
      dns.resolveMx(domain),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), timeoutMs)),
    ])
    const ok = Array.isArray(result) && result.length > 0
    mxCache.set(domain, ok)
    return ok
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code
    if (code === "ENOTFOUND" || code === "ENODATA" || code === "NXDOMAIN") {
      mxCache.set(domain, false)
      return false
    }
    // Transient DNS failure: do not discard a syntactically valid public email.
    return true
  }
}

export async function finalizeContacts(contacts: ExtractedContact[]): Promise<ExtractedContact[]> {
  const ordered = [...contacts].sort((a, b) => b.confidence - a.confidence).slice(0, 20)
  const checked = await Promise.all(
    ordered.map(async (c) => {
      if (c.kind !== "EMAIL") return c
      const mx = await checkEmailMx(c.normalized)
      if (!mx) return null
      return { ...c, confidence: Math.min(5, c.confidence + 1) }
    })
  )
  return checked.filter((c): c is ExtractedContact => Boolean(c))
}

export function normalizeContactValue(kind: ExtractedContact["kind"], value: string) {
  if (kind === "EMAIL") return normalizeEmail(value)
  if (kind === "PHONE" || kind === "WHATSAPP") return normalizePhone(value)?.e164 ?? value
  return normalizeUrl(value)
}
