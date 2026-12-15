import { z } from "zod"

export const contactInputSchema = z.object({
  kind: z.enum([
    "EMAIL",
    "PHONE",
    "WHATSAPP",
    "WEBSITE",
    "FACEBOOK",
    "INSTAGRAM",
    "X",
    "LINKEDIN",
    "FORM",
    "PLATFORM_DM",
  ]),
  value: z.string().min(1),
  normalized: z.string().min(1),
  label: z.enum(["generic", "sales", "owner", "unknown"]).default("unknown"),
  sourceUrl: z.string().url(),
  confidence: z.number().int().min(1).max(5).default(3),
})

export const findingSchema = z.object({
  code: z.string(),
  label: z.string(),
  evidenceUrl: z.string().optional(),
})

export const saveLeadSchema = z.object({
  type: z.enum(["BUSINESS", "INTENT"]),
  name: z.string().min(1).max(240),
  category: z.string().default(""),
  description: z.string().default(""),
  locationText: z.string().default(""),
  lat: z.number().nullable().optional(),
  lng: z.number().nullable().optional(),
  website: z.string().nullable().optional(),
  sourceUrl: z.string().url(),
  sourceKind: z.enum(["OSM", "PLACES", "SEARCH", "SITE", "MANUAL"]),
  platform: z.enum(["X", "FACEBOOK", "REDDIT", "LINKEDIN", "WEB", "WHATSAPP_PASTE", "OTHER"]).optional(),
  postUrl: z.string().nullable().optional(),
  postExcerpt: z.string().nullable().optional(),
  postedAt: z.string().datetime().nullable().optional(),
  authorHandle: z.string().nullable().optional(),
  fitScore: z.number().int().min(0).max(100).default(0),
  intentScore: z.number().int().min(0).max(100).default(0),
  findings: z.array(findingSchema).default([]),
  whyFit: z.string().default(""),
  contacts: z.array(contactInputSchema).default([]),
  dedupeKey: z.string().optional(),
})

export const searchWebSchema = z.object({
  query: z.string().min(2).max(240),
  freshnessDays: z.number().int().min(1).max(30).optional(),
  sites: z.array(z.string()).optional(),
  maxResults: z.number().int().min(1).max(20).optional(),
})

export const osmSearchSchema = z.object({
  category: z.string().min(1),
  place: z.string().min(1),
  limit: z.number().int().min(1).max(50).optional(),
})

export const fetchPageSchema = z.object({
  url: z.string().url(),
})

export const extractContactsSchema = z.object({
  pageId: z.string().min(1),
})

export const checkSiteSchema = z.object({
  url: z.string().url(),
})

export const classifyIntentSchema = z.object({
  text: z.string().min(3).max(4000),
  url: z.string().optional(),
  platform: z.string().optional(),
  postedAt: z.string().nullable().optional(),
})

export const recallSchema = z.object({
  query: z.string().min(1).max(200),
})

export const draftMessagesSchema = z.object({
  leadId: z.string().min(1),
  languages: z.array(z.string()).optional(),
  tone: z.string().optional(),
  instruction: z.string().optional(),
})

export const finishSchema = z.object({
  reason: z.string().min(1).max(500),
})

export type SaveLeadInput = z.infer<typeof saveLeadSchema>
