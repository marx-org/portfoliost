import { describe, expect, it } from "vitest"
import {
  annualDps,
  dividendStatus,
  visibleDividendSeries,
  type DividendRow,
} from "@/modules/instruments/dividendResearch/dividendPolicy"

const NOW = Date.UTC(2026, 5, 1)

function row(overrides: Partial<DividendRow>): DividendRow {
  return {
    date: "2025-05-12",
    year: 2025,
    amount: 0.5,
    currency: "USD",
    type: "regular",
    paymentDate: null,
    ...overrides,
  }
}

describe("annualDps", () => {
  it("sums regular and special separately per year", () => {
    const dps = annualDps([
      row({ year: 2024, amount: 0.5, type: "regular" }),
      row({ year: 2024, amount: 0.5, type: "regular" }),
      row({ year: 2024, amount: 2, type: "special" }),
      row({ year: 2025, amount: 1, type: "regular" }),
    ])
    expect(dps.years).toEqual([2024, 2025])
    expect(dps.regular).toEqual([1, 1])
    expect(dps.special).toEqual([2, 0])
  })

  it("does not fold an unknown type into either series", () => {
    const dps = annualDps([row({ type: "unknown" })])
    expect(dps.regular).toEqual([0])
    expect(dps.special).toEqual([0])
  })
})

describe("visibleDividendSeries", () => {
  const rows = [
    row({ year: 2024, amount: 1, type: "regular" }),
    row({ year: 2024, amount: 3, type: "special" }),
    row({ year: 2026, amount: 1, type: "regular" }),
  ]

  it("starts with special dividends hidden", () => {
    const v = visibleDividendSeries(rows, { showSpecial: false, currentYear: 2026 })
    expect(v.special).toEqual([null, null])
  })

  it("reveals special dividends when toggled on", () => {
    const v = visibleDividendSeries(rows, { showSpecial: true, currentYear: 2026 })
    expect(v.special).toEqual([3, 0])
  })

  it("flags the current year as incomplete (YTD), not a cut", () => {
    const v = visibleDividendSeries(rows, { showSpecial: false, currentYear: 2026 })
    expect(v.incompleteYear).toBe(2026)
    expect(v.categories).toEqual(["2024", "2026"])
  })
})

describe("dividendStatus", () => {
  it("is paid for a past payment date, predicted for a future one", () => {
    expect(dividendStatus(row({ paymentDate: "2025-01-01" }), NOW)).toBe("paid")
    expect(dividendStatus(row({ paymentDate: "2027-01-01" }), NOW)).toBe("predicted")
  })

  it("is declared with no payment date and unknown for an unknown type", () => {
    expect(dividendStatus(row({ paymentDate: null }), NOW)).toBe("declared")
    expect(dividendStatus(row({ type: "mystery" }), NOW)).toBe("unknown")
  })
})