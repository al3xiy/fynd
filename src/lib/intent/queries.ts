import { INTENT_PHRASES } from "@/fixtures/intentPhrases"

export function buildIntentQueries(input: {
  offerText: string
  locations: string[]
  intentKeywords?: string[]
}) {
  const places = input.locations.length ? input.locations : ["Kenya"]
  const keywords = (input.intentKeywords ?? []).filter(Boolean)
  const queries: Array<{ query: string; site?: string; freshnessDays: number; phrase: string }> = []

  const offer = input.offerText.toLowerCase()
  const baseQuery =
    /website|web/.test(offer)
      ? "looking for a web developer OR need a website"
      : /whatsapp/.test(offer)
        ? "need WhatsApp chatbot OR automation"
        : /automation|invoice/.test(offer)
          ? "need someone to automate invoices OR workflow"
          : "looking for someone to help with my business"
  const siteTargets = ["x.com", "facebook.com", "reddit.com", "linkedin.com"]
  for (const site of siteTargets) {
    queries.push({
      query: `${baseQuery} Kenya`,
      site,
      freshnessDays: 7,
      phrase: baseQuery,
    })
  }

  // Kiswahili and Sheng variants
  for (const p of INTENT_PHRASES.filter((x) => x.language !== "en").slice(0, 6)) {
    queries.push({
      query: p.phrase.replace(/\{place\}/g, places[0]),
      freshnessDays: 7,
      phrase: p.serviceHint,
    })
  }

  // English local queries
  const templates = INTENT_PHRASES.filter((p) => p.language === "en").slice(0, 6)
  for (const place of places.slice(0, 3)) {
    for (const phrase of templates.slice(0, 4)) {
      queries.push({
        query: phrase.phrase.replace(/\{place\}/g, place),
        freshnessDays: 7,
        phrase: phrase.phrase,
      })
    }
  }

  for (const kw of keywords.slice(0, 4)) {
    queries.push({ query: `looking for ${kw} Kenya`, freshnessDays: 7, phrase: kw })
    queries.push({ query: `need ${kw} ${places[0]}`, freshnessDays: 7, phrase: kw })
  }

  // Deduplicate
  const seen = new Set<string>()
  return queries.filter((q) => {
    const k = `${q.site ?? ""}:${q.query}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}
