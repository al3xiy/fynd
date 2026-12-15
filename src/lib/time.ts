import { TZDate } from "@date-fns/tz"
import { format, subHours, subDays } from "date-fns"
import { BRAND } from "@/lib/brand"

export const APP_TIMEZONE = BRAND.timezone

export function nowInAppTz(date = new Date()) {
  return new TZDate(date.getTime(), APP_TIMEZONE)
}

export function appLocalDate(date = new Date()) {
  return format(nowInAppTz(date), "yyyy-MM-dd")
}

export function appLocalTime(date = new Date()) {
  return format(nowInAppTz(date), "HH:mm")
}

export function formatShortDate(date: Date | string) {
  return format(nowInAppTz(new Date(date)), "EEE d MMM")
}

export function formatDateTime(date: Date | string) {
  return format(nowInAppTz(new Date(date)), "d MMM yyyy, HH:mm")
}

export function formatTime(date: Date | string) {
  return format(nowInAppTz(new Date(date)), "HH:mm:ss")
}

export function last24Hours(now = new Date()) {
  return { from: subHours(now, 24), to: now }
}

export function daysAgo(days: number, now = new Date()) {
  return subDays(now, days)
}

export function dateKeyInTz(date: Date | string, tz = APP_TIMEZONE) {
  return format(new TZDate(new Date(date).getTime(), tz), "yyyy-MM-dd")
}

export function monthKeyInTz(date: Date | string, tz = APP_TIMEZONE) {
  return format(new TZDate(new Date(date).getTime(), tz), "yyyy-MM")
}

export function formatClock(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const pad = (n: number) => String(n).padStart(2, "0")
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`
}

export function formatDuration(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds))
  if (s < 60) return `${s}s`
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) return `${h}h ${m}m`
  return `${m}m ${sec}s`
}

export function nowMs() {
  return Date.now()
}
