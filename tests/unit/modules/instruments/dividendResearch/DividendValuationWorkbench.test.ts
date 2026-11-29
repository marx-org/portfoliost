import { flushPromises, mount } from "@vue/test-utils"
import { afterEach, describe, expect, it, vi } from "vitest"
import DividendValuationWorkbench from "@/modules/instruments/dividendResearch/DividendValuationWorkbench.vue"
import * as instrumentsApi from "@/api/instruments"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return { ...actual, useRoute: () => ({ params: { symbol: "AAPL" } }) }
})

vi.mock("@/api/instruments", async (importOriginal) => {
  const actual = await importOriginal<typeof instrumentsApi>()
  return { ...actual, getInstrumentDividendResearch: vi.fn().mockResolvedValue({ symbol: "AAPL", sections: [], valuation: { price: 100, currency: "USD" } }), calculateDividendValuation: vi.fn() }
})

const results = {
  base: { price: 150, cagr: 12, presentValue: 100, terminalValue: 50, perShare: 150 },
}

const btn = (w: ReturnType<typeof mount>, name: string) =>
  w.findAll("button").find((b) => b.text() === name)!

describe("DividendValuationWorkbench", () => {
  afterEach(() => vi.restoreAllMocks())

  it("shows three scenarios, five methods and a five-year grid", () => {
    const w = mount(DividendValuationWorkbench, { props: { currency: "USD", results } })
    for (const name of ["Optimistic", "Base", "Pessimistic"]) expect(btn(w, name)).toBeDefined()
    for (const name of ["Cash-flow DCF", "DDM", "Discounted earnings", "P/E exit", "P/S exit"]) {
      expect(btn(w, name)).toBeDefined()
    }
    expect(w.find('[data-testid="forecast-grid"] tbody tr').exists()).toBe(true)
    expect(w.findAll('[data-testid="forecast-grid"] tbody tr')).toHaveLength(5)
  })

  it("shows the selected scenario's price from results and a PV breakdown after submit", async () => {
    vi.mocked(instrumentsApi.calculateDividendValuation).mockResolvedValue({
      model: "dcf", scenario: "base", price: 150, cagr: 12, presentValue: 100, terminalValue: 50, perShare: 150,
    } as never)
    const w = mount(DividendValuationWorkbench, { props: { currency: "USD", results } })
    await btn(w, "Calculate").trigger("click")
    await flushPromises()
    expect(w.text()).toContain("150")
    expect(w.find('[data-testid="pv-breakdown"]').exists()).toBe(true)
  })

  it("refuses min > max", async () => {
    const w = mount(DividendValuationWorkbench, { props: { currency: "USD" } })
    const inputs = w.findAll("input")
    // growth, exit, discount, min, max
    await inputs[3].setValue("20")
    await inputs[4].setValue("10")
    expect(w.text()).toContain("Min must not exceed max")
  })

  it("resets the assumptions", async () => {
    const w = mount(DividendValuationWorkbench, { props: { currency: "USD" } })
    await w.find("input").setValue("5")
    await btn(w, "Reset").trigger("click")
    expect((w.find("input").element as HTMLInputElement).value).toBe("0")
  })

  it("exports a CSV locally without a backend", async () => {
    const create = vi.fn(() => "blob:x")
    const revoke = vi.fn()
    vi.stubGlobal("URL", { ...URL, createObjectURL: create, revokeObjectURL: revoke })
    const w = mount(DividendValuationWorkbench, { props: { currency: "USD" } })
    await btn(w, "Export CSV").trigger("click")
    expect(create).toHaveBeenCalled()
  })
})