import { effectScope } from "vue"
import { createPinia, setActivePinia } from "pinia"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useMultiDisplayConversion } from "@/composables/useMultiDisplayConversion"
import * as fxApi from "@/api/fx"

vi.mock("@/api/fx", () => ({
  getLatestRate: vi.fn(),
}))

const mockedFx = vi.mocked(fxApi)

/** Mock FX table, same shape as the real `/api/fx/latest` answers. */
const RATES: Record<string, number> = {
  "USD/PLN": 4,
  "PLN/USD": 0.25,
  "EUR/PLN": 4.3,
}

beforeEach(() => {
  setActivePinia(createPinia())
  localStorage.clear()
  vi.clearAllMocks()
  mockedFx.getLatestRate.mockImplementation(async (from: string, to: string) => {
    const rate = RATES[`${from.toUpperCase()}/${to.toUpperCase()}`]
    return rate == null ? null : { rate, asOf: "2026-12-24" }
  })
})

function setup(sources: Array<string | null | undefined>) {
  const scope = effectScope()
  let api!: ReturnType<typeof useMultiDisplayConversion>
  scope.run(() => {
    api = useMultiDisplayConversion(() => sources)
  })
  return api!
}

describe("useMultiDisplayConversion (#307/#308)", () => {
  it("identity source: rate 1, converts as-is, fetches nothing", () => {
    localStorage.setItem("portfoliost_display_currency", "USD")
    const { rateFor, convert } = setup(["USD"])
    expect(rateFor("USD")).toBe(1)
    expect(convert("USD", 123.45)).toBe(123.45)
    expect(mockedFx.getLatestRate).not.toHaveBeenCalled()
  })

  it("resolves one rate per distinct source and converts per amount", async () => {
    localStorage.setItem("portfoliost_display_currency", "PLN")
    const { rateFor, convert } = setup(["USD", "PLN", "USD"])
    // Pending: nothing converts without a rate (§66.3 rule 1).
    expect(convert("USD", 100)).toBeNull()
    await vi.waitFor(() => expect(rateFor("USD")).toBe(4))
    expect(convert("USD", 100)).toBe(400)
    // The identity source never fetches; the duplicate source fetches once.
    expect(rateFor("PLN")).toBe(1)
    expect(mockedFx.getLatestRate.mock.calls.filter(([f, t]) => f === "USD" && t === "PLN")).toHaveLength(1)
  })

  it("an unresolvable pair stays unknown (null), never a guess", async () => {
    localStorage.setItem("portfoliost_display_currency", "PLN")
    const { rateFor, convert } = setup(["CHF"])
    await vi.waitFor(() => expect(mockedFx.getLatestRate).toHaveBeenCalledWith("CHF", "PLN"))
    expect(rateFor("CHF")).toBeNull()
    expect(convert("CHF", 100)).toBeNull()
    // No retry storm: one fetch per pair for the page lifetime.
    expect(mockedFx.getLatestRate).toHaveBeenCalledTimes(1)
  })

  it("null amounts stay null whatever the rate", () => {
    localStorage.setItem("portfoliost_display_currency", "PLN")
    const { convert } = setup(["USD"])
    expect(convert("USD", null)).toBeNull()
    expect(convert("USD", undefined)).toBeNull()
    expect(convert(null, 100)).toBeNull()
  })

  it("switching the display currency re-resolves against the new target", async () => {
    localStorage.setItem("portfoliost_display_currency", "PLN")
    const { useDisplayCurrencyStore } = await import("@/stores/displayCurrency")
    const scope = effectScope()
    let api!: ReturnType<typeof useMultiDisplayConversion>
    scope.run(() => {
      api = useMultiDisplayConversion(() => ["USD"])
    })
    await vi.waitFor(() => expect(api!.rateFor("USD")).toBe(4))

    useDisplayCurrencyStore().setCurrency("EUR")
    // The old target's rate must never be read for the new one.
    expect(api!.rateFor("USD")).toBeNull()
    await vi.waitFor(() => expect(mockedFx.getLatestRate).toHaveBeenCalledWith("USD", "EUR"))
    expect(api!.rateFor("USD")).toBeNull() // EUR pair unresolvable in the mock table
  })
})
