export type TaxonomySeed = {
  slug: string
  name: string
  group: string
  osmTags: Record<string, string>
  searchPhrases: string[]
  fitKeywords: string[]
}

type Raw = [slug: string, name: string, group: string, tag: string, val: string, fit?: string[]]

const raw: Raw[] = [
  // Retail
  ["boutique", "Boutique / clothing shop", "Retail", "shop", "clothes", ["website", "ecommerce"]],
  ["supermarket", "Supermarket / mini-mart", "Retail", "shop", "supermarket", ["online orders", "delivery"]],
  ["electronics-shop", "Electronics shop", "Retail", "shop", "electronics", ["catalog", "website"]],
  ["hardware-shop", "Hardware shop", "Retail", "shop", "hardware", ["quotes", "delivery"]],
  ["pharmacy", "Pharmacy", "Retail", "amenity", "pharmacy", ["prescriptions", "delivery"]],
  ["bookshop", "Bookshop / stationery", "Retail", "shop", "books", ["website"]],
  ["furniture-shop", "Furniture shop", "Retail", "shop", "furniture", ["catalog", "quotes"]],
  ["agrovet", "Agrovet / farm supplies", "Retail", "shop", "agrarian", ["farmers", "orders"]],
  ["cosmetics-shop", "Beauty / cosmetics shop", "Retail", "shop", "cosmetics", ["orders", "instagram"]],
  ["jewelry-shop", "Jewellery shop", "Retail", "shop", "jewelry", ["catalog"]],
  ["general-shop", "General kiosk / shop", "Retail", "shop", "convenience", ["whatsapp orders"]],
  ["mobile-shop", "Phone / mobile shop", "Retail", "shop", "mobile_phone", ["repairs", "orders"]],

  // Food and hospitality
  ["restaurant", "Restaurant", "Food & hospitality", "amenity", "restaurant", ["menu", "orders", "bookings"]],
  ["cafe", "Café / coffee shop", "Food & hospitality", "amenity", "cafe", ["menu", "loyalty"]],
  ["bakery", "Bakery", "Food & hospitality", "shop", "bakery", ["orders", "delivery"]],
  ["butchery", "Butchery", "Food & hospitality", "shop", "butcher", ["orders", "delivery"]],
  ["bar", "Bar / lounge", "Food & hospitality", "amenity", "bar", ["events", "reservations"]],
  ["guesthouse", "Guesthouse / hotel", "Food & hospitality", "tourism", "hotel", ["bookings", "website"]],
  ["catering", "Catering service", "Food & hospitality", "craft", "caterer", ["quotes", "bookings"]],
  ["food-truck", "Food kiosk / fast food", "Food & hospitality", "amenity", "fast_food", ["menu", "orders"]],
  ["event-catering", "Event catering", "Food & hospitality", "office", "catering", ["quotes"]],
  ["lodge", "Lodge / tented camp", "Food & hospitality", "tourism", "guest_house", ["bookings"]],

  // Health
  ["clinic", "Clinic / medical centre", "Health", "amenity", "clinic", ["bookings", "website"]],
  ["dentist", "Dental clinic", "Health", "amenity", "dentist", ["bookings"]],
  ["physio", "Physiotherapy clinic", "Health", "healthcare", "physiotherapist", ["bookings"]],
  ["diagnostics", "Diagnostics / lab", "Health", "healthcare", "laboratory", ["bookings", "results"]],
  ["vet", "Veterinary clinic", "Health", "amenity", "veterinary", ["bookings"]],
  ["optician", "Optician", "Health", "shop", "optician", ["bookings"]],

  // Education
  ["school", "School / academy", "Education", "amenity", "school", ["admissions", "website"]],
  ["college", "College / training institute", "Education", "amenity", "college", ["admissions"]],
  ["nursery", "Nursery / daycare", "Education", "amenity", "kindergarten", ["admissions"]],
  ["tutor", "Tutoring / learning centre", "Education", "office", "educational_institution", ["bookings"]],
  ["driving-school", "Driving school", "Education", "amenity", "driving_school", ["enrolment"]],

  // Professional services
  ["law-firm", "Law firm / advocate", "Professional services", "office", "lawyer", ["website", "consultations"]],
  ["accounting", "Accounting / bookkeeping firm", "Professional services", "office", "accountant", ["website", "leads"]],
  ["consultancy", "Business consultancy", "Professional services", "office", "consulting", ["website", "leads"]],
  ["architecture", "Architecture studio", "Professional services", "office", "architect", ["portfolio"]],
  ["engineering", "Engineering firm", "Professional services", "office", "engineer", ["portfolio"]],
  ["insurance-agency", "Insurance agency", "Professional services", "office", "insurance", ["quotes"]],
  ["marketing-agency", "Marketing / PR agency", "Professional services", "office", "advertising_agency", ["website"]],
  ["hr-consultancy", "HR / recruitment agency", "Professional services", "office", "employment_agency", ["website"]],
  ["cleaning-service", "Cleaning / janitorial service", "Professional services", "office", "cleaning", ["quotes"]],
  ["security-service", "Security services", "Professional services", "office", "security", ["quotes"]],

  // Real estate
  ["real-estate", "Real estate agency", "Real estate", "office", "estate_agent", ["listings", "website"]],
  ["property-manager", "Property management", "Real estate", "office", "property_management", ["portal"]],
  ["land-surveyor", "Land surveyor", "Real estate", "office", "surveyor", ["quotes"]],
  ["valuation", "Property valuation", "Real estate", "office", "property_valuation", ["bookings"]],

  // Construction and hardware
  ["construction-company", "Construction company", "Construction & hardware", "office", "construction_company", ["portfolio", "quotes"]],
  ["plumber", "Plumbing service", "Construction & hardware", "craft", "plumber", ["quotes", "bookings"]],
  ["electrician", "Electrical contractor", "Construction & hardware", "craft", "electrician", ["quotes"]],
  ["carpenter", "Carpentry / joinery", "Construction & hardware", "craft", "carpenter", ["portfolio"]],
  ["painter", "Painting contractor", "Construction & hardware", "craft", "painter", ["quotes"]],
  ["welder", "Welding / fabrication", "Construction & hardware", "craft", "welder", ["quotes"]],
  ["tile-shop", "Tiles / building materials", "Construction & hardware", "shop", "doityourself", ["catalog", "quotes"]],
  ["interior-design", "Interior design studio", "Construction & hardware", "office", "interior_design", ["portfolio"]],

  // Transport and logistics
  ["logistics", "Logistics / courier company", "Transport & logistics", "office", "logistics", ["tracking", "quotes"]],
  ["courier", "Courier / delivery service", "Transport & logistics", "office", "courier", ["tracking", "orders"]],
  ["matatu", "Matatu / bus operator", "Transport & logistics", "amenity", "bus_station", ["bookings", "timetable"]],
  ["car-hire", "Car hire / tours", "Transport & logistics", "amenity", "car_rental", ["bookings", "website"]],
  ["trucking", "Trucking / haulage", "Transport & logistics", "office", "trucking", ["quotes"]],
  ["taxi", "Taxi / ride service", "Transport & logistics", "amenity", "taxi", ["bookings"]],
  ["warehouse", "Warehousing / storage", "Transport & logistics", "building", "warehouse", ["quotes"]],

  // Agriculture
  ["farm", "Farm / agribusiness", "Agriculture", "landuse", "farmland", ["orders", "website"]],
  ["dairy", "Dairy farm / milk bar", "Agriculture", "shop", "dairy", ["delivery"]],
  ["poultry", "Poultry farm", "Agriculture", "landuse", "farmyard", ["orders"]],
  ["greenhouse", "Greenhouse / horticulture", "Agriculture", "landuse", "greenhouse", ["orders"]],
  ["mill", "Maize / grain mill", "Agriculture", "craft", "mill", ["orders"]],
  ["coffee", "Coffee farm / roastery", "Agriculture", "shop", "coffee", ["ecommerce"]],

  // Manufacturing
  ["furniture-maker", "Furniture manufacturer", "Manufacturing", "craft", "joiner", ["quotes", "catalog"]],
  ["printing-press", "Printing press", "Manufacturing", "shop", "copyshop", ["quotes", "orders"]],
  ["metal-works", "Metal fabrication workshop", "Manufacturing", "craft", "metal_construction", ["quotes"]],
  ["clothing-maker", "Tailor / clothing manufacturer", "Manufacturing", "craft", "tailor", ["orders", "portfolio"]],
  ["plastic-maker", "Plastics / packaging manufacturer", "Manufacturing", "office", "manufacturer", ["quotes"]],

  // Finance and SACCOs
  ["sacco", "SACCO / credit union", "Finance & SACCOs", "office", "financial", ["membership", "portal"]],
  ["microfinance", "Microfinance / lender", "Finance & SACCOs", "office", "financial", ["loan applications"]],
  ["insurance-broker", "Insurance broker", "Finance & SACCOs", "office", "insurance_broker", ["quotes"]],
  ["forex", "Forex / remittance bureau", "Finance & SACCOs", "office", "bureau_de_change", ["website"]],

  // NGOs
  ["ngo", "NGO / community organisation", "NGOs", "office", "ngo", ["donations", "website"]],
  ["foundation", "Foundation / trust", "NGOs", "office", "foundation", ["donations", "website"]],
  ["church", "Church / place of worship", "NGOs", "amenity", "place_of_worship", ["website", "events"]],
  ["mosque", "Mosque", "NGOs", "amenity", "place_of_worship", ["website"]],

  // Events, beauty, automotive, printing, travel
  ["event-planner", "Event planner", "Events", "office", "event_management", ["portfolio", "quotes"]],
  ["photo-studio", "Photography / video studio", "Events", "craft", "photographer", ["portfolio", "bookings"]],
  ["decor", "Event decor / rentals", "Events", "shop", "party", ["quotes"]],
  ["salon", "Hair salon", "Beauty", "shop", "hairdresser", ["bookings", "instagram"]],
  ["barbershop", "Barbershop", "Beauty", "shop", "barber", ["bookings"]],
  ["spa", "Spa / massage", "Beauty", "shop", "beauty", ["bookings"]],
  ["nail-salon", "Nail salon", "Beauty", "shop", "beauty", ["bookings"]],
  ["garage", "Garage / auto repair", "Automotive", "shop", "car_repair", ["bookings", "quotes"]],
  ["car-wash", "Car wash", "Automotive", "amenity", "car_wash", ["bookings"]],
  ["auto-parts", "Auto parts shop", "Automotive", "shop", "car_parts", ["catalog", "orders"]],
  ["printing-shop", "Printing / branding shop", "Printing", "shop", "copyshop", ["orders", "quotes"]],
  ["travel-agency", "Travel agency", "Travel", "shop", "travel_agency", ["bookings", "website"]],
  ["tour-operator", "Tour operator", "Travel", "office", "tour_operator", ["bookings", "website"]],
]

const fitMap: Record<string, string[]> = {
  default: ["website", "whatsapp", "bookings", "orders", "quotes"],
  "Food & hospitality": ["menu", "whatsapp orders", "bookings", "delivery", "website"],
  Health: ["bookings", "patient portal", "website"],
  Education: ["admissions", "website", "portal"],
  "Professional services": ["website", "leads", "consultations"],
  "Real estate": ["listings", "website", "portal"],
  "Construction & hardware": ["quotes", "portfolio", "catalog"],
  "Transport & logistics": ["bookings", "tracking", "quotes"],
  Agriculture: ["orders", "delivery", "website"],
  Manufacturing: ["quotes", "catalog", "orders"],
  "Finance & SACCOs": ["membership", "portal", "website"],
  NGOs: ["donations", "website", "events"],
  Events: ["portfolio", "bookings", "quotes"],
  Beauty: ["bookings", "instagram", "whatsapp"],
  Automotive: ["bookings", "quotes", "catalog"],
  Printing: ["orders", "quotes", "website"],
  Travel: ["bookings", "website", "payments"],
}

export const TAXONOMY: TaxonomySeed[] = raw.map(
  ([slug, name, group, tag, val, fit]) => ({
    slug,
    name,
    group,
    osmTags: { [tag]: val },
    searchPhrases: [
      `${name.toLowerCase()} in {place} Kenya`,
      `best ${name.toLowerCase()} in {place}`,
    ],
    fitKeywords: fit ?? fitMap[group] ?? fitMap.default,
  })
)

export function getCategory(slug: string) {
  return TAXONOMY.find((c) => c.slug === slug || c.name.toLowerCase() === slug.toLowerCase())
}

export function categoriesForOffer(offerText: string): TaxonomySeed[] {
  const text = offerText.toLowerCase()
  const scored = TAXONOMY.map((c) => {
    const score = c.fitKeywords.reduce(
      (acc, kw) => acc + (text.includes(kw.toLowerCase()) ? 2 : 0),
      0
    )
    return { c, score }
  })
  const preferred = scored.filter((s) => s.score > 0)
  const source = preferred.length >= 5 ? preferred : scored
  return source
    .sort((a, b) => b.score - a.score || a.c.slug.localeCompare(b.c.slug))
    .map((s) => s.c)
}
