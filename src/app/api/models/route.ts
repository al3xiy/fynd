import { NextResponse } from "next/server"
import { getApiUser } from "@/lib/auth"
import { db } from "@/db"
import { modelRegistry } from "@/db/schema"
import { getModelRoles, getAllProviders, getTodayUsage } from "@/lib/llm/registry"
import { providerStatus } from "@/lib/llm/providers"

export async function GET() {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const models = await db.select().from(modelRegistry)
  const roles = await getModelRoles(user.id)
  const providers = await getAllProviders()
  const usage = await getTodayUsage(user.id)
  return NextResponse.json({
    models,
    roles,
    providers: providers.map((p) => ({
      ...providerStatus({
        key: p.key,
        label: p.label,
        baseUrl: p.baseUrl,
        apiKeyEnv: p.apiKeyEnv,
        enabled: p.enabled,
        supportsTools: p.supportsTools,
        supportsJson: p.supportsJson,
      }),
    })),
    usage,
  })
}
