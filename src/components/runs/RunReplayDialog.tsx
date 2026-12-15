"use client"

import { useQuery } from "@tanstack/react-query"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { RunReplayClient } from "@/components/stage/RunReplayClient"
import type { StageEvent, StageRun } from "@/components/stage/types"

export function RunReplayDialog({
  runId,
  initialSpeed,
  onClose,
  onDeleted,
}: {
  runId: string | null
  initialSpeed: "1x" | "2x" | "off"
  onClose: () => void
  onDeleted: () => void
}) {
  const { data, isLoading, isError, refetch } = useQuery<{ run: StageRun; events: StageEvent[] }>({
    queryKey: ["run-replay", runId],
    queryFn: async () => {
      const res = await fetch(`/api/runs/${runId}`)
      if (!res.ok) {
        throw new Error(res.status === 404 ? "This run is no longer available." : "Could not load this run.")
      }
      const json = await res.json()
      return {
        run: json.run as StageRun,
        events: (json.events as StageEvent[]).map((event) => ({
          ...event,
          meta: event.meta ?? {},
        })),
      }
    },
    enabled: Boolean(runId),
    staleTime: 0,
  })

  return (
    <Dialog open={Boolean(runId)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] w-[calc(100vw-2rem)]! overflow-y-auto p-4 sm:max-w-6xl! sm:p-6">
        <DialogHeader className="sr-only">
          <DialogTitle>Run replay</DialogTitle>
          <DialogDescription>Replay the run stage, inspect its event log and manage the run.</DialogDescription>
        </DialogHeader>
        {isLoading && (
          <div className="space-y-4 p-1">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-9 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-48 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        )}
        {isError && (
          <div className="space-y-3 py-12 text-center">
            <p className="text-sm text-ink-2">This run could not be loaded.</p>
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
        {data && (
          <RunReplayClient
            run={data.run}
            events={data.events}
            initialSpeed={initialSpeed}
            embedded
            onDeleted={onDeleted}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
