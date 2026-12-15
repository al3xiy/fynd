import { redirect } from "next/navigation"
import { getSession } from "@/lib/auth"
import { featureFlags } from "@/lib/env"
import { AuthForm } from "@/components/auth/AuthForm"

export const metadata = { title: "Sign in" }

export default async function SignInPage() {
  const session = await getSession()
  if (session?.user) redirect("/")
  return <AuthForm mode="sign-in" googleEnabled={featureFlags.googleOAuth} />
}
