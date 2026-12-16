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
  dateLabel: string
  leadCount: number
  buyerCount: number
  businessCount: number
  contactCount: number
  buyers: Array<{
    id: string
    name: string
    category: string
    locationText: string
    whyFit: string
    intentScore: number
    website: string | null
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
    website: string | null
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

function StatCard({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <Section
      style={{
        backgroundColor: card,
        border: `1px solid ${hairline}`,
        borderRadius: 14,
        padding: "16px 14px",
        height: "100%",
      }}
    >
      <Text style={{ ...micro, color: ink3 }}>{label}</Text>
      <Text
        style={{
          fontFamily: FONT_SERIF,
          fontSize: 32,
          lineHeight: "1.05",
          fontWeight: 400,
          color: damson,
          margin: "8px 0 2px",
          letterSpacing: "-0.02em",
        }}
      >
        {value}
      </Text>
      {hint ? <Text style={{ fontSize: 10, color: ink3, margin: 0, lineHeight: "1.4" }}>{hint}</Text> : null}
    </Section>
  )
}

function SectionKicker({ label, count }: { label: string; count?: string }) {
  return (
    <table width="100%" cellPadding={0} cellSpacing={0} role="presentation" style={{ marginBottom: 14 }}>
      <tbody>
        <tr>
          <td style={{ verticalAlign: "middle" }}>
            <span
              style={{
                display: "inline-block",
                width: 18,
                height: 3,
                backgroundColor: chartreuse,
                borderRadius: 999,
                verticalAlign: "middle",
                marginRight: 9,
              }}
            />
            <span style={{ ...micro, color: damson, letterSpacing: "0.2em" }}>{label}</span>
          </td>
          {count ? (
            <td align="right" style={{ ...micro, color: ink3, fontFamily: FONT_MONO, fontWeight: 400 }}>
              {count}
            </td>
          ) : null}
        </tr>
      </tbody>
    </table>
  )
}

function ScorePill({ label }: { label: string }) {
  return (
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
      {label}
    </span>
  )
}

export function DigestEmail({ data, fullWidth = false }: { data: DigestEmailData; fullWidth?: boolean }) {
  const count = data.leadCount
  const shown = data.buyers.length + data.businesses.length
  const preview =
    count > 0
      ? `${count} new ${plural(count, "lead")} · ${data.buyerCount} buyer ${plural(data.buyerCount, "signal")} · ${data.businessCount} ${plural(data.businessCount, "business", "businesses")}`
      : `Your daily intelligence brief · no new leads in the last 24 hours`
  return (
    <Html lang="en">
      <Head>
        <meta name="color-scheme" content="light only" />
        <meta name="supported-color-schemes" content="light only" />
        <title>{`${BRAND.name} · Daily Intelligence Brief · ${data.dateLabel}`}</title>
      </Head>
      <Preview>{preview}</Preview>
      <Body
        style={{
          backgroundColor: vellum,
          color: damson,
          fontFamily: FONT_SANS,
          margin: 0,
          padding: "24px 12px 36px",
          WebkitFontSmoothing: "antialiased",
        }}
      >
        <Container style={{ maxWidth: fullWidth ? "none" : 640, width: fullWidth ? "100%" : undefined, margin: fullWidth ? 0 : "0 auto", padding: 0 }}>
          {/* Report cover */}
          <Section
            style={{
              backgroundColor: damson,
              borderRadius: 20,
              padding: "34px 32px 34px",
              color: vellum,
              border: `1px solid ${damsonDeep}`,
            }}
          >
            <table width="100%" cellPadding={0} cellSpacing={0} role="presentation" style={{ marginBottom: 42 }}>
              <tbody>
                <tr>
                  <td>
                    <Text
                      style={{
                        fontFamily: FONT_SERIF,
                        fontSize: 26,
                        lineHeight: "1",
                        fontWeight: 400,
                        color: vellum,
                        margin: 0,
                        letterSpacing: "-0.02em",
                      }}
                    >
                      {BRAND.name}
                      <span style={{ color: chartreuse }}>.</span>
                    </Text>
                  </td>
                  <td align="right" style={{ ...micro, color: chartreuse, letterSpacing: "0.16em" }}>
                    {data.dateLabel}
                  </td>
                </tr>
              </tbody>
            </table>

            <table cellPadding={0} cellSpacing={0} role="presentation" style={{ marginBottom: 18 }}>
              <tbody>
                <tr>
                  <td style={{ width: 42, verticalAlign: "middle" }}>
                    <span
                      style={{
                        display: "inline-block",
                        width: 34,
                        height: 3,
                        backgroundColor: chartreuse,
                        borderRadius: 999,
                      }}
                    />
                  </td>
                  <td style={{ ...micro, color: chartreuse, letterSpacing: "0.22em" }}>
                    Daily intelligence brief · 24h
                  </td>
                </tr>
              </tbody>
            </table>

            <Heading
              style={{
                fontFamily: FONT_SERIF,
                fontWeight: 400,
                fontSize: 42,
                lineHeight: "1.08",
                letterSpacing: "-0.025em",
                color: vellum,
                margin: "0 0 16px",
              }}
            >
              {count > 0
                ? `${count} new ${plural(count, "opportunity", "opportunities")} in the last 24 hours.`
                : "A quiet day on the board."}
            </Heading>
            <Text
              style={{
                fontSize: 14,
                lineHeight: "1.7",
                color: vellum,
                opacity: 0.78,
                margin: 0,
                maxWidth: 480,
              }}
            >
              {count > 0
                ? `Your private market brief for ${data.dateLabel}. Sourced contacts, fit scores and ready-to-review outreach — prepared while you were away.`
                : `No new leads matched your offer in this 24-hour window. Your agent is still watching the market; the run performance below shows what it checked.`}
            </Text>
          </Section>

          {/* Key numbers */}
          <Section style={{ padding: "14px 0 0" }}>
            <table
              width="100%"
              cellPadding={0}
              cellSpacing={0}
              role="presentation"
              style={{ tableLayout: "fixed", borderSpacing: "10px 0", marginLeft: -10, marginRight: -10, width: "calc(100% + 20px)" }}
            >
              <tbody>
                <tr>
                  <td width="25%" style={{ verticalAlign: "top" }}>
                    <StatCard label="New leads" value={data.leadCount} hint="Last 24 hours" />
                  </td>
                  <td width="25%" style={{ verticalAlign: "top" }}>
                    <StatCard label="Buyers" value={data.buyerCount} hint="Public requests" />
                  </td>
                  <td width="25%" style={{ verticalAlign: "top" }}>
                    <StatCard label="Businesses" value={data.businessCount} hint="Scored by fit" />
                  </td>
                  <td width="25%" style={{ verticalAlign: "top" }}>
                    <StatCard label="Contacts" value={data.contactCount} hint="Every one sourced" />
                  </td>
                </tr>
              </tbody>
            </table>
          </Section>

          {/* Buyers */}
          {data.buyers.length > 0 ? (
            <Section style={{ padding: "30px 0 0" }}>
              <SectionKicker label="Buyer signals" count={`${data.buyerCount} ${plural(data.buyerCount, "request")}`} />
              {data.buyers.map((lead, index) => (
                <Section
                  key={lead.id}
                  style={{
                    backgroundColor: card,
                    border: `1px solid ${hairline}`,
                    borderRadius: 16,
                    padding: "20px 22px",
                    marginBottom: 12,
                  }}
                >
                  <table width="100%" cellPadding={0} cellSpacing={0} role="presentation" style={{ marginBottom: 10 }}>
                    <tbody>
                      <tr>
                        <td>
                          <span style={{ fontFamily: FONT_MONO, fontSize: 10, color: ink3, letterSpacing: "0.08em" }}>
                            {String(index + 1).padStart(2, "0")} ·{" "}
                            {(lead.platform || "WEB").replace("_", " ").toUpperCase()}
                          </span>
                        </td>
                        <td align="right">
                          <ScorePill label={`INTENT ${lead.intentScore}`} />
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  <Text
                    style={{
                      fontFamily: FONT_SERIF,
                      fontSize: 23,
                      lineHeight: "1.22",
                      fontWeight: 400,
                      color: damson,
                      margin: "0 0 4px",
                      letterSpacing: "-0.015em",
                    }}
                  >
                    {lead.name}
                  </Text>
                  <Text style={{ fontSize: 11, color: ink3, margin: "0 0 12px", letterSpacing: "0.02em" }}>
                    {[lead.category, lead.locationText].filter(Boolean).join(" · ")}
                  </Text>
                  <Text style={{ fontSize: 14, lineHeight: "1.65", color: ink2, margin: "0 0 12px" }}>
                    {lead.whyFit}
                  </Text>
                  {lead.postExcerpt ? (
                    <Section
                      style={{
                        borderLeft: `3px solid ${chartreuse}`,
                        paddingLeft: 13,
                        margin: "0 0 12px",
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: FONT_SERIF,
                          fontSize: 14,
                          lineHeight: "1.6",
                          color: ink2,
                          margin: 0,
                          fontStyle: "italic",
                        }}
                      >
                        “{lead.postExcerpt.slice(0, 220)}”
                      </Text>
                    </Section>
                  ) : null}
                  <Text style={{ fontFamily: FONT_MONO, fontSize: 11, lineHeight: "1.6", color: ink2, margin: "0 0 12px" }}>
                    {lead.contacts.length
                      ? lead.contacts.map((c) => `${c.kind.toLowerCase()} ${c.value}`).join("  ·  ")
                      : "No public contact found"}
                  </Text>
                  {lead.postUrl ? (
                    <Link
                      href={lead.postUrl}
                      style={{
                        fontFamily: FONT_SANS,
                        fontSize: 12,
                        fontWeight: 600,
                        color: damson,
                        textDecoration: "none",
                        borderBottom: `1px solid ${chartreuse}`,
                        paddingBottom: 2,
                      }}
                    >
                      View public post →
                    </Link>
                  ) : null}
                </Section>
              ))}
            </Section>
          ) : null}

          {/* Businesses */}
          {data.businesses.length > 0 ? (
            <Section style={{ padding: "22px 0 0" }}>
              <SectionKicker
                label="Business opportunities"
                count={`${data.businessCount} ${plural(data.businessCount, "business", "businesses")}`}
              />
              <Section
                style={{
                  backgroundColor: card,
                  border: `1px solid ${hairline}`,
                  borderRadius: 16,
                  padding: "4px 22px",
                }}
              >
                {data.businesses.map((lead, index) => (
                  <Section
                    key={lead.id}
                    style={{
                      borderBottom: index === data.businesses.length - 1 ? "none" : `1px solid ${hairline}`,
                      padding: "20px 0",
                    }}
                  >
                    <table width="100%" cellPadding={0} cellSpacing={0} role="presentation" style={{ marginBottom: 6 }}>
                      <tbody>
                        <tr>
                          <td>
                            <span style={{ fontFamily: FONT_MONO, fontSize: 10, color: ink3, letterSpacing: "0.08em" }}>
                              {String(index + 1).padStart(2, "0")}
                            </span>
                          </td>
                          <td align="right">
                            <ScorePill label={`FIT ${lead.fitScore}`} />
                          </td>
                        </tr>
                      </tbody>
                    </table>
                    <Text
                      style={{
                        fontFamily: FONT_SERIF,
                        fontSize: 22,
                        lineHeight: "1.2",
                        fontWeight: 400,
                        color: damson,
                        margin: "0 0 3px",
                        letterSpacing: "-0.015em",
                      }}
                    >
                      {lead.name}
                    </Text>
                    <Text style={{ fontSize: 11, color: ink3, margin: "0 0 10px", letterSpacing: "0.02em" }}>
                      {[lead.category, lead.locationText].filter(Boolean).join(" · ")}
                      {lead.website ? ` · ${lead.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}` : ""}
                    </Text>
                    <Text style={{ fontSize: 14, lineHeight: "1.65", color: ink2, margin: "0 0 10px" }}>
                      {lead.whyFit}
                    </Text>
                    <Text style={{ fontFamily: FONT_MONO, fontSize: 11, lineHeight: "1.6", color: ink2, margin: 0 }}>
                      {lead.contacts.length
                        ? lead.contacts.slice(0, 4).map((c) => `${c.kind.toLowerCase()} ${c.value}`).join("  ·  ")
                        : "No public contact found"}
                    </Text>
                  </Section>
                ))}
              </Section>
              {shown < data.leadCount ? (
                <Text style={{ fontSize: 11, color: ink3, margin: "10px 2px 0", lineHeight: "1.6" }}>
                  Showing top {shown} of {data.leadCount} leads found in this window. Open {BRAND.name} for the complete list.
                </Text>
              ) : null}
            </Section>
          ) : null}

          {/* Agent performance */}
          <Section style={{ padding: "28px 0 0" }}>
            <SectionKicker label="Agent performance · 24h" />
            <Section
              style={{
                backgroundColor: card,
                border: `1px solid ${hairline}`,
                borderRadius: 16,
                padding: "18px 20px 16px",
              }}
            >
              <table
                width="100%"
                cellPadding={0}
                cellSpacing={0}
                role="presentation"
                style={{ tableLayout: "fixed", marginBottom: 14 }}
              >
                <tbody>
                  <tr>
                    {[
                      ["Runs", data.runHealth.runs],
                      ["Searches", data.runHealth.searches],
                      ["Pages read", data.runHealth.pages],
                      ["Errors", data.runHealth.errors],
                    ].map(([label, value]) => (
                      <td key={String(label)} style={{ verticalAlign: "top", paddingRight: 10 }}>
                        <Text style={{ ...micro, color: ink3, letterSpacing: "0.15em" }}>{label}</Text>
                        <Text
                          style={{
                            fontFamily: FONT_SERIF,
                            fontSize: 26,
                            lineHeight: "1.1",
                            color: damson,
                            margin: "6px 0 0",
                          }}
                        >
                          {value}
                        </Text>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
              <Hr style={{ borderColor: hairline, margin: "0 0 12px" }} />
              <Text style={{ fontFamily: FONT_MONO, fontSize: 10, lineHeight: "1.7", color: ink3, margin: 0 }}>
                SKIPPED {data.runHealth.skipped} · RATE LIMITS {data.runHealth.rateLimited} · MODEL FALLBACKS{" "}
                {data.runHealth.modelFallbacks}
              </Text>
            </Section>
          </Section>

          {/* Action */}
          <Section style={{ textAlign: "center", padding: "30px 0 8px" }}>
            <Button
              href={`${data.appUrl}/leads`}
              style={{
                backgroundColor: chartreuse,
                color: damson,
                borderRadius: 999,
                fontSize: 13,
                fontWeight: 600,
                letterSpacing: "0.01em",
                padding: "14px 30px",
                textDecoration: "none",
                display: "inline-block",
                border: `1px solid ${damson}`,
              }}
            >
              Open results in {BRAND.name} →
            </Button>
            <Text style={{ fontSize: 11, lineHeight: "1.7", color: ink3, margin: "12px auto 0", maxWidth: 420 }}>
              Review every draft before sending. {BRAND.name} never sends outreach for you — every contact carries its
              public source.
            </Text>
          </Section>

          <Hr style={{ borderColor: hairline, margin: "26px 0 16px" }} />
          <table width="100%" cellPadding={0} cellSpacing={0} role="presentation">
            <tbody>
              <tr>
                <td>
                  <Text style={{ fontFamily: FONT_SERIF, fontSize: 15, color: damson, margin: 0 }}>
                    {BRAND.name}
                    <span style={{ color: chartreuse }}>.</span>
                  </Text>
                  <Text style={{ fontSize: 10, color: ink3, margin: "4px 0 0", lineHeight: "1.6" }}>
                    {BRAND.tagline}
                  </Text>
                </td>
                <td align="right" style={{ verticalAlign: "bottom" }}>
                  <Link
                    href={`${data.appUrl}/digest/preview`}
                    style={{ fontSize: 10, color: ink3, textDecoration: "underline", lineHeight: "1.6" }}
                  >
                    Digest settings
                  </Link>
                </td>
              </tr>
            </tbody>
          </table>
          <Text style={{ fontSize: 10, color: ink3, margin: "14px 0 0", lineHeight: "1.6" }}>
            You are receiving this daily brief because your {BRAND.name} workspace has the digest enabled. Sent for{" "}
            {data.userName || "you"} · {data.dateLabel}.
          </Text>
        </Container>
      </Body>
    </Html>
  )
}

export function digestPlainText(data: DigestEmailData) {
  const lines: string[] = []
  lines.push(`${BRAND.name} — Daily Intelligence Brief · ${data.dateLabel}`)
  lines.push("=".repeat(56))
  lines.push("")
  lines.push(
    data.leadCount > 0
      ? `${data.leadCount} new ${plural(data.leadCount, "opportunity", "opportunities")} in the last 24 hours.`
      : "A quiet day on the board — no new leads in the last 24 hours."
  )
  lines.push(
    `New leads ${data.leadCount} · Buyers ${data.buyerCount} · Businesses ${data.businessCount} · Contacts ${data.contactCount}`
  )
  lines.push("")
  if (data.buyers.length) {
    lines.push("BUYER SIGNALS")
    lines.push("-".repeat(56))
    data.buyers.forEach((b, i) => {
      lines.push(`${String(i + 1).padStart(2, "0")} · ${b.name}  [intent ${b.intentScore}]`)
      lines.push(`    ${[b.category, b.locationText].filter(Boolean).join(" · ")}`)
      lines.push(`    ${b.whyFit}`)
      if (b.postExcerpt) lines.push(`    "${b.postExcerpt.slice(0, 200)}"`)
      lines.push(`    Contacts: ${b.contacts.map((c) => `${c.kind.toLowerCase()} ${c.value}`).join(", ") || "none"}`)
      if (b.postUrl) lines.push(`    Post: ${b.postUrl}`)
      lines.push("")
    })
  }
  if (data.businesses.length) {
    lines.push("BUSINESS OPPORTUNITIES")
    lines.push("-".repeat(56))
    data.businesses.forEach((b, i) => {
      lines.push(`${String(i + 1).padStart(2, "0")} · ${b.name}  [fit ${b.fitScore}]`)
      lines.push(`    ${[b.category, b.locationText].filter(Boolean).join(" · ")}`)
      lines.push(`    ${b.whyFit}`)
      lines.push(
        `    Contacts: ${b.contacts.map((c) => `${c.kind.toLowerCase()} ${c.value}`).join(", ") || "no public contact found"}`
      )
      lines.push("")
    })
    if (data.buyers.length + data.businesses.length < data.leadCount) {
      lines.push(
        `Showing top ${data.buyers.length + data.businesses.length} of ${data.leadCount} leads. Open ${data.appUrl}/leads for the full list.`
      )
      lines.push("")
    }
  }
  lines.push("AGENT PERFORMANCE · 24H")
  lines.push("-".repeat(56))
  lines.push(
    `${data.runHealth.runs} runs · ${data.runHealth.searches} searches · ${data.runHealth.pages} pages read · ${data.runHealth.errors} errors`
  )
  lines.push(
    `Skipped ${data.runHealth.skipped} · Rate limits ${data.runHealth.rateLimited} · Model fallbacks ${data.runHealth.modelFallbacks}`
  )
  lines.push("")
  lines.push(`Open results: ${data.appUrl}/leads`)
  lines.push(`${BRAND.name} drafts only. Review every message before sending; you stay in control.`)
  return lines.join("\n")
}
