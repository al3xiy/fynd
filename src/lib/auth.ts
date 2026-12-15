import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { nextCookies } from "better-auth/next-js"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { db } from "@/db"
import { account, session, user, verification } from "@/db/schema"
import { env, featureFlags } from "@/lib/env"

export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user, session, account, verification },
  }),
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
    minPasswordLength: 8,
  },
  socialProviders: featureFlags.googleOAuth
    ? {
        google: {
          clientId: env.GOOGLE_CLIENT_ID!,
          clientSecret: env.GOOGLE_CLIENT_SECRET!,
        },
      }
    : undefined,
  trustedOrigins: [env.BETTER_AUTH_URL, env.NEXT_PUBLIC_APP_URL].filter(
    (v, i, arr) => Boolean(v) && arr.indexOf(v) === i
  ) as string[],
  plugins: [nextCookies()],
})

export type SessionUser = {
  id: string
  name: string
  email: string
  image?: string | null
}

export async function getSession() {
  return auth.api.getSession({ headers: await headers() })
}

export async function requireUser(): Promise<SessionUser> {
  const result = await getSession()
  if (!result?.user) redirect("/sign-in")
  return {
    id: result.user.id,
    name: result.user.name,
    email: result.user.email,
    image: result.user.image ?? null,
  }
}

export async function getApiUser(): Promise<SessionUser | null> {
  const result = await getSession()
  if (!result?.user) return null
  return {
    id: result.user.id,
    name: result.user.name,
    email: result.user.email,
    image: result.user.image ?? null,
  }
}
