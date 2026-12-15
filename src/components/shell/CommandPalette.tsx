"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  SearchIcon,
  UsersIcon,
  MessageSquarePlusIcon,
  ListChecksIcon,
  PlayCircleIcon,
  CpuIcon,
  BellPlusIcon,
  BriefcaseIcon,
} from "lucide-react"
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command"
import { useUIStore } from "@/lib/store/ui"

export function CommandPalette() {
  const router = useRouter()
  const open = useUIStore((s) => s.commandOpen)
  const setOpen = useUIStore((s) => s.setCommandOpen)
  const setQuickCaptureOpen = useUIStore((s) => s.setQuickCaptureOpen)

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setOpen(!useUIStore.getState().commandOpen)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [setOpen])

  async function run(fn: () => Promise<void> | void) {
    setOpen(false)
    await fn()
  }

  async function openLatestRun() {
    try {
      const res = await fetch("/api/runs")
      const json = await res.json()
      const latest = json.runs?.[0]
      if (!latest) {
        toast.info("No runs yet. Start a hunt first.")
        router.push("/")
        return
      }
      router.push(`/runs/${latest.id}`)
    } catch {
      toast.error("Could not open the latest run.")
    }
  }

  return (
    <CommandDialog open={open} onOpenChange={setOpen} title="Command palette" description="Move around Fynd">
      <CommandInput placeholder="Type a command or search…" />
      <CommandList>
        <CommandEmpty>No matching command.</CommandEmpty>
        <CommandGroup heading="Hunt">
          <CommandItem onSelect={() => run(() => router.push("/?autorun=businesses"))}>
            <SearchIcon strokeWidth={1.25} />
            Start a hunt
            <CommandShortcut>⌘K</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => run(() => router.push("/?autorun=buyers"))}>
            <UsersIcon strokeWidth={1.25} />
            Find buyers now
          </CommandItem>
          <CommandItem
            onSelect={() =>
              run(() => {
                setQuickCaptureOpen(true)
              })
            }
          >
            <MessageSquarePlusIcon strokeWidth={1.25} />
            Quick capture
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Go to">
          <CommandItem onSelect={() => run(() => router.push("/leads"))}>
            <ListChecksIcon strokeWidth={1.25} />
            Go to Leads
          </CommandItem>
          <CommandItem onSelect={() => run(() => router.push("/runs"))}>
            <PlayCircleIcon strokeWidth={1.25} />
            Go to Runs
          </CommandItem>
          <CommandItem onSelect={() => run(() => router.push("/watches"))}>
            <BellPlusIcon strokeWidth={1.25} />
            Go to Watches
          </CommandItem>
          <CommandItem onSelect={() => run(() => router.push("/offer"))}>
            <BriefcaseIcon strokeWidth={1.25} />
            Edit your offer
          </CommandItem>
          <CommandItem onSelect={() => run(openLatestRun)}>
            <PlayCircleIcon strokeWidth={1.25} />
            Open latest run
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Models">
          <CommandItem onSelect={() => run(() => router.push("/settings/models"))}>
            <CpuIcon strokeWidth={1.25} />
            Switch model…
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  )
}
