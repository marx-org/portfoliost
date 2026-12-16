<script lang="ts">
/**
 * §84 — the `Konto` block of the source spreadsheet, as one table.
 *
 * The row unit is a portfolio, not a wallet, and every column is already on
 * `PortfolioTotalMetrics.portfolioBreakdown`, so this adds no contract field and
 * no second copy of the arithmetic: `gainLoss` is the derivation the store
 * already performs at `stores/portfolios.ts:219`, and `returnPercentage` carries
 * the same optional-field fallback that store applies.
 *
 * Shared math (docs/COMPONENTS.md) — the derivation and the comparator live here
 * rather than in the template so a unit test can exercise the arithmetic without
 * mounting a component.
 */
export interface AccountsBalanceRow {
  id: string
  name: string
  instrumentsValue: number
  cashValue: number
  totalValue: number
  /** `capitalBasis` — capital at risk: external contributions PLUS the cost of anything
   * transferred in or out (§41/S3). NOT the `externalCashInvested` figure, which is
   * reported separately as `externalContributions` and excludes in-kind transfers. */
  capitalBasis: number
  /** `totalValue − capitalBasis`. */
  gainLoss: number
  /** `null` when nothing was put in — 0/0 is not a number, and the route answers `0`. */
  returnPercentage: number | null
}

/** The subset of the contract's breakdown row this table reads. */
type BreakdownRow = {
  id: string
  name: string
  instrumentsValue: number
  cashValue: number
  totalValue: number
  capitalBasis: number
  returnPercentage?: number
}

/**
 * One row per portfolio. `returnPercentage` is read off the payload and only
 * derived when absent — it is optional in the contract, and a response that omits
 * it must not render a blank cell. A non-positive `capitalBasis` yields `null`
 * (rendered as an em dash) rather than a division by zero.
 */
export function accountsBalanceRows(rows: BreakdownRow[]): AccountsBalanceRow[] {
  return rows.map((r) => {
    const gainLoss = r.totalValue - r.capitalBasis
    return {
      id: r.id,
      name: r.name,
      instrumentsValue: r.instrumentsValue,
      cashValue: r.cashValue,
      totalValue: r.totalValue,
      capitalBasis: r.capitalBasis,
      gainLoss,
      returnPercentage:
        r.capitalBasis > 0 ? (r.returnPercentage ?? (gainLoss / r.capitalBasis) * 100) : null,
    }
  })
}

/**
 * #277 — the freshness slice of one breakdown row, in the shape
 * `usePortfolioFreshness()` (stores/portfolios.ts §70.2) joins from the same
 * `/total-metrics` response the table renders. The table consumes that map
 * rather than re-reading the raw fields, so there is one derivation of
 * "what is this row's price state" per page and no second fetch.
 */
export interface PriceFreshness {
  unpriced: number
  priceAsOf: string | null
  fallback: boolean
}

export interface PriceState {
  stale: boolean
  unpriced: number
  /** Parsed `priceAsOf`, or `null` when absent/unparseable. */
  priceAsOf: Date | null
  fallback: boolean
}

/** A price is stale when the portfolio has not been re-priced within a day. */
const STALE_AFTER_MS = 24 * 60 * 60 * 1000

/**
 * #277/#281 — the ONE staleness rule for the Accounts balance table: a row is
 * stale when it has unpriced positions, or its oldest contributing price is
 * older than 24h (or present but unparseable). `priceSource === "fallback"`
 * alone does NOT make a row stale — a remembered price with a timestamp inside
 * the window is still within the window; the flag is carried through so the
 * tooltip can say more, not to flip the state.
 *
 * A NULL `priceAsOf` with no unpriced positions is NOT stale (#281): that
 * combination means the portfolio holds no open positions at all — nothing was
 * ever priced because there is nothing to price, and no drain can ever make it
 * "fresh". PROD proved the old rule stuck the banner on two empty accounts
 * (XTB, Crypto) permanently. Positions that exist but cannot be priced arrive
 * as `unpricedPositions > 0`, which stays stale through the count.
 *
 * `undefined` freshness (no map entry for the row — the aggregate and the table
 * read the same breakdown, so this should not happen) counts as stale: an
 * unverifiable price is shown as unverified rather than trusted.
 *
 * `now` is injectable so the 24h boundary is testable without fake timers.
 */
export function stalePriceState(freshness: PriceFreshness | undefined, now: number = Date.now()): PriceState {
  if (freshness === undefined) {
    return { stale: true, unpriced: 0, priceAsOf: null, fallback: false }
  }
  const { unpriced, fallback } = freshness
  const raw = freshness.priceAsOf ?? null
  if (raw === null) {
    // Empty account: stale only through the unpriced count, never the missing
    // timestamp — there is no price here that could go stale (#281).
    return { stale: unpriced > 0, unpriced, priceAsOf: null, fallback }
  }
  const parsed = new Date(raw)
  const ts = parsed.getTime()
  return {
    stale: unpriced > 0 || !Number.isFinite(ts) || now - ts > STALE_AFTER_MS,
    unpriced,
    priceAsOf: Number.isFinite(ts) ? parsed : null,
    fallback,
  }
}

export type AccountsBalanceSortKey =
  | "name"
  | "instrumentsValue"
  | "cashValue"
  | "totalValue"
  | "capitalBasis"
  | "gainLoss"
  | "returnPercentage"

export type SortDir = "asc" | "desc"

/**
 * Numeric on every money column, `localeCompare` on the account name. A row whose
 * Return % is `null` has no ranking at all, so it sorts LAST in both directions —
 * flipping it to the front on a descending sort would put a non-number where the
 * user is looking for their best performer.
 */
export function sortAccountsBalanceRows(
  rows: AccountsBalanceRow[],
  key: AccountsBalanceSortKey,
  dir: SortDir,
): AccountsBalanceRow[] {
  const sign = dir === "asc" ? 1 : -1
  return [...rows].sort((a, b) => {
    const av = a[key]
    const bv = b[key]
    if (av === null || bv === null) {
      if (av === bv) return 0
      return av === null ? 1 : -1
    }
    if (typeof av === "string" || typeof bv === "string") {
      return String(av).localeCompare(String(bv), undefined, { numeric: true }) * sign
    }
    return (av - bv) * sign
  })
}

/** The Σ footer. The return is the ratio OF the two summed money columns, not a
 * sum of percentages — `Σ gain / Σ invested` is the only figure a reader can
 * reconcile with the row above it, and it is the headline's own return. */
export function accountsBalanceTotals(rows: AccountsBalanceRow[]): AccountsBalanceRow {
  const sum = (pick: (r: AccountsBalanceRow) => number) =>
    Math.round(rows.reduce((s, r) => s + pick(r), 0) * 100) / 100
  const gainLoss = sum((r) => r.gainLoss)
  const capitalBasis = sum((r) => r.capitalBasis)
  return {
    id: "",
    name: "",
    instrumentsValue: sum((r) => r.instrumentsValue),
    cashValue: sum((r) => r.cashValue),
    totalValue: sum((r) => r.totalValue),
    capitalBasis,
    gainLoss,
    returnPercentage: capitalBasis > 0 ? (gainLoss / capitalBasis) * 100 : null,
  }
}
</script>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import { storeToRefs } from "pinia"
import { useRouter } from "vue-router"
import { usePortfolioStore, usePortfolioFreshness } from "@/stores/portfolios"
import { useDisplayCurrencyStore } from "@/stores/displayCurrency"
import { useDisplayConversion } from "@/composables/useDisplayConversion"
import { useCurrenciesStore } from "@/stores/currencies"
import { formatCurrency, formatDateTime, formatPercent, formatSignedCurrency } from "@/utils/format"
import InvestmentsTabs from "@/modules/portfolios/InvestmentsTabs.vue"

const { t } = useI18n()
const store = usePortfolioStore()
const router = useRouter()
const loading = ref(true)
const error = ref<string | null>(null)

// §66.3 — the ONE base→display conversion, fed the aggregate's own baseCurrency,
// so this table's Total and the dashboard's "Total value" tile are one number by
// construction rather than by coincidence.
const { convert: toDisplay } = useDisplayConversion(() => store.totalMetrics?.baseCurrency)

const displayCurrencyStore = useDisplayCurrencyStore()
const { currency: displayCurrency } = storeToRefs(displayCurrencyStore)

// D26 — the selector is fed exclusively by the /api/currencies registry.
const currenciesStore = useCurrenciesStore()
if (!currenciesStore.loaded) void currenciesStore.load()
const currencies = computed(() => currenciesStore.options.map((c) => c.code))
const currencySymbol = (code: string) => currenciesStore.info(code)?.symbol ?? code
const showCurrencyMenu = ref(false)

function setDisplayCurrency(currency: string) {
  displayCurrencyStore.setCurrency(currency)
  showCurrencyMenu.value = false
}

// ── Table ──────────────────────────────────────────────────────────────────

const columns = computed<Array<{ key: AccountsBalanceSortKey; label: string; testid: string; align?: string }>>(() => [
  { key: "name", label: t("portfolios.colAccount"), testid: "account" },
  { key: "instrumentsValue", label: t("portfolios.colInvestments"), testid: "investments", align: "text-right" },
  { key: "cashValue", label: t("portfolios.colFreeCash"), testid: "cash", align: "text-right" },
  { key: "totalValue", label: t("portfolios.colTotal"), testid: "total", align: "text-right" },
  { key: "capitalBasis", label: t("portfolios.colDeposits"), testid: "deposits", align: "text-right" },
  { key: "gainLoss", label: t("portfolios.colPL"), testid: "gain", align: "text-right" },
  { key: "returnPercentage", label: t("portfolios.colReturn"), testid: "return", align: "text-right" },
])

// The spreadsheet's row order is Total descending — the biggest account first.
const sortKey = ref<AccountsBalanceSortKey>("totalValue")
const sortDir = ref<SortDir>("desc")

function toggleSort(key: AccountsBalanceSortKey) {
  if (sortKey.value === key) {
    sortDir.value = sortDir.value === "asc" ? "desc" : "asc"
    return
  }
  sortKey.value = key
  sortDir.value = key === "name" ? "asc" : "desc"
}

function sortIndicator(key: AccountsBalanceSortKey): string {
  if (sortKey.value !== key) return ""
  return sortDir.value === "asc" ? "↑" : "↓"
}

const rows = computed<AccountsBalanceRow[]>(() =>
  sortAccountsBalanceRows(
    accountsBalanceRows(store.totalMetrics?.portfolioBreakdown ?? []),
    sortKey.value,
    sortDir.value,
  ),
)
const totals = computed(() => accountsBalanceTotals(rows.value))

// ── Freshness (#277) ────────────────────────────────────────────────────────
// The same `/total-metrics` breakdown the rows come from, joined per portfolio
// by usePortfolioFreshness (§70.2) — no second fetch, no second threshold.
// `stalePriceState` is the one rule the banner and the per-row indicator read.
const freshnessById = usePortfolioFreshness()

function priceStateFor(row: AccountsBalanceRow): PriceState {
  return stalePriceState(freshnessById.value.get(row.id))
}

const staleCount = computed(() => rows.value.filter((r) => priceStateFor(r).stale).length)

/** The tooltip on the per-row indicator: the first reason that applies. */
function staleTitle(row: AccountsBalanceRow): string {
  const s = priceStateFor(row)
  if (s.unpriced > 0) return t("portfolios.staleReasonUnpriced", s.unpriced)
  if (!s.priceAsOf) return t("portfolios.staleReasonNone")
  return t("portfolios.staleReasonAge", { date: formatDateTime(s.priceAsOf) })
}

// "—" while the rate resolves, never 0 — a converted-by-guess amount is worse
// than no amount (§66.3 rule 1).
function money(value: number): string {
  return formatCurrency(toDisplay(value), displayCurrency.value)
}

function gain(value: number): string {
  return formatSignedCurrency(toDisplay(value), displayCurrency.value)
}

function percent(value: number | null): string {
  if (value === null) return "—"
  return formatPercent(value, 2, true)
}

/** §84.4 — clicking a row opens that portfolio's holdings. */
function openRow(event: MouseEvent, row: AccountsBalanceRow) {
  // The Account cell holds a real <router-link> (focusable, middle-clickable,
  // announced as a link); let it navigate itself instead of pushing twice.
  if ((event.target as HTMLElement | null)?.closest("a")) return
  void router.push({ name: "portfolio-holdings", params: { id: row.id } })
}

onMounted(async () => {
  // §67.1 — adopt the server-side display-currency preference when this browser
  // has never chosen one, so the choice follows the user across devices.
  void displayCurrencyStore.hydrateFromServer()
  // The store is per-route state, so landing straight on this tab (it is the `/`
  // landing page) finds it empty. `fetchAll` already fetches both endpoints this
  // table needs — no new request is introduced.
  try {
    await store.fetchAll()
  } catch (err) {
    error.value = err instanceof Error ? err.message : t("portfolios.loadAccountsError")
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">{{ t("portfolios.accountsBalanceTitle") }}</h1>
        <p v-if="store.totalMetrics" class="page-description">
          {{ t("portfolios.accountsDescription", { count: rows.length, ccy: store.totalMetrics.baseCurrency }) }}
        </p>
      </div>
      <div class="relative">
        <button type="button" class="btn-secondary text-sm" @click="showCurrencyMenu = !showCurrencyMenu">
          {{ t("portfolios.displayCurrency", { code: displayCurrency, symbol: currencySymbol(displayCurrency) }) }}
          <span class="ml-1 text-xs text-muted dark:text-muted">▾</span>
        </button>
        <template v-if="showCurrencyMenu">
          <div class="fixed inset-0 z-20" @click="showCurrencyMenu = false"></div>
          <div
              class="absolute right-0 z-30 mt-1 w-44 rounded-lg border border-border bg-white py-1 shadow-lg dark:border-slate-700/60 dark:bg-slate-900"
              data-testid="display-currency-menu"
            >
            <button
              v-for="c in currencies"
              :key="c"
              type="button"
              class="block w-full px-4 py-2 text-left text-sm hover:bg-surface-2"
              :class="displayCurrency === c ? 'bg-accent-soft text-accent-text' : 'text-text'"
              @click="setDisplayCurrency(c)"
            >
              {{ c }}
            </button>
          </div>
        </template>
      </div>
    </div>

    <InvestmentsTabs />

    <!-- #277 — stated, not hidden: right after an import the row prices are
         yesterday's until each portfolio's serialized re-pricing pass catches
         up, so the page says so instead of letting a stale total read as
         current. Shown only when at least one row is stale (the rule lives in
         stalePriceState, above). -->
    <p
      v-if="staleCount > 0"
      class="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
      data-testid="accounts-balance-stale-banner"
    >
      {{ t("portfolios.staleBanner", staleCount) }}
    </p>

    <p v-if="error" class="rounded-lg bg-red-50 px-3 py-2 text-sm text-danger dark:bg-red-500/10 dark:text-red-400">{{ error }}</p>
    <p v-if="loading" class="text-sm text-muted">{{ t("portfolios.loadingAccounts") }}</p>

    <div v-else-if="rows.length" class="card max-h-[70vh] overflow-auto">
      <table class="min-w-full text-xs sm:text-sm" data-testid="accounts-balance">
        <thead>
          <tr class="border-b border-border bg-surface-2 text-[10px] uppercase tracking-wide text-muted sm:text-xs dark:border-slate-700/60 dark:bg-slate-800 dark:text-muted">
            <th
              v-for="col in columns"
              :key="col.key"
              scope="col"
              class="px-3 py-3.5 sm:px-5 sm:py-2.5"
              :class="[
                col.align,
                col.key === 'totalValue'
                  ? 'border-x border-blue-200 bg-accent-soft/80 font-bold text-text dark:border-blue-800 dark:bg-blue-950/60 dark:text-slate-100'
                  : 'font-medium',
                'sticky top-0 z-20 cursor-pointer select-none hover:text-text dark:hover:text-slate-100',
                col.key === 'name'
                  ? 'sticky left-0 top-0 z-30 min-w-[9rem] bg-surface-2 shadow-[-1px_0_0_0_#e2e8f0] sm:min-w-0 dark:bg-slate-800 dark:shadow-[-1px_0_0_0_#334155]'
                  : '',
              ]"
              :aria-sort="sortKey === col.key ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined"
            >
              <button type="button" class="inline-flex items-center gap-1" @click="toggleSort(col.key)">
                {{ col.label }}
                <span v-if="sortIndicator(col.key)" class="text-[10px]">{{ sortIndicator(col.key) }}</span>
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in rows"
            :key="row.id"
            class="group cursor-pointer border-b border-border even:bg-surface-2/60 hover:bg-accent-soft/70 focus-within:bg-accent-soft/70 dark:border-slate-800 dark:even:bg-slate-800/60 dark:hover:bg-slate-700/60 dark:focus-within:bg-slate-700/60"
            data-testid="accounts-balance-row"
            @click="openRow($event, row)"
          >
            <td
              class="sticky left-0 z-10 min-w-[9rem] bg-surface-2 even:bg-surface-2 px-3 py-3.5 font-medium text-text break-words shadow-[-1px_0_0_0_#e2e8f0] group-hover:bg-accent-soft group-focus-within:bg-accent-soft sm:min-w-0 sm:px-5 sm:py-2.5 dark:bg-slate-800 dark:even:bg-slate-800 dark:text-slate-100 dark:shadow-[-1px_0_0_0_#334155] dark:group-hover:bg-slate-700 dark:group-focus-within:bg-slate-700"
              data-testid="accounts-balance-account"
            >
              <router-link
                :to="{ name: 'portfolio-holdings', params: { id: row.id } }"
                class="rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 focus-visible:ring-offset-slate-100 dark:focus-visible:ring-blue-400 dark:focus-visible:ring-offset-slate-800"
              >
                {{ row.name }}
              </router-link>
            </td>
            <td class="px-3 py-3.5 sm:px-5 sm:py-2.5 text-right tabular-nums" data-testid="accounts-balance-investments">
              {{ money(row.instrumentsValue) }}
              <!-- #277 — the mark sits on the instruments cell because that is
                   the figure staleness corrupts (unpriced positions are excluded
                   from it); the tooltip names the rule that fired. -->
              <span
                v-if="priceStateFor(row).stale"
                class="ml-1 cursor-help align-middle text-amber-600 dark:text-amber-400"
                role="img"
                :title="staleTitle(row)"
                :aria-label="t('portfolios.staleCellAria')"
                data-testid="accounts-balance-stale-cell"
              >⚠</span>
            </td>
            <!-- §84 — a negative cash balance keeps its sign. It is a margin
                 balance, not a clamped zero (openapi.yaml:1201). -->
            <td class="px-3 py-3.5 sm:px-5 sm:py-2.5 text-right tabular-nums" data-testid="accounts-balance-cash">{{ money(row.cashValue) }}</td>
            <td class="border-x border-blue-100 bg-accent-soft/50 px-3 py-3.5 text-right font-bold tabular-nums dark:border-blue-900 dark:bg-blue-950/30 sm:px-5 sm:py-2.5" data-testid="accounts-balance-total">{{ money(row.totalValue) }}</td>
            <td class="px-3 py-3.5 sm:px-5 sm:py-2.5 text-right tabular-nums" data-testid="accounts-balance-deposits">{{ money(row.capitalBasis) }}</td>
            <td
              class="px-3 py-3.5 sm:px-5 sm:py-2.5 text-right font-medium tabular-nums"
              :class="row.gainLoss >= 0 ? 'text-emerald' : 'text-danger'"
              data-testid="accounts-balance-gain"
            >
              {{ gain(row.gainLoss) }}
            </td>
            <td
              class="px-3 py-3.5 sm:px-5 sm:py-2.5 text-right tabular-nums"
              :class="row.returnPercentage === null ? '' : row.returnPercentage >= 0 ? 'text-emerald' : 'text-danger'"
              data-testid="accounts-balance-return"
            >
              {{ percent(row.returnPercentage) }}
            </td>
          </tr>
        </tbody>
        <tfoot class="border-t-2 border-border text-base dark:border-slate-600">
          <tr class="bg-surface-2 font-semibold dark:bg-slate-800" data-testid="accounts-balance-totals">
            <td
              class="sticky left-0 z-30 bg-surface-2 px-3 py-3.5 sm:px-5 sm:py-2.5 shadow-[-1px_0_0_0_#e2e8f0] dark:bg-slate-800 dark:shadow-[-1px_0_0_0_#334155]"
            >
              <span class="text-xs uppercase tracking-wide text-muted">{{ t("portfolios.totalLabel") }}</span>
            </td>
            <td class="px-3 py-3.5 sm:px-5 sm:py-2.5 text-right tabular-nums text-text" data-testid="accounts-balance-totals-investments">{{ money(totals.instrumentsValue) }}</td>
            <td class="px-3 py-3.5 sm:px-5 sm:py-2.5 text-right tabular-nums text-text" data-testid="accounts-balance-totals-cash">{{ money(totals.cashValue) }}</td>
            <td class="border-x border-blue-200 bg-accent-soft/60 px-3 py-3.5 text-right font-bold tabular-nums text-text dark:border-blue-800 dark:bg-blue-950/60 dark:text-slate-100 sm:px-5 sm:py-2.5" data-testid="accounts-balance-totals-total">{{ money(totals.totalValue) }}</td>
            <td class="px-3 py-3.5 sm:px-5 sm:py-2.5 text-right tabular-nums text-text" data-testid="accounts-balance-totals-deposits">{{ money(totals.capitalBasis) }}</td>
            <td
              class="px-3 py-3.5 sm:px-5 sm:py-2.5 text-right tabular-nums"
              :class="totals.gainLoss >= 0 ? 'text-emerald' : 'text-danger'"
              data-testid="accounts-balance-totals-gain"
            >
              {{ gain(totals.gainLoss) }}
            </td>
            <td
              class="px-3 py-3.5 sm:px-5 sm:py-2.5 text-right tabular-nums"
              :class="totals.returnPercentage === null ? 'text-text' : totals.returnPercentage >= 0 ? 'text-emerald' : 'text-danger'"
              data-testid="accounts-balance-totals-return"
            >
              {{ percent(totals.returnPercentage) }}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>

    <p v-else-if="!error" class="text-sm text-muted">{{ t("portfolios.noAccounts") }}</p>
  </div>
</template>
