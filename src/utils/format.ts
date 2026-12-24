import { getActivePinia } from "pinia"
import { useAnonymizeStore } from "@/stores/anonymize"
import { i18n, type Locale } from "@/i18n"

/** The Intl BCP-47 tag for the active UI locale. Polish uses `pl-PL` (comma
 * decimals, `d.m.yyyy`, `zł`); English uses `en-US`. A single source so every
 * formatter below localizes consistently and a new locale is one map entry. */
const INTL_LOCALE: Record<Locale, string> = {
  en: "en-US",
  pl: "pl-PL",
}

function intlLocale(): string {
  const active = i18n.global.locale.value as Locale
  return INTL_LOCALE[active] ?? INTL_LOCALE.en
}

/**
 * #272 — the render-layer money mask. When the anonymize toggle is on AND the
 * current route is in scope (route meta `maskMoney` — portfolios + charting),
 * every currency amount renders as this fixed mask: no magnitude, no decimals,
 * no currency symbol leaks. Quantities, percentages and dates are never
 * masked. Display-only (D6/D7): API payloads and exports keep the raw values,
 * and this is screen-share privacy, not a security boundary.
 *
 * The `getActivePinia` guard keeps plain formatter calls — unit tests that do
 * not install pinia, anything running before `app.use(pinia)` — on the
 * unmasked path instead of throwing.
 */
const MONEY_MASK = "****"

function moneyMasked(): boolean {
  if (!getActivePinia()) return false
  return useAnonymizeStore().masked
}

// Exported for the charting axis/label helpers (chartFormat.ts), which render
// currency amounts outside this module: #272's mask must cover every money
// surface, and the gate stays single-sourced here (D1).
export { MONEY_MASK, moneyMasked }

/** §66.2 — a currency is NEVER guessed (plan §66).
 *
 * `currency` is a required parameter on purpose: making it required is what
 * makes `vue-tsc` fail every call site that does not actually know the currency,
 * so the gap surfaces at build time instead of as a wrong symbol on screen.
 *
 * The previous version had BOTH a `currency = "USD"` default and an internal
 * re-guess (`: "USD"`), so even an explicitly passed `""`, `null`, `"PL"` or
 * `"zł"` was relabelled USD. The internal re-guess was the worse half — it
 * defeated the caller's own care. An unknown currency now renders a bare
 * number: visibly incomplete rather than confidently wrong. */
export function formatCurrency(value: number | null | undefined, currency: string | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  if (moneyMasked()) return MONEY_MASK
  return formatPrice(value, currency)
}

/** #272 (owner, 2026-12-14) — a per-unit PRICE: market data, never masked.
 *
 * Same §66.2 rules as `formatCurrency` (required currency, never guessed, bare
 * number when unknown), minus the mask: the position list and the transactions
 * table render real prices while the anonymize mask is on, because a price is
 * public market information, not a portfolio figure. The mask hides what YOU
 * hold, what it cost you and what it is worth — not what the market charges. */
export function formatPrice(value: number | null | undefined, currency: string | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  const ccy = normalizeCurrency(currency)
  if (!ccy) return new Intl.NumberFormat(intlLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
  return new Intl.NumberFormat(intlLocale(), { style: "currency", currency: ccy, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
}

/** An ISO-4217 alphabetic code, upper-cased, or null when it is not one. This is
 * the single place that decides "is this actually a currency" (plan §66.2).
 *
 * #263 — exported so the transaction dialogs can gate a submit on the same test
 * the formatter uses. Before this, `""` reached the API as a currency and the
 * server's zod schema answered with its own error string. */
export function normalizeCurrency(currency: string | null | undefined): string | null {
  if (typeof currency !== "string") return null
  const trimmed = currency.trim()
  return /^[A-Za-z]{3}$/.test(trimmed) ? trimmed.toUpperCase() : null
}

/** §47.5 — amount without a guessed currency: plain number when the currency
 * is null/unknown (never a silent "USD" label). Now a delegation, so the rule
 * lives in exactly one place (plan §66.2). */
export function formatAmount(value: number | null | undefined, currency: string | null | undefined): string {
  return formatCurrency(value, currency)
}

/** §48.6e B2 — signed variant of formatAmount (same no-silent-USD rule). */
export function formatSignedAmount(value: number | null | undefined, currency: string | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  if (moneyMasked()) return MONEY_MASK // before the sign: "+" would leak the direction
  const sign = value > 0 ? "+" : ""
  return `${sign}${formatAmount(value, currency)}`
}

export function formatNumber(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  return new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: digits }).format(value)
}

/** A share/contract quantity. The DB stores `numeric(20, 8)`, so up to 8
 * fraction digits are meaningful; `maximumFractionDigits` (no minimum) trims
 * trailing zeros, so a whole holding renders `10` and a fractional one — IBKR
 * fractional shares such as CSU, MELI or META — keeps only its significant
 * digits (`1.5`, `0.33333333`) instead of being rounded to a whole unit or
 * padded with zeros. */
export function formatQuantity(value: number | null | undefined): string {
  return formatNumber(value, 8)
}

/** Signed share/contract quantity (#310): explicit `+` for a positive change,
 * the locale minus for a negative one, same fraction-digit trimming as
 * `formatQuantity`. Quantities are never money-masked (#272). */
export function formatSignedQuantity(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  const sign = value > 0 ? "+" : ""
  return `${sign}${formatQuantity(value)}`
}

export function formatPercent(value: number | null | undefined, digits = 2, withSign = false): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  const sign = withSign && value > 0 ? "+" : ""
  return `${sign}${new Intl.NumberFormat(intlLocale(), { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)}%`
}

export function formatSignedCurrency(value: number | null | undefined, currency: string | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  if (moneyMasked()) return MONEY_MASK // before the sign: "+" would leak the direction
  const sign = value > 0 ? "+" : ""
  return `${sign}${formatCurrency(value, currency)}`
}

export function formatCompact(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  return new Intl.NumberFormat(intlLocale(), { notation: "compact", maximumFractionDigits: 2 }).format(value)
}

export function formatCompactCurrency(value: number | null | undefined, currency: string | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  if (moneyMasked()) return MONEY_MASK
  const ccy = normalizeCurrency(currency)
  if (!ccy) return new Intl.NumberFormat(intlLocale(), { notation: "compact", maximumFractionDigits: 1 }).format(value)
  return new Intl.NumberFormat(intlLocale(), { style: "currency", currency: ccy, notation: "compact", maximumFractionDigits: 1 }).format(value)
}

export function formatDate(value: string | number | Date | null | undefined): string {
  if (!value) return "—"
  const d = typeof value === "number" ? new Date(value) : new Date(value)
  return new Intl.DateTimeFormat(intlLocale(), { year: "numeric", month: "short", day: "numeric" }).format(d)
}

export function formatDateTime(value: string | number | Date | null | undefined): string {
  if (!value) return "—"
  const d = typeof value === "number" ? new Date(value) : new Date(value)
  return new Intl.DateTimeFormat(intlLocale(), { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(d)
}

/** Locale-aware clock (HH:MM:SS), used by the topology footer. */
export function formatTime(value: string | number | Date | null | undefined): string {
  if (!value) return "—"
  const d = typeof value === "number" ? new Date(value) : new Date(value)
  return new Intl.DateTimeFormat(intlLocale(), { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(d)
}