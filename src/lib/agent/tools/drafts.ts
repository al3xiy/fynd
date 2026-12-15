import { draftMessagesSchema } from "@/lib/agent/schemas"
import { generateDraftsForLead } from "@/lib/drafts/generate"
import type { ToolContext } from "@/lib/agent/tools/types"
import { friendlyError } from "@/lib/errors"

export async function toolDraftMessages(ctx: ToolContext, rawInput: unknown) {
  const input = draftMessagesSchema.parse(rawInput)
  await ctx.emit({
    phase: "DRAFT",
    kind: "TOOL_CALL",
    message: `draft_messages · lead ${input.leadId}`,
    meta: { tool: "draft_messages", leadId: input.leadId },
  })
  let result: Awaited<ReturnType<typeof generateDraftsForLead>>
  try {
    result = await generateDraftsForLead({
      userId: ctx.userId,
      leadId: input.leadId,
      runId: ctx.runId,
      languages: input.languages,
      tone: input.tone,
      instruction: input.instruction,
      emit: ctx.emit,
    })
  } catch (err) {
    const message = friendlyError(err, "Drafts could not be saved right now.")
    await ctx.emit({
      phase: "DRAFT",
      kind: "TOOL_FAIL",
      level: "ERROR",
      message: `draft_messages · ${message}`,
      meta: { tool: "draft_messages", leadId: input.leadId, error: message, friendly: true },
    })
    return { ok: false, error: message }
  }
  if (!result.ok) {
    await ctx.emit({
      phase: "DRAFT",
      kind: "TOOL_FAIL",
      level: "ERROR",
      message: `draft_messages · lead ${input.leadId} not found`,
      meta: { tool: "draft_messages", leadId: input.leadId },
    })
  }
  return result
}
