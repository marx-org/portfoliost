import { mount } from "@vue/test-utils"
import { describe, expect, it } from "vitest"
import DividendYieldChart from "@/modules/instruments/dividendResearch/DividendYieldChart.vue"
import DividendQualityScore from "@/modules/instruments/dividendResearch/DividendQualityScore.vue"

describe("DividendYieldChart", () => {
  it("shows Not available with no bands", () => {
    const w = mount(DividendYieldChart, { props: { bands: [] } })
    expect(w.text()).toContain("Not available")
  })
  it("renders the title with bands", () => {
    const w = mount(DividendYieldChart, { props: { bands: [{ year: 2025, low: 1, mid: 2, high: 3 }] } })
    expect(w.text()).toContain("Historical yield")
  })
})

describe("DividendQualityScore", () => {
  it("shows Not available for a null score", () => {
    const w = mount(DividendQualityScore, { props: { score: null } })
    expect(w.text()).toContain("Not available")
  })
  it("renders the overall and component breakdown", () => {
    const w = mount(DividendQualityScore, {
      props: { score: { overall: 80, components: [{ label: "Safety", value: 90 }] } },
    })
    expect(w.text()).toContain("80")
    expect(w.text()).toContain("Safety")
    expect(w.text()).toContain("90")
  })
})