import { eq } from "drizzle-orm"
import { XMLParser } from "fast-xml-parser"
import { db } from "@/db"
import { sourceCache } from "@/db/schema"
import { LOCATION_COORDS } from "@/fixtures/intentPhrases"
import { getCategory } from "@/fixtures/taxonomy"
import { userAgent } from "@/lib/policy/sourcePolicy"
import { titleCase } from "@/lib/crawl/normalize"

export type OsmBusiness = {
  osmId: string
  name: string
  category: string
  categorySlug: string
  locationText: string
  lat: number | null
  lng: number | null
  website?: string | null
  phone?: string | null
  email?: string | null
  address?: string | null
  sourceUrl: string
}

let nominatimChain: Promise<unknown> = Promise.resolve()
let lastNominatimAt = 0

async function nominatimThrottle<T>(fn: () => Promise<T>): Promise<T> {
  const prev = nominatimChain
  let resolve!: () => void
  nominatimChain = new Promise<void>((r) => (resolve = r))
  await prev.catch(() => {})
  try {
    const wait = Math.max(0, lastNominatimAt + 1100 - Date.now())
    if (wait > 0) await new Promise((r) => setTimeout(r, wait))
    lastNominatimAt = Date.now()
    return await fn()
  } finally {
    resolve()
  }
}

async function readCache<T>(key: string): Promise<T | null> {
  const rows = await db.select().from(sourceCache).where(eq(sourceCache.key, key)).limit(1).catch(() => [])
  const row = rows[0]
  if (!row) return null
  if (row.expiresAt.getTime() < Date.now()) return null
  return row.payload as T
}

async function writeCache(key: string, payload: unknown, ttlMs: number) {
  const expiresAt = new Date(Date.now() + ttlMs)
  await db
    .insert(sourceCache)
    .values({ key, payload, expiresAt })
    .onConflictDoUpdate({ target: sourceCache.key, set: { payload, expiresAt } })
    .catch(() => {})
}

export function normalizePlaceKey(place: string) {
  return place.toLowerCase().replace(/,\s*kenya\s*$/i, "").trim()
}

export async function geocodePlace(place: string): Promise<{
  lat: number
  lon: number
  display: string
  source: "nominatim" | "fallback" | "cache"
}> {
  const clean = place.trim() || "Nairobi"
  const key = normalizePlaceKey(clean)
  const cached = await readCache<{ lat: number; lon: number; display: string }>(`geocode:${key}`)
  if (cached) return { ...cached, source: "cache" }

  const fallback = LOCATION_COORDS[key]
  try {
    const result = await nominatimThrottle(async () => {
      const url = new URL("https://nominatim.openstreetmap.org/search")
      url.searchParams.set("q", clean.toLowerCase().includes("kenya") ? clean : `${clean}, Kenya`)
      url.searchParams.set("format", "jsonv2")
      url.searchParams.set("limit", "1")
      url.searchParams.set("countrycodes", "ke")
      const res = await fetch(url, {
        headers: { "User-Agent": userAgent(), Accept: "application/json" },
        signal: AbortSignal.timeout(8000),
        cache: "no-store",
      })
      if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`)
      return (await res.json()) as Array<{ lat: string; lon: string; display_name: string }>
    })
    if (result[0]) {
      const value = {
        lat: Number(result[0].lat),
        lon: Number(result[0].lon),
        display: result[0].display_name.split(",").slice(0, 2).join(", "),
      }
      if (Number.isFinite(value.lat) && Number.isFinite(value.lon)) {
        await writeCache(`geocode:${key}`, value, 30 * 86400_000)
        return { ...value, source: "nominatim" }
      }
    }
  } catch {
    // fall through to known coordinates
  }
  if (fallback) {
    const value = { lat: fallback.lat, lon: fallback.lon, display: fallback.display }
    await writeCache(`geocode:${key}`, value, 7 * 86400_000)
    return { ...value, source: "fallback" }
  }
  // Last resort: Kenya centroid so Overpass can still return something useful.
  return { lat: -0.023559, lon: 37.906193, display: `${titleCase(clean)}, Kenya`, source: "fallback" }
}

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  isArray: (name) => ["node", "way", "relation", "tag"].includes(name),
})

function asArray<T>(value: T | T[] | undefined): T[] {
  if (!value) return []
  return Array.isArray(value) ? value : [value]
}

function parseOverpass(json: unknown): OsmBusiness[] | null {
  const data = json as {
    elements?: Array<{
      type: string
      id: number
      lat?: number
      lon?: number
      center?: { lat: number; lon: number }
      tags?: Record<string, string>
    }>
  }
  if (!data?.elements) return null
  const out: OsmBusiness[] = []
  for (const el of data.elements) {
    const tags = el.tags ?? {}
    const name = tags.name || tags["name:en"]
    if (!name) continue
    const lat = el.lat ?? el.center?.lat ?? null
    const lon = el.lon ?? el.center?.lon ?? null
    const website = tags.website || tags["contact:website"] || tags.url || null
    const phone = tags.phone || tags["contact:phone"] || tags["contact:mobile"] || null
    const email = tags.email || tags["contact:email"] || null
    const addrParts = [
      tags["addr:housenumber"],
      tags["addr:street"],
      tags["addr:suburb"] || tags["addr:neighbourhood"],
      tags["addr:city"] || tags["addr:town"],
    ].filter(Boolean)
    out.push({
      osmId: `${el.type}/${el.id}`,
      name,
      category: "",
      categorySlug: "",
      locationText: tags["addr:city"] || tags["addr:town"] || "",
      lat,
      lng: lon,
      website: website && /^https?:\/\//i.test(website) ? website : website ? `https://${website}` : null,
      phone,
      email,
      address: addrParts.length ? addrParts.join(", ") : null,
      sourceUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
    })
  }
  return out
}

let overpassCooldownUntil = 0

export async function osmSearch(input: {
  categorySlug: string
  place: string
  limit?: number
  radiusMeters?: number
}): Promise<{ ok: boolean; results: OsmBusiness[]; error?: string; cached?: boolean }> {
  const category = getCategory(input.categorySlug)
  if (!category) return { ok: false, results: [], error: "Unknown category" }
  const placeKey = normalizePlaceKey(input.place)
  const tagEntry = Object.entries(category.osmTags)[0]
  if (!tagEntry) return { ok: false, results: [], error: "Category has no OSM tag mapping" }
  const [tagKey, tagVal] = tagEntry
  const cacheKey = `osm:${tagKey}:${tagVal}:${placeKey}`
  const cached = await readCache<OsmBusiness[]>(cacheKey)
  if (cached) {
    return { ok: true, results: cached.slice(0, input.limit ?? 30), cached: true }
  }

  const geo = await geocodePlace(input.place)
  const radius = input.radiusMeters ?? 12000
  const query = `[out:json][timeout:25];(node["${tagKey}"="${tagVal}"](around:${radius},${geo.lat},${geo.lon});way["${tagKey}"="${tagVal}"](around:${radius},${geo.lat},${geo.lon});relation["${tagKey}"="${tagVal}"](around:${radius},${geo.lat},${geo.lon}););out center tags ${input.limit ?? 30};`

  if (Date.now() < overpassCooldownUntil) {
    return { ok: false, results: [], error: "Overpass unavailable (retry cooldown)" }
  }
  const endpoints = [
    "https://overpass-api.de/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  ]
  const errors: string[] = []
  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": userAgent(),
          Accept: "application/json",
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(14_000),
        cache: "no-store",
      })
      if (!res.ok) {
        errors.push(`${new URL(endpoint).hostname}: HTTP ${res.status}`)
        continue
      }
      const text = await res.text()
      if (!text.trim().startsWith("{")) {
        errors.push(`${new URL(endpoint).hostname}: non-JSON response`)
        continue
      }
      let json: unknown
      try {
        json = JSON.parse(text)
      } catch {
        errors.push(`${new URL(endpoint).hostname}: invalid JSON`)
        continue
      }
      const parsed = parseOverpass(json)
      if (!parsed) {
        errors.push(`${new URL(endpoint).hostname}: unexpected response`)
        continue
      }
      const results = parsed.map((r) => ({
        ...r,
        category: category.name,
        categorySlug: category.slug,
        locationText: r.locationText || titleCase(placeKey),
      }))
      await writeCache(cacheKey, results, 7 * 86400_000)
      return { ok: true, results: results.slice(0, input.limit ?? 30) }
    } catch (err) {
      errors.push(`${new URL(endpoint).hostname}: ${(err as Error).message}`)
    }
  }
  overpassCooldownUntil = Date.now() + 60_000
  return { ok: false, results: [], error: errors.join("; ") || "Overpass unavailable" }
}

export async function parseOverpassXmlForTests(xml: string) {
  const parsed = xmlParser.parse(xml) as {
    osm?: { node?: Array<{ "@_id": string; "@_lat": string; "@_lon": string; tag?: Array<{ "@_k": string; "@_v": string }> }> }
  }
  const nodes = asArray(parsed.osm?.node)
  return nodes.map((n) => {
    const tags = Object.fromEntries(asArray(n.tag).map((t) => [t["@_k"], t["@_v"]]))
    return {
      osmId: `node/${n["@_id"]}`,
      name: tags.name ?? "",
      lat: Number(n["@_lat"]),
      lng: Number(n["@_lon"]),
      tags,
    }
  })
}
