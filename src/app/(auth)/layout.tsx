import Link from "next/link"
import { BRAND } from "@/lib/brand"

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen bg-vellum lg:grid-cols-[1.05fr_0.95fr]">
      <aside className="relative hidden min-h-screen overflow-hidden bg-damson px-10 py-12 text-vellum lg:flex lg:flex-col lg:justify-between xl:px-16 xl:py-16">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -top-24 size-[420px] rounded-full border-[36px] border-chartreuse"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-36 -left-24 size-[380px] rounded-full bg-chartreuse/15"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute right-10 top-1/2 h-56 w-4 rotate-12 rounded-full bg-chartreuse"
        />

        <Link href="/" className="relative z-10 inline-flex w-fit items-center gap-2.5">
          <span className="font-serif text-4xl leading-none tracking-tight text-vellum">{BRAND.name}</span>
          <span className="mt-1 size-2.5 rounded-full bg-chartreuse" aria-hidden />
        </Link>

        <div className="relative z-10 max-w-xl space-y-7">
          <p className="font-label !text-chartreuse">Lead intelligence for Kenyan businesses</p>
          <h2 className="font-serif text-5xl font-normal leading-[1.05] tracking-tight text-vellum xl:text-6xl">
            {BRAND.tagline}
          </h2>
          <p className="max-w-md text-base leading-relaxed text-vellum/85">
            Tell {BRAND.name} what you sell. It finds real businesses and public requests, verifies
            contacts with sources, and drafts the email and WhatsApp message for you to send.
          </p>
          <ul className="space-y-3 text-sm text-vellum/90">
            {[
              "Businesses and buyers in one focused workspace",
              "Every contact comes with a public source link",
              "Email and WhatsApp drafts ready for your review",
            ].map((item) => (
              <li key={item} className="flex items-start gap-3">
                <span className="mt-1.5 size-2 shrink-0 rounded-full bg-chartreuse" aria-hidden />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-vellum/70">
          <span>{BRAND.botName} never sends outreach for you.</span>
          <Link href="/remove" className="text-chartreuse underline-offset-4 hover:underline">
            Request removal
          </Link>
        </div>
      </aside>

      <main className="flex min-h-screen min-w-0 flex-col bg-vellum">
        <div className="flex items-center justify-between px-6 pt-6 lg:hidden">
          <Link href="/" className="inline-flex items-center gap-2">
            <span className="font-serif text-2xl leading-none text-damson">{BRAND.name}</span>
            <span className="size-2 rounded-full bg-chartreuse ring-1 ring-damson" aria-hidden />
          </Link>
          <Link href="/remove" className="text-xs text-ink-3 underline-offset-4 hover:underline">
            Request removal
          </Link>
        </div>
        <div className="flex flex-1 items-center px-6 py-10 sm:px-10 lg:px-14 xl:px-20">{children}</div>
        <footer className="border-t border-hairline px-6 py-4 text-xs text-ink-3 sm:px-10 lg:px-14 xl:px-20">
          <span>{BRAND.botName} drafts outreach only. You stay in control of every send.</span>
        </footer>
      </main>
    </div>
  )
}
