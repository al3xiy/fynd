import { BRAND } from "@/lib/brand"

/**
 * Hard-coded deny list of hosts that must never be fetched directly.
 * They may appear only as search-result snippets.
 */
export const FORBIDDEN_HOSTS = [
  "facebook.com",
  "fb.com",
  "instagram.com",
  "linkedin.com",
  "x.com",
  "twitter.com",
  "t.co",
  "tiktok.com",
  "google.com/maps",
  "google.co.ke/maps",
  "google.com/goto",
  "google.com/search",
  "google.co.ke/search",
  "maps.google.com",
  "maps.app.goo.gl",
  "wa.me",
  "api.whatsapp.com",
  "web.whatsapp.com",
  "chat.whatsapp.com",
]

const LOGIN_PATTERNS = [
  /\/(login|signin|sign-in|signup|sign-up|account|checkout|cart)(\/|$)/i,
  /[?&](login|signin|password)=/i,
]

export function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "")
  } catch {
    return null
  }
}

export function isForbiddenUrl(url: string): { forbidden: boolean; reason?: string } {
  const host = hostOf(url)
  if (!host) return { forbidden: true, reason: "invalid url" }
  if (
    FORBIDDEN_HOSTS.some(
      (denied) =>
        host === denied ||
        host.endsWith(`.${denied}`) ||
        (denied.includes("/") && url.toLowerCase().includes(denied))
    )
  ) {
    return { forbidden: true, reason: "blocked by source policy" }
  }
  if (LOGIN_PATTERNS.some((re) => re.test(url))) {
    return { forbidden: true, reason: "login or checkout page" }
  }
  return { forbidden: false }
}

export function isAllowedSource(url: string) {
  return !isForbiddenUrl(url).forbidden
}

export function platformFromUrl(url: string): "X" | "FACEBOOK" | "REDDIT" | "LINKEDIN" | "WEB" | "OTHER" {
  const host = hostOf(url) ?? ""
  if (host === "x.com" || host === "twitter.com") return "X"
  if (host.includes("facebook.com") || host === "fb.com") return "FACEBOOK"
  if (host.includes("reddit.com")) return "REDDIT"
  if (host.includes("linkedin.com")) return "LINKEDIN"
  if (host === "wa.me" || host.includes("whatsapp.com")) return "OTHER"
  return "WEB"
}

export function userAgent() {
  return `${BRAND.botUserAgent} (+${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"})`
}
