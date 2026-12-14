import { beforeEach, describe, expect, it } from "vitest"
import { createPinia, setActivePinia } from "pinia"
import { useAnonymizeStore } from "@/stores/anonymize"
import {
  formatAmount,
  formatCompactCurrency,
  formatCurrency,
  formatDate,
  formatNumber,
  formatPercent,
  formatQuantity,
  formatSignedAmount,
  formatSignedCurrency,
} from "@/utils/format"

// The mask is gated in the formatters behind the store. These tests drive the
// store the same way the router does (setEnabled + setInScope) and assert on
// the rendered output. format.test.ts — which never activates pinia — is the
// companion proof that the unmasked path is untouched.
describe("format (#272 — the anonymize mask)", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    const s = useAnonymizeStore()
    s.setEnabled(true)
    s.setInScope(true)
  })

  it("masks every currency amount while the toggle is on and the route is in scope", () => {
    expect(formatCurrency(1234.56, "USD")).toBe("****")
    expect(formatAmount(1234.56, "USD")).toBe("****")
    expect(formatCompactCurrency(1234567, "USD")).toBe("****")
    // The unknown-currency path masks too: the mask replaces the whole render.
    expect(formatCurrency(1234.56, null)).toBe("****")
  })

  it("the signed variants mask before the sign — no direction leaks", () => {
    expect(formatSignedAmount(1234.56, "USD")).toBe("****")
    expect(formatSignedAmount(-1234.56, "USD")).toBe("****")
    expect(formatSignedCurrency(1234.56, "USD")).toBe("****")
    expect(formatSignedCurrency(-1234.56, "USD")).toBe("****")
  })

  it("null and NaN still render the em dash, masked or not", () => {
    expect(formatCurrency(null, "USD")).toBe("—")
    expect(formatSignedCurrency(undefined, "USD")).toBe("—")
    expect(formatCompactCurrency(Number.NaN, "USD")).toBe("—")
  })

  it("quantities, percentages, plain numbers and dates are never masked", () => {
    // flag on + route in scope (set in beforeEach): the strongest case for an
    // accidental mask — these four must still render their real values.
    expect(formatQuantity(1234.5678)).not.toBe("****")
    expect(formatPercent(12.34)).not.toBe("****")
    expect(formatNumber(1234.5)).not.toBe("****")
    expect(formatDate("2026-12-14T00:00:00Z")).not.toBe("****")
    // flag off: same inputs, same unmasked outputs — the gate never touches
    // these formatters in either state (acceptance: "unchanged in both cases").
    useAnonymizeStore().setEnabled(false)
    expect(formatQuantity(1234.5678)).not.toBe("****")
    expect(formatPercent(12.34)).not.toBe("****")
    expect(formatNumber(1234.5)).not.toBe("****")
    expect(formatDate("2026-12-14T00:00:00Z")).not.toBe("****")
  })

  it("an out-of-scope route renders real values with the toggle on", () => {
    useAnonymizeStore().setInScope(false) // research/admin
    expect(formatCurrency(1234.56, "USD")).not.toBe("****")
    expect(formatSignedCurrency(1234.56, "USD")).not.toBe("****")
    expect(formatCompactCurrency(1234567, "USD")).not.toBe("****")
  })

  it("the toggle off restores the real values on an in-scope route", () => {
    expect(formatCurrency(1234.56, "USD")).toBe("****")
    useAnonymizeStore().setEnabled(false)
    expect(formatCurrency(1234.56, "USD")).not.toBe("****")
  })
})
