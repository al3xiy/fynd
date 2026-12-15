export type IntentPhraseSeed = {
  language: "en" | "sw" | "sheng"
  phrase: string
  serviceHint: string
}

export const INTENT_PHRASES: IntentPhraseSeed[] = [
  { language: "en", phrase: "looking for a web developer in {place}", serviceHint: "web developer" },
  { language: "en", phrase: "need a website for my business {place} Kenya", serviceHint: "website" },
  { language: "en", phrase: "anyone who can build an app in {place}", serviceHint: "app developer" },
  { language: "en", phrase: "need WhatsApp chatbot for business {place}", serviceHint: "whatsapp chatbot" },
  { language: "en", phrase: "recommend someone to automate invoices {place}", serviceHint: "automation" },
  { language: "en", phrase: "looking for someone to design my website {place}", serviceHint: "website" },
  { language: "en", phrase: "need a website developer Kenya recommend", serviceHint: "website" },
  { language: "en", phrase: "need M-Pesa reconciliation for my shop {place}", serviceHint: "mpesa reconciliation" },
  { language: "en", phrase: "hiring a website designer {place}", serviceHint: "website designer" },
  { language: "en", phrase: "looking for someone to build my online store {place}", serviceHint: "ecommerce" },
  { language: "sw", phrase: "natafuta mtu wa kutengeneza website {place}", serviceHint: "website" },
  { language: "sw", phrase: "nahitaji website kwa biashara yangu {place}", serviceHint: "website" },
  { language: "sw", phrase: "natafuta mtu wa kuniunga WhatsApp chatbot {place}", serviceHint: "whatsapp chatbot" },
  { language: "sw", phrase: "nataka kuanzisha duka la mtandaoni {place}", serviceHint: "ecommerce" },
  { language: "sw", phrase: "nahitaji mfumo wa malipo ya M-Pesa {place}", serviceHint: "mpesa" },
  { language: "sheng", phrase: "natafuta mtu wa kuunda site {place}", serviceHint: "website" },
  { language: "sheng", phrase: "need website broker hapa {place}", serviceHint: "website" },
  { language: "sheng", phrase: "nataka app ya biashara yangu {place}", serviceHint: "app" },
  { language: "sheng", phrase: "who can hook me up na website {place}", serviceHint: "website" },
]

export const KENYA_LOCATIONS = [
  "Nairobi",
  "Mombasa",
  "Kisumu",
  "Nakuru",
  "Eldoret",
  "Thika",
  "Nyeri",
  "Meru",
  "Machakos",
  "Kitale",
  "Garissa",
  "Malindi",
  "Kakamega",
  "Naivasha",
  "Kericho",
  "Embu",
  "Nanyuki",
  "Kisii",
  "Bungoma",
  "Isiolo",
]

export const LOCATION_COORDS: Record<string, { lat: number; lon: number; display: string }> = {
  nairobi: { lat: -1.286389, lon: 36.817223, display: "Nairobi, Kenya" },
  mombasa: { lat: -4.043477, lon: 39.668206, display: "Mombasa, Kenya" },
  kisumu: { lat: -0.091702, lon: 34.767956, display: "Kisumu, Kenya" },
  nakuru: { lat: -0.303099, lon: 36.080025, display: "Nakuru, Kenya" },
  eldoret: { lat: 0.514277, lon: 35.269779, display: "Eldoret, Kenya" },
  thika: { lat: -1.03326, lon: 37.06933, display: "Thika, Kenya" },
  nyeri: { lat: -0.420131, lon: 36.94759, display: "Nyeri, Kenya" },
  meru: { lat: 0.04626, lon: 37.65587, display: "Meru, Kenya" },
  machakos: { lat: -1.51768, lon: 37.26341, display: "Machakos, Kenya" },
  kitale: { lat: 1.01572, lon: 35.00622, display: "Kitale, Kenya" },
  garissa: { lat: -0.45355, lon: 39.64609, display: "Garissa, Kenya" },
  malindi: { lat: -3.21799, lon: 40.11689, display: "Malindi, Kenya" },
  kakamega: { lat: 0.28422, lon: 34.75186, display: "Kakamega, Kenya" },
  naivasha: { lat: -0.71383, lon: 36.43103, display: "Naivasha, Kenya" },
  kericho: { lat: -0.3689, lon: 35.2863, display: "Kericho, Kenya" },
  embu: { lat: -0.5389, lon: 37.4596, display: "Embu, Kenya" },
  nanyuki: { lat: 0.00699, lon: 37.07283, display: "Nanyuki, Kenya" },
  kisii: { lat: -0.68174, lon: 34.76666, display: "Kisii, Kenya" },
  bungoma: { lat: 0.5635, lon: 34.56055, display: "Bungoma, Kenya" },
  isiolo: { lat: 0.35462, lon: 37.58219, display: "Isiolo, Kenya" },
}
