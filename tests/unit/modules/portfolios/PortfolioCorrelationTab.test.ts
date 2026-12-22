import { flushPromises, mount } from "@vue/test-utils"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import PortfolioCorrelationTab from "@/modules/portfolios/PortfolioCorrelationTab.vue"
import * as instrumentsApi from "@/api/instruments"
import * as portfoliosApi from "@/api/portfolios"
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

const mockedPortfolios = vi.mocked(portfoliosApi)
const mockedInstruments = vi.mocked(instrumentsApi)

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

function position(symbol: string, overrides: Record<string, unknown> = {}) {
  return { id: `pos-${symbol}`, portfolioId: "p1", symbol, quantity: 10, isOpen: true, ...overrides } as never
}

async function mountTab() {
  const wrapper = mount(PortfolioCorrelationTab)
  await flushPromises()
  return wrapper
}

describe("PortfolioCorrelationTab (#320)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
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
    // 2x2 matrix: two diagonal cells + two off-diagonal cells, all 1.00.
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
