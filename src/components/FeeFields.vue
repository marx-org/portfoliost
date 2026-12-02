<script setup lang="ts">
import { useI18n } from "vue-i18n"
import CurrencySelect from "@/components/CurrencySelect.vue"

const { t } = useI18n()

const props = defineProps<{
  fees: string | number
  feesType: "fixed" | "pct"
  feeCurrency: string
  testid?: string
  inputId?: string
}>()

const emit = defineEmits<{
  (e: "update:fees", v: number): void
  (e: "update:feesType", v: "fixed" | "pct"): void
  (e: "update:feeCurrency", v: string): void
  (e: "feeCurrencyChange"): void
}>()

function onFeesInput(ev: Event): void {
  emit("update:fees", Number((ev.target as HTMLInputElement).value) || 0)
}

function toggleType(): void {
  emit("update:feesType", props.feesType === "fixed" ? "pct" : "fixed")
}

const tid = props.testid ?? "fee-fields"
</script>

<template>
  <div>
    <div class="mb-1 flex gap-2">
      <div class="flex flex-1 items-center rounded-lg border border-border focus-within:border-blue-500 dark:border-slate-600">
        <template v-if="feesType === 'fixed'">
          <CurrencySelect
            :model-value="feeCurrency"
            :allow-empty="!feeCurrency"
            :empty-label="t('fields.currencyPick')"
            :aria-label="`${tid} fee currency`"
            :testid="`${tid}-fee-currency`"
            class="!rounded-l-lg !border-0 !border-r"
            @update:model-value="(v: string) => { if (v) { emit('update:feeCurrency', v); emit('feeCurrencyChange') } }"
          />
        </template>
        <span v-else class="pl-3 text-sm text-muted">%</span>
        <input
          :id="inputId"
          :value="fees"
          type="number"
          min="0"
          step="0.01"
          class="input !rounded-l-none !border-0 !ring-0 focus:ring-0"
          :data-testid="`${tid}-fees`"
          :aria-label="`${tid} fees amount`"
          @input="onFeesInput"
        />
      </div>
      <button
        type="button"
        class="btn-secondary shrink-0 text-sm"
        :class="feesType === 'pct' ? 'bg-border text-text dark:!bg-slate-600 dark:text-white' : ''"
        :data-testid="`${tid}-fees-toggle`"
        @click="toggleType"
      >
        {{ feesType === "fixed" ? t("fields.fixed") : t("fields.percent") }}
      </button>
    </div>
  </div>
</template>
