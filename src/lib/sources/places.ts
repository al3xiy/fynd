import { env, featureFlags } from "@/lib/env"

export type PlaceBusiness = {
  placeId: string
  name: string
  category: string
  locationText: string
  lat: number | null
  lng: number | null
  website?: string | null
  phone?: string | null
  address?: string | null
  sourceUrl: string
}

/**
 * Google Places is OFF by default (metered, requires a billing card).
 * Only callable when ENABLE_GOOGLE_PLACES=true and GOOGLE_PLACES_API_KEY is set.
 */
export async function placesSearch(input: {
  query: string
  location: string
}): Promise<{ ok: boolean; enabled: boolean; results: PlaceBusiness[]; error?: string }> {
  if (!featureFlags.googlePlaces || !env.GOOGLE_PLACES_API_KEY) {
    return { ok: false, enabled: false, results: [], error: "Google Places disabled" }
  }
  try {
    const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": env.GOOGLE_PLACES_API_KEY,
        "X-Goog-FieldMask":
          "places.id,places.displayName,places.formattedAddress,places.location,places.websiteUri,places.nationalPhoneNumber,places.googleMapsUri",
      },
      body: JSON.stringify({ textQuery: `${input.query} in ${input.location} Kenya` }),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    })
    if (!res.ok) return { ok: false, enabled: true, results: [], error: `HTTP ${res.status}` }
    const json = (await res.json()) as {
      places?: Array<{
        id: string
        displayName?: { text?: string }
        formattedAddress?: string
        location?: { latitude: number; longitude: number }
        websiteUri?: string
        nationalPhoneNumber?: string
      }>
    }
    const results: PlaceBusiness[] = (json.places ?? []).map((p) => ({
      placeId: p.id,
      name: p.displayName?.text ?? "Unknown business",
      category: input.query,
      locationText: input.location,
      lat: p.location?.latitude ?? null,
      lng: p.location?.longitude ?? null,
      website: p.websiteUri ?? null,
      phone: p.nationalPhoneNumber ?? null,
      address: p.formattedAddress ?? null,
      sourceUrl: `https://www.google.com/maps/place/?q=place_id:${p.id}`,
    }))
    return { ok: true, enabled: true, results }
  } catch (err) {
    return { ok: false, enabled: true, results: [], error: (err as Error).message }
  }
}
