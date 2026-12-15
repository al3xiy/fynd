import { requireUser } from "@/lib/auth"
import { getLeadDetail } from "@/lib/leads/queries"
import { notFound } from "next/navigation"
import { LeadDetailClient } from "@/components/leads/LeadDetailClient"

export const metadata = { title: "Lead detail" }

export default async function LeadDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser()
  const { id } = await params
  const detail = await getLeadDetail(user.id, id)
  if (!detail) notFound()
  return <LeadDetailClient leadId={id} />
}
