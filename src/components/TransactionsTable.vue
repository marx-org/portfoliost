<script setup lang="ts">
/**
 * Shared transaction table used by:
 *   - TransactionsView  (mode="global")    — cross-portfolio feed
 *   - PortfolioTransactionsTab (mode="portfolio") — single-portfolio tab
 *
 * Both modes share: sorting on all columns, full numeric paginator,
 * page-size selector, grouping by sector/country/assetType.
 *
 * Column differences:
 *   global    adds: Portfolio name, Instrument Currency badge
 *   portfolio adds: (none — same columns minus Portfolio/Ccy)
 */
import { computed, onMounted, ref, watch } from "vue"
import { useI18n } from "vue-i18n"
import { getAllTransactions, getPortfolioTransactions, deletePortfolioTransaction } from "@/api/portfolios"
import { formatCurrency, formatDate, formatDateTime, formatNumber } from "@/utils/format"
import { useRoute } from "vue-router"
import { researchRoute } from "@/utils/research"
import TickerBadge from "@/components/TickerBadge.vue"
import FeeCell from "@/components/FeeCell.vue"
import DualCurrencyCell from "@/components/DualCurrencyCell.vue"
import LabelFilterBar from "@/components/LabelFilterBar.vue"
import LabelChips from "@/components/LabelChips.vue"
import LabelManagerDialog from "@/components/LabelManagerDialog.vue"
import LabelPickerPopover from "@/components/LabelPickerPopover.vue"
import type { EntityKind } from "@/components/LabelPickerPopover.vue"
import { triggerRectFromEvent, type TriggerRect } from "@/utils/popoverPosition"
import EditTransactionModal from "@/modules/portfolios/EditTransactionModal.vue"
import ConfirmDeleteModal from "@/modules/portfolios/ConfirmDeleteModal.vue"
import type { PortfoliosTransactions, PortfolioTransactionsPage } from "@/api/types"

type GlobalTx   = PortfoliosTransactions["items"][number]
type PortfolioTx = PortfolioTransactionsPage["items"][number]
type Tx = GlobalTx & Partial<PortfolioTx>

const props = defineProps<{
  mode: "global" | "portfolio"
  portfolioId?: string   // required when mode === "portfolio"
  readonly?: boolean
}>()

const route = useRoute()
const { t } = useI18n()

// ── State ────────────────────────────────────────────────────────────────

const transactions = ref<Tx[]>([])
const total        = ref(0)
const page         = ref(1)
const totalPages   = ref(1)
const loading      = ref(true)
const error        = ref<string | null>(null)
const notice       = ref<string | null>(null)

const pageSize  = ref(20)
const pageSizes = [10, 20, 50, 100]

const sortBy    = ref("date")
const sortOrder = ref<"asc" | "desc">("desc")

const labelFilter  = ref<string[]>([])
const searchFilter = ref("")
const manageLabelsOpen = ref(false)
const pickerOpen   = ref(false)
const pickerTx     = ref<Tx | null>(null)
const pickerKind   = ref<EntityKind>("transaction")
const pickerTrigger = ref<TriggerRect | null>(null)

// ── Sortable columns (shared) ─────────────────────────────────────────

const sortableColumns = computed(() => {
  const base = [
    { key: "date",     label: t("tables.col.date") },
    { key: "type",     label: t("tables.col.type") },
    { key: "symbol",   label: t("tables.col.symbol") },
    { key: "quantity", label: t("tables.col.qty") },
    { key: "price",    label: t("tables.col.price") },
    { key: "fees",     label: t("tables.col.fees") },
    { key: "amount",   label: t("tables.col.amount") },
  ]
  if (props.mode === "global") {
    base.splice(2, 0, { key: "portfolio", label: t("tables.col.portfolio") })
  }
  return base
})

// ── Grouping ──────────────────────────────────────────────────────────

type GroupMode = "none" | "assetType" | "sector" | "country"
const groupBy    = ref<GroupMode>("none")
const groupModes = computed(() => [
  { value: "none"      as GroupMode, label: t("tables.groupNone") },
  { value: "assetType" as GroupMode, label: t("tables.groupKind") },
  { value: "sector"    as GroupMode, label: t("tables.groupSector") },
  { value: "country"   as GroupMode, label: t("tables.groupCountry") },
])

function groupValue(tx: Tx, mode: GroupMode): string {
  switch (mode) {
    case "assetType": return (tx.assetType || "STOCK").charAt(0) + (tx.assetType || "STOCK").slice(1).toLowerCase()
    case "sector":    return tx.sector  ?? t("tables.holdings.other")
    case "country":   return tx.country ?? t("tables.holdings.other")
    default:          return ""
  }
}

const groups = computed(() => {
  if (groupBy.value === "none") return [{ label: "", items: transactions.value }]
  const map = new Map<string, Tx[]>()
  for (const tx of transactions.value) {
    const key = groupValue(tx, groupBy.value)
    const list = map.get(key) ?? []
    list.push(tx)
    map.set(key, list)
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, items]) => ({ label, items }))
})

// §49.5: show the Tax column only when the current page holds DIVIDEND tax rows
const hasTaxRows = computed(() => transactions.value.some((tx) => !!(tx.taxes ?? 0) && tx.type.toUpperCase() === "DIVIDEND"))

function txTaxes(tx: Tx): number | null { return tx.taxes ?? null }
function txNotes(tx: Tx): string | undefined { return tx.notes ?? undefined }

// ── Data loading ──────────────────────────────────────────────────────

async function load(targetPage = page.value) {
  loading.value = true
  error.value   = null
  try {
    let res: { items: Tx[]; total: number; page: number; totalPages: number }
    const search = searchFilter.value.trim()
    if (props.mode === "global") {
      res = search
        ? await getAllTransactions(targetPage, pageSize.value, sortBy.value, sortOrder.value, labelFilter.value.length ? labelFilter.value : undefined, undefined, search) as typeof res
        : await getAllTransactions(targetPage, pageSize.value, sortBy.value, sortOrder.value, labelFilter.value.length ? labelFilter.value : undefined) as typeof res
    } else {
      res = search
        ? await getPortfolioTransactions(props.portfolioId!, targetPage, pageSize.value, sortBy.value, sortOrder.value, undefined, labelFilter.value.length ? labelFilter.value : undefined, undefined, search) as typeof res
        : await getPortfolioTransactions(props.portfolioId!, targetPage, pageSize.value, sortBy.value, sortOrder.value, undefined, labelFilter.value.length ? labelFilter.value : undefined) as typeof res
    }
    transactions.value = res.items
    total.value        = res.total
    page.value         = res.page
    totalPages.value   = res.totalPages
  } catch (err) {
    error.value = err instanceof Error ? err.message : t("tables.transactions.loadError")
  } finally {
    loading.value = false
  }
}

onMounted(() => load())

watch([labelFilter, searchFilter], () => load(1))

// ── Sort ──────────────────────────────────────────────────────────────

function toggleSort(key: string) {
  if (sortBy.value === key) {
    sortOrder.value = sortOrder.value === "desc" ? "asc" : "desc"
  } else {
    sortBy.value    = key
    sortOrder.value = "asc"
  }
  load(1)
}

function sortIndicator(key: string): string {
  if (sortBy.value !== key) return ""
  return sortOrder.value === "asc" ? "↑" : "↓"
}

// ── Pagination ────────────────────────────────────────────────────────

function goToPage(p: number) {
  if (p < 1 || p > totalPages.value || p === page.value) return
  load(p)
}

function onPageSizeChange(e: Event) {
  pageSize.value = Number((e.target as HTMLSelectElement).value)
  load(1)
}

function pageNumbers(): (number | "…")[] {
  const t = totalPages.value
  if (t <= 7) return Array.from({ length: t }, (_, i) => i + 1)
  const cur = page.value
  const set = new Set<number>([1, t, cur - 1, cur, cur + 1])
  const nums = [...set].filter((n) => n >= 1 && n <= t).sort((a, b) => a - b)
  const out: (number | "…")[] = []
  let prev = 0
  for (const n of nums) {
    if (n - prev > 1) out.push("…")
    out.push(n)
    prev = n
  }
  return out
}

// ── Amount helpers ────────────────────────────────────────────────────

// A transfer moves an instrument, not money. Its `totalAmount` is quantity x the
// source lot's cost — a NOTIONAL, not a cash movement — so feeding it into the
// amount column would fabricate a payment that never happened, and would also
// corrupt `groupSubtotal`, which sums this. Every cash figure here is therefore
// forced to 0 for the transfer pair and the cell renders "—" instead.
const TRANSFER_TYPES = new Set(["TRANSFER_OUT", "TRANSFER_IN"])

function isTransfer(type: string): boolean {
  return TRANSFER_TYPES.has(type.toUpperCase())
}

function amountOf(tx: Tx): number {
  if (isTransfer(tx.type)) return 0
  const gross = (tx.totalAmount ?? 0) + (tx.fees ?? 0)
  return tx.type.toUpperCase() === "BUY" ? -gross : gross
}

function convertedAmountOf(tx: Tx): number | null {
  if (isTransfer(tx.type)) return null
  if (tx.convertedTotalAmount == null) return null
  const gross = (tx.convertedTotalAmount ?? 0) + (tx.convertedFees ?? 0)
  return tx.type.toUpperCase() === "BUY" ? -gross : gross
}

function groupSubtotal(items: Tx[]): number {
  return items.reduce((s, tx) => s + amountOf(tx), 0)
}

// ── Type display ──────────────────────────────────────────────────────

function typeClass(type: string): string {
  const t = type.toUpperCase()
  if (t === "BUY")      return "bg-green-50 dark:bg-green-500/15 text-emerald"
  if (t === "SELL")     return "bg-red-50 dark:bg-red-500/15 text-danger"
  if (t === "DIVIDEND") return "bg-accent-soft dark:bg-accent-soft0/15 text-accent-text"
  // Custody changed hands. Violet rather than green/red so it is never read as a
  // trade: nothing was bought, nothing was sold, and no cash moved.
  if (t === "TRANSFER_OUT") return "bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-400"
  if (t === "TRANSFER_IN")  return "bg-teal-50 dark:bg-teal-500/15 text-teal-700 dark:text-teal-400"
  return "bg-surface-2 text-muted dark:text-muted"
}

function typeLabel(type: string): string {
  const key = type.toUpperCase()
  const labels: Record<string, string> = {
    BUY: t("tables.transactions.type.buy"),
    SELL: t("tables.transactions.type.sell"),
    DIVIDEND: t("tables.transactions.type.dividend"),
    EXPIRATION: t("tables.transactions.type.expiration"),
    TRANSFER_OUT: t("tables.transactions.type.transferOut"),
    TRANSFER_IN: t("tables.transactions.type.transferIn"),
  }
  if (labels[key]) return labels[key]
  return type.charAt(0) + type.slice(1).toLowerCase()
}

// ── Edit / Delete ─────────────────────────────────────────────────────

const editing      = ref<Tx | null>(null)
const deleteTarget = ref<Tx | null>(null)
const deleteBusy   = ref(false)
const deleteError  = ref<string | null>(null)

function openEdit(tx: Tx)   { editing.value = tx }
function openDelete(tx: Tx) { deleteTarget.value = tx; deleteError.value = null }

function onEditSaved() {
  editing.value = null
  notice.value  = t("tables.transactions.updated")
  load()
}

async function submitDelete() {
  if (!deleteTarget.value) return
  deleteBusy.value  = true
  deleteError.value = null
  const target = deleteTarget.value
  try {
    await deletePortfolioTransaction(target.portfolioId, target.id)
    deleteTarget.value = null
    notice.value       = t("tables.transactions.deleted")
    await load()
  } catch (err) {
    deleteError.value = err instanceof Error ? err.message : t("tables.transactions.deleteError")
  } finally {
    deleteBusy.value = false
  }
}

// ── Labels ─────────────────────────────────────────────────────────────

function openLabelPicker(tx: Tx, e: MouseEvent) {
  pickerTx.value = tx
  pickerKind.value = "transaction"
  pickerTrigger.value = triggerRectFromEvent(e.currentTarget)
  pickerOpen.value = true
}

function onPickerClosed() {
  pickerOpen.value = false
  pickerTx.value = null
  pickerTrigger.value = null
}

function onPickerSaved() {
  onPickerClosed()
  load()
}

// ── Column count for group colspan ────────────────────────────────────

const colCount = computed(() =>
  // date, type, symbol, qty, price, fees, [tax], amount, actions = 8/9
  // global adds portfolio + ccy = +2
  (props.mode === "global" ? 10 : 8) + (hasTaxRows.value ? 1 : 0)
)
</script>

<template>
  <div class="card overflow-hidden">
    <!-- Header -->
    <div class="flex items-center justify-between border-b border-border px-5 py-3">
      <div class="flex items-center gap-3">
        <h2 class="text-base font-semibold">{{ mode === "global" ? t("tables.transactions.allTitle") : t("tables.transactions.title") }}</h2>
        <span v-if="!loading" class="text-sm text-muted">{{ t("tables.transactions.total", { count: total.toLocaleString() }) }}</span>
      </div>
      <label class="flex items-center gap-1.5 text-xs text-muted">
        {{ t("tables.groupBy") }}
        <select v-model="groupBy" class="input !w-auto !py-1 !text-xs" :aria-label="t('tables.groupBy')">
          <option v-for="m in groupModes" :key="m.value" :value="m.value">{{ m.label }}</option>
        </select>
      </label>
    </div>

    <div class="border-b border-border px-5 py-2">
      <div class="flex flex-wrap items-center gap-3">
        <LabelFilterBar v-model="labelFilter" @manage="manageLabelsOpen = true" />
        <label class="ml-auto flex items-center gap-2 text-xs text-muted">
          <span class="sr-only">{{ t("tables.filterByCompany") }}</span>
          <input
            v-model="searchFilter"
            class="input !w-56 !py-1.5 !text-xs"
            type="search"
            :placeholder="t('tables.companyNameOrTicker')"
            :aria-label="t('tables.filterByCompany')"
            data-testid="transaction-search"
          />
        </label>
      </div>
    </div>

    <!-- Notices -->
    <p v-if="notice" class="border-b border-border px-5 py-3 text-sm text-emerald">{{ notice }}</p>
    <p v-if="error"  class="border-b border-border px-5 py-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="px-5 py-6 text-sm text-muted">{{ t("tables.transactions.loading") }}</p>

    <template v-if="!loading && !error">
      <div v-if="transactions.length" class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-border text-left text-xs uppercase tracking-wide text-muted">
              <template v-for="col in sortableColumns" :key="col.key">
                <th
                  v-if="col.key === 'amount' && hasTaxRows"
                  data-testid="table-th-tax"
                  class="px-5 py-2.5 font-medium text-right"
                >{{ t("tables.col.tax") }}</th>
                <th
                  :data-testid="`table-th-${col.key}`"
                  class="px-5 py-2.5 font-medium"
                  :class="['price','fees','amount','quantity'].includes(col.key) ? 'text-right' : ''"
                >
                  <button
                    type="button"
                    class="inline-flex items-center gap-1 hover:text-text dark:hover:text-slate-100"
                    @click="toggleSort(col.key)"
                  >
                    {{ col.label }}
                    <span v-if="sortIndicator(col.key)" class="text-[10px]">{{ sortIndicator(col.key) }}</span>
                  </button>
                </th>
              </template>
              <!-- global-only: instrument currency badge -->
              <th v-if="mode === 'global'" class="px-5 py-2.5 font-medium text-xs">{{ t("tables.col.ccy") }}</th>
              <!--
                Actions stay pinned to the right edge (example-service parity, §57.2):
                the global table is 10–11 columns and used to push Edit/Labels/
                Delete off-screen behind overflow-x-auto. Opaque background +
                a 1px left separator, so the columns scrolling underneath never
                bleed through. z-30 (measured on app.example-service.ai) keeps the header
                above the body cells.
              -->
              <th
                class="sticky right-0 z-30 bg-white px-5 py-2.5 shadow-[-1px_0_0_0_#e2e8f0] dark:bg-slate-900 dark:shadow-[-1px_0_0_0_#334155]"
              ><span class="sr-only">{{ t("tables.actions") }}</span></th>
            </tr>
          </thead>

          <tbody v-for="g in groups" :key="g.label || 'all'" class="divide-y divide-slate-100 dark:divide-slate-800">
            <!-- Group header row -->
            <tr v-if="g.label" class="bg-surface-2/70 dark:bg-slate-800/40" data-testid="transactions-group-row">
              <td :colspan="colCount" class="px-5 py-2 text-xs font-semibold uppercase tracking-wide text-muted">
                {{ g.label }}
                <span class="ml-1 font-normal text-muted dark:text-muted">{{ g.items.length }}</span>
              </td>
            </tr>

            <!-- Data rows -->
            <tr v-for="tx in g.items" :key="tx.id" class="group hover:bg-surface-2 dark:hover:bg-slate-800/50">
              <!-- Date -->
              <td class="px-5 py-3 whitespace-nowrap text-muted">
                {{ mode === "global" ? formatDateTime(tx.executedAt) : formatDate(tx.executedAt) }}
              </td>

              <!-- Type pill -->
              <td class="px-5 py-3">
                <span class="rounded-full px-2 py-0.5 text-xs font-medium" :class="typeClass(tx.type)">
                  {{ typeLabel(tx.type) }}
                </span>
              </td>

              <!-- Symbol — §61.6: the shared identity block; the note and the
                   label chips are transaction-level, so they stay below it. -->
              <td class="px-5 py-3">
                <router-link :to="researchRoute(tx.instrumentSymbol, route.fullPath)" class="block">
                  <TickerBadge
                    :symbol="tx.instrumentSymbol"
                    :name="tx.instrumentName"
                    :country-code="tx.country"
                    :asset-type="tx.assetType"
                  />
                </router-link>
                <span v-if="txNotes(tx)" class="block text-[11px] font-normal text-amber-600 dark:text-amber-400" :title="txNotes(tx)">{{ t("tables.transactions.note") }}</span>
                <LabelChips v-if="tx.labels?.length" :labels="tx.labels" :max="3" class="mt-0.5" />
              </td>

              <!-- Portfolio (global only) -->
              <td v-if="mode === 'global'" class="px-5 py-3 text-muted">
                {{ tx.portfolioName || "—" }}
              </td>

              <!-- Quantity -->
              <td class="px-5 py-3 text-right tabular-nums">{{ formatNumber(tx.quantity) }}</td>

              <!-- Price. #272 (owner, 2026-12-14): a transaction price is market
                   data — it renders real values even while the mask is on. -->
              <td class="px-5 py-3 text-right tabular-nums">
                <DualCurrencyCell
                  :primary="tx.price"
                  :primary-currency="tx.instrumentCurrency ?? tx.currency"
                  :converted="tx.convertedPrice"
                  :display-currency="tx.displayCurrency"
                  market-price
                />
              </td>

              <!-- Fees -->
              <td class="px-5 py-3 text-right text-muted tabular-nums dark:text-slate-300">
                <FeeCell
                  :fees="tx.fees"
                  :fee-currency="tx.feeCurrency"
                  :fallback-currency="tx.currency"
                  :rate-source="tx.rateSource"
                  :converted-fees="tx.convertedFees"
                  :display-currency="tx.displayCurrency"
                />
              </td>

              <!-- Tax (shown for the current page when any DIVIDEND row has withholding tax) -->
              <td v-if="hasTaxRows" class="px-5 py-3 text-right tabular-nums">
                <template v-if="txTaxes(tx)">
                  <DualCurrencyCell
                    :primary="txTaxes(tx)"
                    :primary-currency="tx.instrumentCurrency ?? tx.currency"
                    :converted="undefined"
                    :display-currency="tx.displayCurrency"
                  />
                </template>
                <span v-else class="text-muted">—</span>
              </td>

              <!-- Amount. A transfer shows the quantity that changed custody, never a cash
                   figure — its `totalAmount` is a notional cost, and rendering it
                   as a payment would invent money that never moved. -->
              <td
                class="px-5 py-3 text-right font-medium tabular-nums"
                :class="isTransfer(tx.type)
                  ? 'text-violet-600 dark:text-violet-400'
                  : amountOf(tx) < 0 ? 'text-danger' : 'text-emerald'"
              >
                <span
                  v-if="isTransfer(tx.type)"
                  class="text-xs font-normal"
                  data-testid="transfer-moved-quantity"
                >{{ tx.quantity }} {{ tx.instrumentCurrency ?? tx.currency }}</span>
                <DualCurrencyCell
                  v-else
                  :primary="amountOf(tx)"
                  :primary-currency="tx.currency"
                  :converted="convertedAmountOf(tx)"
                  :display-currency="tx.displayCurrency"
                />
              </td>

              <!-- Instrument currency badge (global only) -->
              <td v-if="mode === 'global'" class="px-5 py-3 text-xs text-muted dark:text-muted">
                {{ tx.instrumentCurrency }}
              </td>

              <!-- Actions — sticky right, opaque so nothing shows through -->
              <td
                class="sticky right-0 z-10 bg-white px-5 py-3 shadow-[-1px_0_0_0_#e2e8f0] group-hover:bg-surface-2 dark:bg-slate-900 dark:shadow-[-1px_0_0_0_#334155] dark:group-hover:bg-slate-800"
              >
                <div class="flex justify-end gap-1">
                  <button v-if="!props.readonly" type="button" class="btn-ghost px-2 py-1 text-xs" :aria-label="t('tables.transactions.editTransaction')" @click="openEdit(tx)">{{ t("tables.transactions.edit") }}</button>
                  <button v-if="!props.readonly" type="button" class="btn-ghost px-2 py-1 text-xs" :aria-label="t('tables.transactions.setLabels')" @click="openLabelPicker(tx, $event)">{{ t("tables.transactions.labels") }}</button>
                  <button
                    v-if="!props.readonly"
                    type="button"
                    class="btn-ghost px-2 py-1 text-xs text-danger hover:bg-red-50 dark:hover:bg-red-500/10"
                    :aria-label="t('tables.transactions.deleteTransaction')"
                    @click="openDelete(tx)"
                  >{{ t("tables.transactions.delete") }}</button>
                </div>
              </td>
            </tr>

            <!-- Group subtotal -->
            <tr v-if="g.label" class="border-t border-border bg-surface-2 font-medium">
              <td class="px-5 py-3 text-muted" :colspan="(mode === 'global' ? 7 : 6) + (hasTaxRows ? 1 : 0)">{{ t("tables.holdings.subtotal", { label: g.label }) }}</td>
              <td
                class="px-5 py-3 text-right font-medium tabular-nums"
                :class="groupSubtotal(g.items) < 0 ? 'text-danger' : 'text-emerald'"
              >
                {{ formatCurrency(groupSubtotal(g.items), g.items[0]?.displayCurrency) }}
              </td>
              <td v-if="mode === 'global'" class="px-5 py-3"></td>
              <td
                class="sticky right-0 z-10 bg-surface-2 px-5 py-3 shadow-[-1px_0_0_0_#e2e8f0] dark:bg-slate-800 dark:shadow-[-1px_0_0_0_#334155]"
              ></td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else class="px-5 py-6 text-sm text-muted">{{ t("tables.transactions.noFound") }}</p>

      <!-- Shared full paginator (both modes) -->
      <div v-if="transactions.length" class="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3">
        <p class="text-sm text-muted">
          {{ t("tables.rangeOf", { start: (page - 1) * pageSize + 1, end: Math.min(page * pageSize, total), total }) }}
        </p>
        <div class="flex items-center gap-4">
          <label class="flex items-center gap-2 text-sm text-muted">
            {{ t("tables.rowsPerPage") }}
            <select class="input py-1" :value="pageSize" :aria-label="t('tables.rowsPerPage')" @change="onPageSizeChange">
              <option v-for="s in pageSizes" :key="s" :value="s">{{ t("tables.perPage", { count: s }) }}</option>
            </select>
          </label>
          <nav :aria-label="t('tables.pagination')" class="flex items-center gap-1">
            <button type="button" class="btn-ghost px-2 py-1 text-xs" :aria-label="t('tables.firstPage')"    :disabled="page <= 1"           @click="goToPage(1)">«</button>
            <button type="button" class="btn-ghost px-2 py-1 text-xs" :aria-label="t('tables.previousPage')" :disabled="page <= 1"           @click="goToPage(page - 1)">‹</button>
            <button
              v-for="n in pageNumbers()" :key="n" type="button"
              class="btn-ghost px-2 py-1 text-xs"
              :class="n === page ? 'bg-slate-900 text-white dark:bg-slate-700' : ''"
              :aria-current="n === page ? 'page' : undefined"
              :disabled="n === '…'"
              @click="goToPage(Number(n))"
            >{{ n }}</button>
            <button type="button" class="btn-ghost px-2 py-1 text-xs" :aria-label="t('tables.nextPage')"  :disabled="page >= totalPages" @click="goToPage(page + 1)">›</button>
            <button type="button" class="btn-ghost px-2 py-1 text-xs" :aria-label="t('tables.lastPage')"  :disabled="page >= totalPages" @click="goToPage(totalPages)">»</button>
          </nav>
        </div>
      </div>
    </template>

    <!-- Modals -->
    <EditTransactionModal v-if="!props.readonly" :open="!!editing" :transaction="editing" @close="editing = null" @saved="onEditSaved" />
    <ConfirmDeleteModal v-if="!props.readonly"
      :open="!!deleteTarget"
      :message="t('tables.transactions.deleteConfirm')"
      :busy="deleteBusy"
      :error="deleteError"
      @close="deleteTarget = null"
      @confirm="submitDelete"
    />

    <LabelManagerDialog :open="manageLabelsOpen" @close="manageLabelsOpen = false" />

    <LabelPickerPopover v-if="!props.readonly && pickerTx"
      :open="pickerOpen"
      :entity-id="pickerTx.id"
      :entity-kind="pickerKind"
      :portfolio-id="pickerTx.portfolioId"
      :current-labels="(pickerTx as PortfolioTx).labels ?? []"
      :trigger="pickerTrigger"
      @close="onPickerClosed"
      @saved="onPickerSaved"
    />
  </div>
</template>
