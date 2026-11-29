import { flushPromises, mount } from "@vue/test-utils"
import { createMemoryHistory, createRouter } from "vue-router"
import { beforeEach, describe, expect, it, vi } from "vitest"
import DividendNarrativeTab from "@/modules/instruments/dividendResearch/DividendNarrativeTab.vue"
import * as instrumentsApi from "@/api/instruments"
import { i18n } from "@/i18n"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return { ...actual, useRoute: () => ({ params: { symbol: "AAPL" }, name: "research-div-risks" }) }
})

vi.mock("@/api/instruments", async (importOriginal) => {
  const actual = await importOriginal<typeof instrumentsApi>()
  return { ...actual, getInstrumentDividendResearch: vi.fn() }
})

const card = {
  symbol: "AAPL",
  synthetic: true,
  sections: [],
  coverage: { currency: "USD" },
  review: {
    id: "r1",
    date: "2026-01-01",
    author: "Alice",
    methodology: "DCF",
    basis: "TTM",
    sections: {
      thesis: { en: "English thesis", sourceUrl: "https://example.com/a" },
      quarter: { en: "Only English quarter" },
      risks: { en: "Unsafe", sourceUrl: "javascript:alert(1)" },
    },
  },
  valuation: { price: 100, currency: "USD", safetyRating: "Safe", conclusion: "Undervalued" },
  provenance: { asOf: "2026-01-01T00:00:00Z" },
}

async function mountSection(section: string) {
  vi.mocked(instrumentsApi.getInstrumentDividendResearch).mockResolvedValue(card as never)
  const w = mount(DividendNarrativeTab, { props: { section: section as never } })
  await flushPromises()
  return w
}

describe("DividendNarrativeTab", () => {
  beforeEach(() => {
    i18n.global.locale.value = "en"
    vi.mocked(instrumentsApi.getInstrumentDividendResearch).mockReset()
  })

  it("renders the section text, byline and a safe source link", async () => {
    const w = await mountSection("thesis")
    expect(w.text()).toContain("English thesis")
    expect(w.text()).toContain("Alice")
    expect(w.findAll("a").find((a) => a.text() === "Source")?.attributes("href")).toBe("https://example.com/a")
  })

  it("shows an explicit unavailable state for a missing Polish translation", async () => {
    i18n.global.locale.value = "pl"
    const w = await mountSection("thesis")
    expect(w.text()).toContain("nie jest jeszcze dostępna")
    expect(w.text()).not.toContain("English thesis")
  })

  it("rejects an unsafe source URL (no link rendered)", async () => {
    const w = await mountSection("risks")
    expect(w.findAll("a").find((a) => a.text() === "Source")).toBeUndefined()
  })

  it("repeats the conclusion badges from the same review", async () => {
    const w = await mountSection("conclusion")
    expect(w.text()).toContain("Safe")
    expect(w.text()).toContain("Undervalued")
  })

  it("derives the section from the route name when no prop is given", async () => {
    vi.mocked(instrumentsApi.getInstrumentDividendResearch).mockResolvedValue(card as never)
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: "/en/research/:symbol/dividends/risks", name: "research-div-risks", component: { template: "<div />" } }],
    })
    await router.push("/en/research/AAPL/dividends/risks")
    await router.isReady()
    const w = mount(DividendNarrativeTab, { global: { plugins: [router] } })
    await flushPromises()
    expect(w.text()).toContain("Unsafe")
  })
})