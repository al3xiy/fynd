import { parsePhoneNumberFromString } from "libphonenumber-js"

export function slugify(input: string) {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

export function normalizeUrl(input: string): string {
  let url = input.trim()
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`
  try {
    const u = new URL(url)
    u.hash = ""
    u.hostname = u.hostname.toLowerCase().replace(/^www\./, "")
    if ((u.protocol === "http:" && u.port === "80") || (u.protocol === "https:" && u.port === "443")) {
      u.port = ""
    }
    const drop = [...u.searchParams.keys()].filter(
      (k) => k.startsWith("utm_") || ["fbclid", "gclid", "ref"].includes(k)
    )
    drop.forEach((k) => u.searchParams.delete(k))
    let pathname = u.pathname.replace(/\/+$/, "")
    if (!pathname) pathname = "/"
    u.pathname = pathname
    return u.toString().replace(/\/$/, "")
  } catch {
    return input.trim().toLowerCase()
  }
}

export function domainOf(input: string | null | undefined): string | null {
  if (!input) return null
  try {
    const u = new URL(normalizeUrl(input))
    return u.hostname.replace(/^www\./, "")
  } catch {
    return null
  }
}

export function normalizeEmail(input: string) {
  return input.trim().toLowerCase().replace(/^mailto:/, "").split("?")[0]
}

export function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && !/\s/.test(email)
}

export function emailLabel(email: string): "generic" | "sales" | "owner" | "unknown" {
  const local = email.split("@")[0]?.toLowerCase() ?? ""
  if (/(sales|orders|quotes|bookings)/.test(local)) return "sales"
  if (/^(info|contact|hello|admin|support|enquiries|inquiries|office|mail|help|team)$/.test(local)) {
    return "generic"
  }
  if (/^[a-z]+[._-]?[a-z]+$/.test(local)) return "owner"
  return "unknown"
}

export function normalizePhone(input: string, defaultCountry: "KE" | string = "KE") {
  const cleaned = input.trim().replace(/^tel:/, "")
  const parsed = parsePhoneNumberFromString(
    cleaned.startsWith("+") || cleaned.startsWith("00")
      ? cleaned.startsWith("00")
        ? `+${cleaned.slice(2)}`
        : cleaned
      : cleaned,
    defaultCountry as "KE"
  )
  if (!parsed || !parsed.isValid()) return null
  const national = parsed.nationalNumber
  const countryCode = parsed.countryCallingCode
  const isMobile =
    countryCode === "254"
      ? /^[17]/.test(national)
      : parsed.getType() === "MOBILE" || parsed.getType() === "FIXED_LINE_OR_MOBILE"
  return {
    e164: parsed.number,
    kind: isMobile ? ("mobile" as const) : ("landline" as const),
    country: parsed.country,
  }
}

export function normalizeHandle(input: string) {
  return input.trim().replace(/^@/, "").toLowerCase()
}

/** "Nakuru, Kenya" and "Nakuru" are the same place; bare "Kenya" means unknown town. */
export function locationSlug(location?: string | null): string {
  const cleaned = (location ?? "")
    .trim()
    .toLowerCase()
    .replace(/,?\s*kenya\s*$/, "")
    .trim()
  return slugify(cleaned)
}

export function locationsEquivalent(a?: string | null, b?: string | null): boolean {
  const x = locationSlug(a)
  const y = locationSlug(b)
  return !x || !y || x === y
}

export function dedupeKeyForBusiness(input: {
  name: string
  location?: string
  website?: string | null
}) {
  const domain = domainOf(input.website)
  if (domain) return `business:${domain}`
  return `business:${slugify(input.name)}:${locationSlug(input.location)}`
}

export function dedupeKeyForIntent(input: { postUrl?: string | null; excerpt?: string | null; handle?: string | null; platform?: string | null }) {
  if (input.postUrl) {
    const normalized = normalizeUrl(input.postUrl)
    try {
      const u = new URL(normalized)
      u.hostname = u.hostname.replace(/^(mobile\.)?twitter\.com$/, "x.com")
      let path = u.pathname.replace(/\/+$/, "")
      // X: /<user>/status/<id>/photo/1 and friends are the same post as /status/<id>
      path = path.replace(/(\/status\/\d+)\/(photo|analytics|likes|retweets).*$/i, "$1")
      const host = u.hostname
      if (host === "reddit.com") {
        const m = path.match(/\/comments\/[a-z0-9]+/i)
        if (m?.index !== undefined) path = path.slice(0, m.index + m[0].length)
      }
      if (host === "facebook.com" || host.endsWith(".facebook.com")) {
        const id =
          u.searchParams.get("story_fbid") ||
          u.searchParams.get("id") ||
          path.match(/\/(?:posts|permalink)\/(\d+)/)?.[1]
        if (id) return `intent:facebook:${id}`
      }
      u.pathname = path
      u.search = ""
      u.hash = ""
      return `intent:${u.toString().replace(/\/$/, "")}`
    } catch {
      return `intent:${normalized}`
    }
  }
  const text = `${input.platform ?? ""}:${input.handle ?? ""}:${(input.excerpt ?? "").slice(0, 80)}`
  return `intent:${slugify(text)}`
}

export function titleCase(input: string) {
  return input
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim()
}
