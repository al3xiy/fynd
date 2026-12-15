"use client"

import { useQuery } from "@tanstack/react-query"
import { toast } from "sonner"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Button } from "@/components/ui/button"
import { LeadDetailView } from "@/components/leads/LeadDetailView"
import type { LeadDTO } from "@/components/leads/types"

export function LeadDrawer({
  leadId,
  onClose,
}: {
  leadId: string | null
  onClose: () => void
}) {
  const { data, isLoading, isError, refetch } = useQuery<{ lead: LeadDTO }>({
    queryKey: ["lead", leadId],
    queryFn: async () => {
      const res = await fetch(`/api/leads/${leadId}`)
      if (!res.ok) throw new Error(res.status === 404 ? "This lead is not available (it may be suppressed)." : "Could not load lead.")
      return res.json()
    },
    enabled: Boolean(leadId),
    staleTime: 0,
  })

  return (
    <Sheet open={Boolean(leadId)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto p-5 sm:max-w-xl sm:p-6">
        <SheetHeader className="sr-only">
          <SheetTitle>Lead detail</SheetTitle>
        </SheetHeader>
        {isLoading && (
          <div className="space-y-4">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        )}
        {isError && (
          <div className="space-y-3 py-12 text-center">
            <p className="text-sm text-ink-2">This lead could not be loaded.</p>
            <div className="flex justify-center gap-2">
              <Button size="sm" variant="outline" className="border-hairline" onClick={() => refetch()}>
                Retry
              </Button>
              <Button size="sm" variant="ghost" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        )}
        {data?.lead && (
          <LeadDetailView
            lead={data.lead}
            onChanged={() => {
              void refetch()
            }}
            onSuppressed={() => {
              toast.success("Lead hidden from results.")
              onClose()
            }}
            onDeleted={() => {
              onClose()
            }}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}
