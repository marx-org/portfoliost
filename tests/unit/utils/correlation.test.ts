import { describe, expect, it } from "vitest"
import { correlationMatrix, dailyReturns, pearsonCorrelation, type PricePoint } from "@/utils/correlation"

const DAY = 86_400_000
const START = Date.UTC(2026, 0, 1)

/** Build a close series from a list of daily simple returns, starting at 100. */
function seriesFromReturns(returns: number[], start = START): PricePoint[] {
  const points: PricePoint[] = [{ date: new Date(start).toISOString().slice(0, 10), close: 100 }]
  let close = 100
  returns.forEach((r, i) => {
    close *= 1 + r
    points.push({ date: new Date(start + (i + 1) * DAY).toISOString().slice(0, 10), close })
  })
  return points
}

describe("dailyReturns", () => {
  it("computes simple returns keyed by the later date", () => {
    const returns = dailyReturns([
      { date: "2026-01-01", close: 100 },
      { date: "2026-01-02", close: 110 },
      { date: "2026-01-03", close: 99 },
    ])
    expect(returns.get("2026-01-02")).toBeCloseTo(0.1, 10)
    expect(returns.get("2026-01-03")).toBeCloseTo(-0.1, 10)
    expect(returns.has("2026-01-01")).toBe(false)
  })

  it("drops only the steps touching a non-positive or non-finite close", () => {
    const returns = dailyReturns([
      { date: "2026-01-01", close: 100 },
      { date: "2026-01-02", close: 0 },
      { date: "2026-01-03", close: 102 },
      { date: "2026-01-04", close: NaN },
      { date: "2026-01-05", close: 110 },
    ])
    expect(returns.size).toBe(0)
  })
})

describe("pearsonCorrelation", () => {
  it("is +1 for identical series and −1 for negated series", () => {
    expect(pearsonCorrelation([0.01, -0.02, 0.03], [0.01, -0.02, 0.03])).toBeCloseTo(1, 10)
    expect(pearsonCorrelation([0.01, -0.02, 0.03], [-0.01, 0.02, -0.03])).toBeCloseTo(-1, 10)
  })

  it("is 0.5 for a known pair", () => {
    expect(pearsonCorrelation([1, 2, 3], [1, 3, 2])).toBeCloseTo(0.5, 10)
  })

  it("returns null for too few pairs, mismatched lengths, or zero variance", () => {
    expect(pearsonCorrelation([1], [1])).toBeNull()
    expect(pearsonCorrelation([1, 2], [1])).toBeNull()
    expect(pearsonCorrelation([1, 1, 1], [1, 2, 3])).toBeNull()
  })
})

describe("correlationMatrix", () => {
  it("gives +1, −1, and 0 for perfectly related, negated, and uncorrelated pairs", () => {
    const a = seriesFromReturns([0.03, 0.01, -0.01, -0.03])
    const b = seriesFromReturns([0.03, 0.01, -0.01, -0.03])
    const neg = seriesFromReturns([-0.03, -0.01, 0.01, 0.03])
    const orth = seriesFromReturns([0.01, -0.01, -0.01, 0.01])
    const matrix = correlationMatrix(
      new Map([["A", a], ["B", b], ["NEG", neg], ["ORTH", orth]]),
      4,
    )
    expect(matrix[0][1]).toBeCloseTo(1, 10)
    expect(matrix[0][2]).toBeCloseTo(-1, 10)
    expect(matrix[0][3]).toBeCloseTo(0, 10)
    expect(matrix[1][0]).toBeCloseTo(1, 10)
  })

  it("puts 1 on the diagonal", () => {
    const matrix = correlationMatrix(new Map([["A", seriesFromReturns([0.01, 0.02])]]), 1)
    expect(matrix).toEqual([[1]])
  })

  it("aligns by date and ignores dates present in only one series", () => {
    // A returns on d2..d5, B returns on d3..d6; only d3..d5 overlap (3 pairs).
    const a = seriesFromReturns([0.01, 0.02, -0.01, 0.03])
    const b = seriesFromReturns([0.02, -0.01, 0.03], START + DAY)
    const matrix = correlationMatrix(new Map([["A", a], ["B", b]]), 3)
    expect(matrix[0][1]).toBeCloseTo(1, 10)
    // With a threshold above the overlap count the cell is null, not a guess.
    expect(correlationMatrix(new Map([["A", a], ["B", b]]), 4)[0][1]).toBeNull()
  })

  it("defaults to 30 overlapping returns", () => {
    const a = seriesFromReturns(Array.from({ length: 20 }, (_, i) => (i % 2 ? -0.01 : 0.01)))
    const b = seriesFromReturns(Array.from({ length: 20 }, (_, i) => (i % 2 ? -0.01 : 0.01)))
    expect(correlationMatrix(new Map([["A", a], ["B", b]]))[0][1]).toBeNull()
  })
})
