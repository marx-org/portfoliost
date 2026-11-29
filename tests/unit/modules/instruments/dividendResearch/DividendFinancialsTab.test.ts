import { flushPromises, mount } from "@vue/test-utils"
import { beforeEach, describe, expect, it, vi } from "vitest"
import DividendFinancialsTab from "@/modules/instruments/dividendResearch/DividendFinancialsTab.vue"
import * as instrumentsApi from "@/api/instruments"
import { i18n } from "@/i18n"
import { fourYearFundamentals, fullFundamentals, gappedFundamentals } from "../../../fixtures/dividendFinancials"

vi.mock("vue-router", () => ({ useRoute: () => ({ params: { symbol: "AAPL" } }) }))

vi.mock("@/api/instruments", async (importOriginal) => {
  const actual = await importOriginal<typeof instrumentsApi>()
  return { ...actual, getInstrumentFundamentals: vi.fn() }
})

async function mountWith(data: unknown) {
  vi.mocked(instrumentsApi.getInstrumentFundamentals).mockResolvedValue(data as never)
  const w = mount(DividendFinancialsTab)
  await flushPromises()
  return w
}

describe("DividendFinancialsTab", () => {
  beforeEach(() => {
    i18n.global.locale.value = "en"
    vi.mocked(instrumentsApi.getInstrumentFundamentals).mockReset()
  })

  it("renders all six charts and marks review figures unavailable", async () => {
    const w = await mountWith(fullFundamentals)
    const ids = w.findAll('[data-testid^="fin-chart-"]').map((n) => n.attributes("data-testid"))
    expect(ids).toHaveLength(6)
    expect(w.text()).toContain("Not available") // key figures have no review source
    expect(w.find('[data-testid="divfin-currency"]').text()).toContain("USD")
  })

  it("filters years by the range control without fabricating a fifth year", async () => {
    const w = await mountWith(fourYearFundamentals)
    const revenue = w.find('[data-testid="fin-chart-revenue"]')
    await revenue.findAll("button").find((b) => b.text() === "Show table")!.trigger("click")
    expect(revenue.findAll("tbody tr")).toHaveLength(4)
  })

  it("shows a dash for a gapped year rather than a zero", async () => {
    const w = await mountWith(gappedFundamentals)
    const fcf = w.find('[data-testid="fin-chart-eps-fcf"]')
    await fcf.findAll("button").find((b) => b.text() === "Show table")!.trigger("click")
    expect(fcf.find("table").text()).toContain("—")
  })

  it("re-renders labels when the locale switches to Polish", async () => {
    const w = await mountWith(fullFundamentals)
    i18n.global.locale.value = "pl"
    await flushPromises()
    expect(w.text()).toContain("Przychody")
  })
})