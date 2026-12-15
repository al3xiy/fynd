import { describe, expect, it } from "vitest"
import { classifyIntentHeuristic, classifyIntentWithThreshold } from "@/lib/intent/classify"
import { buildIntentQueries } from "@/lib/intent/queries"

describe("classifyIntentHeuristic", () => {
  it("accepts a genuine Kenyan request", () => {
    const res = classifyIntentHeuristic({
      text: "Looking for a web developer in Nairobi to build a website for my bakery. Any recommendations?",
      offerText: "business websites WhatsApp AI agents M-Pesa reconciliation automation",
    })
    expect(res.seeking).toBe(true)
    expect(res.isProvider).toBe(false)
    expect(res.score).toBeGreaterThanOrEqual(60)
    expect(classifyIntentWithThreshold(res)).toBe(true)
    expect(res.location).toBe("Nairobi")
  })

  it("rejects providers and ads", () => {
    const res = classifyIntentHeuristic({
      text: "We build affordable websites for businesses in Kenya. Contact us for a free quote! DM for details.",
      offerText: "business websites automation",
    })
    expect(res.isProvider).toBe(true)
    expect(res.seeking).toBe(false)
    expect(res.score).toBeLessThan(30)
    expect(classifyIntentWithThreshold(res)).toBe(false)
  })

  it("rejects common provider ad formats found in search snippets", () => {
    const samples = [
      "Modern mobile-friendly websites for Kenyan businesses. Need a Website? Let's Talk! I'm an aspiring web developer creating modern, responsive and affordable websites.",
      "Web Design in Nairobi | Fixed KES Pricing From 40,000 | Optisites. Web design in Nairobi that gets your business found.",
      "WhatsApp Chatbot in Kenya | AI Automation for Small Businesses. WhatsApp chatbot in Kenya. Grow your business with automation.",
      "Why Businesses in Nairobi Need Websites - SEO Company in Westlands, Nairobi. Why businesses need websites.",
    ]
    for (const text of samples) {
      const res = classifyIntentHeuristic({ text, offerText: "websites WhatsApp chatbot automation" })
      expect(res.isProvider, text).toBe(true)
      expect(res.seeking, text).toBe(false)
    }
  })

  it("understands Kiswahili and Sheng requests", () => {
    const sw = classifyIntentHeuristic({
      text: "Natafuta mtu wa kutengeneza website Nakuru, nahitaji kuanzisha duka la mtandaoni.",
      offerText: "business websites automation",
    })
    expect(sw.seeking).toBe(true)
    expect(sw.score).toBeGreaterThanOrEqual(60)
    const sheng = classifyIntentHeuristic({
      text: "Need website broker hapa Nairobi, who can hook me up?",
      offerText: "business websites automation",
    })
    expect(sheng.seeking).toBe(true)
  })

  it("rejects non-service requests even when they use seeking words", () => {
    const gig = classifyIntentHeuristic({
      text: "Natafuta mtu mwenye Hana kazi na Ako NAIROBI nimpe opportunity whatsapp 0725044259 If Ready.",
      offerText: "business websites WhatsApp AI agents M-Pesa reconciliation workflow automation",
    })
    expect(gig.seeking).toBe(false)
    expect(gig.score).toBeLessThan(60)
    const unrelated = classifyIntentHeuristic({
      text: "Looking for a good furniture maker in Nairobi for my house.",
      offerText: "business websites WhatsApp AI agents M-Pesa reconciliation workflow automation",
    })
    expect(unrelated.seeking).toBe(false)
  })

  it("rejects guides, listicles and unrelated questions", () => {
    const guide = classifyIntentHeuristic({
      text: "M-Pesa Kenya Guide: Mobile Money for Tourists in 2026. How to Get M-Pesa as a Tourist. Step 2: Activate M-Pesa on Your Line.",
      offerText: "business websites WhatsApp AI agents M-Pesa reconciliation workflow automation",
    })
    expect(guide.seeking).toBe(false)
    const food = classifyIntentHeuristic({
      text: "Nataka kuanzisha biashara ya Food services je jibu haya maswali kutokana na website yetu. Question 1: What resources are required to succeed?",
      offerText: "business websites WhatsApp AI agents M-Pesa reconciliation workflow automation",
    })
    expect(food.seeking).toBe(false)
  })

  it("rejects posts outside Kenya and vague posts", () => {
    const outside = classifyIntentHeuristic({
      text: "Looking for a web developer in Lagos Nigeria to build a shop website.",
      offerText: "business websites",
    })
    expect(outside.seeking).toBe(false)
    expect(outside.reason).toMatch(/outside Kenya/i)
    const vague = classifyIntentHeuristic({
      text: "Had a great lunch at a new place in Nakuru today.",
      offerText: "business websites",
    })
    expect(vague.seeking).toBe(false)
  })

  it("builds varied intent queries with social sites, freshness and local languages", () => {
    const queries = buildIntentQueries({
      offerText: "business websites and WhatsApp chatbot",
      locations: ["Nakuru"],
      intentKeywords: ["website"],
    })
    const flat = queries.map((q) => q.query).join(" | ")
    expect(queries.some((q) => q.site === "x.com")).toBe(true)
    expect(queries.some((q) => q.site === "facebook.com")).toBe(true)
    expect(flat).toContain("Nakuru")
    expect(flat).toMatch(/natafuta|nahitaji/i)
    expect(queries.every((q) => q.freshnessDays <= 7)).toBe(true)
  })
})
