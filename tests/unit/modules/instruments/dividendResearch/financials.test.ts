import { describe, expect, it } from "vitest"
import { buildFinancialCharts, selectYears } from "@/modules/instruments/dividendResearch/financials"
import { fourYearFundamentals, fullFundamentals, gappedFundamentals } from "../../../fixtures/dividendFinancials"

const t = (key: string) => key

describe("selectYears", () => {
  it("returns the last N available years, never fabricated ones", () => {
    expect(selectYears([2020, 2021, 2022, 2023, 2024, 2025], 5)).toEqual([2021, 2022, 2023, 2024, 2025])
    expect(selectYears([2022, 2023, 2024, 2025], 5)).toEqual([2022, 2023, 2024, 2025])
    expect(selectYears([2020, 2021, 2022], "all")).toEqual([2020, 2021, 2022])
  })
})

describe("buildFinancialCharts", () => {
  const charts = buildFinancialCharts(fullFundamentals, 5, t)
  const ids = charts.map((c) => c.id)

  it("builds the six charts in order", () => {
    expect(ids).toEqual([
      "revenue",
      "fcf-payout",
      "eps-fcf",
      "cash-allocation",
      "shares",
      "balance-sheet",
    ])
  })

  it("applies the range to the categories", () => {
    const five = buildFinancialCharts(fullFundamentals, 5, t)
    expect(five[0].categories).toEqual(["2021", "2022", "2023", "2024", "2025"])
    const all = buildFinancialCharts(fullFundamentals, "all", t)
    expect(all[0].categories).toHaveLength(6)
  })

  it("keeps only four years when only four are covered", () => {
    const charts4 = buildFinancialCharts(fourYearFundamentals, 5, t)
    expect(charts4[0].categories).toEqual(["2022", "2023", "2024", "2025"])
  })

  it("uses the right unit per chart (money/percent/count)", () => {
    expect(charts.find((c) => c.id === "revenue")!.unit).toBe("money")
    expect(charts.find((c) => c.id === "shares")!.unit).toBe("count")
  })

  it("leaves a gap null when a statement misses a year", () => {
    const gapped = buildFinancialCharts(gappedFundamentals, "all", t)
    // eps-fcf mixes income (2021,2022,2023) with cash flow (no 2022): the FCF
    // series must carry a null at 2022 rather than a fabricated zero.
    const epsFcf = gapped.find((c) => c.id === "eps-fcf")!
    expect(epsFcf.categories).toEqual(["2021", "2022", "2023"])
    expect(epsFcf.series[1].data).toEqual([1, null, 1.2])
  })

  it("marks buybacks unavailable on the cash-allocation chart", () => {
    const allocation = charts.find((c) => c.id === "cash-allocation")!
    expect(allocation.note).toBe("research.divFinBuybacksUnavailable")
  })
})