/**
 * Public directory scraping is opt-in per domain after a manual ToS/robots review.
 * No directories are enabled in v1; business discovery uses OSM, web search
 * snippets, and businesses' own public websites.
 * See DECISIONS.md.
 */
export const ALLOWED_DIRECTORY_HOSTS = new Set<string>([])

export function isAllowedDirectory(url: string) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase()
    return ALLOWED_DIRECTORY_HOSTS.has(host)
  } catch {
    return false
  }
}
