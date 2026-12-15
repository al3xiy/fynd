import { eq } from "drizzle-orm"
import { requireUser } from "@/lib/auth"
import { db } from "@/db"
import { offerProfiles } from "@/db/schema"
import { ensureUserDefaults } from "@/db/seed"
import { OfferClient, type OfferFormValues } from "@/components/offer/OfferClient"

export const metadata = { title: "Offer" }

export default async function OfferPage() {
  const user = await requireUser()
  await ensureUserDefaults(user.id, user.email)
  const [profile] = await db
    .select()
    .from(offerProfiles)
    .where(eq(offerProfiles.userId, user.id))
    .limit(1)
  const initial: OfferFormValues = {
    displayName: profile?.displayName ?? "",
    businessName: profile?.businessName ?? "",
    offers: (profile?.offers ?? []).map((o) => ({
      name: o.name,
      valueProp: o.valueProp,
      typicalCustomer: o.typicalCustomer ?? "",
      priceHint: o.priceHint ?? "",
    })),
    targetNotes: profile?.targetNotes ?? "",
    tone: profile?.tone ?? "warm",
    languages: profile?.languages?.length ? profile.languages : ["en"],
    signature: profile?.signature ?? "",
    defaultLocation: profile?.defaultLocation ?? "Nairobi",
  }
  return <OfferClient initial={initial} />
}
