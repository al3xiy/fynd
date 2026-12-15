import { describe, expect, it } from "vitest"
import { entryKey, isModelMissingError, isRateLimitError, parseEntryKey } from "@/lib/llm/registry"

describe("model chain fallback rules", () => {
  it("detects removed or renamed model errors as missing", () => {
    expect(isModelMissingError({ status: 404, message: "model not found" })).toBe(true)
    expect(isModelMissingError({ status: 400, message: "The model `gpt-oss-old` does not exist" })).toBe(true)
    expect(isModelMissingError({ status: 400, message: "model has been decommissioned" })).toBe(true)
    expect(isModelMissingError({ status: 400, message: "invalid temperature" })).toBe(false)
    expect(isModelMissingError({ status: 500, message: "server error" })).toBe(false)
  })

  it("detects provider rate limits so the chain can wait or fall back", () => {
    expect(isRateLimitError({ status: 429, message: "Too Many Requests" })).toBe(true)
    expect(isRateLimitError({ status: 400, message: "rate limit exceeded" })).toBe(true)
    expect(isRateLimitError({ status: 401, message: "invalid api key" })).toBe(false)
  })

  it("round-trips provider:model entry keys including model ids with colons", () => {
    expect(entryKey("groq", "openai/gpt-oss-120b")).toBe("groq:openai/gpt-oss-120b")
    expect(parseEntryKey("groq:openai/gpt-oss-120b")).toEqual({
      provider: "groq",
      modelId: "openai/gpt-oss-120b",
    })
    expect(parseEntryKey("openrouter:meta-llama/llama-3.3-70b-instruct:free")).toEqual({
      provider: "openrouter",
      modelId: "meta-llama/llama-3.3-70b-instruct:free",
    })
    expect(parseEntryKey("invalid")).toBeNull()
  })
})
