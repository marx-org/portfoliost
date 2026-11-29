/**
 * §294 — mock-only valuation oracle.
 *
 * An INDEPENDENT, input-dependent calculation for the five workbench models, so
 * the mock returns a different number for different parameters (never a
 * constant). It is confined to the mock service: the SPA and backend never
 * import it. No real Stoxly values are used.
 */

const SCENARIO_FACTOR = { optimistic: 1.1, base: 1, pessimistic: 0.9 }

function round(n, d = 4) {
  const f = 10 ** d
  return Math.round(n * f) / f
}

export function validateScenario(req) {
  const errors = []
  if (!Number.isFinite(req.perShareBaseline) || req.perShareBaseline <= 0) errors.push("baseline")
  if (!Number.isInteger(req.horizon) || req.horizon < 1 || req.horizon > 30) errors.push("horizon")
  if (!Number.isFinite(req.discountRate)) errors.push("discountRate")
  if (req.terminalMode === "growth") {
    if (req.discountRate <= req.terminalGrowth) errors.push("rLeqG")
  } else if (!(req.terminalMultiple > 0)) {
    errors.push("terminalMultiple")
  }
  for (const p of req.presets ?? []) {
    if (p.min != null && p.max != null && p.min > p.max) errors.push("minMax")
  }
  return errors
}

/** Present value of an annuity of `amount` growing at `g`, discounted at `r`. */
function pvGrowingAnnuity(amount, g, r, n) {
  if (r === g) return (amount * n) / (1 + r)
  return amount * (1 - ((1 + g) / (1 + r)) ** n) / (r - g)
}

/**
 * Compute a scenario result. Returns { result } or { errors }.
 * `fixture` supplies the current price and share count for return metrics.
 */
export function computeValuation(req, fixture = {}) {
  const errors = validateScenario(req)
  if (errors.length) return { errors }

  const factor = SCENARIO_FACTOR[req.scenario] ?? 1
  const g = (req.stageGrowth / 100) * factor
  const r = req.discountRate / 100
  const n = req.horizon
  const base = req.perShareBaseline * factor
  const price = Number.isFinite(fixture.price) ? fixture.price : null

  let perShare = 0
  let presentValue = 0
  let terminalValue = 0

  const terminalAt = (finalFlow) =>
    req.terminalMode === "growth"
      ? (finalFlow * (1 + req.terminalGrowth / 100)) / (r - req.terminalGrowth / 100)
      : finalFlow * req.terminalMultiple

  if (req.model === "dcf" || req.model === "ddm") {
    // Project the per-share flow, discount each year, add a terminal value.
    let flow = base
    for (let y = 1; y <= n; y++) {
      flow = flow * (1 + g)
      presentValue += flow / (1 + r) ** y
    }
    terminalValue = terminalAt(flow) / (1 + r) ** n
    perShare = presentValue + terminalValue
  } else if (req.model === "earnings") {
    // Discounted earnings proxy: EPS grown and discounted, terminal at a P/E.
    let eps = base
    for (let y = 1; y <= n; y++) {
      eps = eps * (1 + g)
      presentValue += eps / (1 + r) ** y
    }
    terminalValue = (eps * req.terminalMultiple) / (1 + r) ** n
    perShare = presentValue + terminalValue
  } else if (req.model === "pe") {
    // Exit-price P/E: future EPS × exit multiple, discounted back.
    const futureEps = base * (1 + g) ** n
    terminalValue = futureEps * req.terminalMultiple
    perShare = terminalValue / (1 + r) ** n
    presentValue = 0
  } else {
    // Exit-price P/S: future sales per share × exit multiple, discounted back.
    const futureSales = base * (1 + g) ** n
    terminalValue = futureSales * req.terminalMultiple
    perShare = terminalValue / (1 + r) ** n
    presentValue = 0
  }

  const cagr = price && perShare > 0 ? ((perShare / price) ** (1 / n) - 1) * 100 : null
  const upside = price ? ((perShare - price) / price) * 100 : null
  const marginOfSafety = perShare ? ((perShare - price) / perShare) * 100 : null
  const shareCount = Number.isFinite(fixture.shareCount) ? fixture.shareCount : null

  return {
    result: {
      model: req.model,
      scenario: req.scenario,
      price: price == null ? null : round(price, 2),
      cagr: cagr == null ? null : round(cagr, 2),
      upside: upside == null ? null : round(upside, 2),
      marginOfSafety: marginOfSafety == null ? null : round(marginOfSafety, 2),
      presentValue: round(presentValue, 2),
      terminalValue: round(terminalValue, 2),
      perShare: round(perShare, 2),
      shareCount,
      components: [
        { label: "PV", value: round(presentValue, 2) },
        { label: "Terminal value", value: round(terminalValue, 2) },
        { label: "Per share", value: round(perShare, 2) },
      ],
      errors: [],
      provenance: { sourceLabel: "Mock oracle", methodologyVersion: "mock-v1", asOf: fixture.asOf ?? null },
    },
  }
}