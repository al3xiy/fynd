import { describe, expect, it } from "vitest"
import {
  dedupeKeyForBusiness,
  dedupeKeyForIntent,
  domainOf,
  emailLabel,
  normalizeEmail,
  normalizePhone,
  normalizeUrl,
  slugify,
} from "@/lib/crawl/normalize"

describe("normalize", () => {
  it("normalises URLs and strips tracking/trailing slash", () => {
    expect(normalizeUrl("HTTPS://WWW.Example.co.ke/contact/?utm_source=x&fbclid=1#top")).toBe(
      "https://example.co.ke/contact"
    )
    expect(normalizeUrl("example.co.ke")).toBe("https://example.co.ke")
    expect(domainOf("https://www.mamapima.co.ke/about")).toBe("mamapima.co.ke")
  })

  it("normalises Kenyan phones in mobile and landline formats", () => {
    expect(normalizePhone("0712 345 678")).toMatchObject({ e164: "+254712345678", kind: "mobile" })
    expect(normalizePhone("011 123 4567")).toMatchObject({ e164: "+254111234567", kind: "mobile" })
    expect(normalizePhone("+254 722 123456")).toMatchObject({ e164: "+254722123456", kind: "mobile" })
    expect(normalizePhone("020 1234567")).toMatchObject({ e164: "+254201234567", kind: "landline" })
    expect(normalizePhone("12345")).toBeNull()
  })

  it("classifies generic vs named emails", () => {
    expect(normalizeEmail(" Info@Example.co.ke ")).toBe("info@example.co.ke")
    expect(emailLabel("info@example.co.ke")).toBe("generic")
    expect(emailLabel("sales@example.co.ke")).toBe("sales")
    expect(emailLabel("jane.njoroge@example.co.ke")).toBe("owner")
  })

  it("builds stable dedupe keys", () => {
    expect(slugify("Mama Pima Bakery!")).toBe("mama-pima-bakery")
    expect(
      dedupeKeyForBusiness({ name: "Mama Pima", location: "Nakuru", website: "https://www.mamapima.co.ke/?utm_source=x" })
    ).toBe("business:mamapima.co.ke")
    expect(dedupeKeyForBusiness({ name: "Mama Pima", location: "Nakuru" })).toBe(
      "business:mama-pima:nakuru"
    )
    expect(dedupeKeyForIntent({ postUrl: "https://x.com/a/status/1/?s=20" })).toBe(
      "intent:https://x.com/a/status/1"
    )
  })

  it("collapses location variants for business dedupe", () => {
    expect(dedupeKeyForBusiness({ name: "Mama Pima", location: "Nakuru, Kenya" })).toBe(
      "business:mama-pima:nakuru"
    )
    expect(dedupeKeyForBusiness({ name: "Mama Pima", location: "Nakuru" })).toBe(
      "business:mama-pima:nakuru"
    )
    expect(dedupeKeyForBusiness({ name: "Mama Pima", location: "Kenya" })).toBe("business:mama-pima:")
  })

  it("collapses post URL variants for intent dedupe", () => {
    const canonical = dedupeKeyForIntent({ postUrl: "https://x.com/a/status/123" })
    expect(dedupeKeyForIntent({ postUrl: "https://twitter.com/a/status/123/photo/1?s=20" })).toBe(canonical)
    expect(dedupeKeyForIntent({ postUrl: "https://www.reddit.com/r/webdev/comments/abc123/need_a_site/" })).toBe(
      dedupeKeyForIntent({ postUrl: "https://reddit.com/r/webdev/comments/abc123/other_title?utm_source=x" })
    )
    expect(dedupeKeyForIntent({ postUrl: "https://www.facebook.com/groups/123/posts/456/?rf=1" })).toBe(
      "intent:facebook:456"
    )
    expect(dedupeKeyForIntent({ postUrl: "https://web.facebook.com/story.php?story_fbid=789&id=111" })).toBe(
      "intent:facebook:789"
    )
  })
})
