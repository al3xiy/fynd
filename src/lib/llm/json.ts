import type { ZodType } from "zod"

export function extractJsonText(input: string): string | null {
  const text = input.trim()
  if (!text) return null
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = fenced ? fenced[1].trim() : text
  const firstBrace = candidate.indexOf("{")
  const firstBracket = candidate.indexOf("[")
  const starts = [firstBrace, firstBracket].filter((n) => n >= 0)
  if (starts.length === 0) return null
  const start = Math.min(...starts)
  const open = candidate[start]
  const close = open === "{" ? "}" : "]"
  const end = candidate.lastIndexOf(close)
  if (end <= start) return null
  return candidate.slice(start, end + 1)
}

export function repairJsonString(input: string): string {
  return input
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/,\s*([}\]])/g, "$1")
    .replace(/([{,]\s*)([A-Za-z_][A-Za-z0-9_]*)\s*:/g, '$1"$2":')
    .replace(/^\s*\/\/.*$/gm, "")
}

export function parseJsonLoose<T = unknown>(input: string): T | null {
  const extracted = extractJsonText(input)
  if (!extracted) return null
  try {
    return JSON.parse(extracted) as T
  } catch {
    try {
      return JSON.parse(repairJsonString(extracted)) as T
    } catch {
      return null
    }
  }
}

export function parseWithSchema<T>(input: string, schema: ZodType<T>): { ok: true; data: T } | { ok: false; error: string } {
  const parsed = parseJsonLoose<unknown>(input)
  if (parsed === null) return { ok: false, error: "Model output was not valid JSON" }
  const result = schema.safeParse(parsed)
  if (!result.success) return { ok: false, error: result.error.issues.map((i) => i.message).join("; ") }
  return { ok: true, data: result.data }
}
