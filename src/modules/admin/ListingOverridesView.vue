<script setup lang="ts">
import { onMounted, ref } from "vue"
import { useI18n } from "vue-i18n"
import {
  createListingOverride,
  disableListingOverride,
  fetchListingOverrideHistory,
  fetchListingOverrides,
  previewListingOverride,
  updateListingOverride,
  type ListingOverride,
  type ListingOverrideHistoryEntry,
  type ListingOverridePreview,
} from "@/api/admin"

type OverrideForm = {
  ticker: string
  exchange: string
  quoteCurrency: string
  assetType: string
  status: "active" | "disabled"
  rationale: string
  provenance: string
}

const emptyForm = (): OverrideForm => ({
  ticker: "",
  exchange: "",
  quoteCurrency: "",
  assetType: "Stock",
  status: "active",
  rationale: "",
  provenance: "",
})

const { t } = useI18n()
const items = ref<ListingOverride[]>([])
const history = ref<ListingOverrideHistoryEntry[]>([])
const form = ref<OverrideForm>(emptyForm())
const search = ref("")
const status = ref<"" | "active" | "disabled">("")
const editingKey = ref<string | null>(null)
const selectedKey = ref<string | null>(null)
const loading = ref(true)
const saving = ref(false)
const error = ref<string | null>(null)
const formError = ref<string | null>(null)
const preview = ref<ListingOverridePreview | null>(null)
const previewError = ref<string | null>(null)

// #97 — show the upstream currency, conflict and precedence BEFORE saving, so
// an operator decides with the override's precedence over upstream in view.
async function refreshPreview() {
  const ticker = form.value.ticker.trim()
  const exchange = form.value.exchange.trim()
  if (!ticker || !exchange) {
    preview.value = null
    previewError.value = null
    return
  }
  try {
    preview.value = await previewListingOverride(ticker, exchange)
    previewError.value = null
  } catch (e) {
    preview.value = null
    previewError.value = e instanceof Error ? e.message : t("listingOverrides.previewError")
  }
}

async function load() {
  loading.value = true
  error.value = null
  try {
    const params: Record<string, string> = { per_page: "100" }
    if (search.value.trim()) params.search = search.value.trim()
    if (status.value) params.status = status.value
    items.value = (await fetchListingOverrides(params)).items
  } catch (e) {
    error.value = e instanceof Error ? e.message : t("listingOverrides.loadError")
  } finally {
    loading.value = false
  }
}

function edit(item: ListingOverride) {
  editingKey.value = item.listingKey
  form.value = {
    ticker: item.ticker,
    exchange: item.exchange,
    quoteCurrency: item.quoteCurrency,
    assetType: item.assetType,
    status: item.status,
    rationale: item.rationale,
    provenance: item.provenance,
  }
  formError.value = null
  void refreshPreview()
}

function resetForm() {
  editingKey.value = null
  form.value = emptyForm()
  formError.value = null
  preview.value = null
  previewError.value = null
}

async function save() {
  saving.value = true
  formError.value = null
  try {
    if (editingKey.value) await updateListingOverride(editingKey.value, form.value)
    else await createListingOverride(form.value)
    resetForm()
    await load()
  } catch (e) {
    formError.value = e instanceof Error ? e.message : t("listingOverrides.saveError")
  } finally {
    saving.value = false
  }
}

async function disable(item: ListingOverride) {
  if (item.status === "disabled" || !window.confirm(t("listingOverrides.disableConfirm", { key: item.listingKey }))) return
  try {
    await disableListingOverride(item.listingKey)
    await load()
    if (selectedKey.value === item.listingKey) await showHistory(item)
  } catch (e) {
    error.value = e instanceof Error ? e.message : t("listingOverrides.disableError")
  }
}

async function showHistory(item: ListingOverride) {
  selectedKey.value = item.listingKey
  try {
    history.value = (await fetchListingOverrideHistory(item.listingKey)).items
  } catch (e) {
    error.value = e instanceof Error ? e.message : t("listingOverrides.historyError")
  }
}

onMounted(load)
</script>

<template>
  <div class="space-y-5" data-testid="listing-overrides-view">
    <header class="page-header">
      <div>
        <p class="page-eyebrow"><span class="signal-dot" /> {{ t("listingOverrides.eyebrow") }}</p>
        <h1 class="page-title">{{ t("listingOverrides.title") }}</h1>
        <p class="page-description">{{ t("listingOverrides.description") }}</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn-secondary" data-testid="listing-overrides-new" @click="resetForm">{{ t("listingOverrides.newOverride") }}</button>
      </div>
    </header>

    <form class="card flex flex-wrap items-end gap-3 p-4" @submit.prevent="load">
      <div class="min-w-56 flex-1">
        <label for="listing-overrides-search" class="label">{{ t("listingOverrides.search") }}</label>
        <input id="listing-overrides-search" v-model="search" class="input" type="search" :placeholder="t('listingOverrides.searchPlaceholder')" data-testid="listing-overrides-search" />
      </div>
      <div>
        <label for="listing-overrides-status" class="label">{{ t("listingOverrides.status") }}</label>
        <select id="listing-overrides-status" v-model="status" class="input" data-testid="listing-overrides-status">
          <option value="">{{ t("listingOverrides.allStatuses") }}</option>
          <option value="active">{{ t("listingOverrides.active") }}</option>
          <option value="disabled">{{ t("listingOverrides.disabled") }}</option>
        </select>
      </div>
      <button type="submit" class="btn-primary" data-testid="listing-overrides-search-submit">{{ t("listingOverrides.search") }}</button>
    </form>

    <form class="card space-y-4 p-4" data-testid="listing-overrides-form" @submit.prevent="save">
      <div class="flex items-center justify-between">
        <h3 class="font-semibold text-text">{{ editingKey ? t("listingOverrides.editTitle", { key: editingKey }) : t("listingOverrides.addTitle") }}</h3>
        <button v-if="editingKey" type="button" class="btn-ghost text-sm" @click="resetForm">{{ t("listingOverrides.cancelEdit") }}</button>
      </div>
      <p v-if="formError" class="text-sm text-danger">{{ formError }}</p>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div><label for="override-ticker" class="label">{{ t("listingOverrides.ticker") }}</label><input id="override-ticker" v-model="form.ticker" class="input" required data-testid="override-ticker" @blur="refreshPreview" /></div>
        <div><label for="override-exchange" class="label">{{ t("listingOverrides.venue") }}</label><input id="override-exchange" v-model="form.exchange" class="input" required data-testid="override-exchange" @blur="refreshPreview" /></div>
        <div><label for="override-currency" class="label">{{ t("listingOverrides.quoteCurrency") }}</label><input id="override-currency" v-model="form.quoteCurrency" class="input" maxlength="3" required data-testid="override-currency" /></div>
        <div><label for="override-asset-type" class="label">{{ t("listingOverrides.assetType") }}</label><input id="override-asset-type" v-model="form.assetType" class="input" required data-testid="override-asset-type" /></div>
      </div>
      <div class="grid gap-3 sm:grid-cols-2">
        <div><label for="override-rationale" class="label">{{ t("listingOverrides.rationale") }}</label><textarea id="override-rationale" v-model="form.rationale" class="input min-h-20" required data-testid="override-rationale" /></div>
        <div><label for="override-provenance" class="label">{{ t("listingOverrides.provenance") }}</label><textarea id="override-provenance" v-model="form.provenance" class="input min-h-20" required data-testid="override-provenance" /></div>
      </div>
      <div v-if="preview" class="rounded border border-border p-3 text-xs" data-testid="listing-overrides-preview">
        <div class="font-semibold">{{ t("listingOverrides.precedence") }} <span class="text-accent-text">{{ preview.precedence }}</span></div>
        <div class="mt-1 flex flex-wrap gap-2">
          <span v-if="preview.upstreamPresent" class="rounded bg-amber-50 px-1.5 py-0.5 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">{{ preview.upstreamCurrency ? t("listingOverrides.upstreamRowCurrency", { currency: preview.upstreamCurrency }) : t("listingOverrides.upstreamRow") }}</span>
          <span v-else class="rounded bg-surface-2 px-1.5 py-0.5 text-muted">{{ t("listingOverrides.noUpstreamRow") }}</span>
          <span v-if="preview.tickerConflict" class="rounded bg-red-50 px-1.5 py-0.5 text-red-700 dark:bg-red-500/10 dark:text-red-300">{{ t("listingOverrides.tickerCollision") }}</span>
          <span v-if="preview.existingOverride" class="rounded bg-blue-50 px-1.5 py-0.5 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">{{ t("listingOverrides.existingOverride", { status: preview.existingOverride.status }) }}</span>
        </div>
        <p v-if="preview.upstreamPresent" class="mt-1 text-muted">{{ t("listingOverrides.previewNote") }}</p>
      </div>
      <div class="flex items-center justify-end gap-2">
        <button type="submit" class="btn-primary" :disabled="saving" data-testid="override-save">{{ saving ? t("listingOverrides.saving") : editingKey ? t("listingOverrides.saveChanges") : t("listingOverrides.addTitle") }}</button>
      </div>
    </form>

    <p v-if="error" class="text-sm text-danger">{{ error }}</p>
    <div v-if="loading" class="card p-6 text-sm text-muted">{{ t("listingOverrides.loading") }}</div>
    <div v-else class="card overflow-x-auto">
      <table class="min-w-full text-sm" data-testid="listing-overrides-table">
        <thead class="bg-surface-2 text-left"><tr><th class="px-4 py-3">{{ t("listingOverrides.colListing") }}</th><th class="px-4 py-3">{{ t("listingOverrides.colCurrency") }}</th><th class="px-4 py-3">{{ t("listingOverrides.colStatus") }}</th><th class="px-4 py-3">{{ t("listingOverrides.colSource") }}</th><th class="px-4 py-3 text-right">{{ t("listingOverrides.colActions") }}</th></tr></thead>
        <tbody>
          <tr v-for="item in items" :key="item.listingKey" class="border-t border-border">
            <td class="px-4 py-3"><div class="font-mono font-semibold">{{ item.listingKey }}</div><div class="text-xs text-muted">{{ item.assetType }}</div></td>
            <td class="px-4 py-3">{{ item.quoteCurrency }}</td>
            <td class="px-4 py-3"><span :class="item.status === 'active' ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted'">{{ item.status }}</span></td>
            <td class="px-4 py-3"><div class="space-y-1 text-xs"><span class="mr-2 rounded bg-blue-50 px-1.5 py-0.5 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">{{ item.precedence }}</span><span v-if="item.upstreamPresent" class="rounded bg-amber-50 px-1.5 py-0.5 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">{{ t("listingOverrides.upstreamRow") }}</span><span v-if="item.tickerConflict" class="ml-1 rounded bg-red-50 px-1.5 py-0.5 text-red-700 dark:bg-red-500/10 dark:text-red-300">{{ t("listingOverrides.tickerCollisionShort") }}</span></div></td>
            <td class="px-4 py-3 text-right"><button type="button" class="btn-ghost mr-1 text-xs" @click="edit(item)">{{ t("listingOverrides.edit") }}</button><button type="button" class="btn-ghost mr-1 text-xs" @click="showHistory(item)">{{ t("listingOverrides.history") }}</button><button type="button" class="btn-danger text-xs" :disabled="item.status === 'disabled'" @click="disable(item)">{{ t("listingOverrides.disable") }}</button></td>
          </tr>
          <tr v-if="items.length === 0"><td colspan="5" class="px-4 py-8 text-center text-muted">{{ t("listingOverrides.noOverrides") }}</td></tr>
        </tbody>
      </table>
    </div>

    <section v-if="selectedKey" class="card p-4" data-testid="listing-overrides-history">
      <div class="mb-3 flex items-center justify-between"><h3 class="font-semibold text-text">{{ t("listingOverrides.historyTitle", { key: selectedKey }) }}</h3><button type="button" class="btn-ghost text-sm" @click="selectedKey = null">{{ t("listingOverrides.close") }}</button></div>
      <div v-if="history.length === 0" class="text-sm text-muted">{{ t("listingOverrides.noHistory") }}</div>
      <ul v-else class="space-y-2 text-sm"><li v-for="entry in history" :key="entry.id" class="border-t border-border pt-2"><strong>{{ entry.action }}</strong> {{ t("listingOverrides.byActor", { actor: entry.actor }) }} <span class="text-muted">{{ entry.createdAt }}</span><div class="text-xs text-muted">{{ JSON.stringify(entry.snapshot) }}</div></li></ul>
    </section>
  </div>
</template>
