import { mount } from "@vue/test-utils"
import { describe, expect, it } from "vitest"
import DividendFinancialChart from "@/modules/instruments/dividendResearch/DividendFinancialChart.vue"
import type { FinancialChartDef } from "@/modules/instruments/dividendResearch/financials"

const moneyDef: FinancialChartDef = {
  id: "revenue",
  title: "Revenue",
  unit: "money",
  categories: ["2024", "2025"],
  series: [{ key: "revenue-0", label: "Revenue", unit: "money", data: [1000, 2000] }],
}

const countDef: FinancialChartDef = {
  id: "shares",
  title: "Shares outstanding",
  unit: "count",
  categories: ["2025"],
  series: [{ key: "shares-0", label: "Shares", unit: "count", data: [1234] }],
}

describe("DividendFinancialChart", () => {
  it("renders the title and toggles to an accessible data table", async () => {
    const w = mount(DividendFinancialChart, { props: { def: moneyDef, currency: "USD" } })
    expect(w.text()).toContain("Revenue")
    await w.findAll("button").find((b) => b.text() === "Show table")!.trigger("click")
    const table = w.find("table")
    expect(table.exists()).toBe(true)
    expect(table.text()).toContain("2024")
    expect(table.text()).toContain("2,000")
  })

  it("formats count units without a currency symbol", async () => {
    const w = mount(DividendFinancialChart, { props: { def: countDef, currency: "USD" } })
    await w.findAll("button").find((b) => b.text() === "Show table")!.trigger("click")
    expect(w.find("table").text()).toContain("1.23K")
    expect(w.find("table").text()).not.toContain("$")
  })

  it("shows Not available when the series has no data", () => {
    const empty: FinancialChartDef = {
      ...moneyDef,
      series: [{ key: "revenue-0", label: "Revenue", unit: "money", data: [null, null] }],
    }
    const w = mount(DividendFinancialChart, { props: { def: empty, currency: "USD" } })
    expect(w.text()).toContain("Not available")
  })
})