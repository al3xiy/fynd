import type { EmitEventInput } from "@/lib/engine/events"

export type ToolContext = {
  runId: string
  userId: string
  emit: (event: EmitEventInput) => Promise<void>
}
