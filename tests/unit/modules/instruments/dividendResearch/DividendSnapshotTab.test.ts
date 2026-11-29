import { flushPromises, mount } from "@vue/test-utils"
import { createMemoryHistory, createRouter } from "vue-router"
import { beforeEach, describe, expect, it, vi } from "vitest"
import DividendSnapshotTab from "@/modules/instruments/dividendResearch/DividendSnapshotTab.vue"
import * as instrumentsApi from "@/api/instruments"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return { ...actual, useRoute: () => ({ params: { symbol: "AAPL" } }) }
})

vi.mock("@/api/instruments", async (importOriginal) => {
  const actual = await importOriginal<typeof instrumentsApi>()
  return { ...actual, getInstrumentDividendResearch: vi.fn() }
})

const NOW = Date.UTC(2026, 0, 1)

function card(overrides: Record<string, unknown> = {}) {
  return {
    symbol: "AAPL",
    synthetic: true,
    sections: [],
    coverage: { currency: "USD", currencySource: "provider" },
    valuation: { price: 100, analystFairValue: null, currency: "USD" },
    provenance: { asOf: "2026-01-01T00:00:00Z" },
    ...overrides,
  }
}

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/en/research/:symbol/dividends/snapshot", name: "research-div-snapshot", component: { template: "<div />" } },
      { path: "/en/research/:symbol/dividends/financial-overview", name: "research-div-financial-overview", component: { template: "<div />" } },
      { path: "/en/research/:symbol/dividends/valuation", name: "research-div-valuation", component: { template: "<div />" } },
      { path: "/en/research/:symbol/dividends/dividend-policy", name: "research-div-dividend-policy", component: { template: "<div />" } },
    ],
  })
}

async function mountAt(data: unknown) {
  vi.mocked(instrumentsApi.getInstrumentDividendResearch).mockResolvedValue(data as never)
  const router = makeRouter()
  await router.push("/en/research/AAPL/dividends/snapshot")
  await router.isReady()
  const wrapper = mount(DividendSnapshotTab, { global: { plugins: [router] }, props: { now: NOW } })
  await flushPromises()
  return { wrapper, router }
}

describe("DividendSnapshotTab", () => {
  beforeEach(() => vi.mocked(instrumentsApi.getInstrumentDividendResearch).mockReset())

  it("shows the market price but leaves review/safety/valuation unavailable", async () => {
    const { wrapper } = await mountAt(card())
    const text = wrapper.text()
    expect(text).toContain("100")
    expect(text).toContain("Not reviewed")
    expect(text).toContain("Not available")
  })

  it("shows Not available for price when the card has no valuation price", async () => {
    const { wrapper } = await mountAt(card({ valuation: { price: null, currency: "USD" } }))
    expect(wrapper.text()).toContain("Not available")
    expect(wrapper.find(".bg-red-50").exists()).toBe(false)
  })

  it("navigates to the target evidence tab when an evidence link is clicked", async () => {
    const { wrapper, router } = await mountAt(card())
    const safety = wrapper.findAll("a").find((a) => a.text() === "Safety rating")
    expect(safety).toBeDefined()
    await safety!.trigger("click")
    await flushPromises()
    expect(router.currentRoute.value.name).toBe("research-div-financial-overview")
  })
})