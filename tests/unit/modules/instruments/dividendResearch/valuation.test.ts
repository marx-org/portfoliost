import { describe, expect, it } from "vitest"
import {
  defaultScenario,
  renderScoreBreakdown,
  renderValuationEvidence,
  renderYieldBands,
  validateScenarioInputs,
  type ScenarioInputs,
} from "@/modules/instruments/dividendResearch/valuation"

const t = (k: string) => k
const money = (v: number | null | undefined, c: string | null | undefined) => `${v} ${c}`
const number = (v: number | null | undefined) => `${v}`

describe("renderValuationEvidence", () => {
  it("shows price but leaves analyst/multiples unavailable without a source", () => {
    const tiles = renderValuationEvidence(
      { analystFairValue: null, price: 100, currency: "USD", pe: null, forwardPe: null, priceFcf: null, chowder: null },
      { t, money, number },
    )
    const byKey = Object.fromEntries(tiles.map((x) => [x.key, x]))
    expect(byKey.price.value).toBe("100 USD")
    expect(byKey.fairValue.unavailable).toBe(true)
    expect(byKey.pe.unavailable).toBe(true)
    expect(byKey.difference.unavailable).toBe(true)
  })

  it("computes the difference when both fair value and price exist", () => {
    const tiles = renderValuationEvidence(
      { analystFairValue: 150, price: 100, currency: "USD", pe: 20, forwardPe: 18, priceFcf: 15, chowder: 30 },
      { t, money, number },
    )
    const byKey = Object.fromEntries(tiles.map((x) => [x.key, x]))
    expect(byKey.difference.value).toBe("50 USD")
    expect(byKey.pe.value).toBe("20")
  })
})

describe("renderYieldBands", () => {
  it("is empty with no bands", () => {
    expect(renderYieldBands([]).categories).toEqual([])
  })
  it("sorts bands by year", () => {
    const c = renderYieldBands([
      { year: 2025, low: 1, mid: 2, high: 3 },
      { year: 2023, low: 1, mid: 2, high: 3 },
    ])
    expect(c.categories).toEqual(["2023", "2025"])
  })
})

describe("renderScoreBreakdown", () => {
  it("is empty for a null score (unavailable, not zero)", () => {
    expect(renderScoreBreakdown(null)).toEqual([])
  })
  it("returns the components", () => {
    expect(renderScoreBreakdown({ overall: 80, components: [{ label: "Safety", value: 90 }] })).toHaveLength(1)
  })
})

describe("validateScenarioInputs", () => {
  const base: ScenarioInputs = {
    model: "dcf",
    basis: "TTM",
    perShareBaseline: 5,
    horizon: 10,
    stageGrowth: 3,
    discountRate: 8,
    terminalMode: "growth",
    terminalMultiple: Number.NaN,
    terminalGrowth: 2,
  }

  it("accepts a valid DCF scenario", () => {
    expect(validateScenarioInputs(base).valid).toBe(true)
  })

  it("rejects a non-finite or negative baseline", () => {
    expect(validateScenarioInputs({ ...base, perShareBaseline: -1 }).errors).toContain("baseline")
    expect(validateScenarioInputs({ ...base, perShareBaseline: Number.NaN }).errors).toContain("baseline")
  })

  it("rejects a non-integer or out-of-range horizon", () => {
    expect(validateScenarioInputs({ ...base, horizon: 1.5 }).errors).toContain("horizon")
    expect(validateScenarioInputs({ ...base, horizon: 0 }).errors).toContain("horizon")
    expect(validateScenarioInputs({ ...base, horizon: 31 }).errors).toContain("horizon")
  })

  it("rejects r <= g in perpetual-growth mode", () => {
    expect(validateScenarioInputs({ ...base, discountRate: 2, terminalGrowth: 2 }).errors).toContain("rLeqG")
  })

  it("requires a positive exit multiple in multiple mode", () => {
    expect(
      validateScenarioInputs({ ...base, terminalMode: "multiple", terminalMultiple: 0 }).errors,
    ).toContain("terminalMultiple")
  })

  it("default scenario is invalid until the baseline is entered", () => {
    expect(validateScenarioInputs(defaultScenario()).valid).toBe(false)
  })
})