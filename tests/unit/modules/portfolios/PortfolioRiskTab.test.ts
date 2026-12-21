import { flushPromises, mount } from "@vue/test-utils"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import PortfolioRiskTab from "@/modules/portfolios/PortfolioRiskTab.vue"
import * as portfoliosApi from "@/api/portfolios"
import { i18n } from "@/i18n"

// #270 — `/risk-metrics` withholds a rate with a reason (`no_capital` for a
// window with no capital, `insufficient_history` when the MWR index is
// unavailable). The Risk tab's MWR cell must render that reason instead of a
// bare em-dash — in both languages — and stay bare when no reason was sent.

vi.mock("vue-router", () => ({
  useRoute: () => ({ params: { id: "p1" } }),
  useRouter: () => ({ push: vi.fn() }),
}))

vi.mock("@/api/portfolios", async (importOriginal) => {
  const actual = await importOriginal<typeof portfoliosApi>()
  return { ...actual, getPortfolioRiskMetrics: vi.fn() }
})

const mocked = vi.mocked(portfoliosApi)

function riskMetrics(overrides: Record<string, unknown> = {}) {
  return {
    sharpeRatio: 1.2,
    sortinoRatio: 1.5,
    calmarRatio: 0.8,
    volatility: 12.5,
    maxDrawdown: -0.2,
    winRate: 60,
    moneyWeightedReturn: 14.5,
    periodReturnPercent: 11.25,
    annualizedReturn: 10.1,
    annualizedReturnWithheldReason: null,
    moneyWeightedReturnWithheldReason: null,
    ...overrides,
  }
}

async function mountTab() {
  const wrapper = mount(PortfolioRiskTab)
  await flushPromises()
  return wrapper
}

describe("PortfolioRiskTab — #270 withheld MWR reason", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })
  afterEach(() => {
    i18n.global.locale.value = "en"
  })

  it("renders the measured MWR as a percent, with no reason text", async () => {
    mocked.getPortfolioRiskMetrics.mockResolvedValue(riskMetrics() as never)
    const w = await mountTab()
    expect(w.get('[data-testid="risk-mwr"]').text()).toContain("14.50%")
    expect(w.find('[data-testid="risk-mwr-withheld"]').exists()).toBe(false)
  })

  it("labels the MWR cell in Polish", async () => {
    mocked.getPortfolioRiskMetrics.mockResolvedValue(riskMetrics() as never)
    i18n.global.locale.value = "pl"
    const w = await mountTab()
    expect(w.text()).toContain("Zwrot ważony ilością pieniędzy")
  })

  it("says nothing was invested when the window has no capital, in en and pl", async () => {
    mocked.getPortfolioRiskMetrics.mockResolvedValue(
      riskMetrics({ moneyWeightedReturn: null, moneyWeightedReturnWithheldReason: "no_capital" }) as never,
    )
    const en = await mountTab()
    expect(en.get('[data-testid="risk-mwr"]').text()).toBe("—")
    expect(en.get('[data-testid="risk-mwr-withheld"]').text()).toBe("nothing invested yet")

    i18n.global.locale.value = "pl"
    const pl = await mountTab()
    expect(pl.get('[data-testid="risk-mwr"]').text()).toBe("—")
    expect(pl.get('[data-testid="risk-mwr-withheld"]').text()).toBe("jeszcze nie inwestowano środków")
  })

  it("says the history is too short for insufficient_history, in en and pl", async () => {
    mocked.getPortfolioRiskMetrics.mockResolvedValue(
      riskMetrics({ moneyWeightedReturn: null, moneyWeightedReturnWithheldReason: "insufficient_history" }) as never,
    )
    const en = await mountTab()
    expect(en.get('[data-testid="risk-mwr"]').text()).toBe("—")
    expect(en.get('[data-testid="risk-mwr-withheld"]').text()).toBe("not enough history yet")

    i18n.global.locale.value = "pl"
    const pl = await mountTab()
    expect(pl.get('[data-testid="risk-mwr-withheld"]').text()).toBe("za mało historii")
  })

  it("leaves the em-dash bare when the backend sent no reason", async () => {
    mocked.getPortfolioRiskMetrics.mockResolvedValue(
      riskMetrics({ moneyWeightedReturn: null, moneyWeightedReturnWithheldReason: null }) as never,
    )
    const w = await mountTab()
    expect(w.get('[data-testid="risk-mwr"]').text()).toBe("—")
    expect(w.find('[data-testid="risk-mwr-withheld"]').exists()).toBe(false)
  })

  it("falls back to the generic wording for a reason it does not name", async () => {
    mocked.getPortfolioRiskMetrics.mockResolvedValue(
      riskMetrics({ moneyWeightedReturn: null, moneyWeightedReturnWithheldReason: "something_new" }) as never,
    )
    const w = await mountTab()
    expect(w.get('[data-testid="risk-mwr-withheld"]').text()).toBe("not available")
  })
})
