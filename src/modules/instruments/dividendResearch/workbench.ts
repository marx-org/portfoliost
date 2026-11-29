/**
 * §294 — presentation-only state and helpers for the full Valuation workbench.
 *
 * Three scenarios, five method controls (cash-flow DCF, DDM, discounted
 * earnings proxy, P/E and P/S exit-price models), a five-year fiscal forecast
 * grid, growth/multiple assumptions and a selected-scenario breakdown. There is
 * NO local finance engine: price/CAGR outputs arrive via test-only result props
 * and the compute action is unavailable until the backend phase.
 */

export type ModelMethod = "dcf" | "ddm" | "earnings" | "pe" | "ps"
export type ScenarioKey = "optimistic" | "base" | "pessimistic"
export type YearSource = "analyst" | "user" | "model"
export type Basis = "TTM" | "forward"

export interface ForecastYear {
  year: number
  revenue: number
  netIncome: number
  eps: number
  margin: number
  source: YearSource
}

export interface ScenarioState {
  key: ScenarioKey
  basis: Basis
  years: ForecastYear[]
  growth: number
  exitMultiple: number
  discountRate: number
  /** Test-only outputs; null until a backend result is supplied. */
  price: number | null
  cagr: number | null
}

export interface WorkbenchState {
  method: ModelMethod
  basis: Basis
  scenarios: Record<ScenarioKey, ScenarioState>
}

export const SCENARIO_KEYS: ScenarioKey[] = ["optimistic", "base", "pessimistic"]
export const FORECAST_HORIZON = 5

export const MODEL_METHODS: { value: ModelMethod; label: string }[] = [
  { value: "dcf", label: "research.divWbDcf" },
  { value: "ddm", label: "research.divWbDdm" },
  { value: "earnings", label: "research.divWbEarnings" },
  { value: "pe", label: "research.divWbPe" },
  { value: "ps", label: "research.divWbPs" },
]

function emptyYears(startYear: number): ForecastYear[] {
  return Array.from({ length: FORECAST_HORIZON }, (_, i) => ({
    year: startYear + i,
    revenue: 0,
    netIncome: 0,
    eps: 0,
    margin: 0,
    source: "model" as YearSource,
  }))
}

function emptyScenario(key: ScenarioKey, startYear: number): ScenarioState {
  return {
    key,
    basis: "TTM",
    years: emptyYears(startYear),
    growth: 0,
    exitMultiple: 0,
    discountRate: 0,
    price: null,
    cagr: null,
  }
}

export function defaultWorkbench(startYear = new Date().getFullYear() + 1): WorkbenchState {
  return {
    method: "dcf",
    basis: "TTM",
    scenarios: {
      optimistic: emptyScenario("optimistic", startYear),
      base: emptyScenario("base", startYear),
      pessimistic: emptyScenario("pessimistic", startYear),
    },
  }
}

export function selectScenario(state: WorkbenchState, key: ScenarioKey): ScenarioState {
  return state.scenarios[key]
}

export function resetWorkbench(state: WorkbenchState, startYear = new Date().getFullYear() + 1): void {
  Object.assign(state, defaultWorkbench(startYear))
}

/** Parse a user-typed number, accepting a comma decimal (pl-PL) or a dot. */
export function parseLocaleNumber(input: string): number {
  const normalized = input.trim().replace(/\s/g, "").replace(",", ".")
  if (normalized === "") return Number.NaN
  return Number(normalized)
}

/** A year is analyst-sourced, user-overridden, or model-extrapolated. */
export function yearBadge(source: YearSource): string {
  return `research.divWbSource_${source}`
}

/** P/E needs positive EPS; P/S needs positive sales — the other stays valid. */
export function peApplicable(eps: number): boolean {
  return Number.isFinite(eps) && eps > 0
}
export function psApplicable(revenue: number): boolean {
  return Number.isFinite(revenue) && revenue > 0
}

/** A min/max multiple range is valid only when min <= max. */
export function minMaxValid(min: number, max: number): boolean {
  return Number.isFinite(min) && Number.isFinite(max) && min <= max
}

function csvCell(value: string | number): string {
  if (typeof value === "number") return String(value)
  // Neutralise spreadsheet formula injection (OWASP CSV injection) for text.
  return /^[=+\-@]/.test(value) ? `'${value}` : value
}

/** Local, safe CSV of the selected scenario's forecast grid (no persistence). */
export function exportScenarioCsv(state: WorkbenchState, key: ScenarioKey): string {
  const s = selectScenario(state, key)
  const header = ["Year", "Source", "Revenue", "Net Income", "EPS", "Margin", "Growth", "Exit Multiple", "Discount Rate"]
  const rows = s.years.map((y) => [
    y.year,
    y.source,
    y.revenue,
    y.netIncome,
    y.eps,
    y.margin,
    s.growth,
    s.exitMultiple,
    s.discountRate,
  ])
  return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\n")
}