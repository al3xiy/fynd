"use client"

import { useState } from "react"
import Link from "next/link"
import { CheckCircle2Icon, Loader2Icon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { BRAND } from "@/lib/brand"

export function RemoveForm() {
  const [kind, setKind] = useState<"DOMAIN" | "EMAIL" | "PHONE" | "HANDLE">("DOMAIN")
  const [value, setValue] = useState("")
  const [reason, setReason] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (value.trim().length < 2) {
      setError("Enter the domain, email, phone or handle you want removed.")
      return
    }
    setLoading(true)
    try {
      const res = await fetch("/api/remove", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, value, reason }),
      })
      const json = await res.json()
      if (!res.ok) {
        setError(json.error ?? "Could not submit the request.")
        return
      }
      setDone(true)
    } catch {
      setError("Network error. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <header className="flex h-14 items-center justify-between border-b border-hairline px-5 sm:px-8">
        <Link href="/" className="flex items-center gap-2">
          <span className="font-serif text-[22px] leading-none text-ink">{BRAND.name}</span>
          <span className="size-1.5 rounded-full bg-brand" aria-hidden />
        </Link>
        <Button variant="ghost" size="sm" asChild>
          <Link href="/sign-in">Sign in</Link>
        </Button>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 py-12 sm:py-20">
        <div className="w-full max-w-lg space-y-6">
          <div>
            <p className="font-label mb-2">Removal request</p>
            <h1 className="font-serif text-3xl font-light tracking-tight sm:text-4xl">
              Ask {BRAND.name} not to list you
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-ink-2">
              {BRAND.name} only reads public pages and drafts outreach that a human sends. If you do not
              want your business or contact details to appear, add them below and they will be suppressed
              globally before any lead is saved or shown.
            </p>
          </div>
          {done ? (
            <Card className="border-ok/30 bg-ok/5">
              <CardContent className="flex items-start gap-3 px-5 py-5">
                <CheckCircle2Icon strokeWidth={1.25} className="mt-0.5 size-5 text-ok" />
                <div>
                  <p className="text-sm text-ink">Request received.</p>
                  <p className="mt-1 text-xs text-ink-3">
                    That {kind.toLowerCase()} has been added to the global suppression list. Existing leads
                    matching it are hidden immediately.
                  </p>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="font-serif text-xl font-light">Add to the do-not-contact list</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={submit} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-[140px_1fr]">
                    <div className="space-y-1.5">
                      <Label className="font-label">Type</Label>
                      <Select value={kind} onValueChange={(v) => setKind(v as typeof kind)}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="DOMAIN">Domain</SelectItem>
                          <SelectItem value="EMAIL">Email</SelectItem>
                          <SelectItem value="PHONE">Phone</SelectItem>
                          <SelectItem value="HANDLE">Handle</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="remove-value" className="font-label">Value</Label>
                      <Input
                        id="remove-value"
                        value={value}
                        onChange={(e) => setValue(e.target.value)}
                        placeholder={kind === "EMAIL" ? "info@example.co.ke" : kind === "PHONE" ? "+254 7xx xxx xxx" : kind === "DOMAIN" ? "example.co.ke" : "@handle"}
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="remove-reason" className="font-label">Reason (optional)</Label>
                    <Textarea
                      id="remove-reason"
                      rows={3}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Owner request, wrong contact, etc."
                    />
                  </div>
                  {error && <p className="text-xs text-error">{error}</p>}
                  <Button type="submit" disabled={loading} className="w-full sm:w-auto">
                    {loading && <Loader2Icon className="size-4 animate-spin" />}
                    Submit removal request
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}
          <p className="text-xs leading-relaxed text-ink-3">
            {BRAND.name} never sends messages itself and never scrapes logged-in platforms. For questions,
            contact the operator of this workspace.
          </p>
        </div>
      </main>
    </div>
  )
}
