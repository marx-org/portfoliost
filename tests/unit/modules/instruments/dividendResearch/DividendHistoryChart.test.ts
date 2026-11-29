import { mount } from "@vue/test-utils"
import { describe, expect, it } from "vitest"
import DividendHistoryChart from "@/modules/instruments/dividendResearch/DividendHistoryChart.vue"
import type { DividendRow } from "@/modules/instruments/dividendResearch/dividendPolicy"

const NOW = Date.UTC(2026, 5, 1)
const currentYear = new Date(NOW).getFullYear()

const rows: DividendRow[] = [
  { date: "2025-05-12", year: currentYear - 1, amount: 1, currency: "USD", type: "regular", paymentDate: "2025-05-15" },
  { date: "2025-08-12", year: currentYear - 1, amount: 3, currency: "USD", type: "special", paymentDate: "2025-08-15" },
  { date: "2026-05-12", year: currentYear, amount: 1, currency: "USD", type: "regular", paymentDate: null },
]

describe("DividendHistoryChart", () => {
  it("starts with special dividends hidden and toggles them on", async () => {
    const w = mount(DividendHistoryChart, { props: { rows, currency: "USD", now: NOW } })
    const toggle = () => w.findAll("button").find((b) => /special dividends/.test(b.text()))
    expect(toggle()!.text()).toBe("Show special dividends")
    await toggle()!.trigger("click")
    expect(toggle()!.text()).toBe("Hide special dividends")
  })

  it("outlines the incomplete current year", () => {
    const w = mount(DividendHistoryChart, { props: { rows, currency: "USD", now: NOW } })
    expect(w.text()).toContain(`${currentYear} is incomplete`)
  })

  it("shows Not available with no rows", () => {
    const w = mount(DividendHistoryChart, { props: { rows: [], currency: "USD", now: NOW } })
    expect(w.text()).toContain("Not available")
  })
})