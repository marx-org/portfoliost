import { flushPromises, mount } from "@vue/test-utils"
import { createMemoryHistory, createRouter } from "vue-router"
import { beforeEach, describe, expect, it, vi } from "vitest"
import DividendSnapshotTab from "@/modules/instruments/dividendResearch/DividendSnapshotTab.vue"
import * as instrumentsApi from "@/api/instruments"

vi.mock("@/api/instruments", async (importOriginal) => {
  const actual = await importOriginal<typeof instrumentsApi>()
  return {
    ...actual,
    getInstrumentProfile: vi.fn(),
    getQuote: vi.fn(),
  }
})

const NOW = Date.UTC(2026, 0, 1)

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

async function mountAt(path: string, quote: unknown, profile: unknown) {
  vi.mocked(instrumentsApi.getQuote).mockResolvedValue(quote as never)
  vi.mocked(instrumentsApi.getInstrumentProfile).mockResolvedValue(profile as never)
  const router = makeRouter()
  await router.push(path)
  await router.isReady()
  const wrapper = mount(DividendSnapshotTab, {
    global: { plugins: [router] },
    props: { now: NOW },
  })
  await flushPromises()
  return { wrapper, router }
}

describe("DividendSnapshotTab", () => {
  beforeEach(() => {
    vi.mocked(instrumentsApi.getQuote).mockReset()
    vi.mocked(instrumentsApi.getInstrumentProfile).mockReset()
  })

  it("shows the market price but leaves review/safety/valuation unavailable", async () => {
    const { wrapper } = await mountAt("/en/research/AAPL/dividends/snapshot", {
      currentPrice: 100,
      currency: "USD",
      currencySource: "provider",
      timestamp: NOW,
    }, { name: "Apple Inc." })

    const text = wrapper.text()
    expect(text).toContain("100")
    expect(text).toContain("Not reviewed")
    // No fabricated safety rating or fair value.
    expect(wrapper.findAll('[data-testid="dividend-snapshot"]').length).toBe(1)
    expect(text).toContain("Not available")
  })

  it("shows Not available for price when the quote is missing, without an error banner", async () => {
    vi.mocked(instrumentsApi.getQuote).mockRejectedValue(new Error("no quote"))
    const { wrapper } = await mountAt("/en/research/AAPL/dividends/snapshot", null, { name: "Apple Inc." })
    expect(wrapper.text()).toContain("Not available")
    expect(wrapper.find(".bg-red-50").exists()).toBe(false)
  })

  it("navigates to the target evidence tab when an evidence link is clicked", async () => {
    const { wrapper, router } = await mountAt("/en/research/AAPL/dividends/snapshot", {
      currentPrice: 100,
      currency: "USD",
      timestamp: NOW,
    }, { name: "Apple Inc." })

    const safety = wrapper.findAll("a").find((a) => a.text() === "Safety rating")
    expect(safety).toBeDefined()
    await safety!.trigger("click")
    await flushPromises()
    expect(router.currentRoute.value.name).toBe("research-div-financial-overview")
  })
})