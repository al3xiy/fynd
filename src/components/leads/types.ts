import type { Finding } from "@/db/schema"
import type { ContactDTO } from "@/components/leads/ContactList"
import type { DraftDTO } from "@/components/leads/DraftTabs"

export type LeadStatus = "NEW" | "DRAFTED" | "CONTACTED" | "REPLIED" | "WON" | "SKIP"

export type LeadDTO = {
  id: string
  userId: string
  runId: string | null
  type: "BUSINESS" | "INTENT"
  name: string
  category: string
  description: string
  locationText: string
  lat: number | null
  lng: number | null
  website: string | null
  sourceUrl: string
  sourceKind: string
  platform: string | null
  postUrl: string | null
  postExcerpt: string | null
  postedAt: string | null
  authorHandle: string | null
  fitScore: number
  intentScore: number
  findings: Finding[]
  whyFit: string
  status: LeadStatus
  notes: string
  dedupeKey: string
  firstSeenAt: string
  contacts: ContactDTO[]
  drafts?: DraftDTO[]
  history?: Array<{ id: string; from: string | null; to: string; at: string; note: string | null }>
}

export type LeadListDTO = Omit<LeadDTO, "drafts" | "history"> & { contacts: ContactDTO[] }
