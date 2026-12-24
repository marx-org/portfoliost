import { flushPromises, mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { beforeEach, describe, expect, it, vi } from "vitest"
import HoldingsTable from "@/components/HoldingsTable.vue"
import * as portfoliosApi from "@/api/portfolios"
import * as fxApi from "@/api/fx"

vi.mock("vue-router", () => ({
  useRoute: () => ({ params: {}, fullPath: "/en/investments/holdings" }),
  useRouter: () => ({ push: vi.fn() }),
}))

vi.mock("@/api/portfolios", async (importOriginal) => {
  const actual = await importOriginal<typeof portfoliosApi>()
  return { ...actual, getPortfolioPositions: vi.fn(), getAllPositions: vi.fn() }
})

vi.mock("@/api/fx", () => ({
  getLatestRate: vi.fn(),
}))

const mockedFx = vi.mocked(fxApi)

/** Mock FX table, same shape as the real `/api/fx/latest` answers. */
const RATES: Record<string, number> = {
  "USD/PLN": 4,
  "PLN/USD": 0.25,
}

/**
 * #307/#308 — the consolidated table mixes portfolios whose `converted*`
 * amounts are denominated in DIFFERENT base currencies, and instruments in
 * yet other currencies. Sorting and totals must compare amounts converted to
 * the user's display currency, never the raw instrument-currency magnitudes.
 */
function position(overrides: Record<string, unknown> = {}) {
  return {
    id: `pos-${Math.random().toString(36).slice(2, 8)}`,
    portfolioId: "p-usd",
    portfolioName: "USD Account",
    symbol: "USCO",
    companyName: "US Co",
    assetType: "STOCK",
    quantity: 10,
    averageCostBasis: 90,
    totalCostBasis: 900,
    instrumentCurrency: "USD",
    purchaseCurrency: "USD",
    isOpen: true,
    currentPrice: 100,
    marketValue: 1000,
    unrealizedGainLoss: 100,
    realizedGainLoss: 0,
    percentageChange: 11.11,
    percentOfPortfolio: 50,
    // §48.6e B2 — the backend converts the instrument-native amounts into the
    // OWNING portfolio's base currency (declared in `displayCurrency`).
    convertedAverageCostBasis: 90,
    convertedCurrentPrice: 100,
    convertedMarketValue: 1000,
    convertedTotalCostBasis: 900,
    convertedUnrealizedGainLoss: 100,
    displayCurrency: "USD",
    labels: [],
    ...overrides,
  } as never
}

function mountGlobal(positions: never[], displayCurrency = "USD") {
  localStorage.setItem("portfoliost_display_currency", displayCurrency)
  const pinia = createPinia()
  setActivePinia(pinia)
  return mount(HoldingsTable, {
    props: { mode: "global", positions, portfolioName: "consolidated" },
    global: { plugins: [pinia], stubs: { RouterLink: { props: ["to"], template: '<a :href="to"><slot /></a>' } } },
  })
}

function rows(wrapper: ReturnType<typeof mountGlobal>) {
  return wrapper.findAll('[data-testid="holdings-row"]')
}

function symbols(wrapper: ReturnType<typeof mountGlobal>): string[] {
  return rows(wrapper).map((r) => r.text().match(/PLCO|USCO|XROW|YROW/)?.[0] ?? "?")
}

async function clickHeader(wrapper: ReturnType<typeof mountGlobal>, label: string) {
  const th = wrapper.findAll("thead th").find((h) => h.text().includes(label))!
  await th.trigger("click")
  await flushPromises()
}

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  mockedFx.getLatestRate.mockImplementation(async (from: string, to: string) => {
    const rate = RATES[`${from.toUpperCase()}/${to.toUpperCase()}`]
    return rate == null ? null : { rate, asOf: "2026-12-24" }
  })
})

describe("HoldingsTable — #307 market-value sort converts to the display currency", () => {
  it("sorts a PLN-instrument row and a PLN-base row by display value, not raw magnitude", async () => {
    // Row A: PLN-BASE portfolio (displayCurrency PLN) holding a PLN stock —
    // convertedMarketValue is the PLN base amount (identity: instrument=base).
    // Row B: USD-base portfolio holding a USD stock.
    // Display currency USD. Raw magnitudes: A 20,000 vs B 8,000 (A "bigger").
    // Display values: A 20,000 PLN × 0.25 = $5,000 vs B $8,000 — the order
    // REVERSES, which is exactly what the raw sort got wrong.
    const a = position({
      id: "a",
      symbol: "PLCO",
      portfolioId: "p-pln",
      portfolioName: "PLN Account",
      instrumentCurrency: "PLN",
      purchaseCurrency: "PLN",
      quantity: 100,
      averageCostBasis: 180,
      totalCostBasis: 18000,
      currentPrice: 200,
      marketValue: 20000,
      unrealizedGainLoss: 2000,
      convertedAverageCostBasis: 180,
      convertedCurrentPrice: 200,
      convertedMarketValue: 20000, // PLN base, identity (instrument = base)
      convertedTotalCostBasis: 18000,
      convertedUnrealizedGainLoss: 2000,
      displayCurrency: "PLN",
    })
    const b = position({ id: "b", symbol: "USCO", marketValue: 8000, convertedMarketValue: 8000 })

    const wrapper = mountGlobal([a as never, b as never], "USD")
    await flushPromises()

    // The PLN row's sub-line is converted at ITS OWN base's rate (20,000 PLN
    // × 0.25 = $5,000) — not at the first row's base, not at the raw amount.
    expect(rows(wrapper)[0].text()).toContain("$5,000.00")
    expect(mockedFx.getLatestRate).toHaveBeenCalledWith("PLN", "USD")

    await clickHeader(wrapper, "Market Value") // first click sorts ascending
    expect(symbols(wrapper)).toEqual(["PLCO", "USCO"]) // $5,000 before $8,000

    await clickHeader(wrapper, "Market Value") // descending
    expect(symbols(wrapper)).toEqual(["USCO", "PLCO"])
  })

  it("an amount whose conversion is unknown sorts last in BOTH directions", async () => {
    // EUR instrument in a PLN-base portfolio whose convertedMarketValue the
    // backend could not resolve (null): the row has no display-currency value.
    const unknown = position({
      id: "x",
      symbol: "XROW",
      instrumentCurrency: "EUR",
      marketValue: 99999,
      convertedMarketValue: null,
      displayCurrency: "PLN",
    })
    const known = position({ id: "y", symbol: "YROW", marketValue: 5000, convertedMarketValue: 5000 })

    const wrapper = mountGlobal([unknown as never, known as never], "USD")
    await flushPromises()

    await clickHeader(wrapper, "Market Value") // ascending: the known 5,000 first
    expect(symbols(wrapper)).toEqual(["YROW", "XROW"])
    await clickHeader(wrapper, "Market Value") // descending: still last, not "biggest"
    expect(symbols(wrapper)).toEqual(["YROW", "XROW"])
  })
})

describe("HoldingsTable — #308 totals sum converted amounts, not raw magnitudes", () => {
  it("totals a mixed-currency consolidated portfolio in the display currency", async () => {
    // Display PLN. Row A: USD-base portfolio, USD stock worth $1,000
    // (convertedMarketValue 1,000 USD → 4,000 PLN). Row B: PLN-base
    // portfolio, PLN stock worth 4,000 PLN (identity).
    // The old total added the raw magnitudes (1,000 + 4,000 = 5,000) and
    // labelled the sum "zł" — the reported 770k-vs-whole-portfolio gap.
    const a = position({
      id: "a",
      symbol: "USCO",
      marketValue: 1000,
      convertedMarketValue: 1000,
      unrealizedGainLoss: 100,
      convertedUnrealizedGainLoss: 100,
    })
    const b = position({
      id: "b",
      symbol: "PLCO",
      portfolioId: "p-pln",
      portfolioName: "PLN Account",
      instrumentCurrency: "PLN",
      purchaseCurrency: "PLN",
      quantity: 100,
      currentPrice: 40,
      marketValue: 4000,
      unrealizedGainLoss: 400,
      convertedMarketValue: 4000, // PLN base, identity
      convertedUnrealizedGainLoss: 400,
      displayCurrency: "PLN",
    })

    const wrapper = mountGlobal([a as never, b as never], "PLN")
    await flushPromises()
    expect(mockedFx.getLatestRate).toHaveBeenCalledWith("USD", "PLN")

    // 1,000 USD × 4 + 4,000 PLN = 8,000 PLN — not the raw 5,000 sum.
    const mvTotal = wrapper.get('[data-testid="holdings-total-market-value"]').text()
    expect(mvTotal).toContain("8,000.00")
    expect(mvTotal).not.toContain("5,000.00")
    expect(mvTotal).not.toContain("$")
    // Unrealized follows the same path: 100 USD × 4 + 400 PLN = 800 PLN.
    const uglTotal = wrapper.get('[data-testid="holdings-total-unrealized"]').text()
    expect(uglTotal).toContain("800.00")
    expect(uglTotal).not.toContain("$")
  })

  it("a row whose conversion is unknown blanks the total instead of summing a guess", async () => {
    const unknown = position({
      id: "x",
      symbol: "XROW",
      instrumentCurrency: "EUR",
      marketValue: 1000,
      convertedMarketValue: null,
      displayCurrency: "PLN",
    })
    const known = position({ id: "y", symbol: "YROW", marketValue: 5000, convertedMarketValue: 5000 })

    const wrapper = mountGlobal([unknown as never, known as never], "USD")
    await flushPromises()

    // The EUR row has no base-currency amount (instrument ≠ base, no
    // conversion) — the total is unknown ("—"), never 5,000 + a dropped row.
    const mvTotal = wrapper.get('[data-testid="holdings-total-market-value"]').text()
    expect(mvTotal).toBe("—")
  })

  it("an unpriced open position contributes 0 to the total, not a blank", async () => {
    // closed-holdings e2e regression: a fresh position has no market value
    // until the quote refresh lands. The total has always counted it as 0
    // (`marketValue || 0`, and the spec's own `openTotal = Σ marketValue ?? 0`);
    // the blank rule is for PRESENT-but-unconvertible amounts, not absent ones.
    const unpriced = position({
      id: "u",
      symbol: "UNPRICED",
      currentPrice: null,
      marketValue: null,
      convertedMarketValue: null,
      unrealizedGainLoss: null,
      convertedUnrealizedGainLoss: null,
    })
    const priced = position({ id: "p", symbol: "PRICED", marketValue: 2500, convertedMarketValue: 2500 })

    const wrapper = mountGlobal([unpriced as never, priced as never], "USD")
    await flushPromises()

    const mvTotal = wrapper.get('[data-testid="holdings-total-market-value"]').text()
    expect(mvTotal).toContain("2,500.00")
    expect(mvTotal).not.toContain("—")
  })

  it("group subtotals convert per row instead of scaling one raw sum", async () => {
    // Same two rows as the sort test, grouped by owning portfolio: the PLN
    // group's subtotal is $5,000 (20,000 PLN × 0.25), the USD group $8,000 —
    // not one raw sum × the first row's rate.
    const a = position({
      id: "a",
      symbol: "PLCO",
      portfolioId: "p-pln",
      portfolioName: "PLN Account",
      instrumentCurrency: "PLN",
      purchaseCurrency: "PLN",
      quantity: 100,
      currentPrice: 200,
      marketValue: 20000,
      convertedMarketValue: 20000,
      displayCurrency: "PLN",
    })
    const b = position({ id: "b", symbol: "USCO", marketValue: 8000, convertedMarketValue: 8000 })

    const wrapper = mountGlobal([a as never, b as never], "USD")
    await wrapper.get('select[aria-label="Group by"]').setValue("portfolio")
    await flushPromises()

    const subtotals = wrapper
      .findAll("tr")
      .map((t) => t.text())
      .filter((t) => t.includes("subtotal"))
    expect(subtotals.some((t) => t.includes("PLN Account") && t.includes("$5,000.00"))).toBe(true)
    expect(subtotals.some((t) => t.includes("USD Account") && t.includes("$8,000.00"))).toBe(true)
  })
})
