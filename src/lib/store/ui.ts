"use client"

import { create } from "zustand"

type UIState = {
  commandOpen: boolean
  quickCaptureOpen: boolean
  sidebarOpen: boolean
  animationSpeed: "1x" | "2x" | "off"
  setCommandOpen: (open: boolean) => void
  setQuickCaptureOpen: (open: boolean) => void
  setSidebarOpen: (open: boolean) => void
  setAnimationSpeed: (speed: "1x" | "2x" | "off") => void
}

export const useUIStore = create<UIState>((set) => ({
  commandOpen: false,
  quickCaptureOpen: false,
  sidebarOpen: true,
  animationSpeed: "1x",
  setCommandOpen: (commandOpen) => set({ commandOpen }),
  setQuickCaptureOpen: (quickCaptureOpen) => set({ quickCaptureOpen }),
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
  setAnimationSpeed: (animationSpeed) => set({ animationSpeed }),
}))
