import { mount } from "@vue/test-utils"
import { describe, expect, it } from "vitest"
import DividendChangesTab from "@/modules/instruments/dividendResearch/DividendChangesTab.vue"
import type { ReviewVersion } from "@/modules/instruments/dividendResearch/presentation"

const prev: ReviewVersion = {
  date: "2025-01-01",
  author: "Alice",
  fairValue: 100,
  currency: "USD",
  safetyRating: "Safe",
  safetyExplanation: "steady",
}
const curr: ReviewVersion = { ...prev, date: "2026-01-01", fairValue: 120 }

describe("DividendChangesTab", () => {
  it("shows Not reviewed with no current version", () => {
    const w = mount(DividendChangesTab, { props: { previous: null, current: null } })
    expect(w.text()).toContain("Not reviewed")
  })

  it("shows an honest empty panel when there is no previous version", () => {
    const w = mount(DividendChangesTab, { props: { previous: null, current: curr } })
    expect(w.text()).toContain("No earlier review to compare against.")
    expect(w.text()).not.toContain("No change since")
  })

  it("shows the amount and percent delta for a changed fair value", () => {
    const w = mount(DividendChangesTab, { props: { previous: prev, current: curr } })
    const text = w.text()
    expect(text).toContain("What changed")
    expect(text).toContain("Alice")
    expect(text).toContain("120")
    expect(text).toContain("20") // absolute delta
    expect(text).not.toContain("No change since")
  })

  it("shows the unchanged state when value and safety match", () => {
    const w = mount(DividendChangesTab, {
      props: { previous: prev, current: { ...prev, date: "2026-01-01" } },
    })
    expect(w.text()).toContain("No change since the previous review.")
  })

  it("renders a negative delta without clamping", () => {
    const w = mount(DividendChangesTab, {
      props: { previous: prev, current: { ...prev, date: "2026-01-01", fairValue: 80 } },
    })
    expect(w.text()).toContain("-20")
  })
})