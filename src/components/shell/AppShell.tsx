"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  AlertTriangleIcon,
  BellPlusIcon,
  FileTextIcon,
  BriefcaseIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CpuIcon,
  GaugeIcon,
  HistoryIcon,
  ListChecksIcon,
  LogOutIcon,
  MailIcon,
  MenuIcon,
  PanelLeftIcon,
  SearchIcon,
  SettingsIcon,
  SparklesIcon,
  UserIcon,
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { AgentStatusPill } from "@/components/shell/AgentStatusPill"
import { MusicPlayer } from "@/components/shell/MusicPlayer"
import { CommandPalette } from "@/components/shell/CommandPalette"
import { QuickCaptureDialog } from "@/components/shell/QuickCaptureDialog"
import { useUIStore } from "@/lib/store/ui"
import { signOut } from "@/lib/auth-client"
import { BRAND } from "@/lib/brand"

type NavItem = {
  href: string
  label: string
  icon: typeof SearchIcon
  children?: Array<{ href: string; label: string; icon: typeof SearchIcon }>
}

const NAV: NavItem[] = [
  { href: "/", label: "Agent", icon: SparklesIcon },
  { href: "/leads", label: "Leads", icon: ListChecksIcon },
  { href: "/runs", label: "Runs", icon: HistoryIcon },
  { href: "/reports", label: "Reports", icon: FileTextIcon },
  { href: "/errors", label: "Errors", icon: AlertTriangleIcon },
  { href: "/watches", label: "Watches", icon: BellPlusIcon },
  { href: "/offer", label: "Offer", icon: BriefcaseIcon },
  {
    href: "/settings",
    label: "Settings",
    icon: SettingsIcon,
    children: [
      { href: "/settings/models", label: "Models", icon: CpuIcon },
      { href: "/settings/limits", label: "Metrics", icon: GaugeIcon },
      { href: "/digest/preview", label: "Digest preview", icon: MailIcon },
    ],
  },
]

const BREADCRUMBS: Record<string, string> = {
  "/": "Agent",
  "/leads": "Leads",
  "/runs": "Runs",
  "/reports": "Reports",
  "/errors": "Errors",
  "/watches": "Watches",
  "/offer": "Offer",
  "/settings": "Settings",
  "/settings/models": "Models",
  "/settings/limits": "Metrics",
  "/digest/preview": "Digest preview",
}

function breadcrumbFor(pathname: string) {
  if (pathname.startsWith("/leads/")) return { parent: "Leads", current: "Lead detail" }
  if (pathname.startsWith("/runs/")) return { parent: "Runs", current: "Run replay" }
  if (pathname.startsWith("/reports/")) return { parent: "Reports", current: "Report detail" }
  if (BREADCRUMBS[pathname]) return { parent: null, current: BREADCRUMBS[pathname] }
  return { parent: null, current: "Fynd" }
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()
  const router = useRouter()
  const collapsed = !useUIStore((s) => s.sidebarOpen)
  const setSidebarOpen = useUIStore((s) => s.setSidebarOpen)

  async function handleSignOut() {
    try {
      await signOut()
      router.push("/sign-in")
    } catch {
      toast.error("Could not sign out.")
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className={cn("flex h-14 items-center border-b border-hairline px-4", collapsed && "justify-center px-2")}>
        <Link href="/" onClick={onNavigate} className="flex items-center gap-2">
          <span className="font-serif text-[22px] font-normal leading-none tracking-tight text-ink">
            {BRAND.name}
          </span>
          <span className="mt-0.5 size-1.5 rounded-full bg-brand" aria-hidden />
        </Link>
      </div>
      <nav className="flex-1 overflow-y-auto px-2 py-3" aria-label="Primary">
        <ul className="space-y-0.5">
          {NAV.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href || pathname.startsWith(`${item.href}/`)
            const Icon = item.icon
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  title={collapsed ? item.label : undefined}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm transition-colors",
                    active
                      ? "bg-brand/45 font-medium text-damson"
                      : "text-ink-2 hover:bg-wash hover:text-ink",
                    collapsed && "justify-center px-0"
                  )}
                >
                  <Icon
                    strokeWidth={1.25}
                    className={cn("size-4 shrink-0", active ? "text-damson" : "text-ink-3")}
                  />
                  {!collapsed && <span>{item.label}</span>}
                </Link>
                {item.children && !collapsed && (
                  <ul className="mt-0.5 ml-5 space-y-0.5 border-l border-hairline pl-2">
                    {item.children.map((child) => {
                      const childActive = pathname === child.href
                      const ChildIcon = child.icon
                      return (
                        <li key={child.href}>
                          <Link
                            href={child.href}
                            onClick={onNavigate}
                            className={cn(
                              "flex items-center gap-2 rounded-md px-2 py-1 text-[13px] transition-colors",
                              childActive ? "text-ink" : "text-ink-3 hover:text-ink"
                            )}
                          >
                            <ChildIcon strokeWidth={1.25} className="size-3.5" />
                            {child.label}
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>
      </nav>
      <div className="border-t border-hairline p-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              className={cn(
                "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-ink-2 transition-colors hover:bg-wash",
                collapsed && "justify-center px-0"
              )}
            >
              <Avatar className="size-6 border border-hairline">
                <AvatarFallback className="bg-wash text-[10px] font-normal text-ink-2">
                  <UserIcon strokeWidth={1.25} className="size-3" />
                </AvatarFallback>
              </Avatar>
              {!collapsed && <span className="truncate text-[13px]">Account</span>}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-48">
            <DropdownMenuLabel className="font-normal text-ink-3">My account</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/settings">
                <SettingsIcon strokeWidth={1.25} /> Settings
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/offer">
                <BriefcaseIcon strokeWidth={1.25} /> Offer profile
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={handleSignOut}>
              <LogOutIcon strokeWidth={1.25} /> Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <button
          type="button"
          onClick={() => setSidebarOpen(!useUIStore.getState().sidebarOpen)}
          className="mt-1 hidden w-full items-center justify-center rounded-lg py-1.5 text-ink-3 transition-colors hover:bg-wash hover:text-ink lg:flex"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? (
            <ChevronRightIcon strokeWidth={1.25} className="size-4" />
          ) : (
            <ChevronLeftIcon strokeWidth={1.25} className="size-4" />
          )}
        </button>
      </div>
    </div>
  )
}

export function AppShell({
  children,
  initialAnimationSpeed = "1x",
}: {
  children: React.ReactNode
  initialAnimationSpeed?: "1x" | "2x" | "off"
}) {
  const pathname = usePathname()
  const [mobileOpen, setMobileOpen] = useState(false)
  const setCommandOpen = useUIStore((s) => s.setCommandOpen)
  const setAnimationSpeed = useUIStore((s) => s.setAnimationSpeed)
  const sidebarOpen = useUIStore((s) => s.sidebarOpen)
  const crumb = breadcrumbFor(pathname)

  useEffect(() => {
    setAnimationSpeed(initialAnimationSpeed)
  }, [initialAnimationSpeed, setAnimationSpeed])

  return (
    <div className="flex min-h-screen bg-paper">
      <aside
        className={cn(
          "hidden shrink-0 border-r border-hairline bg-vellum lg:block",
          sidebarOpen ? "w-[232px]" : "w-[64px]"
        )}
      >
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-[260px] p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SidebarContent onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-hairline bg-vellum/95 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <Button
              variant="ghost"
              size="icon-sm"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <MenuIcon strokeWidth={1.25} />
            </Button>
            <PanelLeftIcon strokeWidth={1.25} className="hidden size-4 text-ink-3 lg:block" />
            {crumb.parent ? (
              <span className="flex min-w-0 items-center gap-1.5 text-ink-3">
                <Link href={crumb.parent === "Leads" ? "/leads" : crumb.parent === "Reports" ? "/reports" : "/runs"} className="hover:text-ink">
                  {crumb.parent}
                </Link>
                <span aria-hidden>/</span>
                <span className="truncate text-ink">{crumb.current}</span>
              </span>
            ) : (
              <span className="text-ink">{crumb.current}</span>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            <MusicPlayer />
            <AgentStatusPill />
            <Button
              variant="outline"
              size="sm"
              className="hidden gap-1.5 border-hairline text-xs text-ink-3 sm:inline-flex"
              onClick={() => setCommandOpen(true)}
            >
              <SearchIcon strokeWidth={1.25} className="size-3.5" />
              <span>Search</span>
              <kbd className="mono ml-1 rounded border border-hairline bg-wash px-1 text-[10px] text-ink-3">
                ⌘K
              </kbd>
            </Button>
          </div>
        </header>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
      <CommandPalette />
      <QuickCaptureDialog />
    </div>
  )
}
