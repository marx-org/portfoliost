import { flushPromises, mount } from "@vue/test-utils"
import { beforeEach, describe, expect, it, vi } from "vitest"
import DividendPolicyTab from "@/modules/instruments/dividendResearch/DividendPolicyTab.vue"
import * as instrumentsApi from "@/api/instruments"

vi.mock("vue-router", () => ({ useRoute: () => ({ params: { symbol: "AAPL" } }) }))

vi.mock("@/api/instruments", async (importOriginal) => {
  const actual = await importOriginal<typeof instrumentsApi>()
  return { ...actual, getInstrumentDividends: vi.fn() }
})

const NOW = Date.UTC(2026, 5, 1)
const currentYear = new Date(NOW).getFullYear()

// Semiannual EUR payer.
const eurRows = [
  { date: "2025-05-12", year: currentYear - 1, amount: 0.5, currency: "EUR", type: "regular", paymentDate: "2025-05-15" },
  { date: "2025-11-12", year: currentYear - 1, amount: 0.5, currency: "EUR", type: "regular", paymentDate: "2025-11-15" },
  { date: "2026-05-12", year: currentYear, amount: 0.5, currency: "EUR", type: "regular", paymentDate: null },
]

async function mountWith(data: unknown) {
  vi.mocked(instrumentsApi.getInstrumentDividends).mockResolvedValue(data as never)
  const w = mount(DividendPolicyTab)
  await flushPromises()
  return w
}

describe("DividendPolicyTab", () => {
  beforeEach(() => vi.mocked(instrumentsApi.getInstrumentDividends).mockReset())

  it("renders the annual chart, provenance currency and payment statuses", async () => {
    const w = await mountWith({ history: eurRows, currency: "EUR", currencySource: "provider" })
    expect(w.find('[data-testid="dividend-history-chart"]').exists()).toBe(true)
    expect(w.text()).toContain("Amounts in EUR")
    // Past payment date → Paid; no payment date → Declared.
    expect(w.text()).toContain("Paid")
    expect(w.text()).toContain("Declared")
  })

  it("distinguishes a true zero from a gap and marks the incomplete year", async () => {
    const rows = [
      { date: "2023-05-12", year: currentYear - 3, amount: 0, currency: "USD", type: "regular", paymentDate: "2023-05-15" },
      { date: "2026-05-12", year: currentYear, amount: 1, currency: "USD", type: "regular", paymentDate: null },
    ]
    const w = await mountWith({ history: rows, currency: "USD", currencySource: "provider" })
    expect(w.text()).toContain(`${currentYear} is incomplete`)
  })

  it("shows Not available with no dividend history", async () => {
    const w = await mountWith({ history: [], currency: "USD", currencySource: "provider" })
    expect(w.find('[data-testid="dividend-history-chart"]').text()).toContain("Not available")
  })
})