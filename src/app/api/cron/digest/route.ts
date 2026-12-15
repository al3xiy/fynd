import { NextResponse } from "next/server"
import { env } from "@/lib/env"
import { getApiUser } from "@/lib/auth"
import { sendAllDueDigests, sendDigestForUser } from "@/lib/digest/send"

export const maxDuration = 60

function isCron(request: Request) {
  if (!env.CRON_SECRET) return false
  return request.headers.get("authorization") === `Bearer ${env.CRON_SECRET}`
}

export async function GET(request: Request) {
  if (!isCron(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const results = await sendAllDueDigests(new Date())
  return NextResponse.json({ results })
}

export async function POST(request: Request) {
  if (isCron(request)) {
    const results = await sendAllDueDigests(new Date())
    return NextResponse.json({ results })
  }
  const user = await getApiUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const result = await sendDigestForUser(user.id, { ignoreTime: true })
  return NextResponse.json({ result })
}
