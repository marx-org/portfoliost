/**
 * §294 — presentation-only helpers for the Valuation tab and the DCF/DDM
 * scenario form. No finance engine lives here: the form validates and emits a
 * scenario request, and the actual calculation is unavailable until the backend
 * phase. Evidence tiles and score breakdowns are shaped from already-supported
 * values, with explicit unavailable states.
 */

export interface ValuationEvidence {
  analystFairValue: number | null
  price: number | null
  currency: string | null
  pe: number | null
  forwardPe: number | null
  priceFcf: number | null
  chowder: number | null
}

export interface EvidenceTile {
  key: string
  label: string
  value: string
  unavailable: boolean
}

export interface ValuationTileOptions {
  t: (key: string, params?: Record<string, unknown>) => string
  money: (value: number | null | undefined, currency: string | null | undefined) => string
  number: (value: number | null | undefined) => string
}

/** Analyst fair value vs price and the valuation multiples, each explicit. */
export function renderValuationEvidence(
  model: ValuationEvidence,
  opts: ValuationTileOptions,
): EvidenceTile[] {
  const { t, money, number } = opts
  const tiles: EvidenceTile[] = []

  tiles.push({
    key: "fairValue",
    label: t("research.divValFairValue"),
    value: model.analystFairValue == null ? t("research.notAvailable") : money(model.analystFairValue, model.currency),
    unavailable: model.analystFairValue == null,
  })
  tiles.push({
    key: "price",
    label: t("research.divValPrice"),
    value: model.price == null ? t("research.notAvailable") : money(model.price, model.currency),
    unavailable: model.price == null,
  })

  const diff =
    model.analystFairValue != null && model.price != null ? model.analystFairValue - model.price : null
  tiles.push({
    key: "difference",
    label: t("research.divValDifference"),
    value: diff == null ? t("research.notAvailable") : money(diff, model.currency),
    unavailable: diff == null,
  })

  const ratio = (v: number | null) => (v == null ? t("research.notAvailable") : number(v))
  tiles.push({ key: "pe", label: t("research.divValPe"), value: ratio(model.pe), unavailable: model.pe == null })
  tiles.push({ key: "forwardPe", label: t("research.divValForwardPe"), value: ratio(model.forwardPe), unavailable: model.forwardPe == null })
  tiles.push({ key: "priceFcf", label: t("research.divValPriceFcf"), value: ratio(model.priceFcf), unavailable: model.priceFcf == null })
  tiles.push({ key: "chowder", label: t("research.divValChowder"), value: ratio(model.chowder), unavailable: model.chowder == null })

  return tiles
}

export interface YieldBand {
  year: number
  low: number
  mid: number
  high: number
}

export interface YieldBandsChart {
  categories: string[]
  low: (number | null)[]
  mid: (number | null)[]
  high: (number | null)[]
}

/** Historical yield bands; an empty input yields an empty (unavailable) chart. */
export function renderYieldBands(bands: YieldBand[]): YieldBandsChart {
  const sorted = [...bands].sort((a, b) => a.year - b.year)
  return {
    categories: sorted.map((b) => String(b.year)),
    low: sorted.map((b) => b.low),
    mid: sorted.map((b) => b.mid),
    high: sorted.map((b) => b.high),
  }
}

export interface ScoreComponent {
  label: string
  value: number
}

export interface QualityScore {
  overall: number
  components: ScoreComponent[]
}

/** Weiss-style quality breakdown; null score is unavailable, never zero. */
export function renderScoreBreakdown(score: QualityScore | null): ScoreComponent[] {
  return score?.components ?? []
}

// ── DCF/DDM scenario form ───────────────────────────────────────────────────

export type ScenarioModel = "dcf" | "ddm"
export type TerminalMode = "multiple" | "growth"
export type ScenarioBasis = "TTM" | "forward"

export interface ScenarioInputs {
  model: ScenarioModel
  basis: ScenarioBasis
  perShareBaseline: number
  horizon: number
  stageGrowth: number
  discountRate: number
  terminalMode: TerminalMode
  terminalMultiple: number
  terminalGrowth: number
}

export interface ScenarioValidation {
  valid: boolean
  errors: string[]
  normalized: ScenarioInputs
}

export const HORIZON_MIN = 1
export const HORIZON_MAX = 30

export function defaultScenario(): ScenarioInputs {
  return {
    model: "dcf",
    basis: "TTM",
    perShareBaseline: Number.NaN,
    horizon: 10,
    stageGrowth: 0,
    discountRate: Number.NaN,
    terminalMode: "growth",
    terminalMultiple: Number.NaN,
    terminalGrowth: 0,
  }
}

/**
 * Validate the explicit model/basis and assumptions. Rejects a non-finite or
 * negative per-share baseline, a non-integer or out-of-range horizon, and — in
 * perpetual-growth mode — a discount rate that does not exceed the terminal
 * growth (r > g). Returns a normalized copy for the request.
 */
export function validateScenarioInputs(input: ScenarioInputs): ScenarioValidation {
  const errors: string[] = []
  const normalized: ScenarioInputs = { ...input }

  if (!Number.isFinite(input.perShareBaseline) || input.perShareBaseline <= 0) {
    errors.push("baseline")
  }
  if (
    !Number.isInteger(input.horizon) ||
    input.horizon < HORIZON_MIN ||
    input.horizon > HORIZON_MAX
  ) {
    errors.push("horizon")
  }
  if (!Number.isFinite(input.discountRate)) {
    errors.push("discountRate")
  }
  if (input.terminalMode === "growth") {
    if (!Number.isFinite(input.terminalGrowth)) errors.push("terminalGrowth")
    else if (input.discountRate <= input.terminalGrowth) errors.push("rLeqG")
  } else if (!Number.isFinite(input.terminalMultiple) || input.terminalMultiple <= 0) {
    errors.push("terminalMultiple")
  }

  normalized.perShareBaseline = input.perShareBaseline
  normalized.horizon = Math.trunc(input.horizon)
  return { valid: errors.length === 0, errors, normalized }
}