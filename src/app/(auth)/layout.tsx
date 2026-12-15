import Link from "next/link"
import { BRAND } from "@/lib/brand"

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <div className="flex flex-1 items-center justify-center px-4 py-12">
        {children}
      </div>
      <footer className="border-t border-hairline px-6 py-4 text-center text-xs text-ink-3">
        <Link href="/remove" className="hover:text-ink">
          Request removal from {BRAND.name}
        </Link>
        <span className="mx-2">·</span>
        {BRAND.botName} drafts outreach only. You send.
      </footer>
    </div>
  )
}
