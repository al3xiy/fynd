import { eq } from "drizzle-orm"
import { db } from "@/db"
import { appSettings } from "@/db/schema"

export async function isKillSwitchPaused(): Promise<boolean> {
  const rows = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, "kill_switch"))
    .limit(1)
    .catch(() => [])
  const value = rows[0]?.value as { paused?: boolean } | undefined
  return Boolean(value?.paused)
}

export async function setKillSwitch(paused: boolean) {
  await db
    .insert(appSettings)
    .values({ key: "kill_switch", value: { paused }, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: { value: { paused }, updatedAt: new Date() },
    })
}
