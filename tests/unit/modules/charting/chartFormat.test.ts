import { beforeEach, describe, expect, it } from "vitest"
import { createPinia, setActivePinia } from "pinia"
import { axisCurrency, axisPercent, labelCurrency, labelPercent } from "@/modules/charting/chartFormat"
import { useAnonymizeStore } from "@/stores/anonymize"

describe("chartFormat", () => {
  it("formats axis currency compactly without float noise", () => {
    const pln = axisCurrency(80, "PLN")
    expect(pln).toContain("80")
    expect(pln).not.toContain(".")
    expect(axisCurrency(1234567, "USD")).toBe("$1.2M")
  })

  it("formats percent ticks to at most one decimal with the unit", () => {
    expect(axisPercent(80)).toBe("80%")
    expect(axisPercent(69.72577697)).toBe("69.7%")
    expect(axisPercent(-24.97272669)).toBe("-25%")
  })

  it("rounds data labels and adds an explicit positive sign", () => {
    expect(labelCurrency(1234.5678, "USD")).toBe("$1.2K")
    expect(labelPercent(8.13340118)).toBe("+8.1%")
    expect(labelPercent(-1.24805828)).toBe("-1.2%")
    expect(labelPercent(0)).toBe("0%")
  })

  it("is null-safe for missing data points (YoY lines with no prior year)", () => {
    expect(axisCurrency(null, "USD")).toBe("")
    expect(labelCurrency(undefined, "USD")).toBe("")
    expect(axisPercent(null)).toBe("")
    expect(labelPercent(null)).toBe("")
  })
})

// #272 — axis ticks and data labels are money too. They rendered through their
// own Intl call until the mask gate reached chartFormat, leaking the real
// magnitudes on the most prominent surface of every charting page.
describe("chartFormat (#272 — the anonymize mask)", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    const s = useAnonymizeStore()
    s.setEnabled(true)
    s.setInScope(true)
  })

  it("axis ticks and data labels render the fixed mask while in scope", () => {
    expect(axisCurrency(1234567, "USD")).toBe("****")
    expect(axisCurrency(80, "PLN")).toBe("****")
    expect(labelCurrency(1234.5678, "USD")).toBe("****")
  })

  it("an out-of-scope route keeps real values with the toggle on", () => {
    useAnonymizeStore().setInScope(false) // research/admin
    expect(axisCurrency(1234567, "USD")).toContain("1.2M")
    expect(labelCurrency(1234.5678, "USD")).toContain("1.2K")
  })

  it("percent ticks and labels are never masked", () => {
    expect(axisPercent(80)).not.toBe("****")
    expect(labelPercent(8.13)).not.toBe("****")
  })

  it("missing points still render an empty label, masked or not", () => {
    expect(axisCurrency(null, "USD")).toBe("")
    expect(labelCurrency(undefined, "USD")).toBe("")
  })
})