import { requireUser } from "@/lib/auth"
import { env } from "@/lib/env"
import { buildDigestPreview } from "@/lib/digest/build"
import { listDigestsForUser } from "@/lib/digest/send"
import { PageContainer } from "@/components/shell/PageContainer"
import { SendDigestButton } from "@/components/digest/SendDigestButton"
import { Badge } from "@/components/ui/badge"
import { formatDateTime } from "@/lib/time"

export const metadata = { title: "Digest preview" }

export default async function DigestPreviewPage() {
  const user = await requireUser()
  const preview = await buildDigestPreview(user.id)
  const recent = await listDigestsForUser(user.id, 7)
  const isSandbox = /onboarding@resend\.dev/i.test(env.EMAIL_FROM)
  return (
    <PageContainer
      title="Digest preview"
      description="The 07:00 EAT email lists the last 24 hours of leads: buyers first, then top businesses and run health."
      actions={<SendDigestButton />}
    >
      {!preview ? (
        <div className="rounded-xl border border-hairline px-6 py-12 text-center text-sm text-ink-3">
          Could not build today&apos;s digest preview.
        </div>
      ) : (
        <div className="space-y-6">
          <div className="rounded-xl border border-hairline bg-vellum p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-label">Subject</span>
                <p className="mt-1 font-serif text-xl font-light text-ink">{preview.subject}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="border-hairline text-[11px]">
                  {preview.data.leadCount} lead{preview.data.leadCount === 1 ? "" : "s"} in last 24h
                </Badge>
                <Badge variant="outline" className="border-hairline text-[11px]">
                  {preview.data.buyers.length} buyers · {preview.data.businesses.length} businesses
                </Badge>
              </div>
            </div>
            <p className="mt-3 text-xs text-ink-3">
              {isSandbox
                ? "Resend sandbox mode: EMAIL_FROM uses onboarding@resend.dev, so only OWNER_EMAIL can receive this digest. Verify a domain to send to other users."
                : `Emails are sent from ${env.EMAIL_FROM}.`}
              {" "}It is idempotent per user per local day; skip-if-empty is {preview.skipIfEmpty ? "on" : "off"}.
            </p>
          </div>

          <div className="overflow-hidden rounded-xl border border-hairline bg-vellum">
            <iframe
              title="Digest email preview"
              srcDoc={preview.html}
              className="h-[720px] w-full bg-vellum"
              sandbox=""
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-hairline bg-vellum p-4">
              <span className="font-label">Plain-text part</span>
              <pre className="mono mt-2 max-h-80 overflow-auto whitespace-pre-wrap text-[11px] leading-relaxed text-ink-2">
                {preview.text}
              </pre>
            </div>
            <div className="rounded-xl border border-hairline bg-vellum p-4">
              <span className="font-label">Recent digests</span>
              {recent.length === 0 ? (
                <p className="mt-2 text-sm text-ink-3">No digest has been sent or skipped yet.</p>
              ) : (
                <ul className="mt-2 divide-y divide-hairline text-sm">
                  {recent.map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-2 py-2">
                      <div>
                        <span className="mono text-xs text-ink">{d.localDate}</span>
                        <span className="ml-2 text-xs text-ink-3">
                          {d.leadCount} lead{d.leadCount === 1 ? "" : "s"}
                          {d.sentAt ? ` · ${formatDateTime(d.sentAt)}` : ""}
                        </span>
                      </div>
                      <Badge variant="outline" className="border-hairline text-[10px] uppercase tracking-wider">
                        {d.status.toLowerCase()}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </PageContainer>
  )
}
