import { redirect } from "next/navigation"
import { getSession } from "@/lib/auth"
import { featureFlags } from "@/lib/env"
import { AuthForm } from "@/components/auth/AuthForm"

export const metadata = { title: "Create account" }

export default async function SignUpPage() {
  const session = await getSession()
  if (session?.user) redirect("/")
  return <AuthForm mode="sign-up" googleEnabled={featureFlags.googleOAuth} />
}
