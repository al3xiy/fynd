"use client"

import { useEffect } from "react"
import { RotateCwIcon } from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 py-16 text-center">
      <p className="font-label mb-3">Something went wrong</p>
      <h1 className="max-w-lg font-serif text-3xl font-light tracking-tight text-ink">
        This page could not load.
      </h1>
      <p className="mt-3 max-w-md text-sm text-ink-3">
        The error was logged. Your leads and drafts are safe — try again, or return to the Agent stage.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button onClick={() => reset()} size="sm">
          <RotateCwIcon strokeWidth={1.25} className="size-3.5" /> Retry
        </Button>
        <Button variant="outline" size="sm" className="border-hairline" asChild>
          <Link href="/">Go to Agent</Link>
        </Button>
      </div>
    </div>
  )
}
