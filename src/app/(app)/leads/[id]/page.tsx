import { redirect } from "next/navigation"
import { requireUser } from "@/lib/auth"

export const metadata = { title: "Lead detail" }

export default async function LeadDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser()
  const { id } = await params
  redirect(`/leads?lead=${encodeURIComponent(id)}`)
}
