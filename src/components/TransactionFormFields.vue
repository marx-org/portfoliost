<script setup lang="ts">
import { computed } from "vue"
import { useI18n } from "vue-i18n"
import FeeFields from "@/components/FeeFields.vue"
import FxRateFields from "@/components/FxRateFields.vue"
import CurrencySelect from "@/components/CurrencySelect.vue"
import { formatCurrency, normalizeCurrency } from "@/utils/format"
import { useCurrenciesStore } from "@/stores/currencies"
import { useTransactionForm, type TransactionFormFields } from "@/composables/useTransactionForm"

const { t } = useI18n()

export interface TransactionFormModel extends TransactionFormFields {
  date: string
  type?: "BUY" | "SELL" | "DIVIDEND"
}

const props = withDefaults(defineProps<{
  symbol: string
  name: string
  assetType?: string
  country?: string
  marketPrice: number | null
  priceAsOfLabel: string
  priceLoading?: boolean
  targetCurrency: string | null
  txCurrency: string
  testid: string
  showType?: boolean
  showHeader?: boolean
  showViewChart?: boolean
}>(), {
  showHeader: true,
  showViewChart: true,
})

const model = defineModel<TransactionFormModel>("form", { required: true })
const emit = defineEmits<{
  (e: "view-chart"): void
  (e: "price-input"): void
  (e: "submit"): void
  (e: "update:tx-currency", v: string): void
}>()

const currenciesStore = useCurrenciesStore()
if (!currenciesStore.loaded) void currenciesStore.load()

const paymentCurrency = computed<string | null>(() => props.targetCurrency)

/**
 * §263 — the transaction currency, resolved through the same test the formatter
 * uses (§66.2), so a value that is not an ISO code can never reach the label, the
 * totals or the API. Empty is a real state here: an instrument whose record has
 * `currency: null` has no currency to inherit, and guessing one is exactly what
 * §66.2 forbids. The picker below is the user's only way to supply it, and
 * `currencyOk` is what the host dialog's submit button is gated on.
 */
const txCcy = computed(() => normalizeCurrency(props.txCurrency) ?? "")
const currencyOk = computed(() => txCcy.value !== "")
const priceLabel = computed(() =>
  currencyOk.value ? t("fields.pricePerShare", { ccy: txCcy.value }) : t("fields.pricePerShareNoCcy"),
)

const tf = useTransactionForm(
  computed(() => model.value),
  paymentCurrency,
  txCcy,
)
import TickerBadge from "@/components/TickerBadge.vue"
</script>

<template>
  <form @submit.prevent="emit('submit')">
    <div :data-testid="`${testid}-fields`">
      <div v-if="showHeader !== false" class="mb-4 flex items-center gap-3 rounded-xl bg-surface-2 p-3 dark:bg-slate-800/50">
        <!-- §61.9 — the shared identity block. It no longer defaults a missing
             country to "US": `tickerDetails` omits the part it does not know.
             §85.2 — the badge is a research link. Inside a dialog it emits
             `view-chart` rather than being a `router-link`, so the host closes
             first and the research page is not left under a live overlay. That
             is also what gives EditPositionDialog — which passes
             `showViewChart=false` and so renders no button — its only route
             into research. Same event as the "View chart" button below: one
             code path, two triggers. -->
        <TickerBadge
          size="lg"
          :symbol="symbol"
          :name="name"
          :country-code="country"
          :asset-type="assetType"
          class="cursor-pointer"
          @click="emit('view-chart')"
        />
        <div class="flex-1">
        </div>
        <div class="text-right">
          <button v-if="showViewChart !== false" type="button" class="text-xs text-accent-text hover:underline" @click="emit('view-chart')">{{ t("fields.viewChart") }}</button>
          <p class="text-sm font-medium tabular-nums text-text">
            <span v-if="priceLoading" class="inline-block h-4 w-16 animate-pulse rounded bg-border dark:bg-slate-700" />
            <template v-else>{{ marketPrice != null ? formatCurrency(marketPrice, txCcy) : "—" }}</template>
            <span class="block text-xs font-normal text-muted">{{ priceAsOfLabel }}</span>
          </p>
        </div>
      </div>

      <div v-if="showType" class="mb-4 grid grid-cols-2 gap-4">
        <div>
          <label :for="`${testid}-date`" class="mb-1 block text-sm text-muted">{{ t("fields.date") }}</label>
          <input
            :id="`${testid}-date`"
            v-model="model.date"
            type="date"
            required
            class="input"
            :data-testid="`${testid}-date`"
          />
        </div>
        <div>
          <label :for="`${testid}-type`" class="mb-1 block text-sm text-muted">{{ t("fields.type") }}</label>
          <select :id="`${testid}-type`" v-model="model.type" class="input" :data-testid="`${testid}-type`">
            <option value="BUY">{{ t("tables.holdings.buy") }}</option>
            <option value="SELL">{{ t("tables.holdings.sell") }}</option>
          </select>
        </div>
      </div>
      <template v-else>
        <label :for="`${testid}-date`" class="mb-1 block text-sm text-muted">{{ t("fields.purchaseDate") }}</label>
        <input
          :id="`${testid}-date`"
          v-model="model.date"
          type="date"
          required
          class="input mb-4"
          :data-testid="`${testid}-date`"
        />
      </template>

      <div class="mb-4 grid grid-cols-2 gap-4">
        <div>
          <label :for="`${testid}-quantity`" class="mb-1 block text-sm text-muted">{{ t("fields.quantity") }}</label>
          <input
            :id="`${testid}-quantity`"
            v-model="model.quantity"
            type="number"
            min="0.000001"
            step="any"
            required
            class="input"
            :data-testid="`${testid}-quantity`"
          />
        </div>
        <div>
          <label :for="`${testid}-price`" class="mb-1 block text-sm text-muted">{{ priceLabel }}</label>
          <input
            :id="`${testid}-price`"
            v-model="model.price"
            type="number"
            min="0.001"
            step="any"
            required
            class="input"
            :data-testid="`${testid}-price`"
            @input="emit('price-input')"
          />
        </div>
      </div>

      <!-- §263 — the picker §66.2 assumed existed. A stock's transaction currency
           is its listing currency, which the dialogs derive from the instrument
           record; when that record has none, this select is the only input that
           can fill it. Options come from the /api/currencies registry (never a
           hardcoded list), and the hint is the plain-language replacement for the
           server's validator string that used to appear after a `currency: ""`
           POST. -->
      <label class="mb-4 flex flex-wrap items-center gap-2">
        <span class="text-sm text-muted">{{ t("fields.transactionCurrency") }}</span>
        <CurrencySelect
          :model-value="txCcy"
          :allow-empty="true"
          :empty-label="t('fields.currencyPick')"
          :aria-label="t('fields.transactionCurrency')"
          :testid="`${testid}-tx-currency`"
          @update:model-value="(v: string) => emit('update:tx-currency', normalizeCurrency(v) ?? '')"
        />
        <span v-if="!currencyOk" class="text-xs text-danger">{{ t("fields.currencyRequired") }}</span>
      </label>

      <label :for="`${testid}-fees`" class="mb-1 block text-sm text-muted">{{ t("fields.transactionFees") }}</label>
      <FeeFields
        v-model:fees="model.fees"
        v-model:fees-type="model.feesType"
        v-model:fee-currency="model.feeCurrency"
        :testid="testid"
        :input-id="`${testid}-fees`"
        class="mb-1"
      />

      <FxRateFields
        :leg="t('addPosition.legTransaction')"
        :from="txCcy"
        :to="paymentCurrency ?? ''"
        :hidden="!paymentCurrency || !currencyOk || paymentCurrency === txCcy"
        :date="model.date"
        v-model:rate-source="model.rateSource"
        v-model:rate="model.exchangeRate"
        :testid="`${testid}-fx`"
        @suggestion="tf.onTxSuggestion"
      />

      <FxRateFields
        :leg="t('addPosition.legFee')"
        :from="model.feeCurrency"
        :to="paymentCurrency ?? ''"
        :date="model.date"
        :hidden="model.feesType !== 'fixed' || !currencyOk || model.feeCurrency === txCcy || model.feeCurrency === paymentCurrency"
        v-model:rate-source="model.feeRateSource"
        v-model:rate="model.feeExchangeRate"
        :testid="`${testid}-fee-fx`"
        @suggestion="tf.onFeeSuggestion"
      />

      <dl class="mb-4 rounded-lg bg-surface-2 px-3 py-2 text-sm dark:bg-slate-800/50">
        <div class="flex items-center justify-between">
          <dt class="text-muted">{{ t("fields.sharesTimesPrice") }}</dt>
          <dd class="tabular-nums text-text">
            {{ formatCurrency(tf.positionCostUSD.value, tf.instrCcy.value) }}
            <template v-if="tf.txRateValue.value != null"> ≈ {{ formatCurrency(tf.positionCostConverted.value ?? 0, paymentCurrency ?? "") }}</template>
          </dd>
        </div>
        <div v-if="tf.feeValue.value > 0" class="mt-1 flex items-center justify-between">
          <dt class="text-muted">{{ t("fields.feeLabel", { ccy: model.feeCurrency }) }}</dt>
          <dd class="tabular-nums text-text">
            {{ formatCurrency(tf.feeValue.value, model.feeCurrency) }}
            <template v-if="tf.feeRateValue.value != null && model.feeCurrency !== txCurrency"> ≈ {{ formatCurrency(tf.feeInUsd.value ?? 0, txCurrency) }}</template>
          </dd>
        </div>
        <div class="mt-1 flex items-center justify-between border-t border-border pt-1 font-medium dark:border-slate-700">
          <dt class="text-text">{{ t("fields.totalCost") }}</dt>
          <dd class="tabular-nums text-text">
            {{ formatCurrency(tf.totalCost.value, tf.instrCcy.value) }}
            <template v-if="tf.totalCostConverted.value != null"> ≈ {{ formatCurrency(tf.totalCostConverted.value ?? 0, paymentCurrency ?? "") }}</template>
          </dd>
        </div>
      </dl>

      <slot name="footer" :total-cost="tf.totalCost.value" :fee-value="tf.feeValue.value" :fee-in-usd="tf.feeInUsd.value" :tx-rate="tf.txRateValue.value" :currency-ok="currencyOk" />
    </div>
  </form>
</template>