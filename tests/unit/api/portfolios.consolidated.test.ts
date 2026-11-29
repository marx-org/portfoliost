import { beforeEach, describe, expect, it, vi } from "vitest"
import { getConsolidatedCalendar } from "@/api/portfolios"

// getConsolidatedCalendar fans out over getPortfolios() + getPortfolioCalendar()
// (both in this module), which both go through http.get. Mock the client and
// answer by URL so the merge logic is exercised without a network.
vi.mock("@/api/client", () => ({
  http: { get: vi.fn() },
}))

import { http } from "@/api/client"

const mockedGet = vi.mocked(http.get)

function answerByUrl(map: Record<string, unknown>) {
  mockedGet.mockImplementation((async (url: string) => {
    for (const [fragment, body] of Object.entries(map)) {
      if (url.includes(fragment)) return body
    }
    throw new Error(`unexpected GET ${url}`)
  }) as never)
}

describe("getConsolidatedCalendar — §213 merge", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("merges holdings by symbol so a symbol held twice yields one event per date", async () => {
    answerByUrl({
      "/api/portfolios/total-metrics": {},
      "/api/portfolios/p1/calendar": {
        holdings: [
          { symbol: "AAPL", currency: "USD", earnings: [{ date: "2026-11-04" }], exDividend: [{ date: "2026-10-10", amount: 0.26 }] },
        ],
      },
      "/api/portfolios/p2/calendar": {
        holdings: [
          // Same symbol + same earnings date in a second portfolio → deduped.
          { symbol: "AAPL", currency: "USD", earnings: [{ date: "2026-11-04" }], dividend: [{ date: "2026-10-05", amount: 3.32 }] },
          { symbol: "MSFT", currency: "USD", dividend: [{ date: "2026-10-05", amount: 1.0 }] },
        ],
      },
      "/api/portfolios": [
        { id: "p1" },
        { id: "p2" },
      ],
    })

    const cal = await getConsolidatedCalendar()
    expect(cal.holdings).toBeDefined()
    const aapl = cal.holdings!.find((h) => h.symbol === "AAPL")
    expect(aapl?.earnings).toHaveLength(1)
    expect(aapl?.exDividend).toHaveLength(1)
    expect(aapl?.dividend).toHaveLength(1)
    expect(cal.holdings!.find((h) => h.symbol === "MSFT")?.dividend).toHaveLength(1)
  })

  it("degrades to the other portfolios when one portfolio's calendar rejects", async () => {
    mockedGet.mockImplementation((async (url: string) => {
      if (url.includes("/api/portfolios")) {
        if (url.includes("p2/calendar")) return Promise.reject(new Error("boom"))
        if (url.includes("p1/calendar")) return { holdings: [{ symbol: "AAPL", earnings: [{ date: "2026-11-04" }] }] }
        return [{ id: "p1" }, { id: "p2" }]
      }
      throw new Error(`unexpected GET ${url}`)
    }) as never)

    const cal = await getConsolidatedCalendar()
    expect(cal.holdings?.map((h) => h.symbol)).toEqual(["AAPL"])
  })

  it("concatenates the flat upcoming/past shape (mock compat) and dedupes", async () => {
    answerByUrl({
      "/api/portfolios/p1/calendar": {
        upcoming: [{ symbol: "AAPL", type: "exDividend", date: "2026-10-10", amount: 0.26 }],
        past: [],
      },
      "/api/portfolios/p2/calendar": {
        upcoming: [
          { symbol: "AAPL", type: "exDividend", date: "2026-10-10", amount: 0.26 },
          { symbol: "MSFT", type: "earnings", date: "2026-11-04" },
        ],
        past: [],
      },
      "/api/portfolios": [{ id: "p1" }, { id: "p2" }],
    })

    const cal = await getConsolidatedCalendar()
    expect(cal.holdings).toBeUndefined()
    expect(cal.upcoming).toHaveLength(2)
  })
})