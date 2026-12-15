import { and, desc, eq, isNull, or } from "drizzle-orm"
import { db } from "@/db"
import { leads, suppressions } from "@/db/schema"
import { domainOf, normalizeEmail, normalizeHandle, normalizePhone } from "@/lib/crawl/normalize"

export type SuppressionInput = {
  emails?: string[]
  phones?: string[]
  handles?: string[]
  websites?: string[]
  names?: string[]
}

export async function getSuppressionList(userId: string) {
  const rows = await db
    .select()
    .from(suppressions)
    .where(or(eq(suppressions.userId, userId), isNull(suppressions.userId)))
    .orderBy(desc(suppressions.createdAt))
  return rows
}

export function normalizeSuppressionValue(
  kind: "DOMAIN" | "EMAIL" | "PHONE" | "HANDLE",
  value: string
): string | null {
  const v = value.trim()
  if (!v) return null
  if (kind === "EMAIL") return normalizeEmail(v)
  if (kind === "DOMAIN") {
    const host = domainOf(v) ?? v.toLowerCase().replace(/^www\./, "").replace(/^@/, "")
    return host || null
  }
  if (kind === "PHONE") {
    if (/^[+]?[\d\s()-]+$/.test(v)) {
      const phone = normalizePhone(v)
      return phone?.e164 ?? v.replace(/\D/g, "")
    }
    return v.replace(/\D/g, "")
  }
  return normalizeHandle(v)
}

export type SuppressionMatch = {
  suppressed: boolean
  matched?: { id: string; kind: string; value: string; reason: string; userId: string | null }
}

export function matchesSuppressionList(
  rows: Array<{ id: string; userId: string | null; kind: string; value: string; reason: string }>,
  input: SuppressionInput
): SuppressionMatch {
  const normalized = rows.map((r) => ({
    ...r,
    norm:
      (r.kind === "DOMAIN"
        ? (domainOf(r.value) ?? r.value.toLowerCase().replace(/^www\./, ""))
        : r.kind === "EMAIL"
          ? normalizeEmail(r.value)
          : r.kind === "PHONE"
            ? normalizeSuppressionValue("PHONE", r.value) ?? r.value.replace(/\D/g, "")
            : normalizeHandle(r.value)) ?? "",
  }))
  const emails = (input.emails ?? []).map(normalizeEmail)
  const domains = (input.websites ?? [])
    .map(domainOf)
    .filter((d): d is string => Boolean(d))
  const phones = (input.phones ?? []).map((p) => normalizeSuppressionValue("PHONE", p))
  const handles = (input.handles ?? []).map(normalizeHandle)

  for (const row of normalized) {
    if (row.kind === "EMAIL" && emails.includes(row.norm)) return match(row)
    if (row.kind === "PHONE" && phones.includes(row.norm)) return match(row)
    if (row.kind === "HANDLE" && handles.includes(row.norm)) return match(row)
    if (
      row.kind === "DOMAIN" &&
      domains.some((d) => d === row.norm || d.endsWith(`.${row.norm}`))
    ) {
      return match(row)
    }
  }
  return { suppressed: false }
}

function match(row: { id: string; userId: string | null; kind: string; value: string; reason: string }) {
  return {
    suppressed: true,
    matched: {
      id: row.id,
      kind: row.kind,
      value: row.value,
      reason: row.reason,
      userId: row.userId,
    },
  }
}

export async function checkSuppression(userId: string, input: SuppressionInput): Promise<SuppressionMatch> {
  const rows = await getSuppressionList(userId)
  return matchesSuppressionList(rows, input)
}

export async function isLeadSuppressedForUser(userId: string, leadId: string) {
  const found = await db
    .select({ id: leads.id })
    .from(leads)
    .where(and(eq(leads.id, leadId), eq(leads.userId, userId)))
    .limit(1)
  return found.length === 0
}
