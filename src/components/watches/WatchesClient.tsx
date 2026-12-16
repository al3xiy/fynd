"use client"

import { useEffect, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { BellPlusIcon, Loader2Icon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { PageContainer } from "@/components/shell/PageContainer"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { formatDateTime } from "@/lib/time"

const schema = z.object({
  name: z.string().min(1, "Give the watch a name"),
  mode: z.enum(["BUSINESSES", "BUYERS", "BOTH"]),
  frequency: z.enum(["DAILY", "TWICE_DAILY", "WEEKLY"]),
  locations: z.string(),
  categories: z.string(),
  focusText: z.string(),
  intentKeywords: z.string(),
  enabled: z.boolean(),
})
type FormValues = z.infer<typeof schema>

type WatchRow = {
  id: string
  name: string
  mode: "BUSINESSES" | "BUYERS" | "BOTH"
  locations: string[]
  categories: string[]
  focusText: string
  intentKeywords: string[]
  enabled: boolean
  frequency: "DAILY" | "TWICE_DAILY" | "WEEKLY"
  lastRunAt: string | null
  createdAt: string
}

function splitList(value: string) {
  return value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
}

export function WatchesClient() {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<WatchRow | null>(null)
  const [saving, setSaving] = useState(false)
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: "",
      mode: "BOTH",
      frequency: "DAILY",
      locations: "",
      categories: "",
      focusText: "",
      intentKeywords: "",
      enabled: true,
    },
  })

  const { data, isLoading, isError, refetch } = useQuery<{ watches: WatchRow[] }>({
    queryKey: ["watches"],
    queryFn: async () => {
      const res = await fetch("/api/watches")
      if (!res.ok) throw new Error("Could not load watches")
      return res.json()
    },
  })

  useEffect(() => {
    if (!open) return
    if (editing) {
      form.reset({
        name: editing.name,
        mode: editing.mode,
        frequency: editing.frequency,
        locations: editing.locations.join(", "),
        categories: editing.categories.join(", "),
        focusText: editing.focusText,
        intentKeywords: editing.intentKeywords.join(", "),
        enabled: editing.enabled,
      })
    } else {
      form.reset({
        name: "",
        mode: "BOTH",
        frequency: "DAILY",
        locations: "",
        categories: "",
        focusText: "",
        intentKeywords: "",
        enabled: true,
      })
    }
  }, [open, editing, form])

  async function onSubmit(values: FormValues) {
    setSaving(true)
    const payload = {
      name: values.name.trim(),
      mode: values.mode,
      frequency: values.frequency,
      locations: splitList(values.locations),
      categories: splitList(values.categories),
      focusText: values.focusText.trim(),
      intentKeywords: splitList(values.intentKeywords),
      enabled: values.enabled,
    }
    try {
      const res = await fetch(editing ? `/api/watches/${editing.id}` : "/api/watches", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error ?? "Could not save the watch.")
        return
      }
      toast.success(editing ? "Watch updated." : "Watch created.")
      setOpen(false)
      setEditing(null)
      await queryClient.invalidateQueries({ queryKey: ["watches"] })
    } catch {
      toast.error("Network error while saving the watch.")
    } finally {
      setSaving(false)
    }
  }

  async function toggle(watch: WatchRow, enabled: boolean) {
    const res = await fetch(`/api/watches/${watch.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled }),
    })
    if (res.ok) {
      toast.success(enabled ? "Watch enabled." : "Watch paused.")
      await queryClient.invalidateQueries({ queryKey: ["watches"] })
    } else {
      toast.error("Could not update the watch.")
    }
  }

  async function remove(watch: WatchRow) {
    const res = await fetch(`/api/watches/${watch.id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("Watch deleted.")
      await queryClient.invalidateQueries({ queryKey: ["watches"] })
    } else {
      toast.error("Could not delete the watch.")
    }
  }

  const watches = data?.watches ?? []
  return (
    <PageContainer
      title="Watches"
      description="Saved recurring hunts. A global Kenya hunt is created automatically; the cron tick starts due watches when you have no active run and sends the 07:00 digest."
      actions={
        <Button
          size="sm"
          onClick={() => {
            setEditing(null)
            setOpen(true)
          }}
        >
          <PlusIcon strokeWidth={1.25} className="size-3.5" /> New watch
        </Button>
      }
    >
      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : isError ? (
        <div className="rounded-xl border border-hairline px-6 py-12 text-center">
          <p className="text-sm text-ink-2">Could not load watches.</p>
          <Button variant="outline" size="sm" className="mt-3 border-hairline" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : watches.length === 0 ? (
        <div className="rounded-xl border border-dashed border-hairline px-6 py-16 text-center">
          <BellPlusIcon strokeWidth={1.25} className="mx-auto mb-3 size-6 text-ink-3" />
          <p className="font-serif text-2xl font-light text-ink-2">No watches yet.</p>
          <p className="mt-2 text-sm text-ink-3">
            A global Kenya hunt (all business types, businesses and buyers, no town filter) is created automatically.
            Add a town watch only if you also want that specific recurring hunt.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-5 border-hairline"
            onClick={() => {
              setEditing(null)
              setOpen(true)
            }}
          >
            Create your first watch
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {watches.map((w) => (
            <Card key={w.id}>
              <CardContent className="flex flex-wrap items-start justify-between gap-4 px-4 py-4 sm:px-5">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-ink">{w.name}</span>
                    <Badge variant="outline" className="border-hairline text-[10px] uppercase tracking-wider">
                      {w.frequency.replace("_", " ").toLowerCase()}
                    </Badge>
                    <Badge variant="outline" className="border-hairline text-[10px] uppercase tracking-wider">
                      {w.mode === "BOTH" ? "businesses + buyers" : w.mode.toLowerCase()}
                    </Badge>
                    {w.locations.length === 0 && (
                      <Badge variant="outline" className="border-hairline text-[10px] uppercase tracking-wider">
                        All Kenya
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-ink-3">
                    {w.locations.length ? w.locations.join(", ") : "Kenya"}
                    {w.categories.length ? ` · ${w.categories.join(", ")}` : " · any business"}
                    {w.focusText ? ` · focus: ${w.focusText}` : ""}
                  </p>
                  {w.intentKeywords.length > 0 && (
                    <p className="text-xs text-ink-3">Buyer keywords: {w.intentKeywords.join(", ")}</p>
                  )}
                  <p className="mono text-[11px] text-ink-3">
                    {w.lastRunAt ? `Last run ${formatDateTime(w.lastRunAt)}` : "Never run yet"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Switch checked={w.enabled} onCheckedChange={(v) => toggle(w, v)} aria-label={`Enable ${w.name}`} />
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Edit watch"
                    onClick={() => {
                      setEditing(w)
                      setOpen(true)
                    }}
                  >
                    <PencilIcon strokeWidth={1.25} />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label="Delete watch" onClick={() => remove(w)}>
                    <Trash2Icon strokeWidth={1.25} />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={open}
        onOpenChange={(v) => {
          setOpen(v)
          if (!v) setEditing(null)
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl font-light">
              {editing ? "Edit watch" : "New watch"}
            </DialogTitle>
            <DialogDescription>
              A watch becomes a queued run when the cron tick sees it is due and you have no active run.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="watch-name" className="font-label">Name</Label>
              <Input id="watch-name" {...form.register("name")} placeholder="Kenya daily hunt — businesses and buyers" />
              {form.formState.errors.name && <p className="text-xs text-error">{form.formState.errors.name.message}</p>}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="font-label">Mode</Label>
                <Select value={form.watch("mode")} onValueChange={(v) => form.setValue("mode", v as FormValues["mode"])}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="BUSINESSES">Find businesses</SelectItem>
                    <SelectItem value="BUYERS">Find buyers</SelectItem>
                    <SelectItem value="BOTH">Both</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="font-label">Frequency</Label>
                <Select value={form.watch("frequency")} onValueChange={(v) => form.setValue("frequency", v as FormValues["frequency"])}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DAILY">Daily</SelectItem>
                    <SelectItem value="TWICE_DAILY">Twice daily</SelectItem>
                    <SelectItem value="WEEKLY">Weekly</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="watch-locations" className="font-label">Locations (optional — leave empty for all Kenya)</Label>
              <Input id="watch-locations" {...form.register("locations")} placeholder="Leave empty = all Kenya" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="watch-categories" className="font-label">Categories (optional, comma separated)</Label>
              <Input id="watch-categories" {...form.register("categories")} placeholder="restaurant, cafe, bakery" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="watch-focus" className="font-label">Focus text (optional)</Label>
              <Textarea id="watch-focus" rows={2} {...form.register("focusText")} placeholder="Businesses without a website" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="watch-keywords" className="font-label">Buyer keywords (optional)</Label>
              <Input id="watch-keywords" {...form.register("intentKeywords")} placeholder="website, chatbot, automation" />
            </div>
            <div className="flex items-center gap-2">
              <Switch checked={form.watch("enabled")} onCheckedChange={(v) => form.setValue("enabled", v)} id="watch-enabled" />
              <Label htmlFor="watch-enabled" className="font-normal text-ink-2">Enabled</Label>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" className="border-hairline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2Icon className="size-4 animate-spin" />}
                {editing ? "Save watch" : "Create watch"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContainer>
  )
}
