/* eslint-disable react-hooks/set-state-in-effect */
"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import {
  ArrowRightIcon,
  BanIcon,
  DownloadIcon,
  Loader2Icon,
  MailIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react"
import { PageContainer } from "@/components/shell/PageContainer"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { signOut } from "@/lib/auth-client"
import { formatDateTime } from "@/lib/time"

type SettingsResponse = {
  user: { id: string; name: string; email: string }
  settings: {
    digestEnabled: boolean
    digestLocalTime: string
    digestSkipIfEmpty: boolean
    timezone: string
    animationSpeed: "1x" | "2x" | "off"
  }
  suppressions: Array<{
    id: string
    userId: string | null
    kind: "DOMAIN" | "EMAIL" | "PHONE" | "HANDLE"
    value: string
    reason: string
    createdAt: string
  }>
  killSwitch: boolean
}

export function SettingsClient() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { data, isLoading, isError, refetch } = useQuery<SettingsResponse>({
    queryKey: ["settings"],
    queryFn: async () => {
      const res = await fetch("/api/settings")
      if (!res.ok) throw new Error("Could not load settings")
      return res.json()
    },
  })
  const [digest, setDigest] = useState({
    digestEnabled: true,
    digestLocalTime: "07:00",
    digestSkipIfEmpty: true,
    timezone: "Africa/Nairobi",
  })
  const [supKind, setSupKind] = useState<"DOMAIN" | "EMAIL" | "PHONE" | "HANDLE">("EMAIL")
  const [supValue, setSupValue] = useState("")
  const [supReason, setSupReason] = useState("")
  const [addingSup, setAddingSup] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (data?.settings) {
      setDigest({
        digestEnabled: data.settings.digestEnabled,
        digestLocalTime: data.settings.digestLocalTime,
        digestSkipIfEmpty: data.settings.digestSkipIfEmpty,
        timezone: data.settings.timezone,
      })
    }
  }, [data?.settings])

  async function patchSettings(patch: Record<string, unknown>, successMsg?: string) {
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    })
    const json = await res.json()
    if (!res.ok) {
      toast.error(json.error ?? "Could not save settings.")
      return false
    }
    if (successMsg) toast.success(successMsg)
    await queryClient.invalidateQueries({ queryKey: ["settings"] })
    return true
  }

  async function addSuppression() {
    if (!supValue.trim()) {
      toast.error("Enter a value to suppress.")
      return
    }
    setAddingSup(true)
    try {
      const res = await fetch("/api/settings/suppressions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: supKind, value: supValue, reason: supReason }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error ?? "Could not add suppression.")
        return
      }
      toast.success("Added to do-not-contact list.")
      setSupValue("")
      setSupReason("")
      await queryClient.invalidateQueries({ queryKey: ["settings"] })
    } finally {
      setAddingSup(false)
    }
  }

  async function removeSuppression(id: string) {
    const res = await fetch(`/api/settings/suppressions?id=${encodeURIComponent(id)}`, { method: "DELETE" })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      toast.error(json.error ?? "Could not remove suppression.")
      return
    }
    toast.success("Suppression removed.")
    await queryClient.invalidateQueries({ queryKey: ["settings"] })
  }

  async function exportData() {
    try {
      const res = await fetch("/api/settings/data")
      if (!res.ok) throw new Error()
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = "fynd-data-export.json"
      a.click()
      URL.revokeObjectURL(url)
      toast.success("Data export downloaded.")
    } catch {
      toast.error("Could not export your data.")
    }
  }

  async function deleteMyData() {
    setDeleting(true)
    try {
      const res = await fetch("/api/settings/data", { method: "DELETE" })
      if (!res.ok) {
        toast.error("Could not delete your data.")
        return
      }
      toast.success("Account and data deleted.")
      try {
        await signOut()
      } catch {
        // session already invalid
      }
      router.push("/sign-in")
      router.refresh()
    } finally {
      setDeleting(false)
      setDeleteOpen(false)
    }
  }

  return (
    <PageContainer
      title="Settings"
      description="Account, daily digest, animation speed, suppression list and your data. Secrets stay server-side."
    >
      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : isError || !data ? (
        <div className="rounded-xl border border-hairline px-6 py-12 text-center">
          <p className="text-sm text-ink-2">Could not load settings.</p>
          <Button variant="outline" size="sm" className="mt-3 border-hairline" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="font-serif text-xl font-light">Account</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-ink">{data.user.name}</div>
                <div className="text-sm text-ink-3">{data.user.email}</div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" className="border-hairline" asChild>
                  <Link href="/settings/models">
                    Models <ArrowRightIcon strokeWidth={1.25} className="size-3.5" />
                  </Link>
                </Button>
                <Button variant="outline" size="sm" className="border-hairline" asChild>
                  <Link href="/settings/limits">
                    Metrics <ArrowRightIcon strokeWidth={1.25} className="size-3.5" />
                  </Link>
                </Button>
                <Button variant="outline" size="sm" className="border-hairline" asChild>
                  <Link href="/digest/preview">
                    <MailIcon strokeWidth={1.25} className="size-3.5" /> Digest preview
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="font-serif text-xl font-light">Daily digest</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm text-ink">Email me the 24-hour digest</div>
                  <div className="text-xs text-ink-3">Sent through Resend at your local time. Sandbox mode only delivers to the owner email.</div>
                </div>
                <Switch
                  checked={digest.digestEnabled}
                  onCheckedChange={(v) => {
                    setDigest((d) => ({ ...d, digestEnabled: v }))
                    void patchSettings({ digestEnabled: v })
                  }}
                  aria-label="Enable digest"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="digest-time" className="font-label">Digest local time</Label>
                  <Input
                    id="digest-time"
                    type="time"
                    value={digest.digestLocalTime}
                    onChange={(e) => setDigest((d) => ({ ...d, digestLocalTime: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="digest-tz" className="font-label">Timezone</Label>
                  <Input
                    id="digest-tz"
                    value={digest.timezone}
                    onChange={(e) => setDigest((d) => ({ ...d, timezone: e.target.value }))}
                  />
                </div>
                <div className="flex items-end pb-1">
                  <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-2">
                    <Switch
                      checked={digest.digestSkipIfEmpty}
                      onCheckedChange={(v) => {
                        setDigest((d) => ({ ...d, digestSkipIfEmpty: v }))
                        void patchSettings({ digestSkipIfEmpty: v })
                      }}
                    />
                    Skip when zero leads
                  </label>
                </div>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="border-hairline"
                onClick={() => patchSettings(digest, "Digest settings saved.")}
              >
                Save digest settings
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="font-serif text-xl font-light">Stage & safety</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm text-ink">Animation speed</div>
                  <div className="text-xs text-ink-3">Controls how quickly the active step highlight updates on the Agent stage and replay. Off = immediate highlight.</div>
                </div>
                <Select
                  value={data.settings.animationSpeed}
                  onValueChange={(v) => patchSettings({ animationSpeed: v }, "Animation speed saved.")}
                >
                  <SelectTrigger className="w-28">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1x">1×</SelectItem>
                    <SelectItem value="2x">2×</SelectItem>
                    <SelectItem value="off">Off</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
                <div>
                  <div className="text-sm text-ink">Pause all agents (kill switch)</div>
                  <div className="text-xs text-ink-3">Stops the tick and advance calls from processing any run until resumed.</div>
                </div>
                <Switch
                  checked={data.killSwitch}
                  onCheckedChange={(v) => patchSettings({ killSwitch: v }, v ? "All agents paused." : "Agents resumed.")}
                  aria-label="Pause all agents"
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 font-serif text-xl font-light">
                <BanIcon strokeWidth={1.25} className="size-4" /> Suppression list
              </CardTitle>
              <p className="text-xs text-ink-3">
                Domains, emails, phones and handles here are checked before any lead is saved or shown.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-2 sm:grid-cols-[110px_1fr_1fr_auto]">
                <Select value={supKind} onValueChange={(v) => setSupKind(v as typeof supKind)}>
                  <SelectTrigger aria-label="Suppression kind">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="EMAIL">Email</SelectItem>
                    <SelectItem value="PHONE">Phone</SelectItem>
                    <SelectItem value="DOMAIN">Domain</SelectItem>
                    <SelectItem value="HANDLE">Handle</SelectItem>
                  </SelectContent>
                </Select>
                <Input
                  value={supValue}
                  onChange={(e) => setSupValue(e.target.value)}
                  placeholder="e.g. info@example.co.ke or example.co.ke"
                  aria-label="Suppression value"
                />
                <Input
                  value={supReason}
                  onChange={(e) => setSupReason(e.target.value)}
                  placeholder="Reason (optional)"
                  aria-label="Suppression reason"
                />
                <Button onClick={addSuppression} disabled={addingSup} size="sm">
                  {addingSup ? <Loader2Icon className="size-3.5 animate-spin" /> : <PlusIcon strokeWidth={1.25} className="size-3.5" />}
                  Add
                </Button>
              </div>
              {data.suppressions.length === 0 ? (
                <p className="rounded-xl border border-dashed border-hairline px-4 py-5 text-sm text-ink-3">
                  No suppressed contacts yet.
                </p>
              ) : (
                <ul className="divide-y divide-hairline overflow-hidden rounded-xl border border-hairline bg-vellum">
                  {data.suppressions.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline" className="border-hairline text-[10px]">{s.kind.toLowerCase()}</Badge>
                          <span className="mono truncate text-xs text-ink">{s.value}</span>
                          {s.userId === null && (
                            <Badge variant="outline" className="border-hairline text-[10px] text-ink-3">global</Badge>
                          )}
                        </div>
                        <div className="mt-0.5 text-[11px] text-ink-3">
                          {s.reason || "No reason"} · {formatDateTime(s.createdAt)}
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove suppression ${s.value}`}
                        onClick={() => removeSuppression(s.id)}
                      >
                        <Trash2Icon strokeWidth={1.25} />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-ink-3">
                Businesses can also request removal on the public{" "}
                <Link href="/remove" target="_blank" className="text-damson hover:underline">
                  /remove page
                </Link>
                .
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="font-serif text-xl font-light">Your data</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-3">
              <Button variant="outline" size="sm" className="border-hairline" onClick={exportData}>
                <DownloadIcon strokeWidth={1.25} className="size-3.5" /> Export my data (JSON)
              </Button>
              <Button variant="outline" size="sm" className="border-error/30 text-error" onClick={() => setDeleteOpen(true)}>
                <Trash2Icon strokeWidth={1.25} className="size-3.5" /> Delete my data
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl font-light">Delete your account and data?</DialogTitle>
            <DialogDescription>
              This permanently removes your leads, contacts, drafts, runs, watches, offer profile and
              settings. It cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" className="border-hairline" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={deleteMyData} disabled={deleting}>
              {deleting && <Loader2Icon className="size-4 animate-spin" />}
              Delete everything
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  )
}
