import * as React from "react"
import { Body, Button, Container, Head, Heading, Hr, Html, Link, Preview, Section, Text } from "@react-email/components"
import { BRAND } from "@/lib/brand"
import type { DigestEmailData } from "@/emails/Digest"

export type RunReportData = {
  runId: string
  trigger: string
  mode: string
  status: string
  dateLabel: string
  durationLabel: string
  locations: string[]
  leadCount: number
  buyerCount: number
  businessCount: number
  contactCount: number
  buyers: DigestEmailData["buyers"]
  businesses: DigestEmailData["businesses"]
  stats: DigestEmailData["runHealth"] & { steps: number; llmCalls: number; tokens: number; duplicates: number }
  finishedReason: string
  appUrl: string
  runUrl: string
}

const damson = "#3a1230"
const damsonDeep = "#2a0b21"
const vellum = "#f5efdb"
const card = "#fbf7ea"
const hairline = "#ded3b9"
const ink2 = "#5c3850"
const ink3 = "#715a69"
const chartreuse = "#c9f24b"

const FONT_SANS =
  "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', Helvetica, Arial, sans-serif"
const FONT_SERIF =
  "'New York', 'Iowan Old Style', 'Palatino Linotype', Georgia, 'Times New Roman', serif"
const FONT_MONO = "'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace"
const micro: React.CSSProperties = {
  fontSize: 9,
  lineHeight: "1.4",
  letterSpacing: "0.18em",
  textTransform: "uppercase",
  fontWeight: 600,
  margin: 0,
}

function plural(count: number, one: string, many = `${one}s`) {
  return count === 1 ? one : many
}

function LeadLine({ index, title, meta, whyFit, contacts, pill }: {
  index: number
  title: string
  meta: string
  whyFit: string
  contacts: string
  pill: string
}) {
  return (
    <Section style={{ borderBottom: `1px solid ${hairline}`, padding: "16px 0" }}>
      <table width="100%" cellPadding={0} cellSpacing={0} role="presentation" style={{ marginBottom: 6 }}>
        <tbody>
          <tr>
            <td>
              <span style={{ fontFamily: FONT_MONO, fontSize: 10, color: ink3, letterSpacing: "0.08em" }}>
                {String(index + 1).padStart(2, "0")}
              </span>
            </td>
            <td align="right">
              <span
                style={{
                  display: "inline-block",
                  backgroundColor: chartreuse,
                  color: damson,
                  fontFamily: FONT_MONO,
                  fontSize: 10,
                  fontWeight: 600,
                  letterSpacing: "0.08em",
                  padding: "4px 9px",
                  borderRadius: 999,
                  whiteSpace: "nowrap",
                }}
              >
                {pill}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
      <Text style={{ fontFamily: FONT_SERIF, fontSize: 20, lineHeight: "1.25", fontWeight: 400, color: damson, margin: "0 0 3px" }}>
        {title}
      </Text>
      <Text style={{ fontSize: 11, color: ink3, margin: "0 0 8px" }}>{meta}</Text>
      <Text style={{ fontSize: 13, lineHeight: "1.6", color: ink2, margin: "0 0 8px" }}>{whyFit}</Text>
      <Text style={{ fontFamily: FONT_MONO, fontSize: 11, lineHeight: "1.6", color: ink2, margin: 0 }}>{contacts}</Text>
    </Section>
  )
}

export function RunReportEmail({ data }: { data: RunReportData }) {
  const preview = `${data.leadCount} ${plural(data.leadCount, "lead")} found · ${data.status.toLowerCase()} · ${data.dateLabel}`
  return (
    <Html lang="en">
      <Head>
        <meta name="color-scheme" content="light only" />
        <meta name="supported-color-schemes" content="light only" />
        <title>{`${BRAND.name} · Run report · ${data.dateLabel}`}</title>
      </Head>
      <Preview>{preview}</Preview>
      <Body style={{ backgroundColor: vellum, color: damson, fontFamily: FONT_SANS, margin: 0, padding: "24px 12px 36px" }}>
        <Container style={{ maxWidth: 640, margin: "0 auto", padding: 0 }}>
          <Section
            style={{
              backgroundColor: damson,
              borderRadius: 20,
              padding: "30px 32px",
              color: vellum,
              border: `1px solid ${damsonDeep}`,
            }}
          >
            <table width="100%" cellPadding={0} cellSpacing={0} role="presentation" style={{ marginBottom: 24 }}>
              <tbody>
                <tr>
                  <td>
                    <Text style={{ fontFamily: FONT_SERIF, fontSize: 26, lineHeight: "1", fontWeight: 400, color: vellum, margin: 0 }}>
                      {BRAND.name}<span style={{ color: chartreuse }}>.</span>
                    </Text>
                  </td>
                  <td align="right" style={{ ...micro, color: chartreuse, letterSpacing: "0.16em" }}>
                    {data.dateLabel}
                  </td>
                </tr>
              </tbody>
            </table>
            <Text style={{ ...micro, color: chartreuse, letterSpacing: "0.22em", marginBottom: 12 }}>
              {data.trigger} run report · {data.status}
            </Text>
            <Heading style={{ fontFamily: FONT_SERIF, fontSize: 36, lineHeight: "1.1", fontWeight: 400, color: vellum, margin: "0 0 12px" }}>
              {data.leadCount > 0
                ? `${data.leadCount} new ${plural(data.leadCount, "lead")} from this hunt.`
                : "This hunt found no matching leads."}
            </Heading>
            <Text style={{ fontSize: 14, lineHeight: "1.7", color: vellum, opacity: 0.78, margin: 0 }}>
              {data.finishedReason || `${data.mode} · ${data.locations.join(", ") || "Kenya"} · took ${data.durationLabel}`}
            </Text>
          </Section>

          <Section style={{ padding: "14px 0 0" }}>
            <table width="100%" cellPadding={0} cellSpacing={0} role="presentation" style={{ tableLayout: "fixed", borderSpacing: "10px 0", marginLeft: -10, marginRight: -10, width: "calc(100% + 20px)" }}>
              <tbody>
                <tr>
                  {[
                    ["Leads", data.leadCount],
                    ["Buyers", data.buyerCount],
                    ["Businesses", data.businessCount],
                    ["Contacts", data.contactCount],
                  ].map(([label, value]) => (
                    <td key={String(label)} width="25%" style={{ verticalAlign: "top" }}>
                      <Section style={{ backgroundColor: card, border: `1px solid ${hairline}`, borderRadius: 14, padding: "16px 14px", height: "100%" }}>
                        <Text style={{ ...micro, color: ink3 }}>{label}</Text>
                        <Text style={{ fontFamily: FONT_SERIF, fontSize: 32, lineHeight: "1.05", fontWeight: 400, color: damson, margin: "8px 0 2px" }}>
                          {value}
                        </Text>
                      </Section>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </Section>

          {data.buyers.length > 0 && (
            <Section style={{ padding: "26px 0 0" }}>
              <Text style={{ ...micro, color: damson, letterSpacing: "0.2em", marginBottom: 4 }}>Buyer signals</Text>
              <Section style={{ backgroundColor: card, border: `1px solid ${hairline}`, borderRadius: 16, padding: "2px 22px" }}>
                {data.buyers.map((lead, i) => (
                  <LeadLine
                    key={lead.id}
                    index={i}
                    title={lead.name}
                    meta={[lead.category, lead.locationText].filter(Boolean).join(" · ")}
                    whyFit={lead.whyFit}
                    contacts={lead.contacts.length ? lead.contacts.map((c) => `${c.kind.toLowerCase()} ${c.value}`).join("  ·  ") : "No public contact found"}
                    pill={`INTENT ${lead.intentScore}`}
                  />
                ))}
              </Section>
            </Section>
          )}

          {data.businesses.length > 0 && (
            <Section style={{ padding: "22px 0 0" }}>
              <Text style={{ ...micro, color: damson, letterSpacing: "0.2em", marginBottom: 4 }}>Business opportunities</Text>
              <Section style={{ backgroundColor: card, border: `1px solid ${hairline}`, borderRadius: 16, padding: "2px 22px" }}>
                {data.businesses.map((lead, i) => (
                  <LeadLine
                    key={lead.id}
                    index={i}
                    title={lead.name}
                    meta={[lead.category, lead.locationText, lead.website?.replace(/^https?:\/\//, "").replace(/\/$/, "")].filter(Boolean).join(" · ")}
                    whyFit={lead.whyFit}
                    contacts={lead.contacts.length ? lead.contacts.slice(0, 4).map((c) => `${c.kind.toLowerCase()} ${c.value}`).join("  ·  ") : "No public contact found"}
                    pill={`FIT ${lead.fitScore}`}
                  />
                ))}
              </Section>
            </Section>
          )}

          <Section style={{ padding: "26px 0 0" }}>
            <Text style={{ ...micro, color: damson, letterSpacing: "0.2em", marginBottom: 12 }}>Run performance</Text>
            <Section style={{ backgroundColor: card, border: `1px solid ${hairline}`, borderRadius: 16, padding: "18px 20px 16px" }}>
              <Text style={{ fontFamily: FONT_MONO, fontSize: 11, lineHeight: "1.8", color: ink2, margin: 0 }}>
                {data.stats.searches} searches · {data.stats.pages} pages read · {data.stats.steps} steps · {data.stats.llmCalls} model calls · {data.durationLabel}
              </Text>
              <Hr style={{ borderColor: hairline, margin: "10px 0 12px" }} />
              <Text style={{ fontFamily: FONT_MONO, fontSize: 10, lineHeight: "1.7", color: ink3, margin: 0 }}>
                DUPLICATES SKIPPED {data.stats.duplicates} · SKIPPED {data.stats.skipped} · RATE LIMITS {data.stats.rateLimited} · MODEL FALLBACKS {data.stats.modelFallbacks} · ERRORS {data.stats.errors}
              </Text>
            </Section>
          </Section>

          <Section style={{ textAlign: "center", padding: "28px 0 8px" }}>
            <Button
              href={data.runUrl}
              style={{
                backgroundColor: chartreuse,
                color: damson,
                borderRadius: 999,
                fontSize: 13,
                fontWeight: 600,
                padding: "14px 30px",
                textDecoration: "none",
                display: "inline-block",
                border: `1px solid ${damson}`,
              }}
            >
              Open this run in {BRAND.name} →
            </Button>
            <Text style={{ fontSize: 11, lineHeight: "1.7", color: ink3, margin: "12px auto 0", maxWidth: 420 }}>
              Review every draft before sending. {BRAND.name} never sends outreach for you — every contact carries its public source.
            </Text>
          </Section>

          <Hr style={{ borderColor: hairline, margin: "26px 0 16px" }} />
          <Text style={{ fontSize: 10, color: ink3, margin: 0, lineHeight: "1.6" }}>
            Manual run report · {data.mode} · {data.locations.join(", ") || "Kenya"} ·{" "}
            <Link href={`${data.appUrl}/leads`} style={{ color: ink3, textDecoration: "underline" }}>
              Open results
            </Link>
          </Text>
        </Container>
      </Body>
    </Html>
  )
}

export function runReportPlainText(data: RunReportData) {
  const lines: string[] = []
  lines.push(`${BRAND.name} — Run report · ${data.dateLabel}`)
  lines.push("=".repeat(56))
  lines.push(
    `${data.trigger} ${data.mode.toLowerCase()} run (${data.locations.join(", ") || "Kenya"}) · ${data.status.toLowerCase()} · took ${data.durationLabel}`
  )
  if (data.finishedReason) lines.push(data.finishedReason)
  lines.push(`Leads ${data.leadCount} · Buyers ${data.buyerCount} · Businesses ${data.businessCount} · Contacts ${data.contactCount}`)
  lines.push("")
  if (data.buyers.length) {
    lines.push("BUYER SIGNALS")
    data.buyers.forEach((b, i) => {
      lines.push(`${String(i + 1).padStart(2, "0")} · ${b.name}  [intent ${b.intentScore}]`)
      lines.push(`    ${[b.category, b.locationText].filter(Boolean).join(" · ")}`)
      lines.push(`    ${b.whyFit}`)
      lines.push(`    Contacts: ${b.contacts.map((c) => `${c.kind.toLowerCase()} ${c.value}`).join(", ") || "none"}`)
      if (b.postUrl) lines.push(`    Post: ${b.postUrl}`)
    })
    lines.push("")
  }
  if (data.businesses.length) {
    lines.push("BUSINESS OPPORTUNITIES")
    data.businesses.forEach((b, i) => {
      lines.push(`${String(i + 1).padStart(2, "0")} · ${b.name}  [fit ${b.fitScore}]`)
      lines.push(`    ${[b.category, b.locationText].filter(Boolean).join(" · ")}`)
      lines.push(`    ${b.whyFit}`)
      lines.push(`    Contacts: ${b.contacts.map((c) => `${c.kind.toLowerCase()} ${c.value}`).join(", ") || "no public contact found"}`)
    })
    lines.push("")
  }
  lines.push(
    `${data.stats.searches} searches · ${data.stats.pages} pages · ${data.stats.steps} steps · ${data.stats.errors} errors · duplicates skipped ${data.stats.duplicates}`
  )
  lines.push(`Open run: ${data.runUrl}`)
  lines.push(`${BRAND.name} drafts only. Review every message before sending.`)
  return lines.join("\n")
}
