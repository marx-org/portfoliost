/**
 * §294 — presentation-only helpers for the Dividend Policy panel.
 *
 * They shape the existing `DividendsData.history` rows into an annual regular /
 * special DPS series and derive a payment status. No new finance math: regular
 * and special are summed per year from the `amount` field the API already
 * returns, and a year with no rows simply does not appear (a gap, not a zero).
 */
import type { components } from "@/api/types"

export type DividendRow = NonNullable<components["schemas"]["DividendsData"]["history"]>[number]
export type DividendStatus = "paid" | "predicted" | "declared" | "unknown"

export interface AnnualDps {
  years: number[]
  regular: number[]
  special: number[]
}

/** Sum regular and special DPS per fiscal year, in ascending year order. */
export function annualDps(rows: DividendRow[]): AnnualDps {
  const byYear = new Map<number, { regular: number; special: number }>()
  for (const r of rows) {
    const bucket = byYear.get(r.year) ?? { regular: 0, special: 0 }
    if (r.type === "special") bucket.special += r.amount
    else if (r.type === "regular") bucket.regular += r.amount
    // Unknown types are not folded into either series.
    byYear.set(r.year, bucket)
  }
  const years = [...byYear.keys()].sort((a, b) => a - b)
  return {
    years,
    regular: years.map((y) => byYear.get(y)!.regular),
    special: years.map((y) => byYear.get(y)!.special),
  }
}

export interface VisibleSeries {
  categories: string[]
  regular: (number | null)[]
  special: (number | null)[]
  /** The current, incomplete fiscal year (YTD) — outlined, never a cut. */
  incompleteYear: number | null
}

/**
 * The chart series. Special dividends start hidden (`showSpecial` false → an
 * empty series), and the current year is flagged so the chart can outline it as
 * incomplete rather than presenting YTD as a finished year.
 */
export function visibleDividendSeries(
  rows: DividendRow[],
  opts: { showSpecial: boolean; currentYear: number },
): VisibleSeries {
  const { years, regular, special } = annualDps(rows)
  return {
    categories: years.map(String),
    regular,
    special: opts.showSpecial ? special : years.map(() => null),
    incompleteYear: years.includes(opts.currentYear) ? opts.currentYear : null,
  }
}

/**
 * Payment status from the row itself: a known type with a past payment date is
 * paid, a future one is predicted, no date is declared, and an unknown type is
 * unknown — never guessed.
 */
export function dividendStatus(row: DividendRow, now: number): DividendStatus {
  if (row.type !== "regular" && row.type !== "special") return "unknown"
  if (!row.paymentDate) return "declared"
  const then = new Date(`${row.paymentDate}T00:00:00`).getTime()
  if (Number.isNaN(then)) return "declared"
  return then <= now ? "paid" : "predicted"
}