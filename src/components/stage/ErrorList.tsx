"use client"

import { RotateCwIcon, AlertCircleIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { StageEvent } from "@/components/stage/types"
import { friendlyError } from "@/lib/errors"

function sourceOf(event: StageEvent) {
  const m = event.meta as Record<string, unknown>
  if (typeof m.tool === "string") return m.tool
  if (typeof m.url === "string") {
    try {
      return new URL(m.url).hostname.replace(/^www\./, "")
    } catch {
      return m.url
    }
  }
  return event.phase
}

function plainReason(event: StageEvent) {
  const m = event.meta as Record<string, unknown>
  if (event.kind === "SKIPPED_ROBOTS") return "robots.txt asks crawlers not to read this page."
  if (event.kind === "SKIPPED_POLICY") return "This domain is on the hard-coded source policy deny list."
  if (event.kind === "SKIPPED_QUOTA") return "No search provider could take this call right now (missing key or provider quota). Other sources still continue."
  if (event.kind === "BUDGET_HIT") return "A run limit was reached, so the agent stopped cleanly."
  if (event.kind === "RATE_LIMITED") return "The model provider rate-limited this request; Fynd waited or switched models."
  if (event.kind === "MODEL_FALLBACK") return "The preferred model was unavailable; a fallback model handled the step."
  const err = typeof m.error === "string" ? m.error : event.message
  if (/Failed query:/i.test(err) || /NeonDbError/i.test(err)) {
    return "The database had a temporary problem. The agent skipped that lookup and kept going."
  }
  if (/timeout/i.test(err)) return "The site did not respond in time. Other sources can still continue."
  if (/HTTP 404/i.test(err)) return "The page does not exist (404)."
  if (/HTTP 5\d\d/i.test(err)) return "The site returned a server error."
  if (/rate.?limit|429/i.test(err)) return "The provider is rate-limiting requests right now."
  if (/robots/i.test(err)) return "Blocked by the site's robots.txt."
  if (/policy/i.test(err)) return "Blocked by source policy."
  return "The call failed, but the run continues with other sources."
}

export function ErrorList({
  events,
  onRetry,
  replay,
}: {
  events: StageEvent[]
  onRetry?: (event: StageEvent) => void
  replay?: boolean
}) {
  const failures = events.filter(
    (e) =>
      e.level === "ERROR" ||
      ["TOOL_FAIL", "RUN_FAIL", "SKIPPED_ROBOTS", "SKIPPED_POLICY", "SKIPPED_QUOTA", "BUDGET_HIT", "RATE_LIMITED"].includes(
        e.kind
      ) ||
      (e.level === "WARN" && e.kind.startsWith("SKIPPED"))
  )
  return (
    <section aria-label="Errors" className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="font-label">Errors &amp; skipped</span>
        <span className="mono text-[11px] text-ink-3">{failures.length}</span>
      </div>
      {failures.length === 0 ? (
        <div className="rounded-xl border border-hairline bg-vellum px-3.5 py-3 text-xs text-ink-3">
          Nothing has failed. Failures and skipped sources will appear here.
        </div>
      ) : (
        <div className="divide-y divide-hairline overflow-hidden rounded-xl border border-hairline bg-vellum">
          {failures
            .slice(-8)
            .reverse()
            .map((event) => {
              const retryable = event.kind === "TOOL_FAIL" && !replay && onRetry
              return (
                <div key={event.id ?? event.seq} className="flex items-start gap-2.5 px-3.5 py-2.5">
                  <AlertCircleIcon
                    strokeWidth={1.25}
                    className={event.level === "ERROR" ? "mt-0.5 size-3.5 shrink-0 text-error" : "mt-0.5 size-3.5 shrink-0 text-warn"}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs">
                      <span className="mono text-[10px] uppercase tracking-wider text-ink-3">
                        {sourceOf(event)}
                      </span>
                      <span className="text-ink">{friendlyError(event.message).slice(0, 180)}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-3">{plainReason(event)}</p>
                  </div>
                  {retryable && (
                    <Button
                      variant="outline"
                      size="xs"
                      className="shrink-0 border-hairline"
                      onClick={() => onRetry?.(event)}
                    >
                      <RotateCwIcon strokeWidth={1.25} className="size-3" />
                      Retry
                    </Button>
                  )}
                </div>
              )
            })}
        </div>
      )}
    </section>
  )
}
