import { Suspense } from "react"
import { LeadsClient } from "@/components/leads/LeadsClient"
import { Skeleton } from "@/components/ui/skeleton"

export const metadata = { title: "Leads" }

export default function LeadsPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full space-y-4 px-4 py-5 sm:px-6 lg:px-7">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <LeadsClient />
    </Suspense>
  )
}
