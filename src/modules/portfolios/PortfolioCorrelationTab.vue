<script setup lang="ts">
/**
 * Portfolio → Correlation tab (features #318 and #322).
 *
 * Pearson correlation of daily simple returns over the trailing year, and the
 * equal-risk-contribution weights derived from it: every held instrument's
 * money amount, annualised σ, current weight, risk contribution and target
 * weight. All computed in the UI from the same `getPriceBars` fetch the matrix
 * uses — no backend or contract change.
 */
import { computed, onMounted, ref, watch } from "vue"
import { useI18n } from "vue-i18n"
import { useRoute } from "vue-router"
import { storeToRefs } from "pinia"
import { getPriceBars } from "@/api/instruments"
import { getPortfolioPositions } from "@/api/portfolios"
import { getLatestRate } from "@/api/fx"
import { useDisplayCurrencyStore } from "@/stores/displayCurrency"
import { formatCurrency, formatDate, formatNumber, formatPercent, formatQuantity, formatSignedCurrency, formatSignedQuantity } from "@/utils/format"
import { correlationMatrix, dailyReturns, type PricePoint } from "@/utils/correlation"
import {
  annualizedStddev,
  covarianceMatrix,
  inverseVolatilityWeights,
  portfolioVariance,
  riskContributions,
  riskParityWeights,
} from "@/utils/weights"

const { t, locale } = useI18n()
const route = useRoute()
const id = String(route.params.id)
const displayCurrencyStore = useDisplayCurrencyStore()
const { currency: displayCurrency } = storeToRefs(displayCurrencyStore)

const symbols = ref<string[]>([])
const matrix = ref<(number | null)[][]>([])
const loading = ref(true)
const error = ref<string | null>(null)

/** Per symbol: money and shares in the instrument's own currency, from its open lots. */
const holdingsBySymbol = ref(
  new Map<string, { amount: number; shares: number; price: number; currency: string }>(),
)
/** Daily returns per symbol, the same series the matrix is built from. */
const returnsBySymbol = ref(new Map<string, number[]>())

interface WeightRow {
  symbol: string
  shares: number
  money: number
  sigma: number
  current: number
  contribution: number | null
  target: number
  targetShares: number
  targetMoney: number
  delta: number
  /** Change in stock number towards the target; null when the symbol has no
   * quoted price, where the target share count is 0 by design. */
  sharesDelta: number | null
}

const weights = ref<WeightRow[]>([])
const weightsReady = ref(false)
const incompleteCorrelation = ref(false)
const unconvertible = ref<string[]>([])
const portfolioSigmaCurrent = ref<number | null>(null)
const portfolioSigmaTarget = ref<number | null>(null)
/** Largest weight in the panel, the scale for the current/target bars. */
const maxWeight = ref(0)
/** Current converted market value of the holdings; the default total. */
const currentTotal = ref(0)
/** Session-only override: the amount the user wants to allocate. */
const totalInput = ref("")

/** Blank, unparsable or negative input falls back to the actual portfolio value. */
function effectiveTotal(): number {
  const raw = totalInput.value.trim()
  if (!raw) return currentTotal.value
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : currentTotal.value
}

function windowDates(): { from: string; to: string } {
  const to = new Date().toISOString().slice(0, 10)
  const from = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10)
  return { from, to }
}

/**
 * §66.3 / D27 — an amount can only be weighted against another amount once both
 * are in the same currency. A symbol whose display-currency rate is unavailable
 * is left out of the weights (named in the note) rather than summed in a foreign
 * currency or labelled with a guessed one.
 */
async function resolveRate(currency: string, target: string, cache: Map<string, number | null>): Promise<number | null> {
  if (cache.has(currency)) return cache.get(currency) ?? null
  if (currency === target) {
    cache.set(currency, 1)
    return 1
  }
  const r = await getLatestRate(currency, target)
  const rate = r && typeof r.rate === "number" && r.rate > 0 ? r.rate : null
  cache.set(currency, rate)
  return rate
}

async function computeWeights(): Promise<void> {
  weightsReady.value = false
  const target = (displayCurrency.value || "").toUpperCase()
  const rates = new Map<string, number | null>()

  const rows: { symbol: string; money: number; shares: number; price: number; sigma: number }[] = []
  unconvertible.value = []
  for (const symbol of symbols.value) {
    const entry = holdingsBySymbol.value.get(symbol)
    const returns = returnsBySymbol.value.get(symbol) ?? []
    const sigma = annualizedStddev(returns)
    if (!entry || sigma === null || sigma <= 0) continue
    const ccy = (entry.currency || "").toUpperCase()
    if (!ccy) {
      unconvertible.value.push(symbol)
      continue
    }
    const rate = target ? await resolveRate(ccy, target, rates) : 1
    if (rate === null) {
      unconvertible.value.push(symbol)
      continue
    }
    rows.push({ symbol, money: entry.amount * rate, shares: entry.shares, price: entry.price * rate, sigma })
  }

  if (rows.length < 2) {
    weights.value = []
    currentTotal.value = 0
    portfolioSigmaCurrent.value = null
    portfolioSigmaTarget.value = null
    return
  }

  const order = rows.map((r) => symbols.value.indexOf(r.symbol))
  const correlation = order.map((i) => order.map((j) => matrix.value[i][j]))
  const sigmas = rows.map((r) => r.sigma)
  const cov = covarianceMatrix(correlation, sigmas)
  incompleteCorrelation.value = cov === null

  currentTotal.value = rows.reduce((sum, r) => sum + r.money, 0)
  const current = rows.map((r) => (currentTotal.value > 0 ? r.money / currentTotal.value : 0))
  const targetWeights = cov ? riskParityWeights(cov, current) : inverseVolatilityWeights(sigmas)
  const contributions = cov ? riskContributions(current, cov) : null
  const total = effectiveTotal()
  maxWeight.value = Math.max(...current, ...targetWeights, 0)

  weights.value = rows.map((r, i) => {
    const targetMoney = targetWeights[i] * total
    // A price of 0 means no quoted price: never divide by it to invent shares.
    const targetShares = r.price > 0 ? targetMoney / r.price : 0
    return {
      symbol: r.symbol,
      shares: r.shares,
      money: r.money,
      sigma: r.sigma,
      current: current[i],
      contribution: contributions ? contributions[i] : null,
      target: targetWeights[i],
      targetShares,
      targetMoney,
      delta: targetMoney - r.money,
      // Without a quoted price the target share count is 0 by design, so the
      // change in shares is unknown rather than "sell everything" (#310).
      sharesDelta: r.price > 0 ? targetShares - r.shares : null,
    }
  })
  portfolioSigmaCurrent.value = cov ? Math.sqrt(Math.max(portfolioVariance(current, cov), 0)) : null
  portfolioSigmaTarget.value = cov ? Math.sqrt(Math.max(portfolioVariance(targetWeights, cov), 0)) : null
  weightsReady.value = true
}

onMounted(async () => {
  try {
    const { from, to } = windowDates()
    const positions = await getPortfolioPositions(id)
    const seen = new Set<string>()
    for (const p of positions) {
      if (!p.isOpen || p.quantity <= 0) continue
      if (!seen.has(p.symbol)) {
        seen.add(p.symbol)
        symbols.value.push(p.symbol)
        holdingsBySymbol.value.set(p.symbol, {
          amount: 0,
          shares: 0,
          price: p.currentPrice ?? 0,
          currency: (p.instrumentCurrency || "").toUpperCase(),
        })
      }
      const holding = holdingsBySymbol.value.get(p.symbol)!
      if (!(p.instrumentCurrency || "").toUpperCase()) holding.currency = (p.purchaseCurrency || "").toUpperCase()
      holding.amount += p.marketValue ?? 0
      holding.shares += p.quantity
    }
    if (symbols.value.length < 2) return

    const settled = await Promise.allSettled(symbols.value.map((s) => getPriceBars(s, from, to)))
    const seriesBySymbol = new Map<string, PricePoint[]>()
    settled.forEach((result, i) => {
      if (result.status !== "fulfilled") return
      const points: PricePoint[] = []
      result.value.dates.forEach((date, j) => {
        if (date >= from && date <= to) points.push({ date, close: result.value.closes[j] })
      })
      if (points.length > 1) {
        seriesBySymbol.set(symbols.value[i], points)
        returnsBySymbol.value.set(symbols.value[i], [...dailyReturns(points).values()])
      }
    })
    if (seriesBySymbol.size === 0 && settled.some((r) => r.status === "rejected")) {
      throw new Error(t("portfolios.correlationLoadError"))
    }
    if (seriesBySymbol.size < 2) return
    symbols.value = [...seriesBySymbol.keys()]
    matrix.value = correlationMatrix(seriesBySymbol)
    await computeWeights()
  } catch (err) {
    error.value = err instanceof Error ? err.message : t("portfolios.correlationLoadError")
  } finally {
    loading.value = false
  }
})

watch(displayCurrency, () => {
  if (symbols.value.length >= 2 && matrix.value.length) void computeWeights()
})

// The total is UI-only: retyping it re-derives the target amounts and share
// counts, never the weights themselves.
watch(totalInput, () => {
  if (weightsReady.value) void computeWeights()
})

const windowLabel = computed(() => {
  const { from, to } = windowDates()
  return t("portfolios.correlationWindow", { from: formatDate(from), to: formatDate(to) })
})

/** Fixed two decimals, locale-aware: `formatNumber` trims trailing zeros. */
function formatCorrelation(value: number | null): string {
  if (value === null) return "—"
  const s = formatNumber(value, 2)
  if (/[.,]/.test(s)) return s
  return s + (locale.value === "pl" ? ",00" : ".00")
}

function cellStyle(value: number | null): Record<string, string> {
  if (value === null) return {}
  const alpha = 0.12 + 0.5 * Math.abs(value)
  return { backgroundColor: value >= 0 ? `rgba(34, 197, 94, ${alpha})` : `rgba(239, 68, 68, ${alpha})` }
}

/** Bars are scaled to the largest weight on the panel, not to 100%. */
function barWidth(weight: number): string {
  if (maxWeight.value <= 0) return "0%"
  return `${Math.max(0, Math.min(100, (weight / maxWeight.value) * 100))}%`
}

/**
 * Colour for the change-in-shares column (#310): green means buy, red means
 * sell. A change that rounds to zero at the 8 fraction digits
 * `formatQuantity` shows gets no tint — a tinted "0" is noise. Unknown (no
 * quoted price) is untinted too. rgba backgrounds read on both themes.
 */
function sharesChangeStyle(change: number | null): Record<string, string> {
  if (change === null || Math.round(change * 1e8) === 0) return {}
  return { backgroundColor: change > 0 ? "rgba(34, 197, 94, 0.18)" : "rgba(239, 68, 68, 0.18)" }
}

function contributionStyle(share: number | null): Record<string, string> {
  if (share === null) return {}
  return { backgroundColor: `rgba(34, 197, 94, ${0.10 + 0.4 * share})` }
}


</script>

<template>
  <div class="space-y-6">
    <div class="card p-6">
      <h2 class="mb-1 text-base font-semibold">{{ t("portfolios.correlationTitle") }}</h2>
      <p class="mb-4 text-sm text-muted">{{ windowLabel }}</p>

      <p v-if="error" class="rounded-lg bg-red-50 dark:bg-red-500/10 px-3 py-2 text-sm text-danger">{{ error }}</p>
      <p v-if="loading" class="text-sm text-muted">{{ t("portfolios.correlationLoading") }}</p>
      <p v-else-if="!error && symbols.length < 2" class="text-sm text-muted">{{ t("portfolios.correlationEmpty") }}</p>

      <div v-else-if="!error" class="overflow-x-auto">
        <table class="w-full border-collapse text-sm" data-testid="portfolio-correlation">
          <thead>
            <tr>
              <th scope="col" class="border border-border p-2 text-left font-medium"><span class="sr-only">{{ t("portfolios.correlationTitle") }}</span></th>
              <th v-for="symbol in symbols" :key="symbol" scope="col" class="border border-border p-2 text-center font-medium">{{ symbol }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, i) in matrix" :key="symbols[i]">
              <th scope="row" class="border border-border p-2 text-left font-medium">{{ symbols[i] }}</th>
              <td
                v-for="(value, j) in row"
                :key="symbols[j]"
                class="border border-border p-2 text-center tabular-nums"
                :style="cellStyle(i === j ? null : value)"
              >
                {{ formatCorrelation(value) }}
              </td>
            </tr>
          </tbody>
        </table>
        <p class="mt-3 text-xs text-muted">{{ t("portfolios.correlationLegend") }}</p>
      </div>
    </div>

    <div v-if="weightsReady" class="card p-6">
      <h3 class="mb-1 text-base font-semibold">{{ t("portfolios.weightsTitle") }}</h3>
      <div class="mb-3 flex flex-wrap items-center gap-3">
        <label class="text-sm text-muted" for="weights-total">{{ t("portfolios.weightsTotalLabel") }}</label>
        <input
          id="weights-total"
          data-testid="weights-total"
          type="number"
          class="input w-40 text-sm"
          :value="totalInput"
          @input="totalInput = ($event.target as HTMLInputElement).value"
        />
        <span class="text-sm text-muted">{{ formatCurrency(currentTotal, displayCurrency) }}</span>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full border-collapse text-sm" data-testid="portfolio-weights">
          <thead>
            <tr>
              <th scope="col" class="border border-border p-2 text-left font-medium">{{ t("portfolios.weightsColInstrument") }}</th>
              <th scope="col" class="border border-border p-2 text-right font-medium">{{ t("portfolios.weightsColShares") }}</th>
              <th scope="col" class="border border-border p-2 text-right font-medium">{{ t("portfolios.weightsColMoney") }}</th>
              <th scope="col" class="border border-border p-2 text-right font-medium">{{ t("portfolios.weightsColSigma") }}</th>
              <th scope="col" class="border border-border p-2 text-right font-medium">{{ t("portfolios.weightsColCurrent") }}</th>
              <th scope="col" class="border border-border p-2 text-right font-medium">{{ t("portfolios.weightsColContribution") }}</th>
              <th scope="col" class="border border-border p-2 text-right font-medium">{{ t("portfolios.weightsColTarget") }}</th>
              <th scope="col" class="border border-border p-2 text-right font-medium">{{ t("portfolios.weightsColTargetShares") }}</th>
              <th scope="col" class="border border-border p-2 text-right font-medium">{{ t("portfolios.weightsColTargetAmount") }}</th>
              <th scope="col" class="border border-border p-2 text-right font-medium">{{ t("portfolios.weightsColDelta") }}</th>
              <th scope="col" class="border border-border p-2 text-right font-medium">{{ t("portfolios.weightsColSharesChange") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in weights" :key="row.symbol">
              <th scope="row" class="border border-border p-2 text-left font-medium">{{ row.symbol }}</th>
              <td class="border border-border p-2 text-right tabular-nums">{{ formatQuantity(row.shares) }}</td>
              <td class="border border-border p-2 text-right tabular-nums">{{ formatCurrency(row.money, displayCurrency) }}</td>
              <td class="border border-border p-2 text-right tabular-nums">{{ formatPercent(row.sigma * 100, 2) }}</td>
              <td class="border border-border p-2 text-right tabular-nums">{{ formatPercent(row.current * 100, 1) }}</td>
              <td class="border border-border p-2 text-right tabular-nums" :style="contributionStyle(row.contribution)">
                {{ row.contribution === null ? "—" : formatPercent(row.contribution * 100, 1) }}
                <span
                  data-testid="weights-bar-current"
                  class="block mt-1 h-1.5 rounded bg-slate-400 dark:bg-slate-500"
                  :style="{ width: barWidth(row.current) }"
                ></span>
              </td>
              <td class="border border-border p-2 text-right tabular-nums">
                {{ formatPercent(row.target * 100, 1) }}
                <span
                  data-testid="weights-bar-target"
                  class="block mt-1 h-1.5 rounded bg-emerald-600 dark:bg-emerald-500"
                  :style="{ width: barWidth(row.target) }"
                ></span>
              </td>
              <td class="border border-border p-2 text-right tabular-nums">{{ formatQuantity(row.targetShares) }}</td>
              <td class="border border-border p-2 text-right tabular-nums">{{ formatCurrency(row.targetMoney, displayCurrency) }}</td>
              <td class="border border-border p-2 text-right tabular-nums">{{ formatSignedCurrency(row.delta, displayCurrency) }}</td>
              <td class="border border-border p-2 text-right tabular-nums" :style="sharesChangeStyle(row.sharesDelta)">
                {{ row.sharesDelta === null ? "—" : formatSignedQuantity(row.sharesDelta) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <p v-if="incompleteCorrelation" class="mt-3 text-xs text-muted">{{ t("portfolios.weightsIncompleteNote") }}</p>
      <p v-if="unconvertible.length" class="mt-2 text-xs text-muted">
        {{ t("portfolios.weightsUnconvertibleNote", { symbols: unconvertible.join(", "), currency: displayCurrency }) }}
      </p>
      <p v-if="portfolioSigmaCurrent !== null && portfolioSigmaTarget !== null" class="mt-3 text-xs text-muted">
        {{ t("portfolios.weightsFooter", { current: formatPercent(portfolioSigmaCurrent * 100, 2), target: formatPercent(portfolioSigmaTarget * 100, 2) }) }}
      </p>
    </div>
  </div>
</template>
