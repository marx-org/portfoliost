import { flushPromises, mount } from "@vue/test-utils"
import { createMemoryHistory, createRouter } from "vue-router"
import { beforeEach, describe, expect, it } from "vitest"
import DividendNarrativeTab from "@/modules/instruments/dividendResearch/DividendNarrativeTab.vue"
import { i18n } from "@/i18n"
import type { ReviewDoc } from "@/modules/instruments/dividendResearch/narrative"

const review: ReviewDoc = {
  date: "2026-01-01",
  author: "Alice",
  methodology: "DCF",
  sections: {
    thesis: { en: "English thesis", sourceUrl: "https://example.com/a" },
    risks: { en: "Unsafe", sourceUrl: "javascript:alert(1)" },
  },
  conclusion: { safetyRating: "Safe", valuation: "Undervalued", summary: "ok" },
}

describe("DividendNarrativeTab", () => {
  beforeEach(() => {
    i18n.global.locale.value = "en"
  })

  it("renders the section text, byline and a safe source link", () => {
    const w = mount(DividendNarrativeTab, { props: { section: "thesis", review } })
    expect(w.text()).toContain("English thesis")
    expect(w.text()).toContain("Alice")
    const link = w.findAll("a").find((a) => a.text() === "Source")
    expect(link?.attributes("href")).toBe("https://example.com/a")
  })

  it("shows an explicit unavailable state for a missing Polish translation", async () => {
    i18n.global.locale.value = "pl"
    const w = mount(DividendNarrativeTab, { props: { section: "thesis", review } })
    await flushPromises()
    expect(w.text()).toContain("nie jest jeszcze dostępna")
    expect(w.text()).not.toContain("English thesis")
  })

  it("rejects an unsafe source URL (no link rendered)", () => {
    const w = mount(DividendNarrativeTab, { props: { section: "risks", review } })
    expect(w.findAll("a").find((a) => a.text() === "Source")).toBeUndefined()
  })

  it("repeats the conclusion badges from the same review", () => {
    const w = mount(DividendNarrativeTab, { props: { section: "conclusion", review } })
    expect(w.text()).toContain("Safe")
    expect(w.text()).toContain("Undervalued")
  })

  it("derives the section from the route name when no prop is given", async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: "/en/research/:symbol/dividends/risks", name: "research-div-risks", component: { template: "<div />" } }],
    })
    await router.push("/en/research/AAPL/dividends/risks")
    await router.isReady()
    const w = mount(DividendNarrativeTab, { global: { plugins: [router] }, props: { review } })
    expect(w.text()).toContain("Unsafe")
  })
})