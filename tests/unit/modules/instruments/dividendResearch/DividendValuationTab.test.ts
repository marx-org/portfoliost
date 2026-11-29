import { flushPromises, mount } from "@vue/test-utils"
import { beforeEach, describe, expect, it, vi } from "vitest"
import DividendValuationTab from "@/modules/instruments/dividendResearch/DividendValuationTab.vue"
import * as instrumentsApi from "@/api/instruments"

vi.mock("vue-router", () => ({ useRoute: () => ({ params: { symbol: "AAPL" } }) }))

vi.mock("@/api/instruments", async (importOriginal) => {
  const actual = await importOriginal<typeof instrumentsApi>()
  return {
    ...actual,
    getInstrumentDividendResearch: vi.fn(),
    calculateDividendValuation: vi.fn(),
  }
})

function card(valuation: Record<string, unknown>) {
  return {
    symbol: "AAPL",
    synthetic: true,
    sections: [],
    coverage: { currency: "USD", currencySource: "provider" },
    valuation: { price: 100, currency: "USD", ...valuation },
    provenance: { asOf: "2026-01-01T00:00:00Z" },
  }
}

async function mountWith(valuation: Record<string, unknown>) {
  vi.mocked(instrumentsApi.getInstrumentDividendResearch).mockResolvedValue(card(valuation) as never)
  const w = mount(DividendValuationTab)
  await flushPromises()
  return w
}

describe("DividendValuationTab", () => {
  beforeEach(() => {
    vi.mocked(instrumentsApi.getInstrumentDividendResearch).mockReset()
    vi.mocked(instrumentsApi.calculateDividendValuation).mockReset()
  })

  it("keeps analyst, yield and quality signals distinct and unavailable without a source", async () => {
    const w = await mountWith({ analystFairValue: null, qualityScore: null })
    expect(w.text()).toContain("$100")
    expect(w.text()).toContain("Not available")
    expect(w.find('[data-testid="dividend-yield-chart"]').exists()).toBe(true)
    expect(w.find('[data-testid="dividend-quality-score"]').exists()).toBe(true)
  })

  it("opens the quick dialog and the full workbench from this tab", async () => {
    const w = await mountWith({ analystFairValue: 150, qualityScore: { overall: 80, components: [] } })
    await w.findAll("button").find((b) => b.text() === "Quick scenario")!.trigger("click")
    expect(w.find('[role="dialog"]').exists()).toBe(true)
    await w.findAll("button").find((b) => b.text() === "Valuation workbench")!.trigger("click")
    expect(w.find('[data-testid="valuation-workbench"]').exists()).toBe(true)
  })
})