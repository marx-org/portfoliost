import { requireAuth } from "../lib/auth.js"
import { labelsForTransaction, matchesLabelFilter } from "../labels.js"
import { resolveFeeFx } from "../lib/demo-fx.js"
import { loadJson, loadRaw, loadResearch, normalize } from "../lib/data.js"
import { paginatePage, uuid, nowIso } from "../lib/http.js"
import { markPortfolioKnown } from "../lib/accounts.js"
import { applyTradeCash, tradeSigned, ensurePortfolio } from "./cash.js"
import { benchmarkSeries, benchmarkSymbols } from "./benchmarks.js"

const created = new Map()
const positionsByPortfolio = new Map()
const newPortfolioIds = new Set()
/** Portfolio ids whose history was force-rebuilt (POST /:id/recompute) — their
 *  analytics now serve the populated fixture even when they started empty. */
const recomputedIds = new Set()
const allTxs = new Map()
let txInited = false
let shares = null

function noPriceFixture() {
  return loadJson("no-price-portfolio.json")
}

function noPricePortfolio() {
  const portfolio = noPriceFixture().portfolio
  return { ...portfolio, cashBaseCurrencyOnly: Boolean(portfolio.cashBaseCurrencyOnly) }
}

function withCashPolicy(portfolio) {
  return portfolio ? { ...portfolio, cashBaseCurrencyOnly: Boolean(portfolio.cashBaseCurrencyOnly) } : null
}

function allShares() {
  if (!shares) shares = JSON.parse(JSON.stringify(loadRaw("portfolios_shares.json")))
  return shares
}

function initTxs() {
  if (txInited) return
  for (const t of loadRaw("portfolios_transactions.json").items ?? []) allTxs.set(t.id, t)
  txInited = true
}

const ANALYTICS_BY_TIMEFRAME = {
  "1W": "portfolio_analytics_6M.json",
  "1M": "portfolio_analytics_6M.json",
  "3M": "portfolio_analytics_6M.json",
  "6M": "portfolio_analytics_6M.json",
  "1Y": "portfolio_analytics_1Y.json",
  "2Y": "portfolio_analytics_2Y.json",
  ALL: "portfolio_analytics_all.json",
}

const EMPTY_BY_TIMEFRAME = {
  "1W": "empty_portfolio_analytics.json",
  "1M": "empty_portfolio_analytics.json",
  "3M": "empty_portfolio_analytics.json",
  "6M": "empty_portfolio_analytics.json",
  "1Y": "empty_portfolio_analytics.json",
  "2Y": "empty_portfolio_analytics.json",
  ALL: "empty_portfolio_analytics.json",
}

function timelineFor(timeframe) {
  const t = String(timeframe || "1Y").toUpperCase()
  return ANALYTICS_BY_TIMEFRAME[t] ? t : "1Y"
}

// The performance chart's "Invested" overlay line (value − invested = profit)
// wants a per-point `invested` (cumulative net money-in, same currency as
// `value`). The fixtures carry it as `investedCapital`; surface it so the
// line renders in mock/docker mode exactly as it does against the live API.
function withInvestedSeries(perf) {
  if (!perf || !Array.isArray(perf.timeSeries)) return perf
  return {
    ...perf,
    timeSeries: perf.timeSeries.map((p) => ({
      ...p,
      invested: typeof p.invested === "number" ? p.invested : p.investedCapital ?? null,
    })),
  }
}

function findPortfolio(id) {
  if (created.has(id)) return withCashPolicy(created.get(id))
  if (id === noPricePortfolio().id) return noPricePortfolio()
  const existing = loadRaw("portfolios_summaries.json").find((p) => p.id === id)
  return withCashPolicy(existing)
}

/**
 * #277/#281 — the accounts-balance freshness UI needs EVERY branch of its rule
 * present in every response. A fixture with hardcoded timestamps ages out of
 * the 24h window within a day and silently flips the banner tests, so the mix
 * is computed per request: Top10 priced minutes ago (fresh), IKE Marek 25h ago
 * (stale by age), IBKR minutes ago but with two unpriced positions (stale by
 * count), XTB null `priceAsOf` with no positions (an EMPTY account — not stale,
 * #281: there is no price there that could go stale).
 */
const FRESH_PRICE_AGE_MS = 5 * 60 * 1000
const STALE_PRICE_AGE_MS = 25 * 60 * 60 * 1000

function withFreshnessMix(raw) {
  const now = Date.now()
  const portfolioBreakdown = (raw.portfolioBreakdown ?? []).map((r) => {
    if (r.name === "IKE Marek") {
      return { ...r, priceAsOf: new Date(now - STALE_PRICE_AGE_MS).toISOString() }
    }
    if (r.name === "IBKR") {
      return { ...r, unpricedPositions: 2, priceAsOf: new Date(now - FRESH_PRICE_AGE_MS).toISOString() }
    }
    if (!r.priceAsOf) return r // XTB — null stays null: the empty-account case (#281)
    return { ...r, priceAsOf: new Date(now - FRESH_PRICE_AGE_MS).toISOString() }
  })
  // The headline reports the OLDEST contributing price (openapi.yaml), so it
  // follows the stalest priced row instead of a fixture-era timestamp — the
  // two readouts cannot disagree.
  const oldest = portfolioBreakdown.map((r) => r.priceAsOf).filter(Boolean).sort().at(0) ?? null
  return { ...raw, portfolioBreakdown, priceAsOf: oldest }
}

function withDataFile(id, baseName, emptyName) {
  if (newPortfolioIds.has(id)) return loadRaw(emptyName)
  return findPortfolio(id) ? loadRaw(baseName) : loadRaw(emptyName)
}

function positionsFor(id) {
  if (!positionsByPortfolio.has(id)) {
    const np = noPricePortfolio()
    const base = id === np.id
      ? noPriceFixture().positions
      : newPortfolioIds.has(id)
        ? []
        : loadRaw("portfolio_positions.json")
    positionsByPortfolio.set(id, (Array.isArray(base) ? base : []).map((p) => ({ ...p })))
  }
  return positionsByPortfolio.get(id)
}

// Live price wins over the stored one — the holdings price column reflects the
// current quote (research data), never the (possibly stale/null) DB value.
function currentPriceFor(symbol) {
  const npQuote = noPriceFixture().quotes?.[normalize(symbol)]
  if (npQuote && typeof npQuote.currentPrice === "number") return npQuote.currentPrice
  const research = loadResearch(symbol)
  if (research && research.basics && typeof research.basics.price === "number") return research.basics.price
  const fallback = loadRaw("quote_aapl.json")
  return typeof fallback?.currentPrice === "number" ? fallback.currentPrice : 0
}

function enrichPosition(p) {
  const price = currentPriceFor(p.symbol) ?? 0
  const quantity = p.quantity ?? 0
  const avg = p.averageCostBasis ?? 0
  return {
    ...p,
    currentPrice: price,
    marketValue: round2(quantity * price),
    unrealizedGainLoss: round2(quantity * (price - avg)),
    percentageChange: avg ? round2(((price - avg) / avg) * 100) : 0,
  }
}

function enrichedPositions(id) {
  const list = positionsFor(id).map(enrichPosition)
  const total = list.reduce((s, p) => s + (p.marketValue || 0), 0)
  for (const p of list) {
    p.percentOfPortfolio = total ? round2(((p.marketValue || 0) / total) * 100) : 0
  }
  return list
}

function heldPositions(id) {
  return enrichedPositions(id)
}

function enrichTx(tx) {
  if (tx.sector && tx.country) return { ...tx, labels: labelsForTransaction(tx.id) }
  const position = positionsFor(tx.portfolioId).find((p) => p.symbol === tx.instrumentSymbol)
  if (position && position.sector && position.country) {
    return { ...tx, sector: position.sector, country: position.country, labels: labelsForTransaction(tx.id) }
  }
  const research = loadResearch(tx.instrumentSymbol)
  if (research) {
    return {
      ...tx,
      sector: research.overview.sector || "Other",
      country: research.overview.country || "Other",
      labels: labelsForTransaction(tx.id),
    }
  }
  return { ...tx, sector: tx.sector || "Other", country: tx.country || "Other", labels: labelsForTransaction(tx.id) }
}

function allTransactions() {
  initTxs()
  const items = [...allTxs.values()].map(enrichTx)
  return { items, total: items.length }
}

function portfolioTransactions(id) {
  initTxs()
  const items = [...allTxs.values()].filter((t) => t.portfolioId === id).map(enrichTx)
  return { items, total: items.length }
}

function filterTransactionsBySymbol(items, symbol) {
  if (!symbol) return items
  const q = String(symbol).toUpperCase()
  return items.filter((t) => String(t.instrumentSymbol ?? "").toUpperCase() === q)
}

function filterTransactionsBySearch(items, search) {
  if (!search || !String(search).trim()) return items
  const q = String(search).trim().toLowerCase()
  return items.filter((t) =>
    String(t.instrumentSymbol ?? "").toLowerCase().includes(q) ||
    String(t.instrumentName ?? "").toLowerCase().includes(q),
  )
}

function filterTransactionsByLabels(items, raw) {
  return items.filter((tx) => matchesLabelFilter(tx.id, raw))
}

function filterTransactions(items, symbol) {
  const filtered = filterTransactionsBySymbol(items, symbol)
  return { items: filtered, total: filtered.length }
}

const TX_SORT_FIELDS = {
  symbol: "instrumentSymbol",
  date: "executedAt",
  portfolio: "portfolioName",
  type: "type",
  quantity: "quantity",
  price: "price",
  fees: "fees",
  amount: "totalAmount",
}

function sortTransactions(items, sortBy, sortOrder) {
  const field = TX_SORT_FIELDS[sortBy]
  if (!field) return items
  const dir = String(sortOrder).toLowerCase() === "asc" ? 1 : -1
  return [...items].sort((a, b) => {
    const av = a[field]
    const bv = b[field]
    if (av == null && bv == null) return 0
    if (av == null) return 1
    if (bv == null) return -1
    return String(av).localeCompare(String(bv), undefined, { numeric: true }) * dir
  })
}

function transactionsPage(ctx, data) {
  const sorted = sortTransactions(data.items, ctx.query.sortBy, ctx.query.sortOrder)
  return paginatePage(ctx.query.page, ctx.query.limit, sorted, data.total)
}

function sumBy(positions, field) {
  const totals = new Map()
  for (const p of positions) {
    const key = p[field] || "Other"
    totals.set(key, (totals.get(key) || 0) + (p.marketValue || 0))
  }
  return [...totals.entries()]
    .map(([name, value]) => ({ name, value: round2(value) }))
    .sort((a, b) => b.value - a.value)
}

export function register(app) {
  app.get("/api/portfolios", (ctx) => {
    if (!requireAuth(ctx)) return
    const byId = new Map(loadRaw("portfolios_summaries.json").map((p) => [p.id, withCashPolicy(p)]))
    for (const [id, p] of created) byId.set(id, p)
    const list = [...byId.values()]
    const np = noPricePortfolio()
    if (!list.some((p) => p.id === np.id)) list.push(np)
    ctx.res.json(list)
  })

  app.get("/api/portfolios/light", (ctx) => {
    if (!requireAuth(ctx)) return
    const portfolios = loadRaw("portfolios_summaries.json")
    const lights = portfolios.concat([...created.values()]).map((p) => ({
      id: p.id,
      name: p.name,
      currency: p.currency,
      totalValue: p.currentValue ?? 0,
      totalInvested: p.totalInvested ?? 0,
    }))
    ctx.res.json(lights.length ? lights : loadRaw("portfolios_summaries_light.json"))
  })

  app.get("/api/portfolios/merged", (ctx) => {
    if (!requireAuth(ctx)) return
    // §41.4 — merged mirrors a single portfolio's analytics (exactly one seeded
    // portfolio carries analytics data, so merged == that series). No
    // cross-portfolio summation; benchmark overlay logic shared with /:id/analytics.
    const timeframe = timelineFor(ctx.query.timeframe)
    const base = loadRaw(ANALYTICS_BY_TIMEFRAME[timeframe])
    const benchParam = ctx.query.benchmarks ?? ctx.query.benchmark
    const wanted = benchParam
      ? String(benchParam).split(",").map((s) => s.trim().toUpperCase()).filter(Boolean)
      : []
    const available = benchmarkSymbols()
    const symbols = wanted.filter((s) => available.includes(s))
    const benchmarks = symbols.map((s) => benchmarkSeries(s, timeframe, base.performance))
    ctx.res.json({ ...base, performance: withInvestedSeries(base.performance), benchmarks })
  })

  app.get("/api/portfolios/merged/light", (ctx) => {
    if (!requireAuth(ctx)) return
    ctx.res.json(loadRaw("merged_portfolios_light.json"))
  })

  app.get("/api/portfolios/total-metrics", (ctx) => {
    if (!requireAuth(ctx)) return
    ctx.res.json(withFreshnessMix(loadRaw("portfolios_total_metrics.json")))
  })

  app.get("/api/portfolios/held-stocks", (ctx) => {
    if (!requireAuth(ctx)) return
    ctx.res.json(loadRaw("portfolios_held_stocks.json"))
  })

  // §83.5 — every OPEN position across every portfolio, each labelled with the
  // portfolio it came from. Registered BEFORE "/:id" for the same reason the real
  // service does it: "positions" must not be parsed as a portfolio id.
  //
  // Built from the same `enrichedPositions` the per-portfolio route uses, so the
  // two responses cannot drift — the mock's whole job is to let the SPA be
  // developed against a shape the service really serves.
  app.get("/api/portfolios/positions", (ctx) => {
    if (!requireAuth(ctx)) return
    const byId = new Map(loadRaw("portfolios_summaries.json").map((p) => [p.id, p]))
    for (const [id, p] of created) byId.set(id, p)
    const np = noPricePortfolio()
    if (!byId.has(np.id)) byId.set(np.id, np)
    const positions = []
    for (const pf of byId.values()) {
      for (const p of enrichedPositions(pf.id)) {
        if (p.isOpen === false) continue
        positions.push({ ...p, portfolioName: pf.name })
      }
    }
    // The route orders by unrealized P/L; mirror it so the mock exercises the
    // same ordering the SPA will be handed.
    positions.sort((a, b) => (b.unrealizedGainLoss ?? 0) - (a.unrealizedGainLoss ?? 0))
    ctx.res.json({ positions })
  })

  app.get("/api/portfolios/shares", (ctx) => {
    if (!requireAuth(ctx)) return
    ctx.res.json(allShares())
  })

  app.post("/api/portfolios/shares", (ctx) => {
    if (!requireAuth(ctx)) return
    const { portfolioId, displayName = "" } = ctx.body || {}
    const portfolio = findPortfolio(portfolioId)
    if (!portfolio) {
      return ctx.res.status(404).json({ error: "NotFound", message: "Portfolio not found", statusCode: 404 })
    }
    if (allShares().length >= 10) {
      return ctx.res.status(422).json({ error: "LimitReached", message: "You can have up to 10 active shares", statusCode: 422 })
    }
    const share = {
      id: uuid(),
      portfolioId: portfolio.id,
      portfolioName: portfolio.name,
      displayName,
      createdAt: nowIso(),
      expiresAt: null,
      viewCount: 0,
      privacySettings: {
        benchmarks: ["SPY"],
        showValues: true,
        displayName,
        showHoldings: true,
        showPositions: true,
        positionsToHide: [],
        showMonthlyReturns: true,
        showAssetAllocation: true,
        showPerformanceChart: true,
        showPositionAllocation: true,
        showSectorDistribution: true,
        showTransactionHistory: true,
        showGeographicBreakdown: true,
        showIndustryDistribution: true,
        performanceChartReturnType: "twr",
      },
    }
    allShares().push(share)
    ctx.res.status(201).json(share)
  })

  app.delete("/api/portfolios/shares/:id", (ctx) => {
    if (!requireAuth(ctx)) return
    const idx = allShares().findIndex((s) => s.id === ctx.params.id)
    if (idx < 0) {
      return ctx.res.status(404).json({ error: "NotFound", message: "Share not found", statusCode: 404 })
    }
    allShares().splice(idx, 1)
    ctx.res.status(204).end()
  })

  app.get("/api/public/portfolios/:shareId", (ctx) => {
    const share = allShares().find((s) => s.id === ctx.params.shareId)
    if (!share) {
      return ctx.res.status(404).json({ error: "NotFound", message: "Shared portfolio not found", statusCode: 404 })
    }
    const portfolio = findPortfolio(share.portfolioId) || {}
    ctx.res.json({
      share,
      portfolio: {
        id: portfolio.id,
        name: share.portfolioName || portfolio.name,
        positions: positionsFor(share.portfolioId),
      },
    })
  })

  app.get("/api/portfolios/transactions", (ctx) => {
    if (!requireAuth(ctx)) return
    let data = allTransactions()
    data = { items: filterTransactionsByLabels(data.items, ctx.query.labels), total: 0 }
    data.total = data.items.length
    if (ctx.query.instrumentSymbol) {
      data = filterTransactions(data.items, ctx.query.instrumentSymbol)
    }
    data = { items: filterTransactionsBySearch(data.items, ctx.query.search), total: 0 }
    data.total = data.items.length
    ctx.res.json(transactionsPage(ctx, data))
  })

  app.post("/api/portfolios", (ctx) => {
    if (!requireAuth(ctx)) return
    const { name, description, currency = "USD", baseCurrency = "USD", isPublic = false, isMarginEnabled = false, cashBaseCurrencyOnly = false, isVirtual = false, labelId = null } = ctx.body || {}
    if (!name) {
      return ctx.res.status(422).json({ error: "ValidationError", message: "name is required", statusCode: 422 })
    }
    const id = uuid()
    const now = nowIso()
    const portfolio = {
      id,
      userId: ctx.user.id,
      name,
      description: description ?? null,
      currency,
      baseCurrency,
      totalInvested: 0,
      currentValue: 0,
      isPublic,
      isVirtual: Boolean(isVirtual),
      labelId: isVirtual ? labelId : null,
      isMarginEnabled,
      cashBaseCurrencyOnly: Boolean(cashBaseCurrencyOnly),
      createdAt: now,
      updatedAt: now,
    }
    created.set(id, portfolio)
    newPortfolioIds.add(id)
    markPortfolioKnown(id)
    ensurePortfolio(id, { baseCurrency, isMarginEnabled, cashBaseCurrencyOnly: Boolean(cashBaseCurrencyOnly) })
    ctx.res.status(201).json(portfolio)
  })

  app.get("/api/portfolios/:id", (ctx) => {
    if (!requireAuth(ctx)) return
    const p = findPortfolio(ctx.params.id)
    if (p) return ctx.res.json(p)
    ctx.res.json(loadRaw("empty_portfolio_detail.json"))
  })

  app.patch("/api/portfolios/:id", (ctx) => {
    if (!requireAuth(ctx)) return
    const p = findPortfolio(ctx.params.id)
    const body = ctx.body || {}
    if (p) {
      const updated = withCashPolicy({ ...p, ...body, updatedAt: nowIso() })
      created.set(ctx.params.id, updated)
      ensurePortfolio(ctx.params.id, {
        baseCurrency: updated.baseCurrency,
        isMarginEnabled: updated.isMarginEnabled,
        cashBaseCurrencyOnly: updated.cashBaseCurrencyOnly,
      })
      return ctx.res.json(updated)
    }
    ctx.res.json(withCashPolicy({ ...loadRaw("empty_portfolio_detail.json"), ...body, updatedAt: nowIso() }))
  })

  app.delete("/api/portfolios/:id", (ctx) => {
    if (!requireAuth(ctx)) return
    created.delete(ctx.params.id)
    positionsByPortfolio.delete(ctx.params.id)
    ctx.res.status(204).end()
  })

  app.get("/api/portfolios/:id/summary-metrics", (ctx) => {
    if (!requireAuth(ctx)) return
    ctx.res.json(withDataFile(ctx.params.id, "portfolio_summary_metrics.json", "empty_portfolio_summary_metrics.json"))
  })

  app.get("/api/portfolios/:id/analytics", (ctx) => {
    if (!requireAuth(ctx)) return
    const timeframe = timelineFor(ctx.query.timeframe)
    const emptyFile = EMPTY_BY_TIMEFRAME[timeframe]
    const recomputed = recomputedIds.has(ctx.params.id)
    const base = recomputed
      ? loadRaw(ANALYTICS_BY_TIMEFRAME[timeframe])
      : withDataFile(ctx.params.id, ANALYTICS_BY_TIMEFRAME[timeframe], emptyFile)

    const benchParam = ctx.query.benchmarks ?? ctx.query.benchmark
    const wanted = benchParam
      ? String(benchParam).split(",").map((s) => s.trim().toUpperCase()).filter(Boolean)
      : []
    const available = benchmarkSymbols()
    const symbols = wanted.filter((s) => available.includes(s))
    const benchmarks = symbols.map((s) => benchmarkSeries(s, timeframe, base.performance))

    // A created portfolio starts with an empty backfill: the analytics call
    // reports `pending` (mirroring the real backend's n<2 auto-trigger) until
    // a recompute fills the series.
    const backfillStatus = !recomputed && newPortfolioIds.has(ctx.params.id) ? "pending" : undefined
    ctx.res.json({ ...base, performance: withInvestedSeries(base.performance), ...(backfillStatus ? { backfillStatus } : {}), benchmarks })
  })

  app.post("/api/portfolios/:id/recompute", (ctx) => {
    if (!requireAuth(ctx)) return
    const id = ctx.params.id
    if (!findPortfolio(id) && !created.has(id)) {
      return ctx.res.status(404).json({ error: "NotFound", message: "Portfolio not found", statusCode: 404 })
    }
    // The real backend enqueues a serialized delete+rebuild pass; the mock
    // just flips the flag so the next analytics call serves populated data.
    recomputedIds.add(id)
    ctx.res.json({ backfillStatus: "pending" })
  })

  app.get("/api/portfolios/:id/positions", (ctx) => {
    if (!requireAuth(ctx)) return
    ctx.res.json(enrichedPositions(ctx.params.id))
  })

  app.get("/api/portfolios/:id/positions/bare", (ctx) => {
    if (!requireAuth(ctx)) return
    ctx.res.json(withDataFile(ctx.params.id, "portfolio_positions_bare.json", "empty_portfolio_positions.json"))
  })

  app.get("/api/portfolios/:id/positions/cfd-hints", (ctx) => {
    if (!requireAuth(ctx)) return
    ctx.res.json(withDataFile(ctx.params.id, "portfolio_positions_cfd_hints.json", "empty_portfolio_positions.json"))
  })

  app.post("/api/portfolios/:id/positions", (ctx) => {
    if (!requireAuth(ctx)) return
    const body = ctx.body || {}
    const { symbol = "AAPL", quantity = 1, price, averageCostBasis = price, fees = 0 } = body
    const research = loadResearch(symbol)
    const assetType = String(body.assetType || "STOCK").toUpperCase()
    const base = {
      companyName: research ? research.overview.name : symbol,
      assetType,
      instrumentCurrency: "USD",
      purchaseCurrency: "USD",
      sector: research ? research.overview.sector : "Technology",
      industry: research ? research.overview.industry : "",
      country: research ? research.overview.country : "US",
    }
    const currentPrice = price || (research ? research.basics.price : 100)
    const feeAmount = Number(fees) || 0
    const costBasis = round2(quantity * (averageCostBasis ?? currentPrice) + feeAmount)
    const position = {
      ...base,
      assetType,
      id: uuid(),
      portfolioId: ctx.params.id,
      symbol,
      quantity,
      contractSize: body.contractSize ?? 100,
      direction: body.direction ?? (assetType === "CFD" ? "LONG" : null),
      optionType: body.optionType ?? null,
      strikePrice: body.strikePrice ?? null,
      expirationDate: body.expirationDate ?? null,
      averageCostBasis: averageCostBasis ?? currentPrice,
      avgCostBasis: round2(costBasis / quantity),
      instrumentAvgCostBasis: averageCostBasis ?? currentPrice,
      totalCostBasis: costBasis,
      costBasis,
      walletId: body.walletId ?? null,
      fees: feeAmount,
      feesType: body.feesType ?? "fixed",
      isOpen: true,
      openedAt: body.executedAt ?? body.openedAt ?? nowIso(),
      currentPrice,
      marketValue: round2(quantity * currentPrice),
      unrealizedGainLoss: round2(quantity * (currentPrice - (averageCostBasis ?? currentPrice))),
      dayChange: 0,
      dayChangePercent: 0,
      displayCurrency: "USD",
    }
    const list = positionsFor(ctx.params.id)
    list.push(position)
    ctx.res.status(201).json(position)
  })

  app.patch("/api/portfolios/:id/positions/:positionId", (ctx) => {
    if (!requireAuth(ctx)) return
    const list = positionsFor(ctx.params.id)
    const idx = list.findIndex((p) => p.id === ctx.params.positionId)
    if (idx < 0) return ctx.res.status(404).json({ error: "NotFound", message: "Position not found" })
    list[idx] = { ...list[idx], ...(ctx.body || {}) }
    ctx.res.json(list[idx])
  })

  app.delete("/api/portfolios/:id/positions/:positionId", (ctx) => {
    if (!requireAuth(ctx)) return
    const list = positionsFor(ctx.params.id)
    const idx = list.findIndex((p) => p.id === ctx.params.positionId)
    if (idx < 0) return ctx.res.status(404).json({ error: "NotFound", message: "Position not found" })
    const [removed] = list.splice(idx, 1)
    ctx.res.json({ ...removed, isOpen: false, closedAt: nowIso() })
  })

  app.get("/api/portfolios/:id/transactions", (ctx) => {
    if (!requireAuth(ctx)) return
    let data = portfolioTransactions(ctx.params.id)
    data = { items: filterTransactionsByLabels(data.items, ctx.query.labels), total: 0 }
    data.total = data.items.length
    if (ctx.query.type) {
      const want = String(ctx.query.type).toUpperCase()
      const items = data.items.filter((t) => String(t.type ?? "").toUpperCase() === want)
      data = { items, total: items.length }
    }
    if (ctx.query.positionId) {
      data = { items: data.items.filter((t) => t.positionId === ctx.query.positionId), total: 0 }
      data.total = data.items.length
    }
    if (ctx.query.instrumentSymbol) {
      data = filterTransactions(data.items, ctx.query.instrumentSymbol)
    }
    data = { items: filterTransactionsBySearch(data.items, ctx.query.search), total: 0 }
    data.total = data.items.length
    ctx.res.json(transactionsPage(ctx, data))
  })

  app.get("/api/portfolios/:id/transactions/export", (ctx) => {
    if (!requireAuth(ctx)) return
    ctx.res.json(loadRaw("portfolio_transactions_export.json"))
  })

  app.post("/api/portfolios/:id/transactions", (ctx) => {
    if (!requireAuth(ctx)) return
    initTxs()
    const body = ctx.body || {}
    const research = loadResearch(body.symbol || "AAPL")
    const currency = body.currency || "USD"
    const quantity = body.quantity ?? 1
    const price = body.price ?? 100
    // Fee/FX resolution (fees-and-custom-fx D28/D32); manual rates validated.
    const fx = resolveFeeFx(body, currency, {
      notional: quantity * price,
      displayRate: undefined,
    })
    if (fx.error) {
      return ctx.res.status(422).json({ error: "ValidationError", message: fx.error })
    }
    const { rateSource, exchangeRate } = fx.fields
    const txType = String(body.type || "BUY").toUpperCase()
    const gross = round2(quantity * price)
    const taxes = body.taxes != null ? Number(body.taxes) : null
    if (txType === "DIVIDEND" && taxes != null && taxes > gross) {
      return ctx.res.status(422).json({ error: "ValidationError", message: "taxes cannot exceed gross amount" })
    }
    const net = txType === "DIVIDEND" ? round2(gross - (taxes ?? 0)) : gross
    const tx = {
      id: uuid(),
      portfolioId: ctx.params.id,
      portfolioName: "",
      walletId: body.walletId ?? null,
      positionId: body.positionId ?? null,
      type: txType,
      instrumentSymbol: (body.symbol || "AAPL").toUpperCase(),
      instrumentName: body.instrumentName ?? null,
      sector: body.sector ?? (research ? research.overview.sector : "Other"),
      country: body.country ?? (research ? research.overview.country : "Other"),
      quantity,
      price,
      fees: Number(body.fees) || 0,
      feesType: fx.fields.feesType,
      feeCurrency: fx.fields.feeCurrency,
      feesSettled: Math.round(fx.feesSettled * 1e8) / 1e8,
      taxes,
      notes: body.notes ?? null,
      totalAmount: net,
      currency,
      instrumentCurrency: body.instrumentCurrency || currency,
      assetType: body.assetType || "STOCK",
      exchangeRate,
      rateSource,
      isGift: false,
      synthesizedOpeningLot: false,
      executedAt: body.executedAt || nowIso(),
      createdAt: nowIso(),
      displayCurrency: "USD",
      convertedTotalAmount: round2(net * exchangeRate),
      convertedPrice: round2(price * exchangeRate),
      convertedFees:
        body.fees == null
          ? 0
          : round2(
              (fx.fields.feesType === "pct" ? (quantity * price * (Number(body.fees) || 0)) / 100 : Number(body.fees)) *
                (fx.fields.feeCurrency === currency ? 1 : fx.fields.feeExchangeRate ?? 1) *
                exchangeRate,
            ),
      convertedRealizedGainLoss: null,
    }
    allTxs.set(tx.id, tx)
    ensurePortfolio(tx.portfolioId)
    applyTradeCash(tx.portfolioId, currency, tradeSigned(tx.type, tx.totalAmount, tx.fees))
    ctx.res.status(201).json(tx)
  })

  /**
   * §74 — in-kind transfer of a holding to another portfolio.
   *
   * The mock has no per-lot FIFO queue, so it draws the quantity as a single lot
   * at the position's average cost. The response shape, the refusals and the
   * "no cash, no realised P/L" rule match the real backend — that is what the SPA
   * and the mock tests depend on.
   */
  app.post("/api/portfolios/:id/transfers", (ctx) => {
    if (!requireAuth(ctx)) return
    initTxs()
    const body = ctx.body || {}
    const source = findPortfolio(ctx.params.id)
    if (!source && !created.has(ctx.params.id)) {
      return ctx.res.status(404).json({ error: "NotFound", message: "Portfolio not found", statusCode: 404 })
    }
    if (source?.isVirtual) {
      return ctx.res.status(409).json({ error: "ReadOnlyPortfolio", message: "Virtual portfolios are read-only" })
    }

    const targetId = String(body.toPortfolioId || "")
    if (targetId === ctx.params.id) {
      return ctx.res.status(422).json({ error: "ValidationError", message: "A portfolio cannot transfer to itself" })
    }
    const target = findPortfolio(targetId)
    if (!target && !created.has(targetId)) {
      return ctx.res.status(404).json({ error: "NotFound", message: "Target portfolio not found", statusCode: 404 })
    }
    if (target?.isVirtual) {
      return ctx.res.status(409).json({ error: "ReadOnlyPortfolio", message: "The target portfolio is virtual and read-only" })
    }

    const symbol = String(body.symbol || "").toUpperCase()
    const quantity = Number(body.quantity)
    if (!symbol || !Number.isFinite(quantity) || quantity <= 0) {
      return ctx.res.status(422).json({ error: "ValidationError", message: "symbol and a positive quantity are required" })
    }

    const sourcePositions = positionsFor(ctx.params.id)
    const position = sourcePositions.find((p) => p.symbol === symbol && p.isOpen)
    if (!position || Number(position.quantity) < quantity) {
      const open = position ? Number(position.quantity) : 0
      return ctx.res.status(422).json({
        error: "ValidationError",
        code: "transfer_exceeds_open_lots",
        message: `TRANSFER_OUT of ${quantity} exceeds ${open} open in ${symbol}`,
      })
    }

    const price = position.averageCostBasis ?? position.avgCostBasis ?? 0
    const currency = position.purchaseCurrency || "USD"
    const executedAt = body.executedAt || nowIso()
    const total = round2(quantity * price)
    const transferGroupId = uuid()

    const out = {
      id: uuid(),
      portfolioId: ctx.params.id,
      portfolioName: source.name,
      positionId: position.id,
      type: "TRANSFER_OUT",
      instrumentSymbol: symbol,
      instrumentName: position.companyName ?? symbol,
      quantity,
      price,
      fees: 0,
      taxes: null,
      notes: body.notes ?? null,
      totalAmount: total,
      currency,
      instrumentCurrency: position.instrumentCurrency || currency,
      assetType: position.assetType || "STOCK",
      realizedGainLoss: null,
      exchangeRate: 1,
      convertedTotalAmount: total,
      convertedPrice: price,
      convertedFees: 0,
      transferGroupId,
      sourceTransactionId: null,
      executedAt,
      createdAt: nowIso(),
      displayCurrency: source.baseCurrency || "USD",
    }
    const inRow = {
      ...out,
      id: uuid(),
      portfolioId: targetId,
      portfolioName: target?.name ?? "",
      type: "TRANSFER_IN",
      positionId: null,
      linkedTransferId: out.id,
    }
    out.linkedTransferId = inRow.id
    allTxs.set(out.id, out)
    allTxs.set(inRow.id, inRow)

    // The holdings move with the legs: the sender keeps the remainder at the same
    // cost, the receiver's position is re-weighted by what arrived.
    position.quantity = round2(Number(position.quantity) - quantity)
    if (position.quantity <= 0) {
      position.isOpen = false
      position.closedAt = executedAt
    }
    const targetPositions = positionsFor(targetId)
    const arriving = targetPositions.find((p) => p.symbol === symbol && p.isOpen)
    if (arriving) {
      const oldQty = Number(arriving.quantity)
      arriving.quantity = round2(oldQty + quantity)
      arriving.averageCostBasis = round2((oldQty * Number(arriving.averageCostBasis ?? price) + quantity * price) / arriving.quantity)
    } else {
      targetPositions.push({
        ...position,
        id: uuid(),
        portfolioId: targetId,
        quantity,
        averageCostBasis: price,
        avgCostBasis: price,
        isOpen: true,
        openedAt: executedAt,
        closedAt: null,
      })
    }

    ctx.res.status(201).json({
      transferGroupId,
      quantity,
      legs: [out, inRow],
      sourcePositionId: position.id,
      targetPositionId: arriving?.id ?? targetPositions[targetPositions.length - 1].id,
    })
  })

  app.patch("/api/portfolios/:id/transactions/:txId", (ctx) => {
    if (!requireAuth(ctx)) return
    initTxs()
    const existing = allTxs.get(ctx.params.txId)
    if (!existing || existing.portfolioId !== ctx.params.id) {
      return ctx.res.status(404).json({ error: "NotFound", message: "Transaction not found" })
    }
    const body = ctx.body || {}
    const mergedBody = { ...existing, ...body }
    const quantity = body.quantity ?? existing.quantity ?? 1
    const price = body.price ?? existing.price ?? 0
    const fees = body.fees ?? existing.fees ?? 0
    const currency = existing.currency || "USD"
    const fx = resolveFeeFx(mergedBody, currency, { notional: quantity * price })
    if (fx.error) {
      return ctx.res.status(422).json({ error: "ValidationError", message: fx.error })
    }
    const txType = String(mergedBody.type || "BUY").toUpperCase()
    const gross = round2(quantity * price)
    const taxes = body.taxes != null ? Number(body.taxes) : null
    if (txType === "DIVIDEND" && taxes != null && taxes > gross) {
      return ctx.res.status(422).json({ error: "ValidationError", message: "taxes cannot exceed gross amount" })
    }
    const net = txType === "DIVIDEND" ? round2(gross - (taxes ?? 0)) : gross
    const updated = {
      ...existing,
      ...body,
      id: existing.id,
      portfolioId: existing.portfolioId,
      quantity,
      price,
      fees,
      taxes,
      notes: body.notes != null ? body.notes : existing.notes ?? null,
      feeCurrency: fx.fields.feeCurrency,
      feesSettled: Math.round(fx.feesSettled * 1e8) / 1e8,
      rateSource: fx.fields.rateSource,
      exchangeRate: fx.fields.exchangeRate,
      feeRateSource: fx.fields.feeRateSource,
      feeExchangeRate: fx.fields.feeExchangeRate,
      totalAmount: net,
      convertedTotalAmount: round2(net * fx.fields.exchangeRate),
      convertedPrice: round2(price * fx.fields.exchangeRate),
      convertedFees: round2((Number(fees) || 0) * fx.fields.exchangeRate),
      updatedAt: nowIso(),
    }
    allTxs.set(ctx.params.txId, updated)
    applyTradeCash(existing.portfolioId, currency, tradeSigned(txType, net, fees) - tradeSigned(existing.type, existing.totalAmount, existing.fees))
    ctx.res.json(updated)
  })

  app.delete("/api/portfolios/:id/transactions/:txId", (ctx) => {
    if (!requireAuth(ctx)) return
    initTxs()
    const existing = allTxs.get(ctx.params.txId)
    if (!existing || existing.portfolioId !== ctx.params.id) {
      return ctx.res.status(404).json({ error: "NotFound", message: "Transaction not found" })
    }
    applyTradeCash(existing.portfolioId, existing.currency, -tradeSigned(existing.type, existing.totalAmount, existing.fees))
    allTxs.delete(ctx.params.txId)
    ctx.res.status(204).end()
  })

  app.get("/api/portfolios/:id/snapshot", (ctx) => {
    if (!requireAuth(ctx)) return
    ctx.res.json(withDataFile(ctx.params.id, "portfolio_snapshot.json", "empty_portfolio_snapshot.json"))
  })

  app.get("/api/portfolios/:id/risk-metrics", (ctx) => {
    if (!requireAuth(ctx)) return
    ctx.res.json(withDataFile(ctx.params.id, "portfolio_risk_metrics.json", "empty_portfolio_risk_metrics.json"))
  })

  app.get("/api/portfolios/:id/allocation", (ctx) => {
    if (!requireAuth(ctx)) return
    const positions = heldPositions(ctx.params.id)
    ctx.res.json({
      totalValue: round2(positions.reduce((s, p) => s + (p.marketValue || 0), 0)),
      bySector: sumBy(positions, "sector"),
      byAssetType: sumBy(positions, "assetType"),
      byCurrency: sumBy(positions, "instrumentCurrency"),
    })
  })

  app.get("/api/portfolios/:id/dividends", (ctx) => {
    if (!requireAuth(ctx)) return
    // §49.7 — aggregate the portfolio's REAL DIVIDEND transactions (gross =
    // quantity × price, amount = net = gross − taxes), newest first, mirroring
    // the wallets module (plan §49.3).
    const rows = portfolioTransactions(ctx.params.id).items
      .filter((t) => String(t.type ?? "").toUpperCase() === "DIVIDEND")
      .sort((a, b) => (a.executedAt < b.executedAt ? 1 : -1))
    const items = rows.map((t) => {
      const gross = round2((t.quantity ?? 1) * (t.price ?? 0))
      const taxes = t.taxes != null ? Number(t.taxes) : null
      const amount = Math.round((gross - (taxes ?? 0)) * 1e8) / 1e8
      const exchangeRate = t.exchangeRate != null ? Number(t.exchangeRate) : null
      return {
        symbol: t.instrumentSymbol,
        instrumentName: t.instrumentName,
        // §61.6 — the instrument identity for the shared TickerBadge; tx rows
        // already carry both (enrichTx), and neither is ever guessed.
        assetType: t.assetType ?? null,
        country: t.country ?? null,
        date: t.executedAt,
        quantity: t.quantity,
        gross,
        taxes,
        amount,
        currency: t.currency,
        exchangeRate,
        convertedAmount: exchangeRate != null ? round2(amount * exchangeRate) : null,
        notes: t.notes ?? null,
      }
    })
    const count = items.length
    const totalDividends = round2(items.reduce((s, it) => s + (it.convertedAmount ?? it.amount), 0))
    ctx.res.json({ totalDividends, count, items })
  })

  app.get("/api/portfolios/:id/calendar", (ctx) => {
    if (!requireAuth(ctx)) return
    const positions = heldPositions(ctx.params.id)
    const events = []
    for (const p of positions) {
      const calendar = loadResearch(p.symbol)?.calendar
      if (!calendar) continue
      for (const kind of ["earnings", "exDividend", "dividend"]) {
        for (const e of calendar[kind] || []) {
          events.push({
            symbol: p.symbol,
            companyName: p.companyName,
            type: kind,
            date: String(e.date),
            title: e.title || `${kind} ${e.date}`,
            amount: e.amount ?? null,
            quarter: e.quarter ?? null,
          })
        }
      }
    }
    events.sort((a, b) => (a.date < b.date ? -1 : 1))
    const today = new Date().toISOString().slice(0, 10)
    ctx.res.json({
      upcoming: events.filter((e) => e.date >= today),
      past: events.filter((e) => e.date < today).slice(0, 50),
      total: events.length,
    })
  })

  app.get("/api/portfolios/:id/news", (ctx) => {
    if (!requireAuth(ctx)) return
    const positions = heldPositions(ctx.params.id)
    const symbols = new Set(positions.map((p) => normalize(p.symbol)))
    const all = loadRaw("news_articles_all.json")
    const items = (all?.data ?? []).filter((a) => symbols.has(normalize(a.ticker)))
    ctx.res.json({
      data: items,
      pagination: { count: items.length, total_count: items.length, has_next_page: false, has_previous_page: false },
    })
  })

  app.get("/api/portfolios/:id/compare", (ctx) => {
    if (!requireAuth(ctx)) return
    const positions = heldPositions(ctx.params.id)
    const total = positions.reduce((s, p) => s + (p.marketValue || 0), 0)
    const rows = positions.map((p) => {
      const research = loadResearch(p.symbol)
      const compare = research?.compare ?? {}
      return {
        symbol: p.symbol,
        name: p.companyName,
        quantity: p.quantity,
        marketValue: round2(p.marketValue || 0),
        weight: total ? round2(((p.marketValue || 0) / total) * 100) : 0,
        ...compare,
      }
    })
    ctx.res.json({ totalValue: round2(total), items: rows })
  })
}

function round2(x) {
  return Math.round(x * 100) / 100
}
