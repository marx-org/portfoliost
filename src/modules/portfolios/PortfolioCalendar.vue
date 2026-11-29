<script setup lang="ts">
/**
 * The month-grid calendar, shared by the per-portfolio tab and the consolidated
 * (all-portfolios) view. It is purely presentational: the parent owns the data
 * and the load lifecycle, this component renders whatever `data` it is given and
 * shows a non-blocking skeleton while `loading` is true.
 *
 * Keeping the grid here — and only here — is the point: the per-portfolio tab
 * and the consolidated view must never drift into two copies of the same markup.
 */
import { computed, ref, watch } from "vue"
import { useI18n } from "vue-i18n"
import { useRoute } from "vue-router"
import { formatAmount } from "@/utils/format"
import { researchRoute } from "@/utils/research"
import type { components } from "../../../generated/api-types"

const props = defineProps<{
  data: components["schemas"]["CalendarData"] | null
  loading: boolean
  error: string | null
  /**
   * Which month to open on once data arrives. "current" (default) keeps the
   * per-portfolio tab on today's month. "busiest-payouts" jumps to the month
   * with the most dividend *payments* — the consolidated view uses it so the
   * user lands on the paydays, not a sparse current month where most holdings
   * only show their ex-dividend date.
   */
  initialView?: "current" | "busiest-payouts"
}>()

const emit = defineEmits<{ (e: "retry"): void }>()

const { t, locale } = useI18n()

type CalendarHolding = components["schemas"]["CalendarHolding"]
type FlatEvent = {
  symbol?: string
  companyName?: string
  type: string
  date: string
  title?: string
  amount?: number | null
  quarter?: number | null
}

type EventType = "earnings" | "exDividend" | "dividend"
type FilterValue = "all" | EventType

interface Chip {
  symbol: string
  type: EventType
  date: string
  amount?: number
  currency?: string
}

interface DayCell {
  iso: string
  day: number
  inMonth: boolean
  isToday: boolean
  chips: Chip[]
}

const MAX_CHIPS_PER_DAY = 3

const route = useRoute()

const now = new Date()
const viewYear = ref(now.getFullYear())
const viewMonth = ref(now.getMonth())
const filter = ref<FilterValue>("all")

function pad2(n: number): string {
  return String(n).padStart(2, "0")
}

const todayIso = computed(
  () => `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`,
)

const monthLabel = computed(
  () => new Date(viewYear.value, viewMonth.value, 1).toLocaleDateString(locale.value === "pl" ? "pl-PL" : "en-US", { month: "long", year: "numeric" }),
)

function fromHoldings(holdings: CalendarHolding[]): Chip[] {
  const out: Chip[] = []
  for (const h of holdings) {
    for (const e of h.earnings ?? []) {
      out.push({ symbol: h.symbol, type: "earnings", date: e.date, currency: h.currency })
    }
    for (const e of h.exDividend ?? []) {
      out.push({ symbol: h.symbol, type: "exDividend", date: e.date, amount: e.amount, currency: h.currency })
    }
    for (const e of h.dividend ?? []) {
      out.push({ symbol: h.symbol, type: "dividend", date: e.date, amount: e.amount, currency: h.currency })
    }
  }
  return out
}

/**
 * Flat-shape compat — the mock endpoint (and any flat consumer) returns
 * `upcoming`/`past` instead of `holdings`; group by symbol. The flat shape
 * carries no currency, so amounts are omitted on the chips.
 */
function fromFlat(upcoming: FlatEvent[] | undefined, past: FlatEvent[] | undefined): Chip[] {
  return [...(upcoming ?? []), ...(past ?? [])].flatMap((e) =>
    e.symbol && e.date
      ? [{ symbol: e.symbol, type: e.type as EventType, date: e.date, amount: e.amount ?? undefined }]
      : [],
  )
}

const chips = computed<Chip[]>(() => {
  if (!props.data) return []
  if (props.data.holdings) return fromHoldings(props.data.holdings)
  return fromFlat(props.data.upcoming, props.data.past)
})

const filteredChips = computed(() =>
  filter.value === "all" ? chips.value : chips.value.filter((c) => c.type === filter.value),
)

/**
 * §213 — the consolidated view opens on the month carrying the most dividend
 * *payments* (`type === "dividend"`), so the user lands on the paydays rather
 * than a current month where most holdings only show an ex-dividend date. The
 * per-portfolio tab leaves `initialView` at "current" and is unaffected.
 */
function busiestPayoutMonth(): { year: number; month: number } | null {
  const counts = new Map<string, number>()
  for (const c of chips.value) {
    if (c.type !== "dividend") continue
    const key = c.date.slice(0, 7) // YYYY-MM
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  let best: { year: number; month: number } | null = null
  let bestCount = 0
  for (const [key, count] of counts) {
    if (count <= bestCount) continue
    const [y, m] = key.split("-").map(Number)
    best = { year: y, month: m - 1 }
    bestCount = count
  }
  return best
}

let jumped = false
watch(
  () => props.data,
  () => {
    if (jumped || props.initialView !== "busiest-payouts" || !props.data) return
    jumped = true
    const target = busiestPayoutMonth()
    if (target) {
      viewYear.value = target.year
      viewMonth.value = target.month
    }
  },
  { immediate: true },
)

const cells = computed<DayCell[]>(() => {
  const firstDow = new Date(viewYear.value, viewMonth.value, 1).getDay()
  const byDay = new Map<string, Chip[]>()
  for (const c of filteredChips.value) {
    const list = byDay.get(c.date) ?? []
    list.push(c)
    byDay.set(c.date, list)
  }
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(viewYear.value, viewMonth.value, 1 - firstDow + i)
    const iso = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
    const inMonth = d.getMonth() === viewMonth.value
    return {
      iso,
      day: d.getDate(),
      inMonth,
      isToday: iso === todayIso.value,
      chips: inMonth ? (byDay.get(iso) ?? []) : [],
    }
  })
})

const monthHasEvents = computed(() => cells.value.some((c) => c.chips.length > 0))

function shiftMonth(delta: number): void {
  const d = new Date(viewYear.value, viewMonth.value + delta, 1)
  viewYear.value = d.getFullYear()
  viewMonth.value = d.getMonth()
}

function goToday(): void {
  const d = new Date()
  viewYear.value = d.getFullYear()
  viewMonth.value = d.getMonth()
}

function typeLabel(type: EventType): string {
  if (type === "earnings") return t("portfolios.typeEarnings")
  if (type === "exDividend") return t("portfolios.typeExDiv")
  return t("portfolios.typeDiv")
}

function chipClass(type: EventType): string {
  if (type === "earnings") return "bg-accent-soft text-accent-text dark:bg-accent-soft0/10 dark:text-blue-400"
  if (type === "exDividend") return "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400"
  return "bg-green-50 text-emerald dark:bg-green-500/10 dark:text-green-400"
}

function chipText(c: Chip): string {
  if (c.currency && c.amount != null) return `${c.symbol} ${typeLabel(c.type)}: ${formatAmount(c.amount, c.currency)}`
  return `${c.symbol} ${typeLabel(c.type)}`
}
</script>

<template>
  <div class="space-y-6">
    <p v-if="error" class="rounded-lg bg-red-50 dark:bg-red-500/10 px-3 py-2 text-sm text-danger">{{ error }}</p>

    <!-- Non-blocking skeleton: the page header, tab strip and navigation stay
         live around it, so the user can abandon the wait at any moment. -->
    <div v-if="loading" class="card overflow-hidden" data-testid="pf-cal-skeleton" role="status" :aria-label="t('portfolios.loadingCalendar')">
      <div class="flex flex-wrap items-center gap-3 border-b border-border px-5 py-3">
        <div class="h-4 w-24 animate-pulse rounded bg-border"></div>
        <div class="mx-auto h-4 w-32 animate-pulse rounded bg-border"></div>
        <div class="ml-auto h-8 w-40 animate-pulse rounded bg-border"></div>
      </div>
      <div class="p-5">
        <div class="grid grid-cols-7 gap-1">
          <div v-for="n in 7" :key="`h-${n}`" class="pb-1 text-center">
            <div class="mx-auto h-3 w-8 animate-pulse rounded bg-border"></div>
          </div>
          <div
            v-for="n in 42"
            :key="`d-${n}`"
            class="min-h-16 rounded-lg border border-border p-1"
          >
            <div class="mb-1 h-5 w-5 animate-pulse rounded-full bg-border"></div>
            <div class="space-y-1">
              <div class="h-3 w-full animate-pulse rounded bg-border/70"></div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-else-if="!error" class="card overflow-hidden">
      <div class="flex flex-wrap items-center gap-3 border-b border-border px-5 py-3">
        <h2 class="text-base font-semibold">{{ t("portfolios.calendar") }}</h2>
        <div class="flex items-center gap-1">
          <button type="button" class="btn-ghost px-2" data-testid="pf-cal-prev-month" :aria-label="t('portfolios.prevMonth')" @click="shiftMonth(-1)">‹</button>
          <span class="min-w-32 text-center text-sm font-medium text-text" data-testid="pf-cal-month">{{ monthLabel }}</span>
          <button type="button" class="btn-ghost px-2" data-testid="pf-cal-next-month" :aria-label="t('portfolios.nextMonth')" @click="shiftMonth(1)">›</button>
        </div>
        <div class="ml-auto flex items-center gap-2">
          <select v-model="filter" class="input w-40" data-testid="pf-cal-filter" :aria-label="t('portfolios.eventType')">
            <option value="all">{{ t("portfolios.allEvents") }}</option>
            <option value="earnings">{{ t("portfolios.earnings") }}</option>
            <option value="exDividend">{{ t("portfolios.exDividend") }}</option>
            <option value="dividend">{{ t("portfolios.dividendPayment") }}</option>
          </select>
          <button type="button" class="btn-secondary" data-testid="pf-cal-today" @click="goToday">{{ t("portfolios.today") }}</button>
        </div>
      </div>

      <div class="p-5">
        <div data-testid="pf-cal-grid" class="grid grid-cols-7 gap-1">
          <div
            v-for="dow in [t('portfolios.dowSun'), t('portfolios.dowMon'), t('portfolios.dowTue'), t('portfolios.dowWed'), t('portfolios.dowThu'), t('portfolios.dowFri'), t('portfolios.dowSat')]"
            :key="dow"
            class="pb-1 text-center text-xs font-medium uppercase text-muted"
          >
            {{ dow }}
          </div>
          <div
            v-for="cell in cells"
            :key="cell.iso"
            data-testid="pf-cal-day"
            class="min-h-16 rounded-lg border border-border p-1"
          >
            <span
              class="mb-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-xs tabular-nums"
              :class="[
                cell.inMonth
                  ? 'text-text'
                  : 'text-slate-300 dark:text-muted',
                cell.isToday ? 'bg-blue-600 font-semibold text-white' : '',
              ]"
            >
              {{ cell.day }}
            </span>
            <div class="space-y-0.5">
              <router-link
                v-for="(chip, i) in cell.chips.slice(0, MAX_CHIPS_PER_DAY)"
                :key="`${chip.symbol}-${chip.type}-${i}`"
                :to="researchRoute(chip.symbol, route.fullPath)"
                class="block truncate rounded px-1 py-0.5 text-xs font-medium tabular-nums hover:underline"
                :class="chipClass(chip.type)"
              >
                {{ chipText(chip) }}
              </router-link>
              <span
                v-if="cell.chips.length > MAX_CHIPS_PER_DAY"
                class="block px-1 text-xs text-muted dark:text-muted"
              >
                +{{ t("portfolios.moreCount", { count: cell.chips.length - MAX_CHIPS_PER_DAY }) }}
              </span>
            </div>
          </div>
        </div>
        <p v-if="!monthHasEvents" class="mt-3 text-sm text-muted">{{ t("portfolios.noEvents") }}</p>
      </div>
    </div>

    <div v-else class="card p-6">
      <p class="text-sm text-danger">{{ error }}</p>
      <button type="button" class="btn-secondary mt-4 text-sm" data-testid="pf-cal-retry" @click="emit('retry')">{{ t("portfolios.retry") }}</button>
    </div>
  </div>
</template>