import type { OfferService } from "@/db/schema"

export const DEMO_OFFER = {
  displayName: "Alex Njoroge",
  businessName: "Alex Digital Works",
  offers: [
    {
      name: "Business websites",
      valueProp: "Fast, mobile-friendly websites that turn visitors into enquiries.",
      typicalCustomer: "Small and medium Kenyan businesses without a useful website.",
      priceHint: "From KES 25,000",
    },
    {
      name: "WhatsApp & AI agents",
      valueProp: "A WhatsApp assistant that answers customer questions and captures orders 24/7.",
      typicalCustomer: "Shops, clinics, restaurants and service businesses handling enquiries on WhatsApp.",
    },
    {
      name: "M-Pesa reconciliation",
      valueProp: "Automatic matching of M-Pesa payments to orders and invoices so nothing is missed.",
      typicalCustomer: "Retailers, SACCOs and service businesses reconciling payments manually.",
    },
    {
      name: "Workflow automation",
      valueProp: "Simple automations that remove repetitive admin like invoices, reminders and follow-ups.",
      typicalCustomer: "Growing service businesses and professional firms.",
      priceHint: "From KES 15,000",
    },
  ] satisfies OfferService[],
  targetNotes:
    "Kenyan small and medium businesses and organisations that are active online but missing a website, WhatsApp ordering or simple automation.",
  tone: "warm" as const,
  languages: ["en", "sw"],
  signature: "Alex Njoroge\nAlex Digital Works\nNairobi",
  defaultLocation: "Nairobi",
}
