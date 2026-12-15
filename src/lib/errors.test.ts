import { describe, expect, it } from "vitest"
import { friendlyError } from "@/lib/errors"

describe("friendlyError", () => {
  it("never exposes SQL or database internals", () => {
    const raw =
      'Failed query: select "id", "run_id" from "pages" where "pages"."run_id" = $1 limit $2 params: abc,200'
    const friendly = friendlyError(new Error(raw))
    expect(friendly).toBe("The database had a temporary problem saving or reading data. Please try again.")
    expect(friendly).not.toMatch(/select|pages|Failed query/i)
  })

  it("maps network, rate-limit and auth errors to plain language", () => {
    expect(friendlyError(new Error("ETIMEDOUT"))).toMatch(/timed out|could not connect/i)
    expect(friendlyError({ status: 429, message: "Too Many Requests" })).toMatch(/rate-limiting/i)
    expect(friendlyError(new Error("Unauthorized 401"))).toMatch(/session expired/i)
    expect(friendlyError(null, "Fallback message")).toBe("Fallback message")
  })
})
