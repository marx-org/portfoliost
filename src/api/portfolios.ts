import { http } from "./client"
import type { components, operations } from "../../generated/api-types"

type PortfolioDetail = components["schemas"]["PortfolioDetail"]
export interface CreatePortfolioInput {
  name: string
  description?: string
  currency?: string
  isPublic?: boolean
  isVirtual?: boolean
  labelId?: string
  cashBaseCurrencyOnly?: components["schemas"]["CreatePortfolioRequest"]["cashBaseCurrencyOnly"]
}
type PortfolioSummaryMetrics = components["schemas"]["PortfolioSummaryMetrics"]
type PortfolioPositions = components["schemas"]["Position"][]
type PortfolioAnalytics1Y = components["schemas"]["PortfolioAnalytics"]
type PortfoliosSummaries = components["schemas"]["Portfolio"][]
type PortfoliosTotalMetrics = components["schemas"]["PortfolioTotalMetrics"]
type PortfolioTransactionsPage = { items: components["schemas"]["Transaction"][] }
type PortfolioAllocation = components["schemas"]["PortfolioSnapshot"]["allocation"]
type PortfolioDividends = components["schemas"]["DividendsData"]
type PortfolioCalendar = components["schemas"]["CalendarData"]
type PortfolioNews = components["schemas"]["NewsArticleList"]
type GetAllTransactionsQuery = NonNullable<operations["getAllTransactions"]["parameters"]["query"]>
type GetPortfolioTransactionsQuery = NonNullable<operations["getPortfolioTransactions"]["parameters"]["query"]>

export interface PaginatedResponse<T> {
  items: T[]
  total: number
  page: number
  limit: number
  totalPages: number
  hasNext: boolean
  hasPrevious: boolean
}

export type PortfolioAnalyticsTimeframe = "1W" | "1M" | "3M" | "6M" | "1Y" | "2Y" | "ALL"

export async function getPortfolios(): Promise<PortfoliosSummaries> {
  return http.get<PortfoliosSummaries>("/api/portfolios")
}

export async function getPortfolioTotalMetrics(): Promise<PortfoliosTotalMetrics> {
  return http.get<PortfoliosTotalMetrics>("/api/portfolios/total-metrics")
}

export async function getPortfolioDetail(id: string): Promise<PortfolioDetail> {
  return http.get<PortfolioDetail>(`/api/portfolios/${id}`)
}

export async function getPortfolioSummaryMetrics(id: string): Promise<PortfolioSummaryMetrics> {
  return http.get<PortfolioSummaryMetrics>(`/api/portfolios/${id}/summary-metrics`)
}

export async function getPortfolioPositions(id: string, labelIds?: string[]): Promise<PortfolioPositions> {
  const labels = labelIds?.length ? `?labels=${encodeURIComponent(labelIds.join(","))}` : ""
  return http.get<PortfolioPositions>(`/api/portfolios/${id}/positions${labels}`)
}

/**
 * §83.5 — every OPEN position across every portfolio, each carrying
 * `portfolioName`. For the cumulative Performance tab's performer cards, which
 * must say which portfolio a row came from: one ticker can be held in two
 * portfolios with very different results.
 *
 * Not `getHeldStocks`, which aggregates by symbol across portfolios and so
 * cannot answer that question.
 */
export async function getAllPositions(): Promise<PortfolioPositions> {
  const { positions } = await http.get<{ positions: PortfolioPositions }>("/api/portfolios/positions")
  return positions
}

export interface CreatePortfolioPositionInput {
  symbol: string
  quantity: number
  price?: number
  averageCostBasis?: number
  currency?: string
  instrumentCurrency?: string
  assetType?: string
  contractSize?: number
  direction?: string
  optionType?: string
  strikePrice?: number
  expirationDate?: string
  openedAt?: string
  executedAt?: string
  fees?: number
  feesType?: "fixed" | "pct"
  /** ISO 4217; defaults to transaction currency when omitted (fees-and-custom-fx D28) */
  feeCurrency?: string
  rateSource?: "automatic" | "manual"
  exchangeRate?: number
  feeRateSource?: "automatic" | "manual"
  feeExchangeRate?: number
  /**
   * §87.5 — a new position is a BUY, so this creates its funding DEPOSIT as a cash
   * row linked to the trade. Omitting it sends nothing (existing callers unaffected).
   */
  cashLeg?: boolean
}

export async function createPortfolioPosition(
  id: string,
  input: CreatePortfolioPositionInput,
): Promise<PortfolioPositions[number]> {
  return http.post<PortfolioPositions[number]>(`/api/portfolios/${id}/positions`, input)
}

export async function updatePortfolioPosition(
  id: string,
  positionId: string,
  input: Partial<PortfolioPositions[number]>,
): Promise<PortfolioPositions[number]> {
  return http.patch<PortfolioPositions[number]>(`/api/portfolios/${id}/positions/${positionId}`, input)
}

export async function removePortfolioPosition(id: string, positionId: string): Promise<PortfolioPositions[number]> {
  return http.delete<PortfolioPositions[number]>(`/api/portfolios/${id}/positions/${positionId}`)
}

export async function createPortfolioTransaction(
  id: string,
  input: {
    type: string
    symbol: string
    quantity: number
    price: number
    currency?: string
    fees?: number
    feesType?: "fixed" | "pct"
    feeCurrency?: string
    rateSource?: "automatic" | "manual"
    exchangeRate?: number
    feeRateSource?: "automatic" | "manual"
    feeExchangeRate?: number
    positionId?: string
    executedAt?: string
    /** DIVIDEND withholding tax (gross − taxes = net totalAmount; must be ≤ quantity × price) */
    taxes?: number
    notes?: string
    /**
     * §87.5 — also create the external cash leg (DEPOSIT for a BUY, WITHDRAWAL for
     * a SELL) linked to this trade. OMITTING it sends nothing, so every existing
     * caller keeps its current behaviour; the Add-Transaction form sets it from the
     * portfolio's `cashLegOnTrade` flag and the user can untick per transaction.
     */
    cashLeg?: boolean
  },
): Promise<PortfolioTransactionsPage["items"][number]> {
  return http.post<PortfolioTransactionsPage["items"][number]>(`/api/portfolios/${id}/transactions`, input)
}

export interface UpdatePortfolioTransactionInput extends Partial<PortfolioTransactionsPage["items"][number]> {
  feesType?: "fixed" | "pct"
}

export async function updatePortfolioTransaction(
  id: string,
  txId: string,
  input: UpdatePortfolioTransactionInput,
): Promise<PortfolioTransactionsPage["items"][number]> {
  return http.patch<PortfolioTransactionsPage["items"][number]>(`/api/portfolios/${id}/transactions/${txId}`, input)
}

export async function deletePortfolioTransaction(id: string, txId: string): Promise<void> {
  return http.delete<void>(`/api/portfolios/${id}/transactions/${txId}`)
}

export type PortfolioBenchmarkCalcType = "moneyWeighted" | "timeWeighted" | "simple"

/**
 * §83.3 — `benchmarks` was accepted by `/merged` and ignored by this client, so
 * the aggregate tab's Customize modal would have selected overlays and shown
 * none. Same param shape as {@link getPortfolioAnalytics}.
 */
export async function getMergedAnalytics(
  timeframe: PortfolioAnalyticsTimeframe = "ALL",
  benchmarks: string[] = [],
  calcType: PortfolioBenchmarkCalcType = "timeWeighted",
): Promise<PortfolioAnalytics1Y> {
  const bench = benchmarks.length ? `&benchmarks=${encodeURIComponent(benchmarks.join(","))}` : ""
  return http.get<PortfolioAnalytics1Y>(`/api/portfolios/merged?timeframe=${timeframe}${bench}&benchmarkCalcType=${calcType}`)
}

export async function getPortfolioAnalytics(
  id: string,
  timeframe: PortfolioAnalyticsTimeframe = "1Y",
  benchmarks: string[] = [],
  calcType: PortfolioBenchmarkCalcType = "timeWeighted",
): Promise<PortfolioAnalytics1Y> {
  const bench = benchmarks.length ? `&benchmarks=${encodeURIComponent(benchmarks.join(","))}` : ""
  return http.get<PortfolioAnalytics1Y>(`/api/portfolios/${id}/analytics?timeframe=${timeframe}${bench}&benchmarkCalcType=${calcType}`)
}

/** Force-rebuild the portfolio's value-snapshot history (full delete+rebuild). */
/**
 * §76.2 — additive re-value, NOT the default force mode.
 *
 * `POST /:id/recompute` with no `mode` is `forcePortfolioRecalc`: it DELETEs every
 * snapshot row and rebuilds. That is the right tool after a data fix (or a
 * wipe-and-reimport, where days that no longer carry value must go) and the wrong
 * one for a "refresh now" the user can press at any time — if it fails midway, the
 * history it deleted is gone.
 *
 * `?mode=upsert` re-runs `computeSnapshotBatch` and writes over the top, never
 * deleting. Note the window: it runs from the portfolio's earliest BUY/SELL trade
 * (or cash row) through *today*, so this is a full recompute of the series, not a
 * two-day patch — it does rebuild a chart that is missing. What it does not do is
 * remove rows outside that range, which is the only thing force adds.
 *
 * The bare endpoint still exists and still means force; §63.6's wipe-and-reimport
 * tooling depends on it. Only this client-side control moves to the safe mode.
 */
export async function recomputePortfolio(id: string): Promise<components["schemas"]["BackfillRecomputeResponse"]> {
  return http.post<components["schemas"]["BackfillRecomputeResponse"]>(`/api/portfolios/${id}/recompute?mode=upsert`)
}

export async function getPortfolioTransactions(
  id: string,
  page = 1,
  limit = 20,
  sortBy = "date",
  sortOrder: "asc" | "desc" = "desc",
  positionId?: string,
  labelIds?: string[],
  instrumentSymbol?: GetPortfolioTransactionsQuery["instrumentSymbol"],
  search?: string,
): Promise<PaginatedResponse<PortfolioTransactionsPage["items"][number]>> {
  const position = positionId ? `&positionId=${encodeURIComponent(positionId)}` : ""
  const labels = labelIds?.length ? `&labels=${encodeURIComponent(labelIds.join(","))}` : ""
  const symbol = instrumentSymbol ? `&instrumentSymbol=${encodeURIComponent(instrumentSymbol)}` : ""
  const query = search?.trim() ? `&search=${encodeURIComponent(search.trim())}` : ""
  return http.get<PaginatedResponse<PortfolioTransactionsPage["items"][number]>>(
    `/api/portfolios/${id}/transactions?page=${page}&limit=${limit}&sortBy=${sortBy}&sortOrder=${sortOrder}${position}${labels}${symbol}${query}`,
  )
}

export async function getPortfolioAllocation(id: string): Promise<PortfolioAllocation> {
  return http.get<PortfolioAllocation>(`/api/portfolios/${id}/allocation`)
}

export async function getPortfolioDividends(id: string): Promise<PortfolioDividends> {
  return http.get<PortfolioDividends>(`/api/portfolios/${id}/dividends`)
}

export async function getPortfolioCalendar(id: string): Promise<PortfolioCalendar> {
  return http.get<PortfolioCalendar>(`/api/portfolios/${id}/calendar`)
}

type CalendarEarnings = NonNullable<components["schemas"]["CalendarHolding"]["earnings"]>
type CalendarExDividend = NonNullable<components["schemas"]["CalendarHolding"]["exDividend"]>
type CalendarDividend = NonNullable<components["schemas"]["CalendarHolding"]["dividend"]>

/** Merge a list of event rows into one, de-duplicated by `date` (first wins). */
function mergeByDate<T extends { date: string }>(lists: Array<T[] | undefined>): T[] {
  const seen = new Set<string>()
  const out: T[] = []
  for (const list of lists) {
    for (const item of list ?? []) {
      if (seen.has(item.date)) continue
      seen.add(item.date)
      out.push(item)
    }
  }
  return out
}

/**
 * §213 — the consolidated (all-portfolios) calendar.
 *
 * There is no all-portfolios calendar endpoint; the per-portfolio one already
 * fans out to instruments per symbol server-side, so the client fetches each
 * portfolio's calendar and merges them here. A symbol held in two portfolios
 * yields one chip per event, not two: holdings are merged by symbol and each
 * event list is de-duplicated by date. `Promise.allSettled` means one failing
 * portfolio degrades the aggregate instead of failing the whole view.
 */
export async function getConsolidatedCalendar(): Promise<PortfolioCalendar> {
  const portfolios = await getPortfolios()
  const results = await Promise.allSettled(
    portfolios.map((p) => getPortfolioCalendar(p.id)),
  )
  const calendars = results
    .filter((r): r is PromiseFulfilledResult<PortfolioCalendar> => r.status === "fulfilled")
    .map((r) => r.value)

  // Holdings shape (real backend): merge by symbol, de-dup each event list.
  const bySymbol = new Map<string, components["schemas"]["CalendarHolding"]>()
  for (const cal of calendars) {
    for (const h of cal.holdings ?? []) {
      const existing = bySymbol.get(h.symbol)
      if (!existing) {
        bySymbol.set(h.symbol, {
          ...h,
          earnings: h.earnings ? [...h.earnings] : undefined,
          exDividend: h.exDividend ? [...h.exDividend] : undefined,
          dividend: h.dividend ? [...h.dividend] : undefined,
        })
        continue
      }
      existing.earnings = mergeByDate<CalendarEarnings[number]>([existing.earnings, h.earnings])
      existing.exDividend = mergeByDate<CalendarExDividend[number]>([existing.exDividend, h.exDividend])
      existing.dividend = mergeByDate<CalendarDividend[number]>([existing.dividend, h.dividend])
      if (!existing.currency && h.currency) existing.currency = h.currency
      if (!existing.companyName && h.companyName) existing.companyName = h.companyName
    }
  }
  if (bySymbol.size > 0) {
    return { holdings: [...bySymbol.values()] }
  }

  // Flat shape (mock compat): concatenate and de-dup by symbol+type+date.
  const flatKey = (e: { symbol?: string; type: string; date: string }) => `${e.symbol ?? ""}|${e.type}|${e.date}`
  const mergeFlat = (lists: Array<Array<{ symbol?: string; type: string; date: string; companyName?: string; title?: string; amount?: number | null; quarter?: number | null }> | undefined>) => {
    const seen = new Set<string>()
    const out: Array<{ symbol?: string; type: string; date: string; companyName?: string; title?: string; amount?: number | null; quarter?: number | null }> = []
    for (const list of lists) {
      for (const e of list ?? []) {
        const k = flatKey(e)
        if (seen.has(k)) continue
        seen.add(k)
        out.push(e)
      }
    }
    return out
  }
  const upcoming = mergeFlat(calendars.map((c) => c.upcoming))
  const past = mergeFlat(calendars.map((c) => c.past))
  return { upcoming, past }
}

export async function getPortfolioNews(id: string): Promise<PortfolioNews> {
  return http.get<PortfolioNews>(`/api/portfolios/${id}/news`)
}

export async function getPortfolioCompare(id: string): Promise<components["schemas"]["PortfolioSnapshot"]> {
  return http.get<components["schemas"]["PortfolioSnapshot"]>(`/api/portfolios/${id}/compare`)
}

export async function getPortfolioRiskMetrics(id: string): Promise<unknown> {
  return http.get<unknown>(`/api/portfolios/${id}/risk-metrics`)
}

// ─── §62 — portfolio-native cash (replaces the deleted wallet module) ──────
type PortfolioCash = components["schemas"]["PortfolioCash"]
type PortfolioCashHistory = components["schemas"]["PortfolioCashHistory"]
type CashTransaction = components["schemas"]["CashTransaction"]
type RecentCashTransaction = components["schemas"]["RecentCashTransaction"]
type RecentCashTransactionsPage = components["schemas"]["RecentCashTransactionsPage"]
type DepositCashRequest = components["schemas"]["DepositCashRequest"]
type WithdrawCashRequest = components["schemas"]["WithdrawCashRequest"]
type TransferCashRequest = components["schemas"]["TransferCashRequest"]
type InterestCashRequest = components["schemas"]["InterestCashRequest"]
type FeeCashRequest = components["schemas"]["FeeCashRequest"]
type ConversionCashRequest = components["schemas"]["ConversionCashRequest"]
type GetPortfolioCashHistoryQuery = NonNullable<operations["getPortfolioCashHistory"]["parameters"]["query"]>
type GetRecentCashTransactionsQuery = NonNullable<operations["getRecentCashTransactions"]["parameters"]["query"]>
export interface UpdateCashTransactionInput {
  amount?: number
  currency?: string
  /** FX_CONVERSION only: the currency received. Same as `currency` = a correction. */
  toCurrency?: string | null
  /** FX_CONVERSION only: the amount received, net of the conversion charge. */
  toAmount?: number | null
  description?: string
  date?: string
  fees?: number
  feesType?: "fixed" | "pct"
  feeCurrency?: string
  feeRateSource?: "automatic" | "manual"
  feeExchangeRate?: number
}

export async function getPortfolioCash(id: string): Promise<PortfolioCash> {
  return http.get<PortfolioCash>(`/api/portfolios/${id}/cash`)
}

export async function getPortfolioCashHistory(
  id: string,
  period?: GetPortfolioCashHistoryQuery["period"],
  resolution?: GetPortfolioCashHistoryQuery["resolution"],
): Promise<PortfolioCashHistory> {
  const q = new URLSearchParams()
  if (period) q.set("period", period)
  if (resolution) q.set("resolution", resolution)
  const s = q.toString() ? `?${q.toString()}` : ""
  return http.get<PortfolioCashHistory>(`/api/portfolios/${id}/cash/balance-history${s}`)
}

export async function getPortfolioCashTransactions(
  id: string,
  page = 1,
  limit = 20,
  labelIds?: string[],
  sortBy = "date",
  sortOrder: "asc" | "desc" = "desc",
  search?: string,
): Promise<PaginatedResponse<CashTransaction>> {
  const labels = labelIds?.length ? `&labels=${encodeURIComponent(labelIds.join(","))}` : ""
  const query = search?.trim() ? `&search=${encodeURIComponent(search.trim())}` : ""
  return http.get<PaginatedResponse<CashTransaction>>(
    `/api/portfolios/${id}/cash/transactions?page=${page}&limit=${limit}&sortBy=${sortBy}&sortOrder=${sortOrder}${labels}${query}` as string,
  )
}

export async function depositCash(id: string, input: DepositCashRequest): Promise<CashTransaction> {
  return http.post<CashTransaction>(`/api/portfolios/${id}/cash/deposits`, input)
}

export async function withdrawCash(id: string, input: WithdrawCashRequest): Promise<CashTransaction> {
  return http.post<CashTransaction>(`/api/portfolios/${id}/cash/withdrawals`, input)
}

export async function transferCash(id: string, input: TransferCashRequest): Promise<CashTransaction> {
  return http.post<CashTransaction>(`/api/portfolios/${id}/cash/transfers`, input)
}

/** #245 — broker interest. `amount` is signed: credited (+) or charged (−). */
export async function interestCash(id: string, input: InterestCashRequest): Promise<CashTransaction> {
  return http.post<CashTransaction>(`/api/portfolios/${id}/cash/interest`, input)
}

/** #245 — an account charge attached to no transaction. The server books it as a debit. */
export async function feeCash(id: string, input: FeeCashRequest): Promise<CashTransaction> {
  return http.post<CashTransaction>(`/api/portfolios/${id}/cash/fees`, input)
}

/**
 * #245 — a currency exchange, or a correction of one balance when both legs are
 * the same currency. `amount` is the signed leg handed over, `toAmount` the
 * magnitude received, already net of any conversion charge.
 */
export async function conversionCash(id: string, input: ConversionCashRequest): Promise<CashTransaction> {
  return http.post<CashTransaction>(`/api/portfolios/${id}/cash/conversions`, input)
}

/**
 * §74 — move an instrument to another portfolio, in kind. The server draws the
 * quantity FIFO from this portfolio's open lots and returns every leg it wrote:
 * one TRANSFER_OUT per lot plus its TRANSFER_IN. No cash row, no realised P/L.
 */
export async function transferPosition(
  id: string,
  input: components["schemas"]["TransferPositionRequest"],
): Promise<components["schemas"]["TransferPositionResponse"]> {
  return http.post<components["schemas"]["TransferPositionResponse"]>(`/api/portfolios/${id}/transfers`, input)
}

export async function getRecentCashTransactions(
  page = 1,
  limit = 10,
  sortBy?: GetRecentCashTransactionsQuery["sortBy"],
  sortOrder?: GetRecentCashTransactionsQuery["sortOrder"],
  labelIds?: string[],
  search?: string,
): Promise<RecentCashTransactionsPage> {
  const labels = labelIds?.length ? `&labels=${encodeURIComponent(labelIds.join(","))}` : ""
  const query = search?.trim() ? `&search=${encodeURIComponent(search.trim())}` : ""
  return http.get<RecentCashTransactionsPage>(
    `/api/portfolios/cash/recent-transactions?page=${page}&limit=${limit}&sortBy=${sortBy ?? "date"}&sortOrder=${sortOrder ?? "desc"}${labels}${query}` as string,
  )
}

export async function updateCashTransaction(txId: string, input: UpdateCashTransactionInput): Promise<RecentCashTransaction> {
  return http.patch<RecentCashTransaction>(`/api/portfolios/cash/transactions/${txId}`, input)
}

export async function deleteCashTransaction(txId: string): Promise<void> {
  return http.delete<void>(`/api/portfolios/cash/transactions/${txId}`)
}

export async function getAllTransactions(
  page = 1,
  limit = 10,
  sortBy = "date",
  sortOrder: "asc" | "desc" = "desc",
  labelIds?: string[],
  instrumentSymbol?: GetAllTransactionsQuery["instrumentSymbol"],
  search?: string,
): Promise<PaginatedResponse<PortfolioTransactionsPage["items"][number]>> {
  const labels = labelIds?.length ? `&labels=${encodeURIComponent(labelIds.join(","))}` : ""
  const symbol = instrumentSymbol ? `&instrumentSymbol=${encodeURIComponent(instrumentSymbol)}` : ""
  const query = search?.trim() ? `&search=${encodeURIComponent(search.trim())}` : ""
  return http.get<PaginatedResponse<PortfolioTransactionsPage["items"][number]>>(
    `/api/portfolios/transactions?page=${page}&limit=${limit}&sortBy=${sortBy}&sortOrder=${sortOrder}${labels}${symbol}${query}`,
  )
}

export async function createPortfolio(input: CreatePortfolioInput): Promise<PortfolioDetail> {
  return http.post<PortfolioDetail>("/api/portfolios", input)
}

export async function updatePortfolio(id: string, input: Partial<PortfolioDetail>): Promise<PortfolioDetail> {
  return http.patch<PortfolioDetail>(`/api/portfolios/${id}`, input)
}

export async function deletePortfolio(id: string): Promise<void> {
  return http.delete<void>(`/api/portfolios/${id}`)
}

export interface PortfolioShare {
  id: string
  portfolioId: string
  portfolioName: string
  displayName: string
  createdAt: string
  expiresAt: string | null
  viewCount: number
  privacySettings: {
    showValues: boolean
    showHoldings: boolean
    showPositions: boolean
    showPerformanceChart: boolean
    showTransactionHistory: boolean
    showAssetAllocation: boolean
    showSectorDistribution: boolean
    showGeographicBreakdown: boolean
    showIndustryDistribution: boolean
    performanceChartReturnType: string
    [key: string]: unknown
  }
}

export async function getPortfolioShares(): Promise<PortfolioShare[]> {
  return http.get<PortfolioShare[]>("/api/portfolios/shares")
}

export async function createPortfolioShare(input: {
  portfolioId: string
  displayName?: string
}): Promise<PortfolioShare> {
  return http.post<PortfolioShare>("/api/portfolios/shares", input)
}

export async function deletePortfolioShare(id: string): Promise<void> {
  return http.delete<void>(`/api/portfolios/shares/${id}`)
}

export interface PublicPortfolioShare {
  share: PortfolioShare
  portfolio: {
    id: string
    name: string
    positions: Array<{ symbol: string; quantity: number; marketValue: number; currentPrice: number }>
  }
}

export async function getPublicPortfolioShare(shareId: string): Promise<PublicPortfolioShare> {
  return http.get<PublicPortfolioShare>(`/api/public/portfolios/${shareId}`)
}
