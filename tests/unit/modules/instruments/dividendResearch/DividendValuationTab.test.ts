import { flushPromises, mount } from "@vue/test-utils"
import { beforeEach, describe, expect, it, vi } from "vitest"
import DividendValuationTab from "@/modules/instruments/dividendResearch/DividendValuationTab.vue"
import * as instrumentsApi from "@/api/instruments"

vi.mock("vue-router", () => ({ useRoute: () => ({ params: { symbol: "AAPL" } }) }))

vi.mock("@/api/instruments", async (importOriginal) => {
  const actual = await importOriginal<typeof instrumentsApi>()
  return { ...actual, getQuote: vi.fn() }
})

async function mountWith(quote: unknown) {
  vi.mocked(instrumentsApi.getQuote).mockResolvedValue(quote as never)
  const w = mount(DividendValuationTab)
  await flushPromises()
  return w
}

describe("DividendValuationTab", () => {
  beforeEach(() => vi.mocked(instrumentsApi.getQuote).mockReset())

  it("keeps analyst, yield and quality signals distinct and unavailable without a source", async () => {
    const w = await mountWith({ currentPrice: 100, currency: "USD", timestamp: 1 })
    const text = w.text()
    expect(text).toContain("$100") // native quote currency, not a converted guess
    expect(text).toContain("Not available") // analyst fair value / multiples / quality
    expect(w.find('[data-testid="dividend-yield-chart"]').exists()).toBe(true)
    expect(w.find('[data-testid="dividend-quality-score"]').exists()).toBe(true)
  })

  it("opens the quick DCF/DDM dialog and the full workbench from this tab", async () => {
    const w = await mountWith({ currentPrice: 100, currency: "USD", timestamp: 1 })
    await w.findAll("button").find((b) => b.text() === "Quick scenario")!.trigger("click")
    expect(w.find('[role="dialog"]').exists()).toBe(true)
    // The full workbench is a view toggle within the same tab, not a submenu.
    await w.findAll("button").find((b) => b.text() === "Valuation workbench")!.trigger("click")
    expect(w.find('[data-testid="valuation-workbench"]').exists()).toBe(true)
  })
})