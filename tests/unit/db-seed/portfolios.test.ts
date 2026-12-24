import { describe, expect, it } from "vitest"
import { seededPositionQuote } from "../../../mocks/db-seed/portfolios.mjs"

describe("seededPositionQuote", () => {
  it("provides deterministic quote-derived values with a stale timestamp", () => {
    const now = new Date("2026-12-24T00:00:00.000Z")
    const quote = seededPositionQuote({ quantity: 22, averageCostBasis: 553.91 }, now)

    expect(quote.currentPrice).toBeCloseTo(609.301, 8)
    expect(quote.marketValue).toBeCloseTo(22 * quote.currentPrice, 8)
    expect(quote.unrealizedGainLoss).toBeCloseTo(quote.marketValue - 22 * 553.91, 8)
    expect(quote.unrealizedGainLoss).toBeGreaterThan(0)
    expect(quote.dayChange).toBe(0)
    expect(quote.dayChangePercent).toBe(0)
    expect(quote.priceSource).toBe("quote")
    expect(quote.priceAsOf).toBe("2026-12-22T23:00:00.000Z")
  })

  it("keeps the PLN position P/L positive", () => {
    const quote = seededPositionQuote({ quantity: 400, averageCostBasis: 100 })

    expect(quote.currentPrice).toBeCloseTo(110, 8)
    expect(quote.marketValue).toBeCloseTo(44000, 8)
    expect(quote.unrealizedGainLoss).toBeCloseTo(4000, 8)
  })
})
