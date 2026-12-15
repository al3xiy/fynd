import { draftMessagesSchema } from "@/lib/agent/schemas"
import { generateDraftsForLead } from "@/lib/drafts/generate"
import type { ToolContext } from "@/lib/agent/tools/types"

export async function toolDraftMessages(ctx: ToolContext, rawInput: unknown) {
  const input = draftMessagesSchema.parse(rawInput)
  await ctx.emit({
    phase: "DRAFT",
    kind: "TOOL_CALL",
    message: `draft_messages · lead ${input.leadId}`,
    meta: { tool: "draft_messages", leadId: input.leadId },
  })
  const result = await generateDraftsForLead({
    userId: ctx.userId,
    leadId: input.leadId,
    runId: ctx.runId,
    languages: input.languages,
    tone: input.tone,
    instruction: input.instruction,
    emit: ctx.emit,
  })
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
