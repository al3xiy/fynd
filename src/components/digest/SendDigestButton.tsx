"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2Icon, SendIcon } from "lucide-react"
import { Button } from "@/components/ui/button"

export function SendDigestButton() {
  const [sending, setSending] = useState(false)
  const router = useRouter()

  async function send() {
    setSending(true)
    try {
      const res = await fetch("/api/cron/digest", { method: "POST" })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error ?? "Could not send the digest.")
        return
      }
      const result = json.result
      if (result?.status === "SENT") {
        toast.success(`Digest sent to the owner email (${result.leadCount} leads).`)
      } else if (result?.status === "SKIPPED") {
        toast.info(
          result.error
            ? `Digest skipped: ${result.error}`
            : "Digest skipped because there are zero leads and skip-if-empty is on."
        )
      } else if (result?.status === "EXISTS") {
        toast.info("Today's digest already exists. It is idempotent per day.")
      } else {
        toast.error(result?.error ?? "Digest could not be sent. Check RESEND_API_KEY and EMAIL_FROM.")
      }
      router.refresh()
    } catch {
      toast.error("Network error while sending the digest.")
    } finally {
      setSending(false)
    }
  }

  return (
    <Button variant="outline" size="sm" className="border-hairline" onClick={send} disabled={sending}>
      {sending ? <Loader2Icon className="size-3.5 animate-spin" /> : <SendIcon strokeWidth={1.25} className="size-3.5" />}
      Send digest now
    </Button>
  )
}
