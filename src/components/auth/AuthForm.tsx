"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"
import { ArrowRightIcon, Loader2Icon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { signIn, signUp } from "@/lib/auth-client"
import { BRAND } from "@/lib/brand"

const schema = z.object({
  name: z.string().optional(),
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
})
type FormValues = z.infer<typeof schema>

export function AuthForm({ mode, googleEnabled }: { mode: "sign-in" | "sign-up"; googleEnabled: boolean }) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const isSignUp = mode === "sign-up"
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", email: "", password: "" },
  })

  async function onSubmit(values: FormValues) {
    setLoading(true)
    try {
      const result = isSignUp
        ? await signUp.email({
            name: values.name?.trim() || values.email.split("@")[0],
            email: values.email,
            password: values.password,
          })
        : await signIn.email({ email: values.email, password: values.password })
      if (result.error) {
        toast.error(result.error.message ?? "Could not sign you in.")
        return
      }
      toast.success(isSignUp ? "Account created." : "Welcome back.")
      router.push("/")
      router.refresh()
    } catch {
      toast.error("Network error. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  async function onGoogle() {
    const result = await signIn.social({ provider: "google", callbackURL: "/" })
    if (result?.error) toast.error(result.error.message ?? "Google sign-in failed.")
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="space-y-2 pb-2">
        <Link href="/" className="inline-flex items-center gap-2 text-ink">
          <span className="font-serif text-2xl leading-none">{BRAND.name}</span>
          <span className="size-1.5 rounded-full bg-brand" />
        </Link>
        <h1 className="pt-3 font-serif text-3xl font-light tracking-tight">
          {isSignUp ? "Create your workspace" : "Sign in"}
        </h1>
        <CardDescription className="text-ink-2">
          {isSignUp
            ? "One calm place to find businesses and buyers you can help."
            : "Pick up where you left off."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5 pt-4">
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {isSignUp && (
            <div className="space-y-1.5">
              <Label htmlFor="name" className="font-label">
                Name
              </Label>
              <Input id="name" autoComplete="name" placeholder="Alex Njoroge" {...form.register("name")} />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="email" className="font-label">
              Email
            </Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              aria-invalid={Boolean(form.formState.errors.email)}
              {...form.register("email")}
            />
            {form.formState.errors.email && (
              <p className="text-xs text-error">{form.formState.errors.email.message}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password" className="font-label">
              Password
            </Label>
            <Input
              id="password"
              type="password"
              autoComplete={isSignUp ? "new-password" : "current-password"}
              placeholder="At least 8 characters"
              aria-invalid={Boolean(form.formState.errors.password)}
              {...form.register("password")}
            />
            {form.formState.errors.password && (
              <p className="text-xs text-error">{form.formState.errors.password.message}</p>
            )}
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? <Loader2Icon className="size-4 animate-spin" /> : null}
            {isSignUp ? "Create account" : "Sign in"}
            {!loading && <ArrowRightIcon strokeWidth={1.25} className="size-4" />}
          </Button>
        </form>

        {googleEnabled && (
          <>
            <div className="flex items-center gap-3 text-xs text-ink-3">
              <span className="h-px flex-1 bg-hairline" />
              or
              <span className="h-px flex-1 bg-hairline" />
            </div>
            <Button type="button" variant="outline" className="w-full" onClick={onGoogle}>
              Continue with Google
            </Button>
          </>
        )}

        <p className="text-center text-sm text-ink-3">
          {isSignUp ? "Already have an account? " : "New to " + BRAND.name + "? "}
          <Link href={isSignUp ? "/sign-in" : "/sign-up"} className="text-brand underline-offset-4 hover:underline">
            {isSignUp ? "Sign in" : "Create one"}
          </Link>
        </p>
      </CardContent>
    </Card>
  )
}
