import { z } from "zod"

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DIRECT_URL: z.string().optional(),
  BETTER_AUTH_SECRET: z.string().min(16, "BETTER_AUTH_SECRET must be at least 16 chars"),
  BETTER_AUTH_URL: z.string().optional(),
  NEXT_PUBLIC_APP_URL: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GROQ_API_KEY: z.string().optional(),
  OPENROUTER_API_KEY: z.string().optional(),
  OLLAMA_BASE_URL: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default("Fynd <onboarding@resend.dev>"),
  OWNER_EMAIL: z.string().optional(),
  CRON_SECRET: z.string().optional(),
  TAVILY_API_KEY: z.string().optional(),
  SERPER_API_KEY: z.string().optional(),
  EXA_API_KEY: z.string().optional(),
  GOOGLE_PLACES_API_KEY: z.string().optional(),
  ENABLE_GOOGLE_PLACES: z
    .string()
    .optional()
    .transform((v) => v === "true"),
})

const parsed = schema.safeParse(process.env)
if (!parsed.success) {
  console.error("Invalid environment variables:", parsed.error.flatten().fieldErrors)
  throw new Error("Invalid environment variables")
}

const raw = parsed.data
const localUrl = "http://localhost:3000"
const appUrl = raw.BETTER_AUTH_URL || raw.NEXT_PUBLIC_APP_URL || localUrl
const directUrl =
  raw.DIRECT_URL && !raw.DIRECT_URL.startsWith("#") ? raw.DIRECT_URL : raw.DATABASE_URL

export const env = {
  ...raw,
  DIRECT_URL: directUrl,
  BETTER_AUTH_URL: appUrl,
  NEXT_PUBLIC_APP_URL: raw.NEXT_PUBLIC_APP_URL || appUrl,
  CRON_SECRET: raw.CRON_SECRET || "",
  EMAIL_FROM: raw.EMAIL_FROM || "Fynd <onboarding@resend.dev>",
  OWNER_EMAIL: raw.OWNER_EMAIL || "",
} as const

export type Env = typeof env

export const featureFlags = {
  groq: Boolean(env.GROQ_API_KEY),
  openrouter: Boolean(env.OPENROUTER_API_KEY),
  ollama: Boolean(env.OLLAMA_BASE_URL),
  resend: Boolean(env.RESEND_API_KEY),
  tavily: Boolean(env.TAVILY_API_KEY),
  serper: Boolean(env.SERPER_API_KEY),
  exa: Boolean(env.EXA_API_KEY),
  googlePlaces: Boolean(env.GOOGLE_PLACES_API_KEY && env.ENABLE_GOOGLE_PLACES),
  googleOAuth: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
  cron: Boolean(env.CRON_SECRET),
} as const
