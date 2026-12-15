"use client"

import { useState } from "react"
import {
  CheckIcon,
  ChevronDownIcon,
  LayersIcon,
  Loader2Icon,
  MapPinIcon,
  SearchIcon,
  SquareIcon,
  XIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { cn } from "@/lib/utils"
import { KENYA_LOCATIONS } from "@/fixtures/intentPhrases"

export type CategoryOption = { slug: string; name: string; group: string }

export type CommandBarState = {
  mode: "BUSINESSES" | "BUYERS" | "BOTH"
  locations: string[]
  allKenya: boolean
  categories: string[]
  focus: string
}

export function CommandBar({
  state,
  onChange,
  categoryOptions,
  onStart,
  starting,
  runActive,
  onCancel,
  typedWhat,
  disabled,
}: {
  state: CommandBarState
  onChange: (patch: Partial<CommandBarState>) => void
  categoryOptions: CategoryOption[]
  onStart: () => void
  starting: boolean
  runActive: boolean
  onCancel?: () => void
  typedWhat?: string | null
  disabled?: boolean
}) {
  const [catOpen, setCatOpen] = useState(false)
  const [locOpen, setLocOpen] = useState(false)
  const [customLocation, setCustomLocation] = useState("")
  const selectedNames = state.categories
    .map((slug) => categoryOptions.find((c) => c.slug === slug)?.name)
    .filter(Boolean) as string[]

  function addLocation(loc: string) {
    const clean = loc.trim()
    if (!clean) return
    if (clean.toLowerCase() === "all kenya") {
      onChange({ allKenya: true, locations: [] })
      return
    }
    if (!state.locations.some((l) => l.toLowerCase() === clean.toLowerCase())) {
      onChange({ allKenya: false, locations: [...state.locations, clean] })
    }
  }

  return (
    <section
      aria-label="Hunt command bar"
      className="rounded-xl border border-hairline bg-white p-3 sm:p-4"
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs
            value={state.mode}
            onValueChange={(v) => onChange({ mode: v as CommandBarState["mode"] })}
          >
            <TabsList aria-label="Hunt mode">
              <TabsTrigger value="BUSINESSES">Find businesses</TabsTrigger>
              <TabsTrigger value="BUYERS">Find buyers</TabsTrigger>
              <TabsTrigger value="BOTH">Both</TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="flex items-center gap-2">
            {runActive && onCancel && (
              <Button variant="outline" size="sm" onClick={onCancel} className="border-hairline">
                <SquareIcon strokeWidth={1.25} className="size-3.5" />
                Cancel
              </Button>
            )}
            <Button
              data-agent-target="start-button"
              size="sm"
              onClick={onStart}
              disabled={starting || runActive || disabled}
              className="min-w-[92px]"
            >
              {starting ? (
                <Loader2Icon className="size-3.5 animate-spin" />
              ) : (
                <SearchIcon strokeWidth={1.25} className="size-3.5" />
              )}
              {runActive ? "Running…" : "Start"}
            </Button>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-[1.2fr_1fr_1.4fr]">
          <div className="space-y-1.5">
            <Label className="font-label">Where</Label>
            <div
              data-agent-target="where-field"
              className={cn(
                "flex min-h-8 flex-wrap items-center gap-1.5 rounded-lg border border-hairline bg-white px-2 py-1",
                state.allKenya && "border-brand/40"
              )}
            >
              {state.allKenya ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand/5 px-2 py-0.5 text-xs text-brand">
                  All Kenya
                  <button
                    type="button"
                    aria-label="Remove All Kenya"
                    onClick={() => onChange({ allKenya: false })}
                  >
                    <XIcon strokeWidth={1.25} className="size-3" />
                  </button>
                </span>
              ) : (
                state.locations.map((loc) => (
                  <span
                    key={loc}
                    className="inline-flex items-center gap-1 rounded-full border border-hairline bg-wash px-2 py-0.5 text-xs text-ink-2"
                  >
                    {loc}
                    <button
                      type="button"
                      aria-label={`Remove ${loc}`}
                      onClick={() =>
                        onChange({ locations: state.locations.filter((l) => l !== loc) })
                      }
                    >
                      <XIcon strokeWidth={1.25} className="size-3" />
                    </button>
                  </span>
                ))
              )}
              <Popover open={locOpen} onOpenChange={setLocOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-xs text-ink-3 hover:text-ink"
                  >
                    <MapPinIcon strokeWidth={1.25} className="size-3" />
                    {state.locations.length || state.allKenya ? "Add" : "Choose place"}
                    <ChevronDownIcon strokeWidth={1.25} className="size-3" />
                  </button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-64 p-0">
                  <Command>
                    <CommandInput placeholder="Search or add a place…" />
                    <div className="flex gap-1 border-b border-hairline p-2">
                      <Input
                        value={customLocation}
                        onChange={(e) => setCustomLocation(e.target.value)}
                        placeholder="Custom town"
                        className="h-7 text-xs"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault()
                            addLocation(customLocation)
                            setCustomLocation("")
                            setLocOpen(false)
                          }
                        }}
                      />
                      <Button
                        size="xs"
                        variant="outline"
                        type="button"
                        onClick={() => {
                          addLocation(customLocation)
                          setCustomLocation("")
                          setLocOpen(false)
                        }}
                      >
                        Add
                      </Button>
                    </div>
                    <CommandList>
                      <CommandEmpty>No place found.</CommandEmpty>
                      <CommandGroup heading="Kenya">
                        <CommandItem
                          value="All Kenya"
                          onSelect={() => {
                            addLocation("All Kenya")
                            setLocOpen(false)
                          }}
                        >
                          <CheckIcon
                            strokeWidth={1.25}
                            className={cn("size-3.5", state.allKenya ? "opacity-100" : "opacity-0")}
                          />
                          All Kenya
                        </CommandItem>
                        {KENYA_LOCATIONS.map((loc) => (
                          <CommandItem
                            key={loc}
                            value={loc}
                            onSelect={() => {
                              addLocation(loc)
                              setLocOpen(false)
                            }}
                          >
                            <CheckIcon
                              strokeWidth={1.25}
                              className={cn(
                                "size-3.5",
                                state.locations.includes(loc) ? "opacity-100" : "opacity-0"
                              )}
                            />
                            {loc}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="font-label">What</Label>
            <Popover open={catOpen} onOpenChange={setCatOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  data-agent-target="what-field"
                  className={cn(
                    "flex h-8 w-full items-center justify-between gap-2 rounded-lg border border-hairline bg-white px-2.5 text-left text-sm text-ink transition-colors hover:border-ink-3/40",
                    typedWhat && "border-brand/50"
                  )}
                >
                  <span className="flex min-w-0 items-center gap-1.5 truncate">
                    <LayersIcon strokeWidth={1.25} className="size-3.5 shrink-0 text-ink-3" />
                    {typedWhat ? (
                      <span className="truncate text-brand">
                        {typedWhat}
                        <span className="ml-0.5 inline-block h-3.5 w-px animate-pulse bg-brand align-middle motion-reduce:hidden" />
                      </span>
                    ) : selectedNames.length > 0 ? (
                      <span className="truncate">{selectedNames.join(", ")}</span>
                    ) : (
                      <span className="text-ink-2">Any business</span>
                    )}
                  </span>
                  <ChevronDownIcon strokeWidth={1.25} className="size-3.5 shrink-0 text-ink-3" />
                </button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-80 p-0">
                <Command>
                  <CommandInput placeholder="Find a category…" />
                  <CommandList className="max-h-72">
                    <CommandEmpty>No category found.</CommandEmpty>
                    <CommandGroup heading={state.categories.length ? `${state.categories.length} selected` : "Categories"}>
                      <CommandItem
                        value="Any business"
                        onSelect={() => onChange({ categories: [] })}
                      >
                        <CheckIcon
                          strokeWidth={1.25}
                          className={cn("size-3.5", state.categories.length === 0 ? "opacity-100" : "opacity-0")}
                        />
                        Any business
                      </CommandItem>
                      {categoryOptions.map((c) => (
                        <CommandItem
                          key={c.slug}
                          value={`${c.name} ${c.group} ${c.slug}`}
                          onSelect={() => {
                            if (state.categories.includes(c.slug)) {
                              onChange({ categories: state.categories.filter((s) => s !== c.slug) })
                            } else {
                              onChange({ categories: [...state.categories, c.slug] })
                            }
                          }}
                        >
                          <CheckIcon
                            strokeWidth={1.25}
                            className={cn(
                              "size-3.5",
                              state.categories.includes(c.slug) ? "opacity-100" : "opacity-0"
                            )}
                          />
                          <span className="flex-1 truncate">{c.name}</span>
                          <span className="text-[10px] text-ink-3">{c.group}</span>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="focus-input" className="font-label">
              Focus (optional)
            </Label>
            <Input
              id="focus-input"
              value={state.focus}
              onChange={(e) => onChange({ focus: e.target.value })}
              placeholder="e.g. bakeries with no website"
              maxLength={300}
            />
          </div>
        </div>
      </div>
    </section>
  )
}
