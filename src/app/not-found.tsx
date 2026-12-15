import Link from "next/link"
import { BRAND } from "@/lib/brand"

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-paper px-6 text-center">
      <span className="font-serif text-2xl text-ink">{BRAND.name}</span>
      <h1 className="mt-8 font-serif text-4xl font-light tracking-tight text-ink">Nothing here.</h1>
      <p className="mt-3 max-w-sm text-sm text-ink-3">
        The page or lead you were looking for does not exist, or it was suppressed.
      </p>
      <Link href="/" className="mt-6 text-sm text-damson underline-offset-4 hover:underline">
        Back to the Agent stage
      </Link>
    </div>
  )
}
