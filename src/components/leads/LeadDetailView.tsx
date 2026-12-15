/* eslint-disable react-hooks/set-state-in-effect */
"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import {
  BanIcon,
  CalendarIcon,
  CopyIcon,
  DownloadIcon,
  ExternalLinkIcon,
  FileTextIcon,
  GlobeIcon,
  Loader2Icon,
  MapPinIcon,
  SaveIcon,
  StickyNoteIcon,
  Trash2Icon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { ContactList } from "@/components/leads/ContactList"
import { DraftTabs } from "@/components/leads/DraftTabs"
import { SourceChip } from "@/components/leads/SourceChip"
import { formatDateTime } from "@/lib/time"
import { formatLeadDetails } from "@/lib/format-details"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import type { LeadDTO, LeadStatus } from "@/components/leads/types"

const STATUSES: LeadStatus[] = ["NEW", "DRAFTED", "CONTACTED", "REPLIED", "WON", "SKIP"]

const STATUS_STYLE: Record<string, string> = {
  NEW: "border-hairline text-ink-2",
  DRAFTED: "border-brand/25 bg-brand/5 text-damson",
  CONTACTED: "border-info/25 text-info",
  REPLIED: "border-ok/25 text-ok",
  WON: "border-ok/40 bg-ok/5 text-ok",
  SKIP: "border-hairline text-ink-3",
}

export function LeadDetailView({
  lead,
  onChanged,
  onSuppressed,
  onDeleted,
}: {
  lead: LeadDTO
  onChanged: () => void
  onSuppressed?: () => void
  onDeleted?: () => void
}) {
  const [notes, setNotes] = useState(lead.notes ?? "")
  const [savingNotes, setSavingNotes] = useState(false)
  const [busy, setBusy] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    setNotes(lead.notes ?? "")
  }, [lead.id, lead.notes])

  async function patch(payload: Record<string, unknown>, okMessage?: string) {
    setBusy(true)
    try {
      const res = await fetch(`/api/leads/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error ?? "Could not update the lead.")
        return false
      }
      if (okMessage) toast.success(okMessage)
      return true
    } catch {
      toast.error("Network error while updating the lead.")
      return false
    } finally {
      setBusy(false)
    }
  }

  async function changeStatus(status: LeadStatus) {
    if (await patch({ status }, "Status updated.")) onChanged()
  }

  async function saveNotes() {
    setSavingNotes(true)
    const ok = await patch({ notes }, "Notes saved.")
    setSavingNotes(false)
    if (ok) onChanged()
  }

  async function doNotContact() {
    setBusy(true)
    const ok = await patch({ doNotContact: true }, "Added to the do-not-contact list.")
    setBusy(false)
    if (ok) {
      onSuppressed?.()
      onChanged()
    }
  }

  async function copyDetails() {
    try {
      await navigator.clipboard.writeText(formatLeadDetails(lead))
      toast.success("Lead details copied.")
    } catch {
      toast.error("Clipboard is unavailable in this browser.")
    }
  }

  async function deleteLead() {
    setDeleting(true)
    try {
      const res = await fetch(`/api/leads/${lead.id}`, { method: "DELETE" })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json.error ?? "Could not delete the lead.")
        return
      }
      toast.success("Lead deleted.")
      setDeleteOpen(false)
      if (onDeleted) onDeleted()
      else window.location.assign("/leads")
    } catch {
      toast.error("Network error while deleting the lead.")
    } finally {
      setDeleting(false)
    }
  }

  const drafts = lead.drafts ?? []
  return (
    <div className="space-y-6">
      <div className="pr-10">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="border-hairline text-[10px] uppercase tracking-wider">
            {lead.type === "INTENT" ? "Buyer" : "Business"}
          </Badge>
          <Badge variant="outline" className={`text-[10px] uppercase tracking-wider ${STATUS_STYLE[lead.status]}`}>
            {lead.status.toLowerCase()}
          </Badge>
          <span className="mono text-[11px] text-ink-3">
            {lead.type === "INTENT" ? `intent ${lead.intentScore}` : `fit ${lead.fitScore}`}
          </span>
        </div>
        <h2 className="font-serif text-2xl font-light leading-tight text-ink sm:text-3xl">{lead.name}</h2>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-3">
          {lead.category && <span>{lead.category}</span>}
          {lead.locationText && (
            <span className="inline-flex items-center gap-1">
              <MapPinIcon strokeWidth={1.25} className="size-3.5" /> {lead.locationText}
            </span>
          )}
          {lead.website && (
            <a
              href={lead.website.startsWith("http") ? lead.website : `https://${lead.website}`}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1 text-damson hover:underline"
            >
              <GlobeIcon strokeWidth={1.25} className="size-3.5" /> {lead.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
              <ExternalLinkIcon strokeWidth={1.25} className="size-3" />
            </a>
          )}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-ink-3">
          <span className="inline-flex items-center gap-1">
            <CalendarIcon strokeWidth={1.25} className="size-3" /> Found {formatDateTime(lead.firstSeenAt)}
          </span>
          <SourceChip url={lead.sourceUrl} label={`source · ${lead.sourceKind.toLowerCase()}`} />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Select value={lead.status} onValueChange={(v) => changeStatus(v as LeadStatus)} disabled={busy}>
          <SelectTrigger size="sm" className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {s.charAt(0) + s.slice(1).toLowerCase()}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="outline" size="sm" className="border-hairline" onClick={copyDetails}>
          <CopyIcon strokeWidth={1.25} className="size-3.5" /> Copy details
        </Button>
        <Button variant="outline" size="sm" className="border-hairline" asChild>
          <a href={`/api/leads/${lead.id}/export?format=pdf`}>
            <FileTextIcon strokeWidth={1.25} className="size-3.5" /> Download PDF
          </a>
        </Button>
        <Button variant="outline" size="sm" className="border-hairline" asChild>
          <a href={`/api/leads/${lead.id}/export?format=csv`}>
            <DownloadIcon strokeWidth={1.25} className="size-3.5" /> Download CSV
          </a>
        </Button>
        <Button variant="outline" size="sm" className="border-hairline text-ink-3" onClick={doNotContact} disabled={busy}>
          <BanIcon strokeWidth={1.25} className="size-3.5" /> Do not contact
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="border-error/30 text-error"
          onClick={() => setDeleteOpen(true)}
          disabled={busy}
        >
          <Trash2Icon strokeWidth={1.25} className="size-3.5" /> Delete lead
        </Button>
      </div>

      <section className="space-y-2">
        <span className="font-label">Why this lead fits</span>
        <p className="rounded-xl border border-hairline bg-wash/40 px-3.5 py-3 text-sm leading-relaxed text-ink-2">
          {lead.whyFit || "No fit reason recorded."}
        </p>
      </section>

      {lead.type === "INTENT" && (
        <section className="space-y-2">
          <span className="font-label">Public request</span>
          <div className="space-y-2 rounded-xl border border-hairline bg-vellum px-3.5 py-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-3">
              {lead.platform && <Badge variant="outline" className="border-hairline text-[10px]">{lead.platform.replace("_", " ").toLowerCase()}</Badge>}
              {lead.postedAt && <span>Posted {formatDateTime(lead.postedAt)}</span>}
              {lead.authorHandle && <span>@{lead.authorHandle}</span>}
            </div>
            {lead.postExcerpt && (
              <blockquote className="border-l-2 border-hairline pl-3 text-sm leading-relaxed text-ink-2">
                “{lead.postExcerpt}”
              </blockquote>
            )}
            {lead.postUrl && (
              <a
                href={lead.postUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 text-xs text-damson hover:underline"
              >
                View public post <ExternalLinkIcon strokeWidth={1.25} className="size-3" />
              </a>
            )}
          </div>
        </section>
      )}

      {lead.findings?.length > 0 && (
        <section className="space-y-2">
          <span className="font-label">Findings with evidence</span>
          <ul className="divide-y divide-hairline overflow-hidden rounded-xl border border-hairline bg-vellum">
            {lead.findings.map((f, i) => (
              <li key={`${f.code}-${i}`} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                <div className="flex items-start gap-2">
                  <span className="mono mt-0.5 rounded bg-wash px-1.5 py-0.5 text-[10px] text-ink-3">{f.code}</span>
                  <span className="text-sm text-ink-2">{f.label}</span>
                </div>
                {f.evidenceUrl && <SourceChip url={f.evidenceUrl} label="evidence" />}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-2">
        <span className="font-label">Contacts · every one has a source</span>
        <ContactList contacts={lead.contacts} />
      </section>

      <Separator />

      <section className="space-y-2">
        <span className="font-label">Outreach drafts</span>
        <DraftTabs
          leadId={lead.id}
          leadStatus={lead.status}
          contacts={lead.contacts}
          drafts={drafts}
          onChanged={onChanged}
        />
      </section>

      <Separator />

      <section className="space-y-2">
        <span className="font-label">Notes</span>
        <Textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          placeholder="What did you learn? What did you send?"
        />
        <Button variant="outline" size="sm" className="border-hairline" onClick={saveNotes} disabled={savingNotes || notes === (lead.notes ?? "")}>
          <SaveIcon strokeWidth={1.25} className="size-3.5" /> Save notes
        </Button>
      </section>

      {lead.history && lead.history.length > 0 && (
        <section className="space-y-2">
          <span className="font-label">Status history</span>
          <ul className="space-y-1.5 text-xs text-ink-3">
            {lead.history.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center gap-2">
                <span className="mono">{formatDateTime(h.at)}</span>
                <span className="text-ink-2">
                  {h.from ? `${h.from.toLowerCase()} → ` : ""}
                  {h.to.toLowerCase()}
                </span>
                {h.note && <span>· {h.note}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="flex items-center gap-1.5 text-[11px] text-ink-3">
        <StickyNoteIcon strokeWidth={1.25} className="size-3" />
        Fynd never sends email or WhatsApp messages. Copy or open a draft and send it yourself.
      </p>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-serif text-2xl font-normal">
              Delete {lead.name}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the lead, its sourced contacts, findings, drafts and status history. It cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault()
                void deleteLead()
              }}
            >
              {deleting ? <Loader2Icon className="size-3.5 animate-spin" /> : <Trash2Icon strokeWidth={1.25} className="size-3.5" />}
              Delete lead
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
