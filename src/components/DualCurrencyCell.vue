<script setup lang="ts">
import { computed } from "vue"
import { formatCurrency, formatPrice } from "@/utils/format"

/**
 * Shows a primary value in its native currency; if the display/base currency
 * differs, shows the converted amount underneath in smaller muted text.
 *
 * Usage:
 *   <DualCurrencyCell
 *     :primary="tx.price"
 *     :primary-currency="tx.instrumentCurrency"
 *     :converted="tx.convertedPrice"
 *     :display-currency="tx.displayCurrency"
 *   />
 */
const props = defineProps<{
  /** Value in the native/instrument currency */
  primary: number | null | undefined
  /** ISO 4217 code for the primary value (e.g. "PLN") */
  primaryCurrency: string | null | undefined
  /** Value already converted to the portfolio base/display currency */
  converted?: number | null
  /** ISO 4217 code for the display currency (e.g. "USD") */
  displayCurrency?: string | null
  /** #272 (owner, 2026-12-14) — this value is a per-unit PRICE (market data):
   * it renders real values even while the anonymize mask is on. Set this for
   * price columns; leave it off for amounts, values and cost bases, which are
   * portfolio figures and stay masked. */
  marketPrice?: boolean
}>()

const primaryCcy = computed(() => (props.primaryCurrency || "").toUpperCase())
const displayCcy = computed(() => (props.displayCurrency || "").toUpperCase())

/** Prices bypass the mask; every other currency value goes through the gate. */
const fmt = computed(() => (props.marketPrice ? formatPrice : formatCurrency))

/** Show the secondary row only when currencies genuinely differ */
const showConverted = computed(
  () =>
    primaryCcy.value !== displayCcy.value &&
    props.converted != null &&
    !Number.isNaN(props.converted),
)
</script>

<template>
  <span class="inline-flex flex-col items-end leading-tight">
    <span class="tabular-nums">{{ fmt(primary, primaryCcy) }}</span>
    <span
      v-if="showConverted"
      class="tabular-nums text-[11px] text-muted dark:text-muted"
    >
      {{ fmt(converted, displayCcy) }}
    </span>
  </span>
</template>
