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
    // Nominatim usage policy: at most one request per second.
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
  const cached = await readCache<{ lat: number; lon: number; display: string }>(`geocode:v2:${key}`)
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
        await writeCache(`geocode:v2:${key}`, value, 30 * 86400_000)
        return { ...value, source: "nominatim" }
      }
    }
  } catch {
    // fall through to known coordinates
  }
  if (fallback) {
    const value = { lat: fallback.lat, lon: fallback.lon, display: fallback.display }
    await writeCache(`geocode:v2:${key}`, value, 7 * 86400_000)
    return { ...value, source: "fallback" }
  }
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

function normalizeWebsite(value: string | undefined | null) {
  if (!value) return null
  const clean = value.split(";")[0].trim()
  if (!clean) return null
  return /^https?:\/\//i.test(clean) ? clean : `https://${clean}`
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
      website: normalizeWebsite(tags.website || tags["contact:website"] || tags.url),
      phone: tags.phone || tags["contact:phone"] || tags["contact:mobile"] || null,
      email: tags.email || tags["contact:email"] || null,
      address: addrParts.length ? addrParts.join(", ") : null,
      sourceUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
    })
  }
  return out
}

export type NominatimPlace = {
  place_id: number
  osm_type?: string
  osm_id?: number
  lat: string
  lon: string
  display_name: string
  name?: string
  category?: string
  type?: string
  extratags?: Record<string, string>
  address?: Record<string, string>
}

const NON_BUSINESS_TYPES = new Set([
  "village",
  "town",
  "city",
  "hamlet",
  "locality",
  "suburb",
  "neighbourhood",
  "city_district",
  "county",
  "state",
  "country",
  "administrative",
  "residential",
  "road",
  "street",
  "path",
  "footway",
  "bus_stop",
  "railway",
  "river",
  "water",
  "peak",
])
const NON_BUSINESS_CATEGORIES = new Set(["place", "boundary", "highway", "waterway", "natural", "railway"])

export function parseNominatimPlaces(
  places: NominatimPlace[],
  categoryName: string,
  categorySlug: string,
  fallbackPlace: string
): OsmBusiness[] {
  const seen = new Set<string>()
  const out: OsmBusiness[] = []
  for (const p of places) {
    if (!p || !p.name) continue
    if (NON_BUSINESS_CATEGORIES.has(p.category ?? "") || NON_BUSINESS_TYPES.has(p.type ?? "")) continue
    const lat = Number(p.lat)
    const lon = Number(p.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue
    const key = `${p.name.toLowerCase()}|${lat.toFixed(3)}|${lon.toFixed(3)}`
    if (seen.has(key)) continue
    seen.add(key)
    const extra = p.extratags ?? {}
    const addr = p.address ?? {}
    const locality =
      addr.city ||
      addr.town ||
      addr.village ||
      addr.suburb ||
      addr.municipality ||
      addr.county ||
      titleCase(fallbackPlace)
    const osmRef = p.osm_type && p.osm_id ? `${p.osm_type}/${p.osm_id}` : null
    out.push({
      osmId: osmRef ?? `nominatim/${p.place_id}`,
      name: p.name,
      category: categoryName,
      categorySlug,
      locationText: locality,
      lat,
      lng: lon,
      website: normalizeWebsite(extra.website || extra["contact:website"] || extra.url),
      phone: extra.phone || extra["contact:phone"] || extra["contact:mobile"] || null,
      email: extra.email || extra["contact:email"] || null,
      address: p.display_name?.split(",").slice(0, 5).join(", ") || null,
      sourceUrl: osmRef
        ? `https://www.openstreetmap.org/${osmRef}`
        : `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}`,
    })
  }
  return out
}

export function nominatimPoiQuery(tagVal: string, place: string): string {
  const keyword = tagVal.replace(/_/g, " ")
  return normalizePlaceKey(place) === "kenya" ? `${keyword} Kenya` : `${keyword} ${place}, Kenya`
}

async function nominatimPoiSearch(input: {
  tagVal: string
  place: string
  limit: number
}): Promise<NominatimPlace[] | null> {
  try {
    return await nominatimThrottle(async () => {
      const url = new URL("https://nominatim.openstreetmap.org/search")
      url.searchParams.set("q", nominatimPoiQuery(input.tagVal, input.place))
      url.searchParams.set("format", "jsonv2")
      url.searchParams.set("limit", String(Math.min(40, Math.max(10, input.limit))))
      url.searchParams.set("countrycodes", "ke")
      url.searchParams.set("extratags", "1")
      url.searchParams.set("addressdetails", "1")
      const res = await fetch(url, {
        headers: { "User-Agent": userAgent(), Accept: "application/json" },
        signal: AbortSignal.timeout(10000),
        cache: "no-store",
      })
      if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`)
      return (await res.json()) as NominatimPlace[]
    })
  } catch {
    return null
  }
}

const OVERPASS_ENDPOINTS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass-api.de/api/interpreter",
]
const endpointCooldown = new Map<string, number>()

async function overpassSearch(input: {
  tagKey: string
  tagVal: string
  lat: number
  lon: number
  radius: number
  limit: number
}): Promise<{ results: OsmBusiness[]; errors: string[] }> {
  const { tagKey, tagVal, lat, lon, radius, limit } = input
  const query = `[out:json][timeout:20];nwr["${tagKey}"="${tagVal}"](around:${radius},${lat},${lon});out center tags ${limit};`
  const errors: string[] = []
  for (const endpoint of OVERPASS_ENDPOINTS) {
    const until = endpointCooldown.get(endpoint) ?? 0
    if (Date.now() < until) continue
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": userAgent(),
          Accept: "application/json",
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(5000),
        cache: "no-store",
      })
      if (!res.ok) {
        errors.push(`${new URL(endpoint).hostname}: HTTP ${res.status}`)
        endpointCooldown.set(endpoint, Date.now() + 10 * 60_000)
        continue
      }
      const text = await res.text()
      if (!text.trim().startsWith("{")) {
        errors.push(`${new URL(endpoint).hostname}: unavailable`)
        endpointCooldown.set(endpoint, Date.now() + 10 * 60_000)
        continue
      }
      const parsed = parseOverpass(JSON.parse(text))
      if (!parsed) {
        errors.push(`${new URL(endpoint).hostname}: unexpected response`)
        continue
      }
      return { results: parsed, errors }
    } catch (err) {
      errors.push(`${new URL(endpoint).hostname}: ${(err as Error).message}`)
      endpointCooldown.set(endpoint, Date.now() + 10 * 60_000)
    }
  }
  return { results: [], errors }
}

export async function osmSearch(input: {
  categorySlug: string
  place: string
  limit?: number
  radiusMeters?: number
}): Promise<{ ok: boolean; results: OsmBusiness[]; error?: string; cached?: boolean; source?: string }> {
  const category = getCategory(input.categorySlug)
  if (!category) return { ok: false, results: [], error: "Unknown category" }
  const placeKey = normalizePlaceKey(input.place)
  const tagEntry = Object.entries(category.osmTags)[0]
  if (!tagEntry) return { ok: false, results: [], error: "Category has no OSM tag mapping" }
  const [tagKey, tagVal] = tagEntry
  // v3 deliberately invalidates old poisoned empty caches from broken Overpass mirrors.
  const cacheKey = `osm:v3:${tagKey}:${tagVal}:${placeKey}`
  const cached = await readCache<OsmBusiness[]>(cacheKey)
  if (cached && cached.length > 0) {
    return { ok: true, results: cached.slice(0, input.limit ?? 30), cached: true, source: "cache" }
  }

  const limit = input.limit ?? 30
  const place = titleCase(placeKey)

  // Reliable primary: OpenStreetMap Nominatim POI search (cached + 1 req/sec).
  let nominatim = await nominatimPoiSearch({ tagVal, place: input.place, limit })
  let results = nominatim
    ? parseNominatimPlaces(nominatim, category.name, category.slug, place)
    : []
  if (results.length === 0) {
    // Try the human category name (e.g. "hair salon" instead of "hairdresser").
    const humanKeyword = category.name.split("/")[0].trim().toLowerCase()
    if (humanKeyword && humanKeyword !== tagVal.replace(/_/g, " ")) {
      nominatim = await nominatimPoiSearch({ tagVal: humanKeyword, place: input.place, limit })
      results = nominatim
        ? parseNominatimPlaces(nominatim, category.name, category.slug, place)
        : []
    }
  }

  // Fallback to Overpass only for genuinely sparse categories or when Nominatim failed.
  if (results.length === 0) {
    const geo = await geocodePlace(input.place)
    const overpass = await overpassSearch({
      tagKey,
      tagVal,
      lat: geo.lat,
      lon: geo.lon,
      radius: input.radiusMeters ?? 12000,
      limit,
    })
    if (overpass.results.length > 0) {
      results = overpass.results.map((r) => ({
        ...r,
        category: category.name,
        categorySlug: category.slug,
        locationText: r.locationText || place,
      }))
    }
    if (results.length > 0) {
      await writeCache(cacheKey, results, 7 * 86400_000)
      return { ok: true, results: results.slice(0, limit), source: "overpass" }
    }
    if (!nominatim && overpass.errors.length > 0) {
      return {
        ok: false,
        results: [],
        error: "OpenStreetMap sources are temporarily unavailable for this category.",
      }
    }
    return { ok: true, results: [], source: "osm-empty" }
  }

  await writeCache(cacheKey, results, 7 * 86400_000)
  return { ok: true, results: results.slice(0, limit), source: "nominatim" }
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
