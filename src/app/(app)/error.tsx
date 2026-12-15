"use client"

import { RotateCwIcon } from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center justify-center px-6 py-24 text-center">
      <p className="font-label mb-3">Something went wrong</p>
      <h1 className="font-serif text-3xl font-light tracking-tight text-ink">
        We could not load this view.
      </h1>
      <p className="mt-3 text-sm text-ink-3">
        The error is logged for debugging. Your data is untouched.
      </p>
      <div className="mt-6 flex gap-2">
        <Button size="sm" onClick={() => reset()}>
          <RotateCwIcon strokeWidth={1.25} className="size-3.5" /> Retry
        </Button>
        <Button variant="outline" size="sm" className="border-hairline" asChild>
          <Link href="/">Agent stage</Link>
        </Button>
      </div>
    </div>
  )
}
