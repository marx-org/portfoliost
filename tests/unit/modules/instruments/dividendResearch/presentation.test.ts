import { describe, expect, it } from "vitest"
import {
  buildSnapshotTiles,
  formatReviewDelta,
  reviewStaleness,
  targetEvidenceTab,
  type ReviewVersion,
  type SnapshotModel,
} from "@/modules/instruments/dividendResearch/presentation"

const t = (key: string) => key
const money = (v: number | null | undefined, c: string | null | undefined) => `${v} ${c}`
const percent = (v: number | null | undefined) => `${v}%`

const NOW = Date.UTC(2026, 0, 1)

function model(overrides: Partial<SnapshotModel> = {}): SnapshotModel {
  return {
    symbol: "AAPL",
    name: "Apple Inc.",
    price: 100,
    currency: "USD",
    currencySource: "provider",
    marketTimestamp: NOW,
    review: null,
    safety: null,
    valuation: null,
    ...overrides,
  }
}

function tiles(m: SnapshotModel, now = NOW) {
  return buildSnapshotTiles(m, { t, money, percent, now })
}

describe("reviewStaleness", () => {
  it("has no age without a review", () => {
    expect(reviewStaleness(null, NOW)).toEqual({ ageDays: null, stale: false })
  })

  it("is fresh inside 365 days and stale past it (fixed clock)", () => {
    const fresh = reviewStaleness({ date: "2025-06-01" }, NOW)
    expect(fresh.stale).toBe(false)
    expect(fresh.ageDays).toBeGreaterThan(0)

    const stale = reviewStaleness({ date: "2024-01-01" }, NOW)
    expect(stale.stale).toBe(true)
    expect(stale.ageDays).toBeGreaterThan(365)
  })
})

describe("buildSnapshotTiles", () => {
  it("marks price/review/safety/valuation unavailable without guessing", () => {
    const t2 = tiles(model())
    const byKey = Object.fromEntries(t2.map((x) => [x.key, x]))
    expect(byKey.price.unavailable).toBe(false)
    expect(byKey.price.value).toBe("100 USD")
    expect(byKey.review.unavailable).toBe(true)
    expect(byKey.review.value).toBe("research.notReviewed")
    expect(byKey.safety.unavailable).toBe(true)
    expect(byKey.valuation.unavailable).toBe(true)
  })

  it("shows Not available for price when the quote is missing", () => {
    const byKey = Object.fromEntries(tiles(model({ price: null })).map((x) => [x.key, x]))
    expect(byKey.price.unavailable).toBe(true)
    expect(byKey.price.value).toBe("research.notAvailable")
  })

  it("computes upside from fair value versus price with a separate denominator", () => {
    const byKey = Object.fromEntries(
      tiles(model({ valuation: { fairValue: 150, currency: "USD" } })).map((x) => [x.key, x]),
    )
    expect(byKey.valuation.unavailable).toBe(false)
    expect(byKey.valuation.value).toBe("150 USD")
    // (150 - 100) / 100 = 50%
    expect(byKey.valuation.hint).toBe("research.divSnapshotUpside")
  })

  it("surfaces a stale-review hint from the model review", () => {
    const byKey = Object.fromEntries(
      tiles(model({ review: { date: "2024-01-01", author: "A", methodology: "M", basis: "TTM" } })).map((x) => [
        x.key,
        x,
      ]),
    )
    expect(byKey.review.unavailable).toBe(false)
    expect(byKey.review.hint).toBe("research.divReviewStale")
    expect(byKey.basis.value).toBe("TTM")
  })
})

describe("formatReviewDelta", () => {
  const prev: ReviewVersion = {
    date: "2025-01-01",
    author: "A",
    fairValue: 100,
    currency: "USD",
    safetyRating: "Safe",
    safetyExplanation: "x",
  }

  it("returns null with no previous version (empty panel, not a fake update)", () => {
    expect(formatReviewDelta(null, { ...prev, date: "2026-01-01" })).toBeNull()
  })

  it("computes amount and percent delta for a changed fair value", () => {
    const d = formatReviewDelta(prev, { ...prev, date: "2026-01-01", fairValue: 120 })!
    expect(d.changed).toBe(true)
    expect(d.absoluteDelta).toBe(20)
    expect(d.percentDelta).toBeCloseTo(20)
  })

  it("supports a negative delta without clamping", () => {
    const d = formatReviewDelta(prev, { ...prev, fairValue: 80 })!
    expect(d.absoluteDelta).toBe(-20)
    expect(d.percentDelta).toBeCloseTo(-20)
  })

  it("flags an unchanged review when value and safety match", () => {
    const d = formatReviewDelta(prev, { ...prev, date: "2026-01-01" })!
    expect(d.changed).toBe(false)
    expect(d.absoluteDelta).toBe(0)
  })

  it("flags a change when only the safety rating moved", () => {
    const d = formatReviewDelta(prev, { ...prev, safetyRating: "Caution" })!
    expect(d.changed).toBe(true)
    expect(d.safetyChanged).toBe(true)
    expect(d.absoluteDelta).toBe(0)
  })

  it("reports a null percent when the previous fair value is zero", () => {
    const d = formatReviewDelta({ ...prev, fairValue: 0 }, { ...prev, fairValue: 10 })!
    expect(d.percentDelta).toBeNull()
  })
})

describe("targetEvidenceTab", () => {
  it("routes each signal to its evidence tab", () => {
    expect(targetEvidenceTab("safety")).toBe("research-div-financial-overview")
    expect(targetEvidenceTab("valuation")).toBe("research-div-valuation")
    expect(targetEvidenceTab("yield")).toBe("research-div-dividend-policy")
  })
})