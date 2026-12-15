"use client"

import { useState } from "react"
import { toast } from "sonner"
import {
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  Loader2Icon,
  MailIcon,
  MessageCircleIcon,
  RefreshCwIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { ContactDTO } from "@/components/leads/ContactList"

export type DraftDTO = {
  id: string
  channel: "EMAIL" | "WHATSAPP"
  language: string
  tone: string
  subject: string | null
  body: string
  model: string
  version: number
  createdAt?: string
}

export function DraftTabs({
  leadId,
  leadStatus,
  contacts,
  drafts,
  onChanged,
}: {
  leadId: string
  leadStatus: string
  contacts: ContactDTO[]
  drafts: DraftDTO[]
  onChanged: () => void
}) {
  const [regenerating, setRegenerating] = useState(false)
  const [tone, setTone] = useState("warm")
  const [language, setLanguage] = useState("en")
  const [copied, setCopied] = useState<string | null>(null)

  const latestEmail = drafts.find((d) => d.channel === "EMAIL")
  const latestWa = drafts.find((d) => d.channel === "WHATSAPP")
  const emailContact = contacts.find((c) => c.kind === "EMAIL")
  const waContact = contacts.find((c) => c.kind === "WHATSAPP")

  async function copy(channel: string, text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(channel)
      toast.success("Copied to clipboard.")
      setTimeout(() => setCopied(null), 1500)
    } catch {
      toast.error("Clipboard is unavailable in this browser.")
    }
  }

  async function regenerate(instruction?: string) {
    setRegenerating(true)
    try {
      const res = await fetch(`/api/leads/${leadId}/draft`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tone, language, instruction }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error ?? "Could not regenerate drafts.")
        return
      }
      toast.success("Fresh drafts ready.")
      onChanged()
    } catch {
      toast.error("Network error while drafting.")
    } finally {
      setRegenerating(false)
    }
  }

  async function markContacted() {
    const res = await fetch(`/api/leads/${leadId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "CONTACTED" }),
    })
    if (res.ok) {
      toast.success("Marked as contacted.")
      onChanged()
    } else {
      toast.error("Could not update status.")
    }
  }

  function emailHref() {
    if (!latestEmail) return undefined
    const params = new URLSearchParams()
    if (latestEmail.subject) params.set("subject", latestEmail.subject)
    params.set("body", latestEmail.body)
    return `mailto:${emailContact?.normalized ?? ""}?${params.toString().replace(/\+/g, "%20")}`
  }

  function waHref() {
    if (!latestWa || !waContact) return undefined
    const digits = waContact.normalized.replace(/[^\d]/g, "")
    return `https://wa.me/${digits}?text=${encodeURIComponent(latestWa.body)}`
  }

  if (!latestEmail && !latestWa) {
    return (
      <div className="rounded-xl border border-dashed border-hairline px-4 py-8 text-center">
        <p className="text-sm text-ink-2">No drafts yet for this lead.</p>
        <p className="mt-1 text-xs text-ink-3">
          Generate an email and WhatsApp message grounded only in the lead record.
        </p>
        <Button size="sm" className="mt-4" onClick={() => regenerate()} disabled={regenerating}>
          {regenerating ? <Loader2Icon className="size-3.5 animate-spin" /> : <RefreshCwIcon strokeWidth={1.25} className="size-3.5" />}
          Generate drafts
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="grid gap-1">
          <span className="font-label !text-[10px]">Tone</span>
          <Select value={tone} onValueChange={setTone}>
            <SelectTrigger size="sm" className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="warm">Warm</SelectItem>
              <SelectItem value="direct">Direct</SelectItem>
              <SelectItem value="formal">Formal</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1">
          <span className="font-label !text-[10px]">Language</span>
          <Select value={language} onValueChange={setLanguage}>
            <SelectTrigger size="sm" className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="en">English</SelectItem>
              <SelectItem value="sw">Kiswahili</SelectItem>
              <SelectItem value="sheng">Sheng</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button variant="outline" size="sm" className="border-hairline" onClick={() => regenerate()} disabled={regenerating}>
          {regenerating ? <Loader2Icon className="size-3.5 animate-spin" /> : <RefreshCwIcon strokeWidth={1.25} className="size-3.5" />}
          Regenerate
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="border-hairline"
          onClick={() => regenerate("Make it shorter and more concise while keeping the required format and honest facts.")}
          disabled={regenerating}
        >
          Shorter
        </Button>
      </div>

      <Tabs defaultValue={latestEmail ? "email" : "whatsapp"}>
        <TabsList>
          <TabsTrigger value="email">
            <MailIcon strokeWidth={1.25} className="size-3.5" /> Email
          </TabsTrigger>
          <TabsTrigger value="whatsapp">
            <MessageCircleIcon strokeWidth={1.25} className="size-3.5" /> WhatsApp
          </TabsTrigger>
        </TabsList>

        <TabsContent value="email" className="mt-3 space-y-3">
          {latestEmail ? (
            <>
              <div className="rounded-xl border border-hairline bg-vellum p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="font-label !text-[10px]">Subject</span>
                  <span className="mono text-[10px] text-ink-3">
                    v{latestEmail.version} · {latestEmail.model === "template" ? "template fallback" : latestEmail.model}
                  </span>
                </div>
                <p className="mb-3 font-serif text-lg font-light text-ink">{latestEmail.subject}</p>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink-2">{latestEmail.body}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" className="border-hairline" onClick={() => copy("email", `${latestEmail.subject}\n\n${latestEmail.body}`)}>
                  {copied === "email" ? <CheckIcon strokeWidth={1.25} className="size-3.5" /> : <CopyIcon strokeWidth={1.25} className="size-3.5" />}
                  Copy
                </Button>
                <Button variant="outline" size="sm" className="border-hairline" asChild>
                  <a href={emailHref()} aria-disabled={!emailContact}>
                    <MailIcon strokeWidth={1.25} className="size-3.5" /> Open in email
                  </a>
                </Button>
                <Button variant="outline" size="sm" className="border-hairline" onClick={markContacted} disabled={leadStatus === "CONTACTED"}>
                  <ExternalLinkIcon strokeWidth={1.25} className="size-3.5" /> Mark contacted
                </Button>
              </div>
              {!emailContact && (
                <p className="text-xs text-ink-3">No public email address was found — copy the draft and send it where you found them.</p>
              )}
            </>
          ) : (
            <p className="rounded-xl border border-dashed border-hairline px-4 py-6 text-sm text-ink-3">
              No email draft yet. Press Regenerate.
            </p>
          )}
        </TabsContent>

        <TabsContent value="whatsapp" className="mt-3 space-y-3">
          {latestWa ? (
            <>
              <div className="rounded-xl border border-hairline bg-vellum p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="font-label !text-[10px]">WhatsApp message</span>
                  <span className="mono text-[10px] text-ink-3">
                    v{latestWa.version} · {latestWa.body.trim().split(/\s+/).filter(Boolean).length} words
                  </span>
                </div>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink-2">{latestWa.body}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" className="border-hairline" onClick={() => copy("wa", latestWa.body)}>
                  {copied === "wa" ? <CheckIcon strokeWidth={1.25} className="size-3.5" /> : <CopyIcon strokeWidth={1.25} className="size-3.5" />}
                  Copy
                </Button>
                {waHref() ? (
                  <Button variant="outline" size="sm" className="border-hairline" asChild>
                    <a href={waHref()} target="_blank" rel="noreferrer noopener">
                      <MessageCircleIcon strokeWidth={1.25} className="size-3.5" /> Open in WhatsApp
                    </a>
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" className="border-hairline" disabled>
                    <MessageCircleIcon strokeWidth={1.25} className="size-3.5" /> No WhatsApp number
                  </Button>
                )}
              </div>
            </>
          ) : (
            <p className="rounded-xl border border-dashed border-hairline px-4 py-6 text-sm text-ink-3">
              No WhatsApp draft yet. Press Regenerate.
            </p>
          )}
        </TabsContent>
      </Tabs>

      <div className="rounded-xl border border-hairline bg-wash/60 px-3.5 py-3 text-xs leading-relaxed text-ink-3">
        <span className="font-label !text-[10px]">Before you send</span>
        <p className="mt-1">
          Use your honest identity, keep the offer relevant, include an easy opt-out and send at low
          volume. Follow WhatsApp Business policies and protect your email sender reputation.
          Fynd drafts only — it never sends for you.
        </p>
      </div>
    </div>
  )
}
