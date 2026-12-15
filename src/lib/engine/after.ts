import { after } from "next/server"
import { env } from "@/lib/env"

export function scheduleAdvance(runId: string) {
  if (!env.CRON_SECRET) return
  try {
    after(async () => {
      const base = env.NEXT_PUBLIC_APP_URL.replace("//localhost", "//127.0.0.1")
      try {
        const res = await fetch(`${base}/api/runs/${runId}/advance`, {
          method: "POST",
          headers: { Authorization: `Bearer ${env.CRON_SECRET}` },
          cache: "no-store",
        })
        if (!res.ok) console.error("scheduleAdvance failed", res.status)
      } catch (err) {
        console.error("scheduleAdvance error", (err as Error).message)
      }
    })
  } catch {
    // after() is only available in a request scope.
  }
}
