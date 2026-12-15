import { describe, expect, it } from "vitest"
import { digestSubject } from "@/lib/digest/build"
import type { DigestEmailData } from "@/emails/Digest"

const base: DigestEmailData = {
  userName: "Alex",
  localDate: "2026-12-16",
  dateLabel: "Wed 16 Dec",
  leadCount: 12,
  buyerCount: 3,
  businessCount: 9,
  contactCount: 24,
  buyers: [],
  businesses: [],
  runHealth: { runs: 1, searches: 4, pages: 2, errors: 0, skipped: 0, rateLimited: 0, modelFallbacks: 0 },
  appUrl: "http://localhost:3000",
}

describe("digest metadata", () => {
  it("formats subject in EAT with plural leads", () => {
    const now = new Date("2026-12-16T04:00:00.000Z") // 07:00 EAT
    expect(digestSubject(base, now)).toBe("Fynd · 12 new leads · Wed 16 Dec")
    expect(digestSubject({ ...base, leadCount: 1 }, now)).toBe("Fynd · 1 new lead · Wed 16 Dec")
    expect(digestSubject({ ...base, leadCount: 0 }, now)).toBe("Fynd · 0 new leads · Wed 16 Dec")
  })
})
