"use client"

import { ExternalLinkIcon } from "lucide-react"

export function SourceChip({ url, label }: { url: string; label?: string }) {
  let host = "source"
  try {
    host = new URL(url).hostname.replace(/^www\./, "")
  } catch {
    host = url.slice(0, 24)
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer noopener"
      title={url}
      className="mono inline-flex max-w-[220px] items-center gap-1 truncate rounded-full border border-hairline bg-wash px-2 py-0.5 text-[10px] text-ink-3 transition-colors hover:border-ink-3/30 hover:text-ink"
    >
      <ExternalLinkIcon strokeWidth={1.25} className="size-2.5 shrink-0" />
      <span className="truncate">{label ?? host}</span>
    </a>
  )
}
