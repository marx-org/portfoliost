import { flushPromises, mount } from "@vue/test-utils"
import { beforeEach, describe, expect, it, vi } from "vitest"
import DividendFinancialsTab from "@/modules/instruments/dividendResearch/DividendFinancialsTab.vue"
import * as instrumentsApi from "@/api/instruments"
import { i18n } from "@/i18n"

vi.mock("vue-router", () => ({ useRoute: () => ({ params: { symbol: "AAPL" } }) }))

vi.mock("@/api/instruments", async (importOriginal) => {
  const actual = await importOriginal<typeof instrumentsApi>()
  return { ...actual, getInstrumentDividendResearch: vi.fn() }
})

function chart(id: string, categories: string[]) {
  return { id, title: id, unit: "money", categories, series: [{ key: `${id}-0`, label: id, unit: "money", data: categories.map(() => 1) }] }
}

function card(categories: string[]) {
  return {
    symbol: "AAPL",
    synthetic: true,
    sections: [],
    coverage: { currency: "USD", currencySource: "provider" },
    keyFigures: [{ label: "Revenue growth (5Y)", value: 8, unit: "percent", status: "available" }],
    charts: ["revenue", "fcf-payout", "eps-fcf", "cash-allocation", "shares", "balance-sheet"].map((id) => chart(id, categories)),
    valuation: { price: 100, currency: "USD" },
    provenance: { asOf: "2026-01-01T00:00:00Z" },
  }
}

async function mountWith(data: unknown) {
  vi.mocked(instrumentsApi.getInstrumentDividendResearch).mockResolvedValue(data as never)
  const w = mount(DividendFinancialsTab)
  await flushPromises()
  return w
}

describe("DividendFinancialsTab", () => {
  beforeEach(() => {
    i18n.global.locale.value = "en"
    vi.mocked(instrumentsApi.getInstrumentDividendResearch).mockReset()
  })

  it("renders all six charts and the review key figures", async () => {
    const w = await mountWith(card(["2021", "2022", "2023", "2024", "2025"]))
    expect(w.findAll('[data-testid^="fin-chart-"]').length).toBe(6)
    expect(w.find('[data-testid="divfin-currency"]').text()).toContain("USD")
    expect(w.text()).toContain("Revenue growth (5Y)")
  })

  it("shows Not available for an unavailable key figure", async () => {
    const data = card(["2025"])
    data.keyFigures = [{ label: "Credit rating", value: null, unit: null, status: "unavailable" }] as never
    const w = await mountWith(data)
    expect(w.text()).toContain("Not available")
  })

  it("shows a dash for a gapped year rather than a zero", async () => {
    const data = card(["2021", "2022", "2023"])
    data.charts[2].series[0].data = [1, null, 1.2] as never
    const w = await mountWith(data)
    const fcf = w.find('[data-testid="fin-chart-eps-fcf"]')
    const toggle = fcf.findAll("button").find((b) => b.text() === "Show table")!
    await toggle.trigger("click")
    expect(fcf.find("table").text()).toContain("—")
  })

  it("re-renders UI labels when the locale switches to Polish", async () => {
    const w = await mountWith(card(["2025"]))
    i18n.global.locale.value = "pl"
    await flushPromises()
    expect(w.text()).toContain("Zakres")
  })
})