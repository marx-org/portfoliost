<script setup lang="ts">
import { computed, ref, watch } from "vue"
import { useI18n } from "vue-i18n"
import { useRoute, useRouter } from "vue-router"
import { i18n } from "@/i18n"
import { researchRoute } from "@/utils/research"
import {
  createPortfolioTransaction,
  deletePortfolioTransaction,
  getPortfolioTransactions,
  updatePortfolioPosition,
} from "@/api/portfolios"
import { usePortfolioStore } from "@/stores/portfolios"
import { formatCurrency, formatQuantity, normalizeCurrency } from "@/utils/format"
import { isRawValidatorMessage } from "@/utils/validationMessage"
import type { PortfolioPositions, PortfolioTransactionsPage } from "@/api/types"
import EditTransactionModal, { type EditTransaction } from "@/modules/portfolios/EditTransactionModal.vue"
import { useCurrenciesStore } from "@/stores/currencies"
import { useTargetCurrency } from "@/composables/useTargetCurrency"
import { useTransactionForm } from "@/composables/useTransactionForm"
import TransactionFormFields from "@/components/TransactionFormFields.vue"

type Tx = PortfolioTransactionsPage["items"][number]
type Position = PortfolioPositions[number]

const props = defineProps<{ open: boolean; portfolioId: string; position: Position | null }>()
const emit = defineEmits<{ (e: "close"): void; (e: "saved"): void }>()

const store = usePortfolioStore()
const currenciesStore = useCurrenciesStore()
const route = useRoute()
const router = useRouter()
const { t } = useI18n()

const transactions = ref<Tx[]>([])
const loading = ref(false)
const error = ref<string | null>(null)
const saving = ref(false)

/**
 * §263 — the transaction currency of the add-row form. It starts from the
 * position's own listing currency; when the instrument record has none, this is
 * empty, the picker in the shared form is the only way to fill it, and the
 * submit is gated on it. It is a ref rather than a derived value because the
 * user can override it, and both the FX math and the POST read the same one.
 */
const TX_CCY = ref("")

const newTx = ref({
  date: new Date().toISOString().slice(0, 10),
  type: "BUY" as "BUY" | "SELL",
  quantity: "",
  price: "",
  fees: "0",
  feesType: "fixed" as "fixed" | "pct",
  feeCurrency: "USD",
  feeRateSource: "automatic" as "automatic" | "manual",
  feeExchangeRate: "",
  rateSource: "automatic" as "automatic" | "manual",
  exchangeRate: "",
})

const portfolioStore = usePortfolioStore()
const targetCurrency = useTargetCurrency(
  computed(() =>
    portfolioStore.portfolios.find((p) => p.id === props.portfolioId)?.baseCurrency ?? null,
  ),
)

const tf = useTransactionForm(
  newTx,
  targetCurrency,
  computed(() => TX_CCY.value),
)

const editingTx = ref<EditTransaction | null>(null)

watch(
  () => props.open,
  async (open) => {
    if (!open || !props.position) return
    transactions.value = []
    error.value = null
    // §263 — resolve the currency once for the whole dialog: the math, the
    // picker and the POST all read TX_CCY. An instrument whose record declares
    // no currency leaves it empty (§66.2: never guess one), and the submit is
    // blocked until the user chooses.
    const ccy = normalizeCurrency(props.position.instrumentCurrency) ?? ""
    TX_CCY.value = ccy
    newTx.value = {
      date: new Date().toISOString().slice(0, 10),
      type: "BUY",
      quantity: "",
      price: "",
      fees: "0",
      feesType: "fixed",
      feeCurrency: ccy,
      feeRateSource: "automatic",
      feeExchangeRate: "",
      rateSource: "automatic",
      exchangeRate: "",
    }
    if (!currenciesStore.loaded) void currenciesStore.load()
    await load()
  },
)

async function load() {
  if (!props.position) return
  loading.value = true
  error.value = null
  try {
    const res = await getPortfolioTransactions(props.portfolioId, 1, 50, "date", "desc", props.position.id)
    transactions.value = res.items
    if (!res.items.length) {
      transactions.value = [
        {
          id: "synthetic",
          portfolioId: props.portfolioId,
          positionId: props.position.id,
          type: "BUY",
          instrumentSymbol: props.position.symbol,
          instrumentName: props.position.companyName,
          quantity: props.position.quantity,
          price: props.position.averageCostBasis ?? 0,
          fees: 0,
          totalAmount: (props.position.quantity ?? 0) * (props.position.averageCostBasis ?? 0),
          currency: props.position.instrumentCurrency ?? "",
          instrumentCurrency: props.position.instrumentCurrency ?? "",
          assetType: props.position.assetType ?? "STOCK",
          exchangeRate: 1,
          executedAt: props.position.openedAt ?? new Date().toISOString(),
          createdAt: props.position.openedAt ?? new Date().toISOString(),
          displayCurrency:
            store.portfolios.find((p) => p.id === props.portfolioId)?.baseCurrency ??
            props.position.instrumentCurrency ??
            "",
          convertedTotalAmount: (props.position.quantity ?? 0) * (props.position.averageCostBasis ?? 0),
          convertedPrice: props.position.averageCostBasis ?? 0,
          convertedFees: 0,
          convertedRealizedGainLoss: null,
        } as unknown as Tx,
      ]
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : t("editPosition.loadError")
  } finally {
    loading.value = false
  }
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString(i18n.global.locale.value === "pl" ? "pl-PL" : "en-US", { year: "numeric", month: "short", day: "numeric" })
}

function totalFor(tx: Tx): string {
  const qty = tx.quantity ?? 0
  const price = tx.price ?? 0
  const fees = tx.fees ?? 0
  const rate = tx.exchangeRate ?? 1
  const total = qty * price * rate + fees
  return formatCurrency(total, tx.currency || "")
}

function typeLabel(type: string): string {
  return type.charAt(0).toUpperCase() + type.slice(1).toLowerCase()
}

function isSynthetic(tx: Tx): boolean {
  return tx.id === "synthetic"
}

function openEditModal(tx: Tx) {
  if (isSynthetic(tx)) return
  editingTx.value = {
    id: tx.id,
    portfolioId: props.portfolioId,
    type: tx.type,
    instrumentSymbol: tx.instrumentSymbol,
    instrumentName: tx.instrumentName ?? "",
    assetType: tx.assetType ?? "STOCK",
    quantity: tx.quantity,
    price: tx.price,
    fees: tx.fees ?? 0,
    currency: tx.currency || "",
    executedAt: tx.executedAt,
    feeCurrency: tx.feeCurrency,
    rateSource: tx.rateSource,
    exchangeRate: tx.exchangeRate,
    feeRateSource: tx.feeRateSource,
    feeExchangeRate: tx.feeExchangeRate,
  }
}

function onEditSaved() {
  editingTx.value = null
  load()
}

async function removeRow(tx: Tx): Promise<void> {
  if (isSynthetic(tx)) return
  error.value = null
  try {
    await deletePortfolioTransaction(props.portfolioId, tx.id)
    transactions.value = transactions.value.filter((t) => t.id !== tx.id)
  } catch (err) {
    error.value = err instanceof Error ? err.message : t("editPosition.deleteError")
  }
}

const canAdd = computed(() => Number(newTx.value.quantity) > 0 && Number(newTx.value.price) > 0)

/** §263 — the API's zod sentence is a developer diagnostic, not feedback: name
 * the problem in the app's own words instead. */
function describeError(err: unknown, fallbackKey: string): string {
  if (err instanceof Error && isRawValidatorMessage(err.message)) return t("editPosition.invalidValuesError")
  return err instanceof Error ? err.message : t(fallbackKey)
}

async function addRow(): Promise<void> {
  if (!props.position || !canAdd.value) return
  const txCcy = normalizeCurrency(TX_CCY.value) ?? ""
  if (!txCcy) {
    // §263 — previously this POSTed `currency: ""` and the dialog showed the
    // server's zod sentence ("Too small: expected string to have exactly 3
    // characters"). The currency is now a required field of the form.
    error.value = t("editPosition.currencyRequired")
    return
  }
  const feeCcy = normalizeCurrency(newTx.value.feeCurrency) ?? ""
  saving.value = true
  error.value = null
  try {
    const input: Parameters<typeof createPortfolioTransaction>[1] = {
      type: newTx.value.type,
      symbol: props.position.symbol,
      quantity: Number(newTx.value.quantity),
      price: Number(newTx.value.price),
      currency: txCcy,
      fees: newTx.value.feesType === "pct" ? tf.feeValue.value : Number(newTx.value.fees) || 0,
      feesType: newTx.value.feesType,
    }
    if (newTx.value.feesType === "fixed" && feeCcy && feeCcy !== txCcy) {
      input.feeCurrency = feeCcy
      input.feeRateSource = newTx.value.feeRateSource
      if (newTx.value.feeRateSource === "manual" && newTx.value.feeExchangeRate) {
        input.feeExchangeRate = Number(newTx.value.feeExchangeRate)
      }
    }
    if (newTx.value.rateSource === "manual" && newTx.value.exchangeRate) {
      input.rateSource = "manual"
      input.exchangeRate = Number(newTx.value.exchangeRate)
    }
    const iso = new Date(newTx.value.date).toISOString()
    input.executedAt = iso

    // Optimistic push — row appears instantly while the server processes the request
    const provisionalId = `pending-${Date.now()}`
    transactions.value.push({
      id: provisionalId,
      type: input.type,
      quantity: input.quantity,
      price: input.price,
      currency: input.currency,
      fees: input.fees,
      feeCurrency: input.feeCurrency ?? input.currency,
      executedAt: iso,
    } as unknown as Tx)

    try {
      const created = await createPortfolioTransaction(props.portfolioId, input)
      // Swap provisional row with the confirmed server row
      const idx = transactions.value.findIndex((t) => t.id === provisionalId)
      if (idx !== -1) transactions.value.splice(idx, 1)
      transactions.value.push({ ...created, executedAt: iso })
      const position = props.position
      if (position) {
        const open = transactions.value.filter((t) => !isSynthetic(t) && t.type !== "SELL")
        const totalQty = open.reduce((s, t) => s + (t.quantity ?? 0), 0)
        const totalCost = open.reduce((s, t) => s + (t.quantity ?? 0) * (t.price ?? 0) + (t.fees ?? 0), 0)
        const avg = totalQty ? totalCost / totalQty : position.averageCostBasis
        await updatePortfolioPosition(props.portfolioId, position.id, {
          quantity: totalQty || position.quantity,
          averageCostBasis: avg,
          avgCostBasis: avg,
          instrumentAvgCostBasis: avg,
        })
      }
      newTx.value.quantity = ""
      newTx.value.price = ""
      newTx.value.fees = "0"
    } catch (err) {
      // Roll back the optimistic row on failure
      const idx = transactions.value.findIndex((t) => t.id === provisionalId)
      if (idx !== -1) transactions.value.splice(idx, 1)
      error.value = describeError(err, "editPosition.addError")
    } finally {
      saving.value = false
    }
  } catch (err) {
    error.value = describeError(err, "editPosition.addError")
    saving.value = false
  }
}

async function close() {
  emit("saved")
  await store.fetchPositions(props.portfolioId)
  emit("close")
}

/**
 * §85.2 — this dialog passes `showViewChart=false`, so it renders no "View
 * chart" button and had no route into research at all. The shared
 * `TransactionFormFields` badge emits `view-chart`; handling it here is what
 * turns that badge into the dialog's research affordance.
 *
 * Plain `emit("close")`, not `close()`: `close()` also emits `saved` and
 * refetches positions, which is the save-and-refresh path and does not belong
 * on a navigation. Read `route.fullPath` before closing — the route is the
 * page behind the modal either way, since opening a dialog does not navigate.
 */
function goResearch() {
  if (!props.position) return
  emit("close")
  router.push(researchRoute(props.position.symbol, route.fullPath))
}
</script>

<template>

  <div v-if="open && position" class="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 p-4 pt-16" @click.self="close">
    <div class="card max-h-[85vh] w-full max-w-4xl overflow-y-auto p-6" role="dialog" aria-modal="true" :aria-label="t('editPosition.aria', { symbol: position.symbol })">
      <div class="mb-4 flex items-center justify-between">
        <h3 class="text-base font-semibold">{{ t("editPosition.title", { symbol: position.symbol }) }}</h3>
        <button type="button" class="btn-ghost px-2 py-1" :aria-label="t('editPosition.closeModal')" @click="close">✕</button>
      </div>

      <p v-if="error" class="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-danger dark:bg-red-500/10 dark:text-red-400">{{ error }}</p>

      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-border text-left text-xs uppercase text-muted dark:border-slate-800 dark:text-muted">
              <th class="px-3 py-2 font-medium">{{ t("editPosition.date") }}</th>
              <th class="px-3 py-2 font-medium">{{ t("editPosition.type") }}</th>
              <th class="px-3 py-2 font-medium">{{ t("editPosition.qty") }}</th>
              <th class="px-3 py-2 font-medium">{{ t("editPosition.price") }}</th>
              <th class="px-3 py-2 font-medium">{{ t("editPosition.fees") }}</th>
              <th class="px-3 py-2 font-medium">{{ t("editPosition.totalCost") }}</th>
              <th class="px-3 py-2 text-right" colspan="2"></th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
            <tr v-if="loading"><td colspan="8" class="px-3 py-4 text-center text-muted">{{ t("editPosition.loading") }}</td></tr>
            <tr v-for="tx in transactions" :key="tx.id">
              <td class="px-3 py-2">
                <span class="text-sm text-text">{{ fmtDate(tx.executedAt) }}</span>
              </td>
              <td class="px-3 py-2 text-text">{{ typeLabel(tx.type) }}</td>
              <td class="px-3 py-2 tabular-nums text-text">{{ formatQuantity(tx.quantity) }}</td>
              <td class="px-3 py-2 tabular-nums text-text">{{ formatCurrency(tx.price, tx.currency || "") }}</td>
              <td class="px-3 py-2 tabular-nums text-text">{{ formatCurrency(tx.fees ?? 0, tx.feeCurrency || tx.currency || "") }}</td>
              <td class="px-3 py-2 text-right font-medium tabular-nums text-text">{{ totalFor(tx) }}</td>
              <td class="px-3 py-2 text-right">
                <button v-if="!isSynthetic(tx)" type="button" class="text-xs text-accent-text hover:underline" @click="openEditModal(tx)">{{ t("editPosition.edit") }}</button>
              </td>
              <td class="px-3 py-2 text-right">
                <button v-if="!isSynthetic(tx)" type="button" class="text-xs text-danger hover:underline" :aria-label="t('editPosition.deleteAria')" @click="removeRow(tx)">{{ t("editPosition.delete") }}</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="mt-4 rounded-xl border border-border bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
        <h4 class="mb-3 text-sm font-medium text-text dark:text-slate-300">{{ t("editPosition.addTransaction") }}</h4>
        <TransactionFormFields
          :symbol="position.symbol"
          :name="position.companyName ?? ''"
          :asset-type="position.assetType"
          :country="'US'"
          :market-price="position.currentPrice"
          :price-as-of-label="t('editPosition.currentPrice')"
          :target-currency="targetCurrency"
          :testid="'edit-position'"
          :show-type="true"
          :show-view-chart="false"
          v-model:form="newTx"
          v-model:tx-currency="TX_CCY"
          @submit="addRow"
          @view-chart="goResearch"
        >
          <template #footer="{ currencyOk }">
            <div class="mt-3 flex items-center justify-end">
              <button type="submit" class="btn-primary !px-4 !py-1.5 text-sm" :disabled="saving || !canAdd || !currencyOk">
                {{ saving ? t("editPosition.adding") : t("editPosition.addTransaction") }}
              </button>
            </div>
          </template>
        </TransactionFormFields>
      </div>

      <div class="mt-4 flex justify-end">
        <button type="button" class="btn-ghost" @click="close">{{ t("editPosition.close") }}</button>
      </div>
    </div>
  </div>

  <EditTransactionModal
    v-if="editingTx"
    :open="editingTx != null"
    :transaction="editingTx"
    @close="editingTx = null"
    @saved="onEditSaved"
  />
</template>
