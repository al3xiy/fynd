import { NextResponse } from "next/server"
import { z } from "zod"
import { getApiUser } from "@/lib/auth"
import { testModel } from "@/lib/llm/registry"

const schema = z.object({
  provider: z.string().min(1).max(60),
  modelId: z.string().min(1).max(200),
})

export async function POST(request: Request) {
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = await request.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: "Invalid payload" }, { status: 400 })
  const result = await testModel(parsed.data.provider, parsed.data.modelId)
  return NextResponse.json(result)
}
