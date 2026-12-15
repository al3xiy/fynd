import type { ToolContext } from "@/lib/agent/tools/types"
import { toolSearchWeb, toolOsmSearch } from "@/lib/agent/tools/search"
import { toolFetchPage, toolExtractContacts, toolCheckSite } from "@/lib/agent/tools/crawl"
import {
  toolSaveLead,
  toolRecall,
  toolCoverageStatus,
  toolFinish,
} from "@/lib/agent/tools/lead"
import { toolDraftMessages } from "@/lib/agent/tools/drafts"
import { toolClassifyIntent } from "@/lib/agent/tools/intent"
import { friendlyError } from "@/lib/errors"

export type AgentToolName =
  | "search_web"
  | "osm_search"
  | "fetch_page"
  | "extract_contacts"
  | "check_site"
  | "classify_intent"
  | "recall"
  | "save_lead"
  | "draft_messages"
  | "coverage_status"
  | "finish"

export const AGENT_TOOLS: AgentToolName[] = [
  "search_web",
  "osm_search",
  "fetch_page",
  "extract_contacts",
  "check_site",
  "classify_intent",
  "save_lead",
  "draft_messages",
  "recall",
  "coverage_status",
  "finish",
]

export async function executeTool(
  name: AgentToolName,
  ctx: ToolContext,
  input: unknown
): Promise<unknown> {
  try {
    return await runTool(name, ctx, input)
  } catch (err) {
    const message = friendlyError(err, `${name} could not finish this step.`)
    await ctx.emit({
      phase: "ANALYZE",
      kind: "TOOL_FAIL",
      level: "ERROR",
      message: `${name} · ${message}`,
      meta: { tool: name, error: message, friendly: true },
    }).catch(() => {})
    return { ok: false, error: message }
  }
}

async function runTool(name: AgentToolName, ctx: ToolContext, input: unknown): Promise<unknown> {
  switch (name) {
    case "search_web":
      return toolSearchWeb(ctx, input)
    case "osm_search":
      return toolOsmSearch(ctx, input)
    case "fetch_page":
      return toolFetchPage(ctx, input)
    case "extract_contacts":
      return toolExtractContacts(ctx, input)
    case "check_site":
      return toolCheckSite(ctx, input)
    case "classify_intent":
      return toolClassifyIntent(ctx, input)
    case "recall":
      return toolRecall(ctx, input)
    case "save_lead":
      return toolSaveLead(ctx, input)
    case "draft_messages":
      return toolDraftMessages(ctx, input)
    case "coverage_status":
      return toolCoverageStatus(ctx)
    case "finish":
      return toolFinish(ctx, input)
    default:
      throw new Error(`Unknown tool: ${name}`)
  }
}

export const TOOL_DEFINITIONS = [
  {
    type: "function" as const,
    function: {
      name: "search_web",
      description: "Search the public web for businesses or public posts asking for services.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string" },
          freshnessDays: { type: "number" },
          sites: { type: "array", items: { type: "string" } },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "osm_search",
      description: "Search OpenStreetMap Overpass for businesses of a category in a Kenyan place.",
      parameters: {
        type: "object",
        properties: {
          category: { type: "string" },
          place: { type: "string" },
        },
        required: ["category", "place"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "fetch_page",
      description: "Fetch a public, robots-allowed page and return a page id and preview.",
      parameters: {
        type: "object",
        properties: { url: { type: "string" } },
        required: ["url"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "extract_contacts",
      description: "Extract sourced contacts from a fetched page.",
      parameters: {
        type: "object",
        properties: { pageId: { type: "string" } },
        required: ["pageId"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "check_site",
      description: "Run a rule-based online presence audit on a website.",
      parameters: {
        type: "object",
        properties: { url: { type: "string" } },
        required: ["url"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "classify_intent",
      description: "Classify whether a public post is genuinely seeking the user's services.",
      parameters: {
        type: "object",
        properties: {
          text: { type: "string" },
          url: { type: "string" },
          platform: { type: "string" },
        },
        required: ["text"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "recall",
      description: "Look up existing leads and suppressions to avoid duplicates.",
      parameters: {
        type: "object",
        properties: { query: { type: "string" } },
        required: ["query"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "save_lead",
      description: "Validate, dedupe, check suppression and save a lead with sourced contacts.",
      parameters: {
        type: "object",
        properties: {
          type: { type: "string", enum: ["BUSINESS", "INTENT"] },
          name: { type: "string" },
          category: { type: "string" },
          locationText: { type: "string" },
          website: { type: "string" },
          sourceUrl: { type: "string" },
          sourceKind: { type: "string", enum: ["OSM", "PLACES", "SEARCH", "SITE", "MANUAL"] },
          findings: { type: "array", items: { type: "object" } },
          whyFit: { type: "string" },
          fitScore: { type: "number" },
          contacts: { type: "array", items: { type: "object" } },
        },
        required: ["type", "name", "sourceUrl", "sourceKind"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "draft_messages",
      description: "Draft an email and a WhatsApp message for a saved lead.",
      parameters: {
        type: "object",
        properties: { leadId: { type: "string" } },
        required: ["leadId"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "coverage_status",
      description: "Return current lead and coverage counts.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "finish",
      description: "Finish the run with a short reason.",
      parameters: {
        type: "object",
        properties: { reason: { type: "string" } },
        required: ["reason"],
      },
    },
  },
]
