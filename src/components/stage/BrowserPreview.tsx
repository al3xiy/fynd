"use client"

import { ExternalLinkIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import type { StageEvent } from "@/components/stage/types"

function highlightText(text: string, contacts: Array<{ value?: string; normalized?: string }>) {
  const needles = contacts
    .flatMap((c) => [c.normalized, c.value].filter(Boolean) as string[])
    .filter((v) => v.length >= 5)
    .map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  if (needles.length === 0) return text
  const re = new RegExp(`(${needles.join("|")})`, "gi")
  const parts = text.split(re)
  return parts.map((part, i) =>
    re.test(part) ? (
      <mark key={i} className="rounded bg-brand/50 px-0.5 text-damson">
        {part}
      </mark>
    ) : (
      <span key={i}>{part}</span>
    )
  )
}

export function BrowserPreview({ events, liveEvent }: { events: StageEvent[]; liveEvent: StageEvent | null }) {
  const pageEvents = events.filter((e) => e.kind === "PAGE_READ")
  const latest = pageEvents[pageEvents.length - 1] ?? null
  const meta = (latest?.meta ?? {}) as Record<string, unknown>
  const url = typeof meta.url === "string" ? meta.url : ""
  const title = typeof meta.title === "string" ? meta.title : ""
  const preview = typeof meta.preview === "string" ? meta.preview : ""
  const recentContacts = events
    .slice()
    .reverse()
    .flatMap((e) => {
      const m = e.meta as Record<string, unknown>
      if (Array.isArray(m.contacts)) {
        return m.contacts as Array<Record<string, unknown>>
      }
      if (m.contact && typeof m.contact === "object") return [m.contact as Record<string, unknown>]
      return []
    })
    .slice(0, 6)
  const scraping = liveEvent?.phase === "SCRAPE" && (liveEvent.kind === "TOOL_CALL" || liveEvent.kind === "STAGE_START")

  return (
    <section aria-label="Browser preview" data-agent-target="browser-preview" className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="font-label">Browser preview</span>
        <span className="text-[10px] text-ink-3">extracted public text · not a live browser</span>
      </div>
      <div className="overflow-hidden rounded-xl border border-hairline bg-vellum">
        <div className="flex items-center gap-2 border-b border-hairline bg-wash/60 px-3 py-2">
          <div className="flex gap-1" aria-hidden>
            <span className="size-2 rounded-full bg-hairline" />
            <span className="size-2 rounded-full bg-hairline" />
            <span className="size-2 rounded-full bg-hairline" />
          </div>
          <div className="mono flex min-w-0 flex-1 items-center gap-1.5 truncate text-[11px] text-ink-3">
            <span className="truncate">{url || "No page read yet"}</span>
          </div>
          {url && (
            <a
              href={url}
              target="_blank"
              rel="noreferrer noopener"
              className="text-ink-3 hover:text-ink"
              aria-label="Open source page"
            >
              <ExternalLinkIcon strokeWidth={1.25} className="size-3.5" />
            </a>
          )}
        </div>
        <div className="h-[2px] w-full bg-wash" aria-hidden>
          <div
            className={cn(
              "h-full bg-brand transition-[width] duration-500",
              scraping ? "w-2/3" : latest ? "w-full" : "w-0"
            )}
          />
        </div>
        <div className="min-h-[150px] px-4 py-3">
          {latest ? (
            <>
              <h3 className="mb-1.5 font-serif text-lg font-light leading-snug text-ink">
                {title || "Untitled page"}
              </h3>
              <p className="line-clamp-6 whitespace-pre-line text-[13px] leading-relaxed text-ink-2">
                {highlightText(preview.slice(0, 900), recentContacts as Array<{ value?: string; normalized?: string }>)}
              </p>
              {recentContacts.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {recentContacts.slice(0, 4).map((c, i) => (
                    <span
                      key={i}
                      className="mono rounded-full border border-damson/25 bg-brand/40 px-2 py-0.5 text-[10px] text-damson"
                    >
                      {String(c.kind ?? "CONTACT").toLowerCase()} · {String(c.normalized ?? c.value ?? "")}
                    </span>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="flex h-[130px] flex-col items-center justify-center gap-1 text-center">
              <p className="text-sm text-ink-3">Pages the agent reads will appear here.</p>
              <p className="text-xs text-ink-3/80">Only public pages that allow crawling.</p>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
