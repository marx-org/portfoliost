/**
 * Portfolio risk-weight math (#322).
 *
 * Equal risk contribution (risk parity) over the held instruments: every
 * holding must carry the same share of the portfolio's variance. The inputs
 * are the correlation matrix from #318 and each symbol's daily-return σ, so
 * the covariance is reconstructed as `cov_ij = ρ_ij σ_i σ_j` — no second
 * price fetch.
 *
 * Annualisation here uses √252 because the underlying series is price-bars
 * (trading days only), the same rule as `buildBenchmarkSeries` in wallets.
 * The portfolio `risk-metrics` volatility uses √365 because `value_snapshots`
 * is calendar-daily. Two different series, two correct constants.
 */

/** Sample standard deviation, or null when there is not enough data to have one. */
export function returnStddev(returns: number[]): number | null {
  if (returns.length < 2) return null
  const mean = returns.reduce((sum, v) => sum + v, 0) / returns.length
  const variance = returns.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (returns.length - 1)
  return Math.sqrt(variance)
}

/** σ of daily returns, annualised for trading-day bars. */
export function annualizedStddev(returns: number[]): number | null {
  const sd = returnStddev(returns)
  return sd === null ? null : sd * Math.sqrt(252)
}

/**
 * Covariance matrix from the correlation matrix and the per-symbol σ.
 * Returns null when any off-diagonal correlation is missing: an incomplete
 * Σ cannot support a risk-parity weight, and treating the gap as ρ = 0 would
 * invent independence.
 */
export function covarianceMatrix(
  correlation: (number | null)[][],
  sigmas: number[],
): number[][] | null {
  const n = sigmas.length
  if (correlation.length !== n) return null
  const cov: number[][] = []
  for (let i = 0; i < n; i++) {
    const row: number[] = []
    for (let j = 0; j < n; j++) {
      if (i === j) {
        row.push(sigmas[i] * sigmas[i])
        continue
      }
      const rho = correlation[i][j]
      if (rho === null || !Number.isFinite(rho)) return null
      row.push(rho * sigmas[i] * sigmas[j])
    }
    cov.push(row)
  }
  return cov
}

/** `wᵀΣw`. */
export function portfolioVariance(weights: number[], cov: number[][]): number {
  let total = 0
  for (let i = 0; i < weights.length; i++) {
    const sigmaW = cov[i].reduce((sum, c, j) => sum + c * weights[j], 0)
    total += weights[i] * sigmaW
  }
  return total
}

/** Each holding's share of the portfolio variance, 0..1, summing to 1. */
export function riskContributions(weights: number[], cov: number[][]): number[] {
  const raw = weights.map((w, i) => w * cov[i].reduce((sum, c, j) => sum + c * weights[j], 0))
  const total = raw.reduce((sum, v) => sum + v, 0)
  if (total <= 0) return raw.map(() => 0)
  return raw.map((v) => v / total)
}

/** `w_i ∝ 1/σ_i`; symbols with σ ≤ 0 get weight 0. */
export function inverseVolatilityWeights(sigmas: number[]): number[] {
  const usable = sigmas.map((s) => (Number.isFinite(s) && s > 0 ? 1 / s : 0))
  const total = usable.reduce((sum, v) => sum + v, 0)
  if (total <= 0) return sigmas.map(() => 0)
  return usable.map((v) => v / total)
}

function normalize(weights: number[]): number[] {
  const total = weights.reduce((sum, v) => sum + v, 0)
  if (total <= 0) return weights.map(() => 0)
  return weights.map((v) => v / total)
}

/** Gaussian elimination with partial pivoting; null when the system is singular. */
function solveLinear(a: number[][], b: number[]): number[] | null {
  const n = b.length
  const m = a.map((row, i) => [...row, b[i]])
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r
    if (Math.abs(m[pivot][col]) < 1e-12) return null
    if (pivot !== col) {
      const tmp = m[pivot]
      m[pivot] = m[col]
      m[col] = tmp
    }
    for (let r = 0; r < n; r++) {
      if (r === col) continue
      const factor = m[r][col] / m[col][col]
      for (let c = col; c <= n; c++) m[r][c] -= factor * m[col][c]
    }
  }
  return m.map((row, i) => row[n] / m[i][i])
}

/**
 * Equal-risk-contribution weights: solve `w_i (Cw)_i = c` for every holding
 * together with `Σw = 1`, by Newton's method on that (n+1)-equation system,
 * seeded with the current money weights so the existing allocation shapes the
 * path to the solution.
 *
 * A coordinate update (`w_i *= target / rc_i`) is not used here: it oscillates
 * on the 2-asset diagonal case (σ_A = 2σ_B flips between 0.5/0.5 and 0.2/0.8
 * instead of settling at 1/3 and 2/3), so it silently returns a wrong weight.
 * Newton converges quadratically and the closed forms below pin it down.
 */
export function riskParityWeights(cov: number[][], initialWeights: number[]): number[] {
  const n = cov.length
  if (n === 0) return []
  if (n === 1) return [1]
  const sigmas = cov.map((row) => Math.sqrt(Math.max(row[0], 0)))

  let weights = normalize(initialWeights.length === n ? initialWeights : cov.map(() => 1 / n))
  if (weights.every((w) => w === 0)) weights = cov.map(() => 1 / n)
  let c = portfolioVariance(weights, cov) / n

  for (let iter = 0; iter < 50; iter++) {
    const g = cov.map((row) => row.reduce((sum, v, j) => sum + v * weights[j], 0))
    const a: number[][] = []
    const b: number[] = []
    for (let i = 0; i < n; i++) {
      const row = new Array(n + 1).fill(0)
      for (let j = 0; j < n; j++) row[j] = (i === j ? g[i] : 0) + weights[i] * cov[i][j]
      row[n] = -1
      a.push(row)
      b.push(-(weights[i] * g[i] - c))
    }
    a.push([...weights.map(() => 1), 0])
    b.push(1 - weights.reduce((sum, w) => sum + w, 0))

    const delta = solveLinear(a, b)
    if (!delta) return inverseVolatilityWeights(sigmas)
    weights = normalize(weights.map((w, i) => w + delta[i]))
    c += delta[n]
    if (weights.some((w) => w < 0)) return inverseVolatilityWeights(sigmas)
    if (delta.slice(0, n).every((d) => Math.abs(d) < 1e-12)) break
  }
  return weights
}
