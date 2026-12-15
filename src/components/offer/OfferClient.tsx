"use client"

import { useState } from "react"
import { useFieldArray, useForm } from "react-hook-form"
import { toast } from "sonner"
import { Loader2Icon, PlusIcon, SaveIcon, Trash2Icon } from "lucide-react"
import { PageContainer } from "@/components/shell/PageContainer"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export type OfferFormValues = {
  displayName: string
  businessName: string
  offers: Array<{ name: string; valueProp: string; typicalCustomer: string; priceHint?: string }>
  targetNotes: string
  tone: "warm" | "direct" | "formal"
  languages: string[]
  signature: string
  defaultLocation: string
}

function sampleDraft(values: OfferFormValues) {
  const first = values.offers[0] ?? {
    name: "business websites",
    valueProp: "simple websites that bring enquiries",
    typicalCustomer: "",
  }
  const sender = values.displayName || values.businessName || "Your name"
  const signature = values.signature || sender
  const sw = values.languages[0] === "sw"
  const subject = `${first.name.split(" ").slice(0, 3).join(" ")} for Mama Pima Bakery`.split(" ").slice(0, 8).join(" ")
  const body = sw
    ? `Habari Mama Pima Bakery,\n\nNiliona hakuna tovuti kwenye wasifu wenu wa umma (Nakuru). ${first.valueProp}\n\nJe, inaweza kuwa na manufaa kama nitakutumia wazo moja fupi linalohusiana na biashara yako? Sikuweka presha.\n\nKama hili haliendani na mahitaji yako, niambie na sitakuandikia tena.\n\nAsante,\n${signature}`
    : `Hello Mama Pima Bakery,\n\nI noticed there is no website on your public listing in Nakuru. I help Kenyan businesses with ${first.name.toLowerCase()}: ${first.valueProp}\n\nWould it be useful if I sent over one short idea tailored to your business? No pressure at all — if you would rather not receive anything further, just reply and let me know.\n\nIf this isn't relevant, tell me and I won't write again.\n\nBest regards,\n${signature}`
  return { subject, body }
}

export function OfferClient({ initial }: { initial: OfferFormValues }) {
  const [saving, setSaving] = useState(false)
  const form = useForm<OfferFormValues>({ defaultValues: initial })
  const offers = useFieldArray({ control: form.control, name: "offers" })
  const values = form.watch()
  const preview = sampleDraft(values)
  const selectedLanguages = values.languages ?? []

  function toggleLanguage(lang: string) {
    const next = selectedLanguages.includes(lang)
      ? selectedLanguages.filter((l) => l !== lang)
      : [...selectedLanguages, lang]
    form.setValue("languages", next.length ? next : ["en"], { shouldDirty: true })
  }

  async function onSubmit(data: OfferFormValues) {
    setSaving(true)
    try {
      const res = await fetch("/api/offer", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error ?? "Could not save your offer profile.")
        return
      }
      toast.success("Offer profile saved.")
      form.reset(data)
    } catch {
      toast.error("Network error while saving.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <PageContainer
      title="Offer profile"
      description="Tell Fynd what you sell, who you help and how you sound. This shapes what it searches for and how it writes drafts."
    >
      <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.9fr)]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="font-serif text-xl font-light">Who you are</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="displayName" className="font-label">Your name</Label>
                <Input id="displayName" {...form.register("displayName")} placeholder="Alex Njoroge" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="businessName" className="font-label">Business name</Label>
                <Input id="businessName" {...form.register("businessName")} placeholder="Alex Digital Works" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="defaultLocation" className="font-label">Default location</Label>
                <Input id="defaultLocation" {...form.register("defaultLocation")} placeholder="Nairobi" />
              </div>
              <div className="space-y-1.5">
                <Label className="font-label">Tone</Label>
                <Select value={values.tone} onValueChange={(v) => form.setValue("tone", v as OfferFormValues["tone"], { shouldDirty: true })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="warm">Warm</SelectItem>
                    <SelectItem value="direct">Direct</SelectItem>
                    <SelectItem value="formal">Formal</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label className="font-label">Languages</Label>
                <div className="flex flex-wrap gap-4">
                  {[
                    { key: "en", label: "English" },
                    { key: "sw", label: "Kiswahili" },
                    { key: "sheng", label: "Sheng" },
                  ].map((l) => (
                    <label key={l.key} className="flex cursor-pointer items-center gap-2 text-sm text-ink-2">
                      <Checkbox checked={selectedLanguages.includes(l.key)} onCheckedChange={() => toggleLanguage(l.key)} />
                      {l.label}
                    </label>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="signature" className="font-label">Signature</Label>
                <Textarea id="signature" rows={3} {...form.register("signature")} placeholder="Name, business, phone or website (optional)" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="font-serif text-xl font-light">What you sell</CardTitle>
              <Button
                type="button"
                variant="outline"
                size="xs"
                className="border-hairline"
                onClick={() => offers.append({ name: "", valueProp: "", typicalCustomer: "", priceHint: "" })}
              >
                <PlusIcon strokeWidth={1.25} className="size-3" /> Add offer
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {offers.fields.length === 0 && (
                <p className="rounded-xl border border-dashed border-hairline px-4 py-6 text-sm text-ink-3">
                  Add at least one service so drafts have something concrete to offer.
                </p>
              )}
              {offers.fields.map((field, index) => (
                <div key={field.id} className="space-y-3 rounded-xl border border-hairline p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-label">Offer {index + 1}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => offers.remove(index)}
                      aria-label="Remove offer"
                    >
                      <Trash2Icon strokeWidth={1.25} className="size-3.5" />
                    </Button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label className="font-label">Service name</Label>
                      <Input {...form.register(`offers.${index}.name`)} placeholder="Business websites" />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="font-label">Typical customer</Label>
                      <Input {...form.register(`offers.${index}.typicalCustomer`)} placeholder="Small shops and clinics" />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="font-label">One-line value proposition</Label>
                    <Textarea rows={2} {...form.register(`offers.${index}.valueProp`)} placeholder="Fast, mobile-friendly sites that turn visitors into enquiries." />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="font-label">Price hint (optional)</Label>
                    <Input {...form.register(`offers.${index}.priceHint`)} placeholder="From KES 25,000" />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="font-serif text-xl font-light">Who to look for</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-1.5">
                <Label htmlFor="targetNotes" className="font-label">Target notes</Label>
                <Textarea
                  id="targetNotes"
                  rows={4}
                  {...form.register("targetNotes")}
                  placeholder="Describe the kinds of Kenyan businesses or organisations that fit best."
                />
              </div>
            </CardContent>
          </Card>

          <div className="flex items-center gap-3">
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2Icon className="size-4 animate-spin" /> : <SaveIcon strokeWidth={1.25} className="size-4" />}
              Save offer profile
            </Button>
            <span className="text-xs text-ink-3">Drafts only use facts from your offer and the lead record.</span>
          </div>
        </div>

        <div className="lg:sticky lg:top-20 lg:self-start">
          <Card>
            <CardHeader>
              <CardTitle className="font-serif text-xl font-light">Live draft preview</CardTitle>
              <p className="text-xs text-ink-3">
                A sample for a fictional bakery in Nakuru. Updates as you edit your profile.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-xl border border-hairline bg-vellum p-4">
                <span className="font-label !text-[10px]">Subject</span>
                <p className="mt-1 font-serif text-lg font-light text-ink">{preview.subject}</p>
                <p className="mt-3 whitespace-pre-wrap text-[13px] leading-relaxed text-ink-2">{preview.body}</p>
              </div>
              <div className="rounded-xl border border-hairline bg-wash/50 p-4">
                <span className="font-label !text-[10px]">WhatsApp preview</span>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-2">
                  Hi, {(values.displayName || "there").split(" ")[0]} here. I noticed no website listed for Mama Pima Bakery
                  in Nakuru. We help Kenyan businesses with {(values.offers?.[0]?.name || "business websites").toLowerCase()} —{" "}
                  {(values.offers?.[0]?.valueProp || "simple digital tools that win customers").toLowerCase()} Would it be
                  useful if I shared one quick idea?
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </form>
    </PageContainer>
  )
}
