import { redirect } from "next/navigation"
import { requireUser } from "@/lib/auth"

export const metadata = { title: "Report detail" }

export default async function ReportDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser()
  const { id } = await params
  redirect(`/reports?report=${encodeURIComponent(id)}`)
}
