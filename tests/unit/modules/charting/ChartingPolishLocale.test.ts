import { mount } from "@vue/test-utils"
import { nextTick } from "vue"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { i18n } from "@/i18n"
import QuarterlyIncomeChart from "@/modules/charting/QuarterlyIncomeChart.vue"
import SectorAllocationChart from "@/modules/charting/SectorAllocationChart.vue"
import CashHistoryChart from "@/modules/charting/CashHistoryChart.vue"

// #209 — the charting SFCs were the last cluster of hardcoded English. These
// tests render three of them with locale = "pl" and assert the Polish table
// headers, the Polish empty-scope sentence and the Polish footnote, so a
// regression to a literal fails here rather than in the browser.
//
// The locale switch is awaited: `t()` is reactive, but the DOM only catches up
// on the next tick, and asserting straight after the flip reads the old render.

function withLocale(locale: "en" | "pl") {
  i18n.global.locale.value = locale
}

describe("Charting views render in Polish", () => {
  beforeEach(() => withLocale("pl"))
  afterEach(() => withLocale("en"))

  it("localises the quarterly-income table and its empty-scope message", async () => {
    const wrapper = mount(QuarterlyIncomeChart, { props: { points: [], currency: "USD" } })
    expect(wrapper.text()).toContain("Brak kwartalnych dochodów dla tego zakresu.")
    expect(wrapper.text()).not.toContain("No quarterly income for this scope.")

    withLocale("en")
    await nextTick()
    expect(wrapper.text()).toContain("No quarterly income for this scope.")
  })

  it("localises the sector allocation headers and footnote", () => {
    const wrapper = mount(SectorAllocationChart, {
      props: { slices: [{ key: "tech", label: "Technology", value: 100 }] },
    })
    const text = wrapper.text()

    expect(text).toContain("Sektor")
    expect(text).toContain("Udział")
    expect(text).toContain("Sektory wynikają z istniejącej klasyfikacji")
    expect(text).not.toContain("Sectors follow the existing classification")
  })

  it("localises the cash-history headers and its empty-scope message", () => {
    const empty = mount(CashHistoryChart, { props: { series: [], currency: "USD" } })
    expect(empty.text()).toContain("Brak historii gotówki dla tego zakresu.")
    expect(empty.text()).not.toContain("No cash history for this scope.")

    const populated = mount(CashHistoryChart, {
      props: {
        series: [{ key: "Main", label: "Main", points: [{ date: "2026-09-01", balance: 1000 }] }],
        currency: "USD",
      },
    })
    expect(populated.text()).toContain("Ostatnie saldo")
    expect(populated.text()).not.toContain("Latest balance")
  })
})