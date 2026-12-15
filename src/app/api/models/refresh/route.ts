import { NextResponse } from "next/server"
import { getApiUser } from "@/lib/auth"
import { getAllProviders, refreshProviderModels } from "@/lib/llm/registry"
import { providerStatus } from "@/lib/llm/providers"

export async function POST(request: Request) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = (await request.json().catch(() => ({}))) as { provider?: string }
  const providers = await getAllProviders()
  const targets = providers.filter(
    (p) =>
      (!body.provider || p.key === body.provider) &&
      providerStatus({
        key: p.key,
        label: p.label,
        baseUrl: p.baseUrl,
        apiKeyEnv: p.apiKeyEnv,
        enabled: p.enabled,
        supportsTools: p.supportsTools,
        supportsJson: p.supportsJson,
      }).configured
  )
  const results = []
  for (const p of targets) {
    const res = await refreshProviderModels(p.key, user.id)
    results.push({ provider: p.key, ...res })
  }
  if (results.length === 0) {
    return NextResponse.json({
      ok: false,
      error: "No providers configured with an API key",
      results: [],
    })
  }
  return NextResponse.json({ ok: results.some((r) => r.ok), results })
}
