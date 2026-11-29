/**
 * §294 — presentation-only builders for the Financial Overview charts.
 *
 * These read the already-supported `FundamentalsData` shape and shape it into
 * chart definitions. They add no new finance formulas (no payout ratio, no
 * growth math): every series is a field the API already returns, and a year a
 * statement does not cover stays null so the gap is visible rather than filled.
 */
import type { components } from "@/api/types"

export type ChartUnit = "money" | "percent" | "count"
export type YearRange = 5 | 10 | 15 | 20 | "all"

export interface FinancialSeries {
  key: string
  label: string
  unit: ChartUnit
  data: (number | null)[]
}

export interface FinancialChartDef {
  id: string
  title: string
  unit: ChartUnit
  categories: string[]
  series: FinancialSeries[]
  /** Honest note when a series has no source (e.g. buybacks). */
  note?: string
}

type Row = { year: number } & Record<string, unknown>

function rowsOf(data: components["schemas"]["FundamentalsData"] | null, key: "incomeStatement" | "balanceSheet" | "cashFlow"): Row[] {
  return (data?.financialHighlights?.[key] ?? []) as Row[]
}

/** The last `range` years that actually have data (never fabricated years). */
export function selectYears(years: number[], range: YearRange): number[] {
  const sorted = [...new Set(years)].sort((a, b) => a - b)
  if (range === "all") return sorted
  return sorted.slice(Math.max(0, sorted.length - range))
}

interface SeriesDef {
  rows: Row[]
  field: string
  label: string
}

function buildChart(
  id: string,
  title: string,
  unit: ChartUnit,
  defs: SeriesDef[],
  range: YearRange,
  note?: string,
): FinancialChartDef {
  const years = selectYears(
    defs.flatMap((d) => d.rows.map((r) => r.year)),
    range,
  )
  const categories = years.map(String)
  const series: FinancialSeries[] = defs.map((d, i) => {
    const byYear = new Map(d.rows.map((r) => [r.year, r]))
    return {
      key: `${id}-${i}`,
      label: d.label,
      unit,
      data: years.map((y) => {
        const v = byYear.get(y)?.[d.field]
        return typeof v === "number" && Number.isFinite(v) ? v : null
      }),
    }
  })
  return { id, title, unit, categories, series, note }
}

/** The six Financial Overview charts, in display order. */
export function buildFinancialCharts(
  data: components["schemas"]["FundamentalsData"] | null,
  range: YearRange,
  t: (key: string) => string,
): FinancialChartDef[] {
  const income = rowsOf(data, "incomeStatement")
  const balance = rowsOf(data, "balanceSheet")
  const cash = rowsOf(data, "cashFlow")

  return [
    buildChart("revenue", t("research.divFinRevenue"), "money", [
      { rows: income, field: "revenue", label: t("research.revenue") },
    ], range),
    buildChart("fcf-payout", t("research.divFinFcfPayout"), "money", [
      { rows: cash, field: "freeCashFlow", label: t("research.freeCashFlow") },
      { rows: cash, field: "dividendPayment", label: t("research.dividendsPaid") },
    ], range),
    buildChart("eps-fcf", t("research.divFinEpsFcf"), "money", [
      { rows: income, field: "earningsPerShare", label: t("research.eps") },
      { rows: cash, field: "freeCashFlowPerShare", label: t("research.fcfShare") },
    ], range),
    buildChart("cash-allocation", t("research.divFinCashAllocation"), "money", [
      { rows: cash, field: "freeCashFlow", label: t("research.freeCashFlow") },
      { rows: cash, field: "dividendPayment", label: t("research.dividendsPaid") },
    ], range, t("research.divFinBuybacksUnavailable")),
    buildChart("shares", t("research.divFinShares"), "count", [
      { rows: income, field: "dilutedSharesOutstanding", label: t("research.sharesDiluted") },
    ], range),
    buildChart("balance-sheet", t("research.divFinBalanceSheet"), "money", [
      { rows: balance, field: "shareholdersEquity", label: t("research.equity") },
      { rows: balance, field: "cashAndShortTermInvestments", label: t("research.cashStInv") },
      { rows: balance, field: "totalDebt", label: t("research.totalDebt") },
    ], range),
  ]
}