"use client"

import {
  FormInputIcon,
  GlobeIcon,
  MailIcon,
  MessageCircleIcon,
  PhoneIcon,
  SendIcon,
  Share2Icon,
} from "lucide-react"
import { SourceChip } from "@/components/leads/SourceChip"
import { cn } from "@/lib/utils"

export type ContactDTO = {
  id?: string
  kind: string
  value: string
  normalized: string
  label: string
  sourceUrl: string
  confidence: number
}

export function contactIcon(kind: string, className?: string) {
  const cls = cn("size-3.5", className)
  switch (kind) {
    case "EMAIL":
      return <MailIcon strokeWidth={1.25} className={cls} />
    case "PHONE":
      return <PhoneIcon strokeWidth={1.25} className={cls} />
    case "WHATSAPP":
      return <MessageCircleIcon strokeWidth={1.25} className={cls} />
    case "WEBSITE":
      return <GlobeIcon strokeWidth={1.25} className={cls} />
    case "FORM":
      return <FormInputIcon strokeWidth={1.25} className={cls} />
    case "PLATFORM_DM":
      return <SendIcon strokeWidth={1.25} className={cls} />
    default:
      return <Share2Icon strokeWidth={1.25} className={cls} />
  }
}

export function contactKindLabel(kind: string) {
  return kind.replace("_", " ").toLowerCase()
}

export function ContactList({ contacts }: { contacts: ContactDTO[] }) {
  if (contacts.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-hairline px-3.5 py-3 text-sm text-ink-3">
        No public contact was found. Nothing has been guessed.
      </p>
    )
  }
  return (
    <ul className="divide-y divide-hairline overflow-hidden rounded-xl border border-hairline bg-vellum">
      {contacts.map((c) => (
        <li key={`${c.kind}-${c.normalized}-${c.sourceUrl}`} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-hairline bg-wash text-ink-2">
              {contactIcon(c.kind)}
            </span>
            <div className="min-w-0">
              <div className="truncate text-sm text-ink">{c.normalized}</div>
              <div className="text-[11px] text-ink-3">
                {contactKindLabel(c.kind)} · {c.label} · confidence {c.confidence}/5
              </div>
            </div>
          </div>
          <SourceChip url={c.sourceUrl} />
        </li>
      ))}
    </ul>
  )
}
