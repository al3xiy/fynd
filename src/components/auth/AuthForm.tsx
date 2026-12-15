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
    <div className="w-full max-w-xl">
      <p className="font-label mb-4 text-damson">
        {isSignUp ? `Start with ${BRAND.name}` : `Sign in to ${BRAND.name}`}
      </p>
      <h1 className="font-serif text-4xl font-normal leading-[1.08] tracking-tight text-damson sm:text-5xl">
        {isSignUp ? "Create your workspace" : "Welcome back."}
      </h1>
      <p className="mt-4 max-w-md text-base leading-relaxed text-ink-2">
        {isSignUp
          ? "Set up your offer, choose where to look, and let the agent find businesses and buyers you can help."
          : "Pick up your leads, drafts and watches where you left off."}
      </p>

      <div className="mt-8 flex flex-wrap gap-2 text-[11px] font-medium text-damson">
        <span className="rounded-full border border-damson/20 bg-chartreuse/50 px-3 py-1">Sourced contacts</span>
        <span className="rounded-full border border-damson/20 bg-vellum px-3 py-1">Manual send only</span>
        <span className="rounded-full border border-damson/20 bg-vellum px-3 py-1">Built for Kenya</span>
      </div>

      <form onSubmit={form.handleSubmit(onSubmit)} className="mt-8 space-y-5" noValidate>
        {isSignUp && (
          <div className="space-y-2">
            <Label htmlFor="name" className="font-label">
              Name
            </Label>
            <Input
              id="name"
              autoComplete="name"
              placeholder="Alex Njoroge"
              className="h-11 text-base"
              {...form.register("name")}
            />
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor="email" className="font-label">
            Work email
          </Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@company.co.ke"
            className="h-11 text-base"
            aria-invalid={Boolean(form.formState.errors.email)}
            {...form.register("email")}
          />
          {form.formState.errors.email && (
            <p className="text-xs font-medium text-error">{form.formState.errors.email.message}</p>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="password" className="font-label">
            Password
          </Label>
          <Input
            id="password"
            type="password"
            autoComplete={isSignUp ? "new-password" : "current-password"}
            placeholder="At least 8 characters"
            className="h-11 text-base"
            aria-invalid={Boolean(form.formState.errors.password)}
            {...form.register("password")}
          />
          {form.formState.errors.password && (
            <p className="text-xs font-medium text-error">{form.formState.errors.password.message}</p>
          )}
        </div>
        <Button type="submit" className="h-11 w-full text-[15px]" disabled={loading}>
          {loading ? <Loader2Icon className="size-4 animate-spin" /> : null}
          {isSignUp ? "Create my workspace" : "Sign in to Fynd"}
          {!loading && <ArrowRightIcon strokeWidth={1.5} className="size-4" />}
        </Button>
      </form>

      {googleEnabled && (
        <>
          <div className="my-6 flex items-center gap-3 text-xs text-ink-3">
            <span className="h-px flex-1 bg-hairline" />
            or continue with
            <span className="h-px flex-1 bg-hairline" />
          </div>
          <Button type="button" variant="outline" className="h-11 w-full" onClick={onGoogle}>
            Continue with Google
          </Button>
        </>
      )}

      <p className="mt-8 text-sm text-ink-2">
        {isSignUp ? "Already have an account? " : `New to ${BRAND.name}? `}
        <Link
          href={isSignUp ? "/sign-in" : "/sign-up"}
          className="font-medium text-damson underline decoration-chartreuse decoration-2 underline-offset-4 hover:text-ink-2"
        >
          {isSignUp ? "Sign in" : "Create your workspace"}
        </Link>
      </p>
    </div>
  )
}
