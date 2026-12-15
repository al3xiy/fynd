import "dotenv/config"
import { defineConfig } from "drizzle-kit"

const directUrl = process.env.DIRECT_URL?.trim()
const url =
  directUrl && !directUrl.startsWith("#")
    ? directUrl
    : process.env.DATABASE_URL || ""

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url },
  verbose: true,
  strict: false,
})
