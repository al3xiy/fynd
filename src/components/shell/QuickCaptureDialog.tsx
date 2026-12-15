"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Loader2Icon, MessageSquarePlusIcon } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useUIStore } from "@/lib/store/ui"

export function QuickCaptureDialog() {
  const open = useUIStore((s) => s.quickCaptureOpen)
  const setOpen = useUIStore((s) => s.setQuickCaptureOpen)
  const [text, setText] = useState("")
  const [location, setLocation] = useState("")
  const [loading, setLoading] = useState(false)
  const router = useRouter()
  const queryClient = useQueryClient()

  async function submit() {
    if (text.trim().length < 8) {
      toast.error("Paste a longer message to capture.")
      return
    }
    setLoading(true)
    try {
      const res = await fetch("/api/quick-capture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, location: location || undefined }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error ?? "Could not capture that message.")
        return
      }
      await queryClient.invalidateQueries({ queryKey: ["leads"] })
      toast.success(json.duplicate ? "Already captured — opening the existing lead." : "Lead captured from your paste.")
      setText("")
      setLocation("")
      setOpen(false)
      router.push(`/leads?lead=${json.leadId}`)
    } catch {
      toast.error("Network error while capturing the message.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-serif text-2xl font-light">
            <MessageSquarePlusIcon strokeWidth={1.25} className="size-5 text-damson" />
            Quick capture
          </DialogTitle>
          <DialogDescription>
            Paste a forwarded WhatsApp message or any public request. Fynd extracts the request,
            location and any contact written in the text. It never accesses WhatsApp chats.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="capture-text" className="font-label">
              Pasted message
            </Label>
            <Textarea
              id="capture-text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={7}
              placeholder="e.g. Hi, I need a website for my bakery in Nakuru. Call 0712 345 678 or email info@example.co.ke"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="capture-location" className="font-label">
              Location (optional)
            </Label>
            <Input
              id="capture-location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Nakuru"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={loading}>
            {loading ? <Loader2Icon className="size-4 animate-spin" /> : <MessageSquarePlusIcon strokeWidth={1.25} />}
            Capture lead
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
