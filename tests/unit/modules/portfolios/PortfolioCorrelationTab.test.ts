import { flushPromises, mount } from "@vue/test-utils"
import { createPinia } from "pinia"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import PortfolioCorrelationTab from "@/modules/portfolios/PortfolioCorrelationTab.vue"
import * as instrumentsApi from "@/api/instruments"
import * as portfoliosApi from "@/api/portfolios"
import * as fxApi from "@/api/fx"
import { i18n } from "@/i18n"

vi.mock("vue-router", () => ({
  useRoute: () => ({ params: { id: "p1" } }),
  useRouter: () => ({ push: vi.fn() }),
}))

vi.mock("@/api/portfolios", async (importOriginal) => {
  const actual = await importOriginal<typeof portfoliosApi>()
  return { ...actual, getPortfolioPositions: vi.fn() }
})

vi.mock("@/api/instruments", async (importOriginal) => {
  const actual = await importOriginal<typeof instrumentsApi>()
  return { ...actual, getPriceBars: vi.fn() }
})

vi.mock("@/api/fx", async (importOriginal) => {
  const actual = await importOriginal<typeof fxApi>()
  return { ...actual, getLatestRate: vi.fn() }
})

const mockedPortfolios = vi.mocked(portfoliosApi)
const mockedInstruments = vi.mocked(instrumentsApi)
const mockedFx = vi.mocked(fxApi)

const DAY = 86_400_000
// Inside the trailing 365 days, whatever "today" is when the suite runs.
const START = Date.now() - 60 * DAY

/** 40 daily closes from an alternating +2% / −1% return pattern. */
function bars(returns: number[], start = START) {
  const dates: string[] = []
  const closes: number[] = []
  let close = 100
  dates.push(new Date(start).toISOString().slice(0, 10))
  closes.push(close)
  returns.forEach((r, i) => {
    close *= 1 + r
    dates.push(new Date(start + (i + 1) * DAY).toISOString().slice(0, 10))
    closes.push(close)
  })
  return { symbol: "", timeframe: "daily", stale: false, currency: "USD", dates, closes }
}

const PATTERN = Array.from({ length: 39 }, (_, i) => (i % 2 ? -0.01 : 0.02))
const DOUBLE = PATTERN.map((r) => r * 2)

function position(symbol: string, overrides: Record<string, unknown> = {}) {
  return {
    id: `pos-${symbol}`,
    portfolioId: "p1",
    symbol,
    quantity: 10,
    isOpen: true,
    instrumentCurrency: "USD",
    marketValue: 1000,
    ...overrides,
  } as never
}

// The tab reads the display-currency store, so it needs a Pinia instance at
// mount time (the global setup only installs i18n).
async function mountTab() {
  const wrapper = mount(PortfolioCorrelationTab, { global: { plugins: [i18n, createPinia()] } })
  await flushPromises()
  return wrapper
}

describe("PortfolioCorrelationTab correlation matrix (#320)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockedFx.getLatestRate.mockResolvedValue(null)
  })
  afterEach(() => {
    i18n.global.locale.value = "en"
  })

  it("renders a matrix for two held symbols, diagonal and identical-series cells as 1.00", async () => {
    mockedPortfolios.getPortfolioPositions.mockResolvedValue([position("AAPL"), position("MSFT"), position("AAPL")])
    mockedInstruments.getPriceBars.mockImplementation(async (symbol) => ({ ...bars(PATTERN), symbol }) as never)

    const w = await mountTab()
    const table = w.get('[data-testid="portfolio-correlation"]')
    expect(table.text()).toContain("AAPL")
    expect(table.text()).toContain("MSFT")
    expect(table.findAll("td").map((td) => td.text())).toEqual(["1.00", "1.00", "1.00", "1.00"])
    expect(mockedInstruments.getPriceBars).toHaveBeenCalledTimes(2)
  })

  it("requests the trailing 365 days and filters out-of-window bars", async () => {
    const to = new Date().toISOString().slice(0, 10)
    const from = new Date(Date.now() - 365 * DAY).toISOString().slice(0, 10)
    mockedPortfolios.getPortfolioPositions.mockResolvedValue([position("AAPL"), position("MSFT")])
    mockedInstruments.getPriceBars.mockImplementation(async (symbol) => {
      const b = bars(PATTERN)
      // Poison bars outside the window: if they leaked in, the series would
      // diverge and the correlation would no longer be exactly 1.
      b.dates.unshift("2024-01-01")
      b.closes.unshift(9999)
      b.dates.push("2099-01-01")
      b.closes.push(1)
      return { ...b, symbol } as never
    })

    const w = await mountTab()
    expect(mockedInstruments.getPriceBars).toHaveBeenCalledWith("AAPL", from, to)
    expect(w.get('[data-testid="portfolio-correlation"]').findAll("td").map((td) => td.text())).toEqual([
      "1.00",
      "1.00",
      "1.00",
      "1.00",
    ])
  })

  it("shows — for a pair with too few overlapping returns", async () => {
    mockedPortfolios.getPortfolioPositions.mockResolvedValue([position("AAPL"), position("MSFT")])
    mockedInstruments.getPriceBars.mockImplementation(async (symbol) =>
      symbol === "MSFT" ? ({ ...bars([0.01, -0.01, 0.02, 0.01]), symbol } as never) : ({ ...bars(PATTERN), symbol } as never),
    )

    const w = await mountTab()
    expect(w.get('[data-testid="portfolio-correlation"]').findAll("td").map((td) => td.text())).toEqual([
      "1.00",
      "—",
      "—",
      "1.00",
    ])
  })

  it("excludes a symbol whose price fetch rejects instead of failing the tab", async () => {
    mockedPortfolios.getPortfolioPositions.mockResolvedValue([position("AAPL"), position("MSFT"), position("TSLA")])
    mockedInstruments.getPriceBars.mockImplementation(async (symbol) => {
      if (symbol === "TSLA") throw new Error("boom")
      return { ...bars(PATTERN), symbol } as never
    })

    const w = await mountTab()
    const table = w.get('[data-testid="portfolio-correlation"]')
    expect(table.text()).toContain("AAPL")
    expect(table.text()).toContain("MSFT")
    expect(table.text()).not.toContain("TSLA")
  })

  it("shows the empty state for a single holding and fetches no bars", async () => {
    mockedPortfolios.getPortfolioPositions.mockResolvedValue([position("AAPL")])

    const w = await mountTab()
    expect(mockedInstruments.getPriceBars).not.toHaveBeenCalled()
    expect(w.find('[data-testid="portfolio-correlation"]').exists()).toBe(false)
    expect(w.text()).toContain("Not enough holdings")
  })

  it("labels the tab in Polish", async () => {
    mockedPortfolios.getPortfolioPositions.mockResolvedValue([position("AAPL"), position("MSFT")])
    mockedInstruments.getPriceBars.mockImplementation(async (symbol) => ({ ...bars(PATTERN), symbol }) as never)
    i18n.global.locale.value = "pl"

    const w = await mountTab()
    expect(w.text()).toContain("Korelacja portfela")
  })
})

describe("Risk-parity weights panel (#324)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockedFx.getLatestRate.mockResolvedValue(null)
  })
  afterEach(() => {
    i18n.global.locale.value = "en"
  })

  it("renders target weights that equalise risk contribution", async () => {
    // σ_A = 2·σ_B and the returns are perfectly correlated: ERC ⇒ w ∝ 1/σ,
    // i.e. 33.3% for the volatile leg and 66.7% for the calm one, regardless of
    // the money split (75/25 here).
    mockedPortfolios.getPortfolioPositions.mockResolvedValue([
      position("NOISY", { marketValue: 3000 }),
      position("CALM", { marketValue: 1000 }),
    ])
    mockedInstruments.getPriceBars.mockImplementation(async (symbol) =>
      ({ ...bars(symbol === "NOISY" ? DOUBLE : PATTERN), symbol }) as never,
    )

    const w = await mountTab()
    const rows = w.get('[data-testid="portfolio-weights"]').findAll("tbody tr")
    expect(rows.length).toBe(2)
    // Columns: shares, money, σ, current, contribution, target, target shares,
    // target amount, change, share change.
    expect(rows[0].findAll("td")[3].text()).toBe("75.0%")
    expect(rows[0].findAll("td")[5].text()).toBe("33.3%")
    expect(rows[1].findAll("td")[5].text()).toBe("66.7%")
    // At 75/25 with ρ = 1 the volatile leg carries 6/7 of the risk.
    expect(rows[0].findAll("td")[4].text()).toBe("85.7%")
  })

  it("falls back to inverse-volatility weights when a pair lacks correlation", async () => {
    mockedPortfolios.getPortfolioPositions.mockResolvedValue([position("AAPL"), position("MSFT")])
    mockedInstruments.getPriceBars.mockImplementation(async (symbol) =>
      symbol === "MSFT" ? ({ ...bars([0.01, -0.01, 0.02, 0.01]), symbol } as never) : ({ ...bars(PATTERN), symbol } as never),
    )

    const w = await mountTab()
    const rows = w.get('[data-testid="portfolio-weights"]').findAll("tbody tr")
    expect(rows[0].findAll("td")[4].text()).toBe("—")
    expect(w.text()).toContain("Correlation is incomplete")
  })

  it("converts money to the display currency before weighting", async () => {
    mockedPortfolios.getPortfolioPositions.mockResolvedValue([
      position("AAPL", { marketValue: 1000, instrumentCurrency: "USD" }),
      position("SNT.WA", { marketValue: 4000, instrumentCurrency: "PLN" }),
    ])
    mockedInstruments.getPriceBars.mockImplementation(async (symbol) => ({ ...bars(PATTERN), symbol }) as never)
    mockedFx.getLatestRate.mockResolvedValue({ rate: 0.25, asOf: "2026-12-01" })

    const w = await mountTab()
    const rows = w.get('[data-testid="portfolio-weights"]').findAll("tbody tr")
    // 1000 USD vs 4000 PLN × 0.25 = 1000 USD → equal money, equal weights.
    expect(rows[1].findAll("td")[1].text()).toBe("$1,000.00")
    expect(rows[0].findAll("td")[3].text()).toBe("50.0%")
    expect(rows[1].findAll("td")[3].text()).toBe("50.0%")
  })

  it("defaults the total to the converted portfolio value", async () => {
    mockedPortfolios.getPortfolioPositions.mockResolvedValue([
      position("AAPL", { marketValue: 1000 }),
      position("MSFT", { marketValue: 3000 }),
    ])
    mockedInstruments.getPriceBars.mockImplementation(async (symbol) => ({ ...bars(PATTERN), symbol }) as never)

    const w = await mountTab()
    const total = w.find('[data-testid="weights-total"]').attributes("value")
    expect(total).toBe("")
    expect(w.text()).toContain("$4,000.00")
    const rows = w.get('[data-testid="portfolio-weights"]').findAll("tbody tr")
    const targetAmounts = rows.map((r) => Number(r.findAll("td")[7].text().replace(/[^0-9.]/g, "")))
    expect(Math.abs(targetAmounts.reduce((sum, v) => sum + v, 0) - 4000)).toBeLessThan(1)
  })

  it("re-computes target amounts, shares and change when the total is overridden", async () => {
    mockedPortfolios.getPortfolioPositions.mockResolvedValue([
      position("NOISY", { marketValue: 3000, quantity: 10, currentPrice: 300 }),
      position("CALM", { marketValue: 1000, quantity: 10, currentPrice: 100 }),
    ])
    mockedInstruments.getPriceBars.mockImplementation(async (symbol) =>
      ({ ...bars(symbol === "NOISY" ? DOUBLE : PATTERN), symbol }) as never,
    )

    const w = await mountTab()
    const before = w.get('[data-testid="portfolio-weights"]').findAll("tbody tr")
    expect(before[0].findAll("td")[5].text()).toBe("33.3%")

    await w.get('[data-testid="weights-total"]').setValue("12000")
    await flushPromises()

    const rows = w.get('[data-testid="portfolio-weights"]').findAll("tbody tr")
    // Weights are unchanged; the money and share figures follow the typed total.
    expect(rows[0].findAll("td")[5].text()).toBe("33.3%")
    expect(rows[0].findAll("td")[7].text()).toBe("$4,000.00")
    expect(rows[0].findAll("td")[6].text()).toBe("13.33333333") // 4000 / 300
    expect(rows[1].findAll("td")[7].text()).toBe("$8,000.00")
    expect(rows[1].findAll("td")[8].text()).toBe("+$7,000.00")
    // The share change follows the same target: 13.33333333 − 10 (#310).
    expect(rows[0].findAll("td")[9].text()).toBe("+3.33333333")
  })

  it("shows fractional share counts as they are", async () => {
    mockedPortfolios.getPortfolioPositions.mockResolvedValue([
      position("AAPL", { marketValue: 500, quantity: 2.5, currentPrice: 200 }),
      position("MSFT", { marketValue: 500, quantity: 10, currentPrice: 50 }),
    ])
    mockedInstruments.getPriceBars.mockImplementation(async (symbol) => ({ ...bars(PATTERN), symbol }) as never)

    const w = await mountTab()
    const rows = w.get('[data-testid="portfolio-weights"]').findAll("tbody tr")
    expect(rows[0].findAll("td")[0].text()).toBe("2.5")
    expect(rows[0].findAll("td")[6].text()).toBe("2.5") // 1000 total × 50% / 200
  })

  it("falls back to the current total for a blank or negative input", async () => {
    mockedPortfolios.getPortfolioPositions.mockResolvedValue([position("AAPL"), position("MSFT")])
    mockedInstruments.getPriceBars.mockImplementation(async (symbol) => ({ ...bars(PATTERN), symbol }) as never)

    const w = await mountTab()
    const input = w.get('[data-testid="weights-total"]')
    await input.setValue("-500")
    await flushPromises()
    const rows = w.get('[data-testid="portfolio-weights"]').findAll("tbody tr")
    const amounts = rows.map((r) => Number(r.findAll("td")[7].text().replace(/[^0-9.]/g, "")))
    expect(Math.abs(amounts.reduce((sum, v) => sum + v, 0) - 2000)).toBeLessThan(1)

    await input.setValue("")
    await flushPromises()
    const reset = w.get('[data-testid="portfolio-weights"]').findAll("tbody tr")
    const resetAmounts = reset.map((r) => Number(r.findAll("td")[7].text().replace(/[^0-9.]/g, "")))
    expect(Math.abs(resetAmounts.reduce((sum, v) => sum + v, 0) - 2000)).toBeLessThan(1)
  })

  it("names a symbol whose rate cannot be resolved instead of summing foreign money", async () => {
    mockedPortfolios.getPortfolioPositions.mockResolvedValue([
      position("AAPL", { marketValue: 1000 }),
      position("MSFT", { marketValue: 1000 }),
      position("SNT.WA", { marketValue: 4000, instrumentCurrency: "PLN" }),
    ])
    mockedInstruments.getPriceBars.mockImplementation(async (symbol) => ({ ...bars(PATTERN), symbol }) as never)
    mockedFx.getLatestRate.mockResolvedValue(null)

    const w = await mountTab()
    const rows = w.get('[data-testid="portfolio-weights"]').findAll("tbody tr")
    expect(rows.length).toBe(2)
    expect(w.text()).toContain("SNT.WA are not weighted")
  })

  it("shows portfolio volatility at current vs target weights", async () => {
    mockedPortfolios.getPortfolioPositions.mockResolvedValue([position("AAPL"), position("MSFT")])
    mockedInstruments.getPriceBars.mockImplementation(async (symbol) => ({ ...bars(PATTERN), symbol }) as never)

    const w = await mountTab()
    expect(w.text()).toContain("Portfolio volatility:")
  })

  it("tints the share-change cell by direction, keeps Change plain, and scales the weight bars to the largest weight", async () => {
    mockedPortfolios.getPortfolioPositions.mockResolvedValue([
      position("NOISY", { marketValue: 3000, quantity: 30, currentPrice: 100 }),
      position("CALM", { marketValue: 1000, quantity: 10, currentPrice: 100 }),
    ])
    mockedInstruments.getPriceBars.mockImplementation(async (symbol) =>
      ({ ...bars(symbol === "NOISY" ? DOUBLE : PATTERN), symbol }) as never,
    )

    const w = await mountTab()
    await w.get('[data-testid="weights-total"]').setValue("2000")
    await flushPromises()

    const rows = w.get('[data-testid="portfolio-weights"]').findAll("tbody tr")
    // NOISY drops from 3000 to 666.67, CALM rises from 1000 to 1333.33.
    // The money Change column is plain (#310): the colour lives on the
    // change-in-shares column instead.
    expect(rows[0].findAll("td")[8].attributes("style") ?? "").toBe("")
    expect(rows[1].findAll("td")[8].attributes("style") ?? "").toBe("")
    // NOISY: 6.66666667 − 30 = −23.33 shares (sell, red); CALM: +3.33 (buy, green).
    expect(rows[0].findAll("td")[9].text()).toMatch(/23\.33333333$/)
    expect(rows[0].findAll("td")[9].attributes("style")).toContain("239, 68, 68")
    expect(rows[1].findAll("td")[9].text()).toBe("+3.33333333")
    expect(rows[1].findAll("td")[9].attributes("style")).toContain("34, 197, 94")

    // Largest weight is 75% (current NOISY), so its bar is full width and the
    // target bars are scaled against it: 1/3 → 44.4%, 2/3 → 88.9%.
    const widthOf = (el: { attributes: (name: string) => string | undefined }): number =>
      Number((el.attributes("style") ?? "").match(/width: ([0-9.]+)%/)?.[1] ?? -1)
    expect(widthOf(rows[0].find('[data-testid="weights-bar-current"]'))).toBeCloseTo(100, 3)
    expect(widthOf(rows[0].find('[data-testid="weights-bar-target"]'))).toBeCloseTo(44.44, 2)
    expect(widthOf(rows[1].find('[data-testid="weights-bar-target"]'))).toBeCloseTo(88.89, 2)
  })

  it("leaves a zero share change untinted", async () => {
    mockedPortfolios.getPortfolioPositions.mockResolvedValue([
      position("AAPL", { marketValue: 1000, quantity: 10, currentPrice: 100 }),
      position("MSFT", { marketValue: 1000, quantity: 10, currentPrice: 100 }),
    ])
    mockedInstruments.getPriceBars.mockImplementation(async (symbol) => ({ ...bars(PATTERN), symbol }) as never)

    const w = await mountTab()
    const rows = w.get('[data-testid="portfolio-weights"]').findAll("tbody tr")
    // Equal weights and equal money: both changes are exactly 0, the share
    // change renders "0" and neither delta column is tinted.
    expect(rows[0].findAll("td")[8].attributes("style") ?? "").toBe("")
    expect(rows[0].findAll("td")[9].text()).toBe("0")
    expect(rows[0].findAll("td")[9].attributes("style") ?? "").toBe("")
  })

  it("shows — for the share change when an instrument has no quoted price", async () => {
    // Default position: no currentPrice → price 0 → the target share count is
    // 0 by design, so the change in shares is unknown, not "sell everything".
    mockedPortfolios.getPortfolioPositions.mockResolvedValue([position("AAPL"), position("MSFT")])
    mockedInstruments.getPriceBars.mockImplementation(async (symbol) => ({ ...bars(PATTERN), symbol }) as never)

    const w = await mountTab()
    const rows = w.get('[data-testid="portfolio-weights"]').findAll("tbody tr")
    expect(rows[0].findAll("td")[9].text()).toBe("—")
    expect(rows[0].findAll("td")[9].attributes("style") ?? "").toBe("")
  })

  it("shades risk contribution only when the covariance is complete", async () => {
    mockedPortfolios.getPortfolioPositions.mockResolvedValue([position("AAPL"), position("MSFT")])
    mockedInstruments.getPriceBars.mockImplementation(async (symbol) => ({ ...bars(PATTERN), symbol }) as never)

    const complete = await mountTab()
    expect(complete.get('[data-testid="portfolio-weights"]').findAll("tbody tr")[0].findAll("td")[4].attributes("style")).toContain("34, 197, 94")

    vi.clearAllMocks()
    mockedFx.getLatestRate.mockResolvedValue(null)
    mockedPortfolios.getPortfolioPositions.mockResolvedValue([position("AAPL"), position("MSFT")])
    mockedInstruments.getPriceBars.mockImplementation(async (symbol) =>
      symbol === "MSFT" ? ({ ...bars([0.01, -0.01, 0.02, 0.01]), symbol } as never) : ({ ...bars(PATTERN), symbol }) as never,
    )
    const incomplete = await mountTab()
    expect(incomplete.get('[data-testid="portfolio-weights"]').findAll("tbody tr")[0].findAll("td")[4].attributes("style") ?? "").toBe("")
  })

  it("labels the weights panel in Polish", async () => {
    mockedPortfolios.getPortfolioPositions.mockResolvedValue([position("AAPL"), position("MSFT")])
    mockedInstruments.getPriceBars.mockImplementation(async (symbol) => ({ ...bars(PATTERN), symbol }) as never)
    i18n.global.locale.value = "pl"

    const w = await mountTab()
    const text = w.text()
    const expected = [
      "−1 (ruchy przeciwne) do +1 (ruchy zgodne)",
      "Wagi parytetu ryzyka",
      "Liczba akcji",
      "σ (roczne)",
      "Waga docelowa",
      "Docelowa liczba akcji",
      "Kwota docelowa",
      "Zmiana liczby akcji",
      "przy wagach parytetu ryzyka",
    ]
    for (const label of expected) expect(text).toContain(label)
    expect(text).not.toContain("parity")
    expect(text).not.toContain("target")
    expect(text).not.toContain("annualizowana")
  })

  it("uses Polish terminology in the incomplete-correlation note", async () => {
    mockedPortfolios.getPortfolioPositions.mockResolvedValue([position("AAPL"), position("MSFT")])
    mockedInstruments.getPriceBars.mockImplementation(async (symbol) =>
      symbol === "MSFT" ? ({ ...bars([0.01, -0.01, 0.02, 0.01]), symbol } as never) : ({ ...bars(PATTERN), symbol } as never),
    )
    i18n.global.locale.value = "pl"

    const w = await mountTab()
    expect(w.text()).toContain("wagi docelowe opierają się wyłącznie na odwrotności zmienności")
    expect(w.text()).not.toContain("targetowe")
  })
})
