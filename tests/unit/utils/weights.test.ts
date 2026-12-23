import { describe, expect, it } from "vitest"
import {
  annualizedStddev,
  covarianceMatrix,
  inverseVolatilityWeights,
  portfolioVariance,
  riskContributions,
  riskParityWeights,
  returnStddev,
} from "@/utils/weights"

/** Test helper: the matrix a case expects, asserted non-null so the type is clear. */
function completeMatrix(correlation: (number | null)[][], sigmas: number[]): number[][] {
  const cov = covarianceMatrix(correlation, sigmas)
  if (!cov) throw new Error("expected a complete covariance matrix")
  return cov
}

describe("returnStddev / annualizedStddev", () => {
  it("computes the sample standard deviation of the returns", () => {
    expect(returnStddev([0.01, -0.01, 0.02, -0.02])).toBeCloseTo(Math.sqrt(0.001 / 3), 10)
    expect(returnStddev([1])).toBeNull()
    expect(returnStddev([])).toBeNull()
  })

  it("annualises with √252, not √365", () => {
    const sd = Math.sqrt(0.001 / 3)
    expect(annualizedStddev([0.01, -0.01, 0.02, -0.02])).toBeCloseTo(sd * Math.sqrt(252), 10)
    expect(annualizedStddev([0.01, -0.01, 0.02, -0.02])).not.toBeCloseTo(sd * Math.sqrt(365), 6)
  })
})

describe("covarianceMatrix", () => {
  it("reconstructs cov_ij = ρ_ij σ_i σ_j with σ² on the diagonal", () => {
    const cov = completeMatrix([[1, 0.5], [0.5, 1]], [0.2, 0.1])
    expect(cov[0][0]).toBeCloseTo(0.04, 10)
    expect(cov[1][1]).toBeCloseTo(0.01, 10)
    expect(cov[0][1]).toBeCloseTo(0.01, 10)
    expect(cov[1][0]).toBeCloseTo(0.01, 10)
  })

  it("returns null when any pair lacks a correlation", () => {
    expect(covarianceMatrix([[1, null], [null, 1]], [0.2, 0.1])).toBeNull()
  })
})

describe("riskParityWeights", () => {
  it("gives 1/3 and 2/3 for σ_A = 2·σ_B with ρ = 0", () => {
    const w = riskParityWeights(completeMatrix([[1, 0], [0, 1]], [0.2, 0.1]), [0.5, 0.5])
    expect(w[0]).toBeCloseTo(1 / 3, 8)
    expect(w[1]).toBeCloseTo(2 / 3, 8)
  })

  it("gives 50/50 for equal σ with ρ = 1", () => {
    const w = riskParityWeights(completeMatrix([[1, 1], [1, 1]], [0.15, 0.15]), [0.9, 0.1])
    expect(w[0]).toBeCloseTo(0.5, 8)
    expect(w[1]).toBeCloseTo(0.5, 8)
  })

  it("equalises risk contribution on a three-asset matrix", () => {
    const cov = completeMatrix([[1, 0.5, 0.2], [0.5, 1, 0.4], [0.2, 0.4, 1]], [0.2, 0.1, 0.3])
    const w = riskParityWeights(cov, [0.6, 0.3, 0.1])
    expect(w.reduce((sum, v) => sum + v, 0)).toBeCloseTo(1, 10)
    const rc = riskContributions(w, cov)
    expect(rc[0]).toBeCloseTo(rc[1], 6)
    expect(rc[1]).toBeCloseTo(rc[2], 6)
    expect(rc.reduce((sum, v) => sum + v, 0)).toBeCloseTo(1, 10)
  })

  it("handles negative correlation without producing invalid weights", () => {
    const w = riskParityWeights(completeMatrix([[1, -0.5], [-0.5, 1]], [0.2, 0.2]), [0.7, 0.3])
    expect(w.every((v) => v >= 0)).toBe(true)
    expect(w.reduce((sum, v) => sum + v, 0)).toBeCloseTo(1, 10)
    expect(w[0]).toBeCloseTo(w[1], 8)
  })

  it("converges to the same weights whatever it is seeded with", () => {
    const cov = completeMatrix([[1, 0.3], [0.3, 1]], [0.25, 0.1])
    const fromEqual = riskParityWeights(cov, [0.5, 0.5])
    const fromMoney = riskParityWeights(cov, [0.95, 0.05])
    expect(fromEqual[0]).toBeCloseTo(fromMoney[0], 6)
    expect(fromEqual[1]).toBeCloseTo(fromMoney[1], 6)
  })

  it("falls back to inverse-volatility weights when a variance is degenerate", () => {
    const w = riskParityWeights(completeMatrix([[1, 0], [0, 0]], [0.2, 0]), [0.5, 0.5])
    expect(w[0]).toBeCloseTo(1, 10)
    expect(w[1]).toBe(0)
  })
})

describe("inverseVolatilityWeights", () => {
  it("is proportional to 1/σ and drops zero-σ symbols", () => {
    const w = inverseVolatilityWeights([0.2, 0.1, 0])
    expect(w[0]).toBeCloseTo(1 / 3, 10)
    expect(w[1]).toBeCloseTo(2 / 3, 10)
    expect(w[2]).toBe(0)
  })

  it("returns all zeros when nothing is usable", () => {
    expect(inverseVolatilityWeights([0, 0])).toEqual([0, 0])
  })
})

describe("portfolioVariance", () => {
  it("is the weighted sum of the covariance rows", () => {
    // wᵀΣw = 0.5·0.025 + 0.5·0.015, i.e. 0.5²·0.04 + 2·0.5·0.5·0.01 + 0.5²·0.01
    expect(portfolioVariance([0.5, 0.5], completeMatrix([[1, 0.5], [0.5, 1]], [0.2, 0.1]))).toBeCloseTo(0.0175, 10)
  })
})
