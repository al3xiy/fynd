import * as React from "react"
import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from "@react-email/components"
import { BRAND } from "@/lib/brand"

export type DigestEmailData = {
  userName: string
  localDate: string
  leadCount: number
  buyers: Array<{
    id: string
    name: string
    category: string
    locationText: string
    whyFit: string
    intentScore: number
    postUrl: string | null
    postExcerpt: string | null
    platform: string | null
    contacts: Array<{ kind: string; value: string; sourceUrl: string }>
  }>
  businesses: Array<{
    id: string
    name: string
    category: string
    locationText: string
    whyFit: string
    fitScore: number
    contacts: Array<{ kind: string; value: string; sourceUrl: string }>
  }>
  runHealth: {
    runs: number
    searches: number
    pages: number
    errors: number
    skipped: number
    rateLimited: number
    modelFallbacks: number
  }
  appUrl: string
}

const ink = "#1a1a1a"
const ink2 = "#4a4a4a"
const ink3 = "#8a8a8a"
const hairline = "#ececec"
const accent = BRAND.accent

export function DigestEmail({ data }: { data: DigestEmailData }) {
  const count = data.leadCount
  return (
    <Html lang="en">
      <Head>
        <meta name="color-scheme" content="light only" />
        <meta name="supported-color-schemes" content="light only" />
      </Head>
      <Preview>
        {count > 0
          ? `${count} new lead${count === 1 ? "" : "s"} found in the last 24 hours on ${BRAND.name}`
          : `No new leads in the last 24 hours on ${BRAND.name}`}
      </Preview>
      <Body style={{ backgroundColor: "#ffffff", color: ink, fontFamily: "Inter, Arial, sans-serif", margin: 0, padding: 0 }}>
        <Container style={{ maxWidth: 600, margin: "0 auto", padding: "40px 24px", backgroundColor: "#ffffff" }}>
          <Text style={{ fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase", color: ink3, margin: "0 0 12px" }}>
            {BRAND.name} · daily digest
          </Text>
          <Heading
            style={{
              fontFamily: "Georgia, 'Times New Roman', serif",
              fontWeight: 300,
              fontSize: 32,
              lineHeight: "1.2",
              color: ink,
              margin: "0 0 8px",
            }}
          >
            {count > 0 ? `${count} new lead${count === 1 ? "" : "s"} in the last 24 hours` : "No new leads today"}
          </Heading>
          <Text style={{ fontSize: 15, lineHeight: "1.6", color: ink2, margin: "0 0 28px" }}>
            Hello {data.userName || "there"}, here is what {BRAND.name} found in the last 24 hours. You send outreach yourself — {BRAND.name} only drafts.
          </Text>

          {data.buyers.length > 0 && (
            <Section style={{ marginBottom: 28 }}>
              <Text style={{ fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase", color: ink3, margin: "0 0 12px" }}>
                Buyers · public requests
              </Text>
              {data.buyers.map((lead) => (
                <Section
                  key={lead.id}
                  style={{ border: `1px solid ${hairline}`, borderRadius: 12, padding: "16px 18px", marginBottom: 12 }}
                >
                  <Text style={{ fontSize: 16, fontWeight: 500, color: ink, margin: "0 0 4px" }}>
                    {lead.name}
                  </Text>
                  <Text style={{ fontSize: 13, color: ink3, margin: "0 0 8px" }}>
                    {[lead.category, lead.locationText].filter(Boolean).join(" · ")} · intent {lead.intentScore}
                  </Text>
                  <Text style={{ fontSize: 14, lineHeight: "1.6", color: ink2, margin: "0 0 8px" }}>{lead.whyFit}</Text>
                  {lead.postExcerpt && (
                    <Text style={{ fontSize: 13, lineHeight: "1.6", color: ink2, margin: "0 0 8px" }}>
                      “{lead.postExcerpt.slice(0, 220)}”
                    </Text>
                  )}
                  <Text style={{ fontSize: 13, color: ink2, margin: "0 0 6px" }}>
                    Contacts:{" "}
                    {lead.contacts.map((c) => `${c.kind.toLowerCase()} ${c.value}`).join(" · ")}
                  </Text>
                  {lead.postUrl && (
                    <Link href={lead.postUrl} style={{ fontSize: 13, color: accent, textDecoration: "underline" }}>
                      View public post →
                    </Link>
                  )}
                </Section>
              ))}
            </Section>
          )}

          {data.businesses.length > 0 && (
            <Section style={{ marginBottom: 28 }}>
              <Text style={{ fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase", color: ink3, margin: "0 0 12px" }}>
                Businesses · top by fit
              </Text>
              {data.businesses.map((lead) => (
                <Section
                  key={lead.id}
                  style={{ borderBottom: `1px solid ${hairline}`, padding: "14px 0" }}
                >
                  <Text style={{ fontSize: 16, fontWeight: 500, color: ink, margin: "0 0 2px" }}>
                    {lead.name}
                  </Text>
                  <Text style={{ fontSize: 13, color: ink3, margin: "0 0 6px" }}>
                    {[lead.category, lead.locationText].filter(Boolean).join(" · ")} · fit {lead.fitScore}
                  </Text>
                  <Text style={{ fontSize: 14, lineHeight: "1.6", color: ink2, margin: "0 0 6px" }}>{lead.whyFit}</Text>
                  <Text style={{ fontSize: 13, color: ink2, margin: 0 }}>
                    Contacts:{" "}
                    {lead.contacts.length
                      ? lead.contacts.map((c) => `${c.kind.toLowerCase()} ${c.value}`).join(" · ")
                      : "no public contact found"}
                  </Text>
                </Section>
              ))}
            </Section>
          )}

          <Section style={{ marginBottom: 28 }}>
            <Text style={{ fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase", color: ink3, margin: "0 0 10px" }}>
              Run health
            </Text>
            <Text style={{ fontSize: 13, lineHeight: "1.7", color: ink2, margin: 0 }}>
              {data.runHealth.runs} run{data.runHealth.runs === 1 ? "" : "s"} · {data.runHealth.searches} searches ·{" "}
              {data.runHealth.pages} pages read · {data.runHealth.errors} errors · {data.runHealth.skipped} skipped ·{" "}
              {data.runHealth.rateLimited} rate limits · {data.runHealth.modelFallbacks} model fallbacks
            </Text>
          </Section>

          <Hr style={{ borderColor: hairline, margin: "24px 0" }} />
          <Button
            href={`${data.appUrl}/leads`}
            style={{
              backgroundColor: accent,
              color: "#ffffff",
              borderRadius: 8,
              fontSize: 14,
              fontWeight: 500,
              padding: "12px 20px",
              textDecoration: "none",
              display: "inline-block",
            }}
          >
            Open results in {BRAND.name}
          </Button>
          <Text style={{ fontSize: 12, color: ink3, marginTop: 24, lineHeight: "1.6" }}>
            {BRAND.name} drafts only. Review every message before sending, keep volume low, and honour opt-outs.
          </Text>
        </Container>
      </Body>
    </Html>
  )
}

export function digestPlainText(data: DigestEmailData) {
  const lines: string[] = []
  lines.push(`${BRAND.name} · daily digest · ${data.localDate}`)
  lines.push("")
  lines.push(`${data.leadCount} new lead${data.leadCount === 1 ? "" : "s"} in the last 24 hours.`)
  lines.push("")
  if (data.buyers.length) {
    lines.push("BUYERS")
    for (const b of data.buyers) {
      lines.push(`- ${b.name} (${b.category}, ${b.locationText}) · intent ${b.intentScore}`)
      lines.push(`  ${b.whyFit}`)
      lines.push(`  Contacts: ${b.contacts.map((c) => `${c.kind.toLowerCase()} ${c.value}`).join(", ") || "none"}`)
      if (b.postUrl) lines.push(`  Post: ${b.postUrl}`)
    }
    lines.push("")
  }
  if (data.businesses.length) {
    lines.push("BUSINESSES")
    for (const b of data.businesses) {
      lines.push(`- ${b.name} (${b.category}, ${b.locationText}) · fit ${b.fitScore}`)
      lines.push(`  ${b.whyFit}`)
      lines.push(`  Contacts: ${b.contacts.map((c) => `${c.kind.toLowerCase()} ${c.value}`).join(", ") || "none"}`)
    }
    lines.push("")
  }
  lines.push("RUN HEALTH")
  lines.push(
    `${data.runHealth.runs} runs · ${data.runHealth.searches} searches · ${data.runHealth.pages} pages · ${data.runHealth.errors} errors · ${data.runHealth.skipped} skipped`
  )
  lines.push("")
  lines.push(`Open results: ${data.appUrl}/leads`)
  lines.push(`${BRAND.name} drafts only. You send manually.`)
  return lines.join("\n")
}
