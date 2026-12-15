"use client"

import { Toaster as Sonner, type ToasterProps } from "sonner"
import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react"

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="light"
      position="top-right"
      className="toaster group"
      icons={{
        success: <CircleCheckIcon strokeWidth={1.25} className="size-4" />,
        info: <InfoIcon strokeWidth={1.25} className="size-4" />,
        warning: <TriangleAlertIcon strokeWidth={1.25} className="size-4" />,
        error: <OctagonXIcon strokeWidth={1.25} className="size-4" />,
        loading: <Loader2Icon strokeWidth={1.25} className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "12px",
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
