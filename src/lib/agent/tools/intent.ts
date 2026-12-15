import { classifyIntent, classifyIntentHeuristic, intentSchema } from "@/lib/intent/classify"
import { classifyIntentSchema } from "@/lib/agent/schemas"
import type { ToolContext } from "@/lib/agent/tools/types"

export async function toolClassifyIntent(ctx: ToolContext, rawInput: unknown) {
  const input = classifyIntentSchema.parse(rawInput)
  await ctx.emit({
    phase: "ANALYZE",
    kind: "TOOL_CALL",
    message: `classify_intent · ${input.platform ?? "WEB"} · ${input.text.slice(0, 60)}`,
    meta: { tool: "classify_intent", platform: input.platform, url: input.url },
  })
  // Heuristic first: deterministic rejection for clear providers avoids wasting LLM calls.
  const heuristic = classifyIntentHeuristic({ text: input.text })
  if (heuristic.isProvider || (!heuristic.seeking && heuristic.score < 45)) {
    await ctx.emit({
      phase: "ANALYZE",
      kind: "TOOL_EMPTY",
      level: "EMPTY",
      message: `classify_intent · ${heuristic.isProvider ? "provider/competitor filtered" : "not a request"} · ${heuristic.reason}`,
      meta: { tool: "classify_intent", ...heuristic, filtered: heuristic.isProvider ? "provider" : "not_seeking" },
    })
    return { ok: true, ...heuristic }
  }
  try {
    // Import offer from DB lazily to keep this tool self-contained.
    const { db } = await import("@/db")
    const { offerProfiles } = await import("@/db/schema")
    const { eq } = await import("drizzle-orm")
    const [profile] = await db
      .select()
      .from(offerProfiles)
      .where(eq(offerProfiles.userId, ctx.userId))
      .limit(1)
    const offerText = profile
      ? `${profile.businessName} ${profile.offers.map((o) => `${o.name} ${o.valueProp}`).join(" ")} ${profile.targetNotes}`
      : "business websites, WhatsApp AI agents, M-Pesa reconciliation, workflow automation"
    const result = await classifyIntent({
      userId: ctx.userId,
      runId: ctx.runId,
      text: input.text,
      url: input.url,
      platform: input.platform,
      postedAt: input.postedAt,
      offerText,
      emit: ctx.emit,
    })
    const valid = intentSchema.safeParse(result)
    if (!valid.success) {
      await ctx.emit({
        phase: "ANALYZE",
        kind: "TOOL_OK",
        level: "INFO",
        message: `classify_intent · heuristic · score ${heuristic.score}`,
        meta: { tool: "classify_intent", ...heuristic },
      })
      return { ok: true, ...heuristic }
    }
    const data = valid.data
    await ctx.emit({
      phase: "ANALYZE",
      kind: data.seeking ? "TOOL_OK" : "TOOL_EMPTY",
      level: data.seeking ? "SUCCESS" : "EMPTY",
      message: `classify_intent · ${data.seeking ? "seeking" : data.isProvider ? "provider filtered" : "not seeking"} · score ${data.score} · ${data.reason}`,
      meta: { tool: "classify_intent", url: input.url, ...data },
    })
    return { ok: true, ...data }
  } catch {
    await ctx.emit({
      phase: "ANALYZE",
      kind: "TOOL_OK",
      level: "INFO",
      message: `classify_intent · heuristic fallback · score ${heuristic.score}`,
      meta: { tool: "classify_intent", ...heuristic },
    })
    return { ok: true, ...heuristic }
  }
}
