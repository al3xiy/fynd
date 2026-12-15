import { eq } from "drizzle-orm"
import { requireUser } from "@/lib/auth"
import { db } from "@/db"
import { userSettings } from "@/db/schema"
import { ensureUserDefaults } from "@/db/seed"
import { AppShell } from "@/components/shell/AppShell"

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser()
  await ensureUserDefaults(user.id, user.email)
  const [settings] = await db
    .select({ animationSpeed: userSettings.animationSpeed })
    .from(userSettings)
    .where(eq(userSettings.userId, user.id))
    .limit(1)
  return <AppShell initialAnimationSpeed={settings?.animationSpeed ?? "1x"}>{children}</AppShell>
}
