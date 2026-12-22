/**
 * Portfolio correlation math (#318).
 *
 * Pearson correlation of daily simple returns, aligned by date. A pair uses
 * only dates where both series have a return (pairwise-complete), so a
 * symbol listed mid-window still correlates over its overlapping days.
 * Fewer than `minObservations` overlapping pairs is not a correlation:
 * the cell is `null` and renders as `—`, never a fabricated value.
 */

export interface PricePoint {
  /** ISO YYYY-MM-DD. */
  date: string
  close: number
}

/**
 * Daily simple returns keyed by the later date. A step is dropped when
 * either close is non-finite or non-positive, so one bad bar breaks only
 * that step, not the whole series.
 */
export function dailyReturns(series: PricePoint[]): Map<string, number> {
  const returns = new Map<string, number>()
  for (let i = 1; i < series.length; i++) {
    const prev = series[i - 1]
    const curr = series[i]
    if (!Number.isFinite(prev.close) || !Number.isFinite(curr.close)) continue
    if (prev.close <= 0 || curr.close <= 0) continue
    returns.set(curr.date, curr.close / prev.close - 1)
  }
  return returns
}

/**
 * Pearson correlation of two equal-length return arrays, or null when
 * there are fewer than two pairs or either series has zero variance.
 */
export function pearsonCorrelation(xs: number[], ys: number[]): number | null {
  if (xs.length < 2 || xs.length !== ys.length) return null
  const n = xs.length
  const meanX = xs.reduce((sum, v) => sum + v, 0) / n
  const meanY = ys.reduce((sum, v) => sum + v, 0) / n
  let cov = 0
  let varX = 0
  let varY = 0
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX
    const dy = ys[i] - meanY
    cov += dx * dy
    varX += dx * dx
    varY += dy * dy
  }
  if (varX === 0 || varY === 0) return null
  return cov / Math.sqrt(varX * varY)
}

/**
 * Full correlation matrix for `seriesBySymbol`, in map insertion order.
 * Diagonal is `1`; off-diagonal entries are `null` when the pair has fewer
 * than `minObservations` overlapping returns.
 */
export function correlationMatrix(
  seriesBySymbol: Map<string, PricePoint[]>,
  minObservations = 30,
): (number | null)[][] {
  const returnsBySymbol = [...seriesBySymbol.values()].map(dailyReturns)
  return returnsBySymbol.map((returnsA, i) =>
    returnsBySymbol.map((returnsB, j) => {
      if (i === j) return 1
      const [smaller, larger] = returnsA.size <= returnsB.size ? [returnsA, returnsB] : [returnsB, returnsA]
      const xs: number[] = []
      const ys: number[] = []
      for (const [date, value] of smaller) {
        if (!larger.has(date)) continue
        xs.push(value)
        ys.push(larger.get(date) as number)
      }
      if (xs.length < minObservations) return null
      return pearsonCorrelation(xs, ys)
    }),
  )
}
