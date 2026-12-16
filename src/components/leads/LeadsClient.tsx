/* eslint-disable react-hooks/set-state-in-effect */
"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  DownloadIcon,
  EyeIcon,
  FileTextIcon,
  FilterXIcon,
  Loader2Icon,
  MessageSquarePlusIcon,
  MoreHorizontalIcon,
  SearchIcon,
  SkipForwardIcon,
  SparklesIcon,
  Trash2Icon,
} from "lucide-react"
import { PageContainer } from "@/components/shell/PageContainer"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Skeleton } from "@/components/ui/skeleton"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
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
import { contactIcon, contactKindLabel } from "@/components/leads/ContactList"
import { LeadDrawer } from "@/components/leads/LeadDrawer"
import { formatShortDate } from "@/lib/time"
import { formatLeadDetails } from "@/lib/format-details"
import { useUIStore } from "@/lib/store/ui"
import type { LeadListDTO } from "@/components/leads/types"

type FilterState = {
  search: string
  status: string
  location: string
  category: string
  runId: string
  date: string
  hasEmail: boolean
  hasWhatsapp: boolean
  noWebsite: boolean
}

const EMPTY_FILTERS: FilterState = {
  search: "",
  status: "all",
  location: "",
  category: "",
  runId: "all",
  date: "all",
  hasEmail: false,
  hasWhatsapp: false,
  noWebsite: false,
}

const STATUS_CLASS: Record<string, string> = {
  NEW: "border-hairline text-ink-2",
  DRAFTED: "border-brand/25 bg-brand/5 text-damson",
  CONTACTED: "border-info/25 text-info",
  REPLIED: "border-ok/25 text-ok",
  WON: "border-ok/40 bg-ok/5 text-ok",
  SKIP: "border-hairline text-ink-3",
}

function buildParams(
  type: "BUSINESS" | "INTENT",
  filters: FilterState,
  opts?: {
    page?: number
    pageSize?: number
    text?: { search: string; location: string; category: string }
  }
) {
  const p = new URLSearchParams()
  p.set("type", type)
  const search = (opts?.text?.search ?? filters.search).trim()
  const location = (opts?.text?.location ?? filters.location).trim()
  const category = (opts?.text?.category ?? filters.category).trim()
  if (search) p.set("search", search)
  if (filters.status !== "all") p.set("status", filters.status)
  if (location) p.set("location", location)
  if (filters.category.trim() || category) {
    if (category) p.set("category", category)
  }
  if (filters.runId !== "all") p.set("runId", filters.runId)
  if (filters.hasEmail) p.set("hasEmail", "1")
  if (filters.hasWhatsapp) p.set("hasWhatsapp", "1")
  if (filters.noWebsite) p.set("noWebsite", "1")
  if (filters.date !== "all") {
    const days = filters.date === "24h" ? 1 : filters.date === "7d" ? 7 : 30
    p.set("from", new Date(Date.now() - days * 86400_000).toISOString())
  }
  if (opts?.page) p.set("page", String(opts.page))
  if (opts?.pageSize) p.set("pageSize", String(opts.pageSize))
  return p
}

function pageWindow(page: number, totalPages: number): number[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1)
  const pages = new Set(
    [1, 2, page - 1, page, page + 1, totalPages - 1, totalPages].filter((n) => n >= 1 && n <= totalPages)
  )
  return [...pages].sort((a, b) => a - b)
}

function ContactIcons({ lead }: { lead: LeadListDTO }) {
  const groups = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const c of lead.contacts) {
      const arr = map.get(c.kind) ?? []
      arr.push(c.normalized)
      map.set(c.kind, arr)
    }
    return map
  }, [lead.contacts])
  const kinds = [...groups.keys()].filter((k) => ["EMAIL", "PHONE", "WHATSAPP", "WEBSITE"].includes(k))
  if (kinds.length === 0) return <span className="text-xs text-ink-3">none found</span>
  return (
    <div className="flex items-center gap-1.5">
      {kinds.map((kind) => (
        <Tooltip key={kind}>
          <TooltipTrigger asChild>
            <span className="inline-flex size-6 items-center justify-center rounded-full border border-hairline bg-vellum text-ink-2">
              {contactIcon(kind)}
              <span className="sr-only">{contactKindLabel(kind)}</span>
            </span>
          </TooltipTrigger>
          <TooltipContent>
            <div className="space-y-0.5">
              <div className="font-medium capitalize">{contactKindLabel(kind)}</div>
              {groups.get(kind)?.slice(0, 3).map((v) => (
                <div key={v} className="mono text-[11px] text-ink-3">
                  {v}
                </div>
              ))}
            </div>
          </TooltipContent>
        </Tooltip>
      ))}
    </div>
  )
}

export function LeadsClient() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const setQuickCaptureOpen = useUIStore((s) => s.setQuickCaptureOpen)
  const [type, setType] = useState<"BUSINESS" | "INTENT">("BUSINESS")
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS)
  const [debouncedText, setDebouncedText] = useState({ search: "", location: "", category: "" })
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(searchParams.get("lead"))
  const [bulkBusy, setBulkBusy] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<LeadListDTO | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    const id = searchParams.get("lead")
    if (id) setSelectedLeadId(id)
  }, [searchParams])

  // Debounce free-text filters so typing does not refetch on every keystroke.
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedText({ search: filters.search, location: filters.location, category: filters.category })
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [filters.search, filters.location, filters.category])

  const params = useMemo(
    () => buildParams(type, filters, { page, pageSize, text: debouncedText }),
    [type, filters, page, pageSize, debouncedText]
  )
  const { data, isLoading, isError, refetch, isFetching } = useQuery<{
    leads: LeadListDTO[]
    total: number
    page: number
    pageSize: number
    totalPages: number
  }>({
    queryKey: ["leads", params.toString()],
    queryFn: async () => {
      const res = await fetch(`/api/leads?${params.toString()}`)
      if (!res.ok) throw new Error("Could not load leads")
      return res.json()
    },
    placeholderData: (prev) => prev,
  })

  useEffect(() => {
    if (data && page > data.totalPages) setPage(data.totalPages)
  }, [data, page])
  const { data: runsData } = useQuery<{ runs: Array<{ id: string; mode: string; createdAt: string }> }>({
    queryKey: ["runs"],
    queryFn: async () => {
      const res = await fetch("/api/runs")
      if (!res.ok) return { runs: [] }
      return res.json()
    },
  })

  const leads = data?.leads ?? []
  const total = data?.total ?? leads.length
  const totalPages = data?.totalPages ?? 1
  const allSelected = leads.length > 0 && leads.every((l) => selected.has(l.id))
  const selectedCount = [...selected].filter((id) => leads.some((l) => l.id === id)).length

  function updateFilter(patch: Partial<FilterState>) {
    setFilters((f) => ({ ...f, ...patch }))
    setSelected(new Set())
    setPage(1)
  }

  function toggleSelectAll() {
    if (allSelected) setSelected(new Set())
    else setSelected(new Set(leads.map((l) => l.id)))
  }

  function toggleRow(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function bulk(action: "draft" | "skip") {
    const ids = [...selected].filter((id) => leads.some((l) => l.id === id))
    if (ids.length === 0) return
    if (action === "draft" && ids.length > 12) {
      toast.error("Select up to 12 leads at a time for batch drafting.")
      return
    }
    setBulkBusy(true)
    try {
      const res = await fetch("/api/leads/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ids }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error ?? "Bulk action failed.")
        return
      }
      toast.success(
        action === "draft"
          ? `Drafted ${json.ok} lead${json.ok === 1 ? "" : "s"}${json.failed ? ` · ${json.failed} failed` : ""}.`
          : `Marked ${json.ok} lead${json.ok === 1 ? "" : "s"} skipped.`
      )
      setSelected(new Set())
      await queryClient.invalidateQueries({ queryKey: ["leads"] })
    } catch {
      toast.error("Network error during bulk action.")
    } finally {
      setBulkBusy(false)
    }
  }

  function exportLeads(format: "csv" | "pdf") {
    const p = buildParams(type, filters)
    p.set("format", format)
    window.location.href = `/api/leads/export?${p.toString()}`
  }

  async function copyLead(lead: LeadListDTO) {
    try {
      await navigator.clipboard.writeText(formatLeadDetails(lead as unknown as Parameters<typeof formatLeadDetails>[0]))
      toast.success("Lead details copied.")
    } catch {
      toast.error("Clipboard is unavailable in this browser.")
    }
  }

  async function deleteLead(target: LeadListDTO) {
    setDeleting(true)
    try {
      const res = await fetch(`/api/leads/${target.id}`, { method: "DELETE" })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json.error ?? "Could not delete the lead.")
        return
      }
      toast.success(`Deleted ${target.name}.`)
      if (selectedLeadId === target.id) setSelectedLeadId(null)
      setSelected(new Set())
      setDeleteTarget(null)
      await queryClient.invalidateQueries({ queryKey: ["leads"] })
    } catch {
      toast.error("Network error while deleting the lead.")
    } finally {
      setDeleting(false)
    }
  }

  const hasFilters =
    filters.search ||
    filters.status !== "all" ||
    filters.location ||
    filters.category ||
    filters.runId !== "all" ||
    filters.date !== "all" ||
    filters.hasEmail ||
    filters.hasWhatsapp ||
    filters.noWebsite

  return (
    <PageContainer
      title="Leads"
      description="Businesses you can help and people publicly asking for services. Every contact carries its source; suppressed leads stay hidden."
      actions={
        <>
          <Button variant="outline" size="sm" className="border-hairline" onClick={() => setQuickCaptureOpen(true)}>
            <MessageSquarePlusIcon strokeWidth={1.25} className="size-3.5" /> Quick capture
          </Button>
          <Button variant="outline" size="sm" className="border-hairline" onClick={() => exportLeads("csv")}>
            <DownloadIcon strokeWidth={1.25} className="size-3.5" /> Export CSV
          </Button>
          <Button variant="outline" size="sm" className="border-hairline" onClick={() => exportLeads("pdf")}>
            <FileTextIcon strokeWidth={1.25} className="size-3.5" /> Export PDF
          </Button>
        </>
      }
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={type}
          onValueChange={(v) => {
            setType(v as "BUSINESS" | "INTENT")
            setSelected(new Set())
            setPage(1)
          }}
        >
          <TabsList>
            <TabsTrigger value="BUSINESS">Businesses</TabsTrigger>
            <TabsTrigger value="INTENT">Buyers</TabsTrigger>
          </TabsList>
        </Tabs>
        <span className="mono text-[11px] text-ink-3">
          {isLoading || isFetching
            ? "loading…"
            : `${total} lead${total === 1 ? "" : "s"}${totalPages > 1 ? ` · page ${page} of ${totalPages}` : ""}`}
        </span>
      </div>

      <div className="mb-5 space-y-3 rounded-xl border border-hairline bg-vellum p-3.5">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <SearchIcon strokeWidth={1.25} className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-ink-3" />
            <Input
              value={filters.search}
              onChange={(e) => updateFilter({ search: e.target.value })}
              placeholder="Search name, category, location, reason…"
              className="pl-8"
              aria-label="Search leads"
            />
          </div>
          <Select value={filters.status} onValueChange={(v) => updateFilter({ status: v })}>
            <SelectTrigger className="w-full sm:w-36" aria-label="Status filter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {["NEW", "DRAFTED", "CONTACTED", "REPLIED", "WON", "SKIP"].map((s) => (
                <SelectItem key={s} value={s}>
                  {s.charAt(0) + s.slice(1).toLowerCase()}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={filters.date} onValueChange={(v) => updateFilter({ date: v })}>
            <SelectTrigger className="w-full sm:w-32" aria-label="Date filter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any date</SelectItem>
              <SelectItem value="24h">Last 24h</SelectItem>
              <SelectItem value="7d">Last 7 days</SelectItem>
              <SelectItem value="30d">Last 30 days</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={filters.location}
            onChange={(e) => updateFilter({ location: e.target.value })}
            placeholder="Location (e.g. Nakuru)"
            className="w-full sm:w-44"
            aria-label="Location filter"
          />
          <Input
            value={filters.category}
            onChange={(e) => updateFilter({ category: e.target.value })}
            placeholder="Category"
            className="w-full sm:w-40"
            aria-label="Category filter"
          />
          <Select value={filters.runId} onValueChange={(v) => updateFilter({ runId: v })}>
            <SelectTrigger className="w-full sm:w-44" aria-label="Run filter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All runs</SelectItem>
              {(runsData?.runs ?? []).map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.mode.toLowerCase()} · {formatShortDate(r.createdAt)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-ink-2">
            <Checkbox checked={filters.hasEmail} onCheckedChange={(v) => updateFilter({ hasEmail: Boolean(v) })} />
            Has email
          </label>
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-ink-2">
            <Checkbox checked={filters.hasWhatsapp} onCheckedChange={(v) => updateFilter({ hasWhatsapp: Boolean(v) })} />
            Has WhatsApp
          </label>
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-ink-2">
            <Checkbox checked={filters.noWebsite} onCheckedChange={(v) => updateFilter({ noWebsite: Boolean(v) })} />
            No website
          </label>
          {hasFilters && (
            <Button
              variant="ghost"
              size="xs"
              className="text-ink-3"
              onClick={() => {
                setFilters(EMPTY_FILTERS)
                setDebouncedText({ search: "", location: "", category: "" })
                setSelected(new Set())
                setPage(1)
              }}
            >
              <FilterXIcon strokeWidth={1.25} className="size-3.5" /> Clear
            </Button>
          )}
        </div>
      </div>

      {selectedCount > 0 && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand/20 bg-brand/5 px-3.5 py-2">
          <span className="text-sm text-ink-2">{selectedCount} selected</span>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="xs" onClick={() => bulk("draft")} disabled={bulkBusy}>
              {bulkBusy ? <Loader2Icon className="size-3 animate-spin" /> : <SparklesIcon strokeWidth={1.25} className="size-3" />}
              Draft messages
            </Button>
            <Button size="xs" variant="outline" className="border-hairline" onClick={() => bulk("skip")} disabled={bulkBusy}>
              <SkipForwardIcon strokeWidth={1.25} className="size-3" /> Mark skipped
            </Button>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2 rounded-xl border border-hairline p-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      ) : isError ? (
        <div className="rounded-xl border border-hairline px-6 py-12 text-center">
          <p className="text-sm text-ink-2">Could not load leads.</p>
          <Button variant="outline" size="sm" className="mt-3 border-hairline" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : leads.length === 0 ? (
        <div className="rounded-xl border border-dashed border-hairline px-6 py-16 text-center">
          <p className="font-serif text-2xl font-light text-ink-2">
            {hasFilters ? "No leads match these filters." : type === "BUSINESS" ? "No businesses found yet." : "No buyers found yet."}
          </p>
          <p className="mt-2 text-sm text-ink-3">
            {hasFilters
              ? "Try clearing a filter or broadening the location."
              : "Start a hunt on the Agent stage, or capture a WhatsApp message you received."}
          </p>
          {!hasFilters && (
            <Button asChild variant="outline" size="sm" className="mt-5 border-hairline">
              <Link href="/">Open Agent stage</Link>
            </Button>
          )}
        </div>
      ) : (
        <>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-8">
                <Checkbox
                  checked={allSelected}
                  onCheckedChange={toggleSelectAll}
                  aria-label="Select all leads on this page"
                />
              </TableHead>
              <TableHead>Lead</TableHead>
              <TableHead>Location</TableHead>
              <TableHead>Contacts</TableHead>
              <TableHead>Score</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Found</TableHead>
              <TableHead className="w-10 text-right">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {leads.map((lead) => (
              <TableRow
                key={lead.id}
                className="cursor-pointer hover:bg-wash/70"
                onClick={() => setSelectedLeadId(lead.id)}
              >
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <Checkbox
                    checked={selected.has(lead.id)}
                    onCheckedChange={() => toggleRow(lead.id)}
                    aria-label={`Select ${lead.name}`}
                  />
                </TableCell>
                <TableCell className="max-w-[280px]">
                  <div className="truncate font-normal text-ink">{lead.name}</div>
                  <div className="truncate text-xs text-ink-3">{lead.category || "—"}</div>
                </TableCell>
                <TableCell className="text-sm text-ink-2">{lead.locationText || "Kenya"}</TableCell>
                <TableCell>
                  <ContactIcons lead={lead} />
                </TableCell>
                <TableCell>
                  <span className="mono text-xs text-ink-2">
                    {lead.type === "INTENT" ? `intent ${lead.intentScore}` : `fit ${lead.fitScore}`}
                  </span>
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className={`text-[10px] uppercase tracking-wider ${STATUS_CLASS[lead.status] ?? ""}`}>
                    {lead.status.toLowerCase()}
                  </Badge>
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs text-ink-3">
                  {formatShortDate(lead.firstSeenAt)}
                </TableCell>
                <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${lead.name}`}>
                        <MoreHorizontalIcon strokeWidth={1.5} />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-44">
                      <DropdownMenuLabel className="font-normal text-ink-3">Lead actions</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onSelect={() => setSelectedLeadId(lead.id)}>
                        <EyeIcon strokeWidth={1.25} /> View lead
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => void copyLead(lead)}>
                        <CopyIcon strokeWidth={1.25} /> Copy details
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem asChild>
                        <a href={`/api/leads/${lead.id}/export?format=pdf`}>
                          <FileTextIcon strokeWidth={1.25} /> Download PDF
                        </a>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <a href={`/api/leads/${lead.id}/export?format=csv`}>
                          <DownloadIcon strokeWidth={1.25} /> Download CSV
                        </a>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        variant="destructive"
                        onSelect={() => setDeleteTarget(lead)}
                      >
                        <Trash2Icon strokeWidth={1.25} /> Delete lead
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <span className="mono text-[11px] text-ink-3">
            Showing {total === 0 ? 0 : (page - 1) * pageSize + 1}–{Math.min(total, page * pageSize)} of {total} leads
            {isFetching ? " · updating…" : ""}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="xs"
              className="border-hairline"
              disabled={page <= 1 || isFetching}
              onClick={() => {
                setPage((p) => Math.max(1, p - 1))
                setSelected(new Set())
              }}
            >
              <ChevronLeftIcon strokeWidth={1.25} /> Prev
            </Button>
            {pageWindow(page, totalPages).map((p, i, arr) => (
              <span key={p} className="flex items-center gap-1.5">
                {i > 0 && p - arr[i - 1] > 1 && <span className="px-0.5 text-ink-3">…</span>}
                <Button
                  size="xs"
                  variant={p === page ? "default" : "outline"}
                  className="min-w-7 border-hairline"
                  disabled={p === page}
                  onClick={() => {
                    setPage(p)
                    setSelected(new Set())
                  }}
                >
                  {p}
                </Button>
              </span>
            ))}
            <Button
              variant="outline"
              size="xs"
              className="border-hairline"
              disabled={page >= totalPages || isFetching}
              onClick={() => {
                setPage((p) => Math.min(totalPages, p + 1))
                setSelected(new Set())
              }}
            >
              Next <ChevronRightIcon strokeWidth={1.25} />
            </Button>
          </div>
          <label className="flex items-center gap-2 text-xs text-ink-2">
            Per page
            <Select
              value={String(pageSize)}
              onValueChange={(v) => {
                setPageSize(Number(v))
                setPage(1)
                setSelected(new Set())
              }}
            >
              <SelectTrigger className="w-[76px]" aria-label="Leads per page">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[25, 50, 100].map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        </div>
        </>
      )}

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-serif text-2xl font-normal">
              Delete {deleteTarget?.name}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the lead, its contacts, findings, drafts and status history. It cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault()
                if (deleteTarget) void deleteLead(deleteTarget)
              }}
            >
              {deleting ? <Loader2Icon className="size-3.5 animate-spin" /> : <Trash2Icon strokeWidth={1.25} className="size-3.5" />}
              Delete lead
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <LeadDrawer
        leadId={selectedLeadId}
        onClose={() => {
          setSelectedLeadId(null)
          if (searchParams.get("lead")) router.replace("/leads", { scroll: false })
          void queryClient.invalidateQueries({ queryKey: ["leads"] })
        }}
      />
    </PageContainer>
  )
}
