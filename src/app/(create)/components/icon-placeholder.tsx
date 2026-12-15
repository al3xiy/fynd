import type { ComponentProps } from "react"
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  SearchIcon,
  TriangleAlertIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react"

const map: Record<string, LucideIcon> = {
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  SearchIcon,
  TriangleAlertIcon,
  XIcon,
}

export function IconPlaceholder({
  lucide,
  tabler: _tabler,
  hugeicons: _hugeicons,
  phosphor: _phosphor,
  remixicon: _remixicon,
  className,
  ...props
}: {
  lucide?: string
  tabler?: string
  hugeicons?: string
  phosphor?: string
  remixicon?: string
} & ComponentProps<"svg">) {
  void _tabler
  void _hugeicons
  void _phosphor
  void _remixicon
  const Icon = (lucide && map[lucide]) || CircleCheckIcon
  return <Icon strokeWidth={1.25} className={className} {...props} />
}
