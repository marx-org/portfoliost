import { mount } from "@vue/test-utils"
import { describe, expect, it } from "vitest"
import DividendForecastScenarioTable from "@/modules/instruments/dividendResearch/DividendForecastScenarioTable.vue"
import DividendMultipleScenarioCard from "@/modules/instruments/dividendResearch/DividendMultipleScenarioCard.vue"
import DividendScenarioChart from "@/modules/instruments/dividendResearch/DividendScenarioChart.vue"
import { defaultWorkbench } from "@/modules/instruments/dividendResearch/workbench"

describe("DividendForecastScenarioTable", () => {
  it("renders five year rows and marks an edited cell as user-sourced", async () => {
    const state = defaultWorkbench(2027)
    const w = mount(DividendForecastScenarioTable, { props: { scenario: state.scenarios.base, method: "dcf" } })
    expect(w.findAll("tbody tr")).toHaveLength(5)
    const eps = w.findAll("tbody tr")[0].findAll("input")[2]
    await eps.setValue("3")
    expect(w.text()).toContain("User")
  })
})

describe("DividendMultipleScenarioCard", () => {
  it("shows Not available with no results", () => {
    const w = mount(DividendMultipleScenarioCard, { props: { state: defaultWorkbench(2027), currency: "USD" } })
    expect(w.text()).toContain("Not available")
  })
  it("shows the computed price when a result is supplied", () => {
    const state = defaultWorkbench(2027)
    state.scenarios.base.price = 150
    state.scenarios.base.cagr = 12
    const w = mount(DividendMultipleScenarioCard, { props: { state, currency: "USD" } })
    expect(w.text()).toContain("150")
  })
})

describe("DividendScenarioChart", () => {
  it("shows Not available with no computed prices", () => {
    const w = mount(DividendScenarioChart, { props: { state: defaultWorkbench(2027), currency: "USD" } })
    expect(w.text()).toContain("Not available")
  })
  it("toggles to a data table", async () => {
    const state = defaultWorkbench(2027)
    state.scenarios.base.price = 150
    const w = mount(DividendScenarioChart, { props: { state, currency: "USD" } })
    const toggle = w.findAll("button").find((b) => /Show table/.test(b.text()))!
    await toggle.trigger("click")
    expect(w.find("table").exists()).toBe(true)
  })
})