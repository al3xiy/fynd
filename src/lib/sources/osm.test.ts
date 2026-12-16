import { describe, expect, it } from "vitest"
import { nominatimPoiQuery, normalizePlaceKey, parseNominatimPlaces } from "@/lib/sources/osm"

describe("OpenStreetMap Nominatim POI fallback", () => {
  it("maps OSM places to sourced business results", () => {
    const results = parseNominatimPlaces(
      [
        {
          place_id: 1,
          osm_type: "node",
          osm_id: 42,
          lat: "-0.3031",
          lon: "36.0800",
          display_name: "Mama Pima Bakery, Nakuru, Kenya",
          name: "Mama Pima Bakery",
          category: "shop",
          type: "bakery",
          extratags: { website: "mamapima.co.ke", phone: "+254 712 345 678", email: "hello@mamapima.co.ke" },
          address: { city: "Nakuru" },
        },
        {
          place_id: 2,
          osm_type: "node",
          osm_id: 7,
          lat: "-0.2",
          lon: "36.1",
          display_name: "Nakuru, Kenya",
          name: "Nakuru",
          category: "place",
          type: "city",
        },
      ],
      "Bakery",
      "bakery",
      "Nakuru"
    )
    expect(results).toHaveLength(1)
    expect(results[0]).toMatchObject({
      name: "Mama Pima Bakery",
      sourceUrl: "https://www.openstreetmap.org/node/42",
      website: "https://mamapima.co.ke",
      locationText: "Nakuru",
      category: "Bakery",
      categorySlug: "bakery",
    })
    expect(results[0].osmId).toBe("node/42")
    expect(normalizePlaceKey("Nakuru, Kenya")).toBe("nakuru")
  })

  it("builds a nationwide POI query for the global Kenya hunt", () => {
    expect(nominatimPoiQuery("bakery", "Kenya")).toBe("bakery Kenya")
    expect(nominatimPoiQuery("hairdresser", "Nakuru")).toBe("hairdresser Nakuru, Kenya")
  })
})
