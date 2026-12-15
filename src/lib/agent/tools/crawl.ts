import { eq } from "drizzle-orm"
import { db } from "@/db"
import { pages } from "@/db/schema"
import { emit as emitEngine, incrementStats } from "@/lib/engine/events"
import { fetchPublicPage } from "@/lib/crawl/fetchPage"
import { extractContactsFromHtml, finalizeContacts } from "@/lib/crawl/extractContacts"
import { auditSite } from "@/lib/crawl/audit"
import { fetchPageSchema, extractContactsSchema, checkSiteSchema } from "@/lib/agent/schemas"
import type { ToolContext } from "@/lib/agent/tools/types"

export async function toolFetchPage(ctx: ToolContext, rawInput: unknown) {
  const input = fetchPageSchema.parse(rawInput)
  await ctx.emit({
    phase: "SCRAPE",
    kind: "TOOL_CALL",
    message: `fetch_page · ${input.url}`,
    meta: { tool: "fetch_page", url: input.url },
  })
  const res = await fetchPublicPage(input.url, { runId: ctx.runId })
  if (!res.ok) {
    if (res.reason === "POLICY") {
      await incrementStats(ctx.runId, { skipped: 1 })
      await ctx.emit({
        phase: "SCRAPE",
        kind: "SKIPPED_POLICY",
        level: "WARN",
        message: `${new URL(res.url).hostname.replace(/^www\./, "")} · blocked by source policy`,
        meta: { tool: "fetch_page", url: res.url, reason: res.message },
      })
      return { ok: false, skipped: "POLICY", url: res.url, error: res.message }
    }
    if (res.reason === "ROBOTS") {
      await incrementStats(ctx.runId, { skipped: 1 })
      await ctx.emit({
        phase: "SCRAPE",
        kind: "SKIPPED_ROBOTS",
        level: "WARN",
        message: `${new URL(res.url).hostname.replace(/^www\./, "")} · disallowed by robots.txt`,
        meta: { tool: "fetch_page", url: res.url, reason: res.message },
      })
      return { ok: false, skipped: "ROBOTS", url: res.url, error: res.message }
    }
    await ctx.emit({
      phase: "SCRAPE",
      kind: "TOOL_FAIL",
      level: "ERROR",
      message: `fetch_page · ${res.url} · ${res.message}`,
      meta: { tool: "fetch_page", url: res.url, reason: res.reason, status: res.status },
    })
    return { ok: false, url: res.url, error: res.message, reason: res.reason }
  }

  const [page] = await db
    .insert(pages)
    .values({
      runId: ctx.runId,
      url: res.finalUrl,
      title: res.title.replace(/\u0000/g, ""),
      text: res.text.replace(/\u0000/g, ""),
      html: res.html.replace(/\u0000/g, ""),
      status: res.status,
    })
    .returning({ id: pages.id })

  await incrementStats(ctx.runId, { pages: 1, read: 1 })
  await ctx.emit({
    phase: "SCRAPE",
    kind: "PAGE_READ",
    level: "SUCCESS",
    message: `PAGE_READ ${res.finalUrl} · ${res.title || "Untitled"} · ${res.loadMs}ms`,
    meta: {
      tool: "fetch_page",
      pageId: page.id,
      url: res.finalUrl,
      title: res.title,
      preview: res.text.slice(0, 1500),
      loadMs: res.loadMs,
    },
  })
  return {
    ok: true,
    pageId: page.id,
    url: res.finalUrl,
    title: res.title,
    preview: res.text.slice(0, 1500),
    loadMs: res.loadMs,
  }
}

export async function toolExtractContacts(ctx: ToolContext, rawInput: unknown) {
  const input = extractContactsSchema.parse(rawInput)
  await ctx.emit({
    phase: "ANALYZE",
    kind: "TOOL_CALL",
    message: `extract_contacts · ${input.pageId}`,
    meta: { tool: "extract_contacts", pageId: input.pageId },
  })
  const rows = await db.select().from(pages).where(eq(pages.id, input.pageId)).limit(1)
  const page = rows[0]
  if (!page) {
    await ctx.emit({
      phase: "ANALYZE",
      kind: "TOOL_FAIL",
      level: "ERROR",
      message: `extract_contacts · page ${input.pageId} not found`,
      meta: { tool: "extract_contacts", pageId: input.pageId },
    })
    return { ok: false, error: "Page not found", contacts: [] }
  }
  const raw = extractContactsFromHtml(page.html, page.url)
  const contacts = await finalizeContacts(raw)
  if (contacts.length === 0) {
    await ctx.emit({
      phase: "ANALYZE",
      kind: "TOOL_EMPTY",
      level: "EMPTY",
      message: `extract_contacts · ${new URL(page.url).hostname.replace(/^www\./, "")} · no contacts found`,
      meta: { tool: "extract_contacts", pageId: page.id, url: page.url },
    })
  } else {
    await ctx.emit({
      phase: "ANALYZE",
      kind: "TOOL_OK",
      level: "SUCCESS",
      message: `extract_contacts · ${new URL(page.url).hostname.replace(/^www\./, "")} · ${contacts.length} contacts`,
      meta: {
        tool: "extract_contacts",
        pageId: page.id,
        url: page.url,
        count: contacts.length,
        contacts,
      },
    })
  }
  return { ok: true, pageId: page.id, url: page.url, contacts }
}

export async function toolCheckSite(ctx: ToolContext, rawInput: unknown) {
  const input = checkSiteSchema.parse(rawInput)
  await ctx.emit({
    phase: "ANALYZE",
    kind: "TOOL_CALL",
    message: `check_site · ${input.url}`,
    meta: { tool: "check_site", url: input.url },
  })
  const existingPages = await db
    .select()
    .from(pages)
    .where(eq(pages.runId, ctx.runId))
    .limit(200)
  const norm = (u: string) => u.replace(/\/$/, "")
  const cached = existingPages.find((p) => norm(p.url) === norm(input.url))
  let html: string
  let finalUrl: string
  let loadMs: number
  if (cached) {
    html = cached.html
    finalUrl = cached.url
    loadMs = 0
  } else {
    const res = await fetchPublicPage(input.url, { runId: ctx.runId })
    if (!res.ok) {
      await emitEngine(ctx.runId, {
        phase: "ANALYZE",
        kind: "TOOL_FAIL",
        level: "ERROR",
        message: `check_site · ${input.url} · ${res.message}`,
        meta: { tool: "check_site", url: input.url, reason: res.reason },
      })
      return { ok: false, error: res.message, findings: [] }
    }
    html = res.html
    finalUrl = res.finalUrl
    loadMs = res.loadMs
  }
  const findings = auditSite({ html, url: finalUrl, loadMs })
  await ctx.emit({
    phase: "ANALYZE",
    kind: "TOOL_OK",
    level: findings.length ? "SUCCESS" : "EMPTY",
    message: `check_site · ${new URL(finalUrl).hostname.replace(/^www\./, "")} · ${findings.length} findings`,
    meta: { tool: "check_site", url: finalUrl, findings },
  })
  return { ok: true, url: finalUrl, findings, loadMs }
}
