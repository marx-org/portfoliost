import type { components } from "@/api/types"
import { formatAmount, formatCompact, formatNumber, formatPercent } from "@/utils/format"

type ResearchCompare = components["schemas"]["ResearchCompare"]

export interface CompareMetric {
  key: keyof ResearchCompare
  /** i18n key so the label follows the active locale. */
  labelKey: string
  fmt: (r: ResearchCompare) => string
  chartFmt: (v: number) => string
}

export const COMPARE_METRICS: CompareMetric[] = [
  // §47.6 — the compare chart axis spans multiple (possibly mixed-currency)
  // instruments, so it shows a plain number rather than a guessed USD label;
  // each row's own currency is rendered by `fmt` in the table.
  { key: "price", labelKey: "compare.price", fmt: (r) => formatAmount(r.price, r.currency ?? null), chartFmt: (v) => formatNumber(v) },
  { key: "marketCap", labelKey: "compare.marketCap", fmt: (r) => formatCompact(r.marketCap), chartFmt: (v) => formatCompact(v) },
  { key: "peRatio", labelKey: "compare.peTtm", fmt: (r) => formatNumber(r.peRatio), chartFmt: (v) => formatNumber(v) },
  { key: "forwardPe", labelKey: "compare.forwardPe", fmt: (r) => formatNumber(r.forwardPe), chartFmt: (v) => formatNumber(v) },
  { key: "pbRatio", labelKey: "compare.pb", fmt: (r) => formatNumber(r.pbRatio), chartFmt: (v) => formatNumber(v) },
  { key: "psRatio", labelKey: "compare.ps", fmt: (r) => formatNumber(r.psRatio), chartFmt: (v) => formatNumber(v) },
  { key: "dividendYield", labelKey: "compare.dividendYield", fmt: (r) => formatPercent(r.dividendYield), chartFmt: (v) => formatPercent(v) },
  { key: "revenueGrowth", labelKey: "compare.revenueGrowth", fmt: (r) => formatPercent(r.revenueGrowth), chartFmt: (v) => formatPercent(v) },
  { key: "netMargin", labelKey: "compare.netMargin", fmt: (r) => formatPercent(r.netMargin), chartFmt: (v) => formatPercent(v) },
  { key: "roe", labelKey: "compare.roe", fmt: (r) => formatPercent(r.roe), chartFmt: (v) => formatPercent(v) },
  { key: "grossMargin", labelKey: "compare.grossMargin", fmt: (r) => formatPercent(r.grossMargin), chartFmt: (v) => formatPercent(v) },
  { key: "operatingMargin", labelKey: "compare.operatingMargin", fmt: (r) => formatPercent(r.operatingMargin), chartFmt: (v) => formatPercent(v) },
  { key: "evToEbitda", labelKey: "compare.evEbitda", fmt: (r) => formatNumber(r.evToEbitda), chartFmt: (v) => formatNumber(v) },
  { key: "evToSales", labelKey: "compare.evSales", fmt: (r) => formatNumber(r.evToSales), chartFmt: (v) => formatNumber(v) },
  { key: "fcfMargin", labelKey: "compare.fcfMargin", fmt: (r) => formatPercent(r.fcfMargin), chartFmt: (v) => formatPercent(v) },
  { key: "netIncome", labelKey: "compare.netIncome", fmt: (r) => formatCompact(r.netIncome), chartFmt: (v) => formatCompact(v) },
  { key: "revenue", labelKey: "compare.revenue", fmt: (r) => formatCompact(r.revenue), chartFmt: (v) => formatCompact(v) },
]
