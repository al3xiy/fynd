import { redirect } from "next/navigation"
import { requireUser } from "@/lib/auth"

export const metadata = { title: "Run replay" }

export default async function RunReplayPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser()
  const { id } = await params
  redirect(`/runs?run=${encodeURIComponent(id)}`)
}
