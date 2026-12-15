import { describe, expect, it } from "vitest"
import { isAllowedSource, isForbiddenUrl, platformFromUrl, hostOf } from "@/lib/policy/sourcePolicy"
import { matchesSuppressionList, normalizeSuppressionValue } from "@/lib/policy/suppression"
import { checkRobotsText } from "@/lib/crawl/robots"

describe("source policy", () => {
  it("hard-blocks social platforms, maps and login pages", () => {
    const blocked = [
      "https://www.facebook.com/somepage",
      "https://instagram.com/shop",
      "https://www.linkedin.com/in/person",
      "https://x.com/user/status/123",
      "https://twitter.com/user/status/123",
      "https://www.google.com/maps/place/foo",
      "https://maps.google.com/?q=nairobi",
      "https://wa.me/254700000000",
      "https://example.co.ke/login",
      "https://example.co.ke/account/checkout",
    ]
    for (const url of blocked) {
      expect(isForbiddenUrl(url).forbidden, url).toBe(true)
      expect(isAllowedSource(url)).toBe(false)
    }
    expect(isForbiddenUrl("https://mamapima.co.ke/contact").forbidden).toBe(false)
    expect(isForbiddenUrl("https://www.kenyabizlist.com/").forbidden).toBe(false)
  })

  it("maps platforms from URLs", () => {
    expect(platformFromUrl("https://x.com/a/status/1")).toBe("X")
    expect(platformFromUrl("https://www.facebook.com/groups/1/posts/2")).toBe("FACEBOOK")
    expect(platformFromUrl("https://www.reddit.com/r/kenya/1")).toBe("REDDIT")
    expect(platformFromUrl("https://www.linkedin.com/posts/1")).toBe("LINKEDIN")
    expect(platformFromUrl("https://example.co.ke/blog")).toBe("WEB")
    expect(hostOf("https://www.example.co.ke/a")).toBe("example.co.ke")
  })
})

describe("suppression", () => {
  const list = [
    { id: "1", userId: null, kind: "DOMAIN", value: "blocked.co.ke", reason: "Owner request" },
    { id: "2", userId: "u1", kind: "EMAIL", value: "info@spam.co.ke", reason: "Bounced" },
    { id: "3", userId: "u1", kind: "PHONE", value: "+254712345678", reason: "Asked us to stop" },
    { id: "4", userId: "u1", kind: "HANDLE", value: "@donotcontact", reason: "Owner request" },
  ]

  it("matches global domain and user email/phone/handle", () => {
    expect(matchesSuppressionList(list, { websites: ["https://shop.blocked.co.ke"] }).suppressed).toBe(true)
    expect(matchesSuppressionList(list, { emails: ["INFO@spam.co.ke"] }).matched?.kind).toBe("EMAIL")
    expect(matchesSuppressionList(list, { phones: ["0712 345 678"] }).matched?.kind).toBe("PHONE")
    expect(matchesSuppressionList(list, { handles: ["donotcontact"] }).matched?.kind).toBe("HANDLE")
    expect(matchesSuppressionList(list, { emails: ["hello@ok.co.ke"] }).suppressed).toBe(false)
  })

  it("normalises suppression values", () => {
    expect(normalizeSuppressionValue("DOMAIN", "https://www.Example.co.ke/x")).toBe("example.co.ke")
    expect(normalizeSuppressionValue("EMAIL", " Info@Example.co.ke ")).toBe("info@example.co.ke")
    expect(normalizeSuppressionValue("PHONE", "0712 345 678")).toBe("+254712345678")
    expect(normalizeSuppressionValue("HANDLE", "@Someone")).toBe("someone")
  })
})

describe("robots.txt parsing", () => {
  const robots = `User-agent: *
Disallow: /private
Allow: /
Crawl-delay: 3

User-agent: FyndBot
Disallow: /contact
`
  it("honours disallow rules and crawl delay", () => {
    const privateCheck = checkRobotsText(robots, "https://example.co.ke/private/page", "OtherBot/1.0")
    expect(privateCheck.allowed).toBe(false)
    const contactCheck = checkRobotsText(robots, "https://example.co.ke/contact", "FyndBot/1.0")
    expect(contactCheck.allowed).toBe(false)
    const home = checkRobotsText(robots, "https://example.co.ke/about", "OtherBot/1.0")
    expect(home.allowed).toBe(true)
    expect(home.crawlDelayMs).toBe(3000)
  })
})
