import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { describe, expect, it } from "vitest"
import DualCurrencyCell from "@/components/DualCurrencyCell.vue"
import { useAnonymizeStore } from "@/stores/anonymize"

/**
 * #272 — the price opt-out. A DualCurrencyCell renders a portfolio amount by
 * default (masked while the anonymize mask is on); `marketPrice` marks a
 * per-unit price — market data — which stays real even while masked.
 */
function mountCell(marketPrice: boolean, masked = true) {
  const pinia = createPinia()
  setActivePinia(pinia)
  if (masked) {
    const anonymize = useAnonymizeStore()
    anonymize.setEnabled(true)
    anonymize.setInScope(true)
  }
  return mount(DualCurrencyCell, {
    props: { primary: 100, primaryCurrency: "USD", marketPrice },
    global: { plugins: [pinia] },
  })
}

describe("DualCurrencyCell — #272 price opt-out", () => {
  it("masks a portfolio amount while the anonymize mask is on", () => {
    expect(mountCell(false).text()).toBe("****")
  })

  it("renders a market price unmasked even while the mask is on", () => {
    expect(mountCell(true).text()).toBe("$100.00")
  })

  it("renders real values when the mask is off", () => {
    expect(mountCell(false, false).text()).toBe("$100.00")
  })
})
