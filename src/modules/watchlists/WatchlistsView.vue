<script setup lang="ts">
import { onMounted, reactive, ref } from "vue"
import { useI18n } from "vue-i18n"
import { useRoute } from "vue-router"
import { useWatchlistsStore } from "@/stores/watchlists"
import type { Watchlist, WatchlistItem } from "@/api/watchlists"
import { searchInstruments, type InstrumentSearchResult } from "@/api/instruments"
import type { Label } from "@/api/labels"
import InvestmentsTabs from "@/modules/portfolios/InvestmentsTabs.vue"
import TickerBadge from "@/components/TickerBadge.vue"
import LabelBadge from "@/components/LabelBadge.vue"
import LabelFilterBar from "@/components/LabelFilterBar.vue"
import LabelPickerPopover from "@/components/LabelPickerPopover.vue"
import { researchRoute } from "@/utils/research"
import type { TriggerRect } from "@/utils/popoverPosition"
import { triggerRectFromEvent } from "@/utils/popoverPosition"

const store = useWatchlistsStore()
const route = useRoute()
const { t } = useI18n()
const loading = ref(true)
const error = ref<string | null>(null)
const showCreate = ref(false)
const newName = ref("")
const newDescription = ref("")
const creating = ref(false)
const createError = ref<string | null>(null)

// Label filter (shared across watchlists) and per-watchlist text search.
const selectedLabelIds = ref<string[]>([])
const filterInputs = ref<Record<string, string>>({})

// Add-by-search state, keyed by watchlist id.
const searchInputs = ref<Record<string, string>>({})
const searchResults = ref<Record<string, InstrumentSearchResult[]>>({})
const searching = ref<Record<string, boolean>>({})
const itemErrors = ref<Record<string, string>>({})

// Rename dialog.
const renaming = ref<{ id: string; name: string; description: string } | null>(null)
const renameBusy = ref(false)
const renameError = ref<string | null>(null)

// Per-item label popover.
const labelPopover = reactive<{
  open: boolean
  watchlistId: string
  symbol: string
  currentLabels: Label[]
  trigger: TriggerRect | null
}>({ open: false, watchlistId: "", symbol: "", currentLabels: [], trigger: null })

onMounted(async () => {
  try {
    await store.fetchAll()
  } catch (err) {
    error.value = err instanceof Error ? err.message : t("watchlists.loadError")
  } finally {
    loading.value = false
  }
})

async function submitCreate() {
  if (!newName.value.trim()) return
  creating.value = true
  createError.value = null
  try {
    await store.create(newName.value.trim(), newDescription.value.trim() || undefined)
    newName.value = ""
    newDescription.value = ""
    showCreate.value = false
  } catch (err) {
    createError.value = err instanceof Error ? err.message : t("watchlists.createError")
  } finally {
    creating.value = false
  }
}

function openRename(wl: Watchlist) {
  renaming.value = { id: wl.id!, name: wl.name!, description: wl.description ?? "" }
  renameError.value = null
}

async function submitRename() {
  if (!renaming.value || !renaming.value.name.trim()) return
  renameBusy.value = true
  renameError.value = null
  try {
    await store.rename(renaming.value.id, {
      name: renaming.value.name.trim(),
      description: renaming.value.description.trim() || null,
    })
    renaming.value = null
  } catch (err) {
    renameError.value = err instanceof Error ? err.message : t("watchlists.renameError")
  } finally {
    renameBusy.value = false
  }
}

async function doSearch(wl: Watchlist) {
  const q = searchInputs.value[wl.id!]?.trim() ?? ""
  if (q.length < 2) {
    searchResults.value[wl.id!] = []
    return
  }
  searching.value[wl.id!] = true
  itemErrors.value[wl.id!] = ""
  try {
    const res = await searchInstruments(q)
    searchResults.value[wl.id!] = res.results
  } catch (err) {
    itemErrors.value[wl.id!] = err instanceof Error ? err.message : t("watchlists.addError")
  } finally {
    searching.value[wl.id!] = false
  }
}

async function selectResult(wl: Watchlist, result: InstrumentSearchResult) {
  searching.value[wl.id!] = true
  itemErrors.value[wl.id!] = ""
  try {
    await store.addItem(wl.id!, result.symbol, result.name, result.type)
    searchInputs.value[wl.id!] = ""
    searchResults.value[wl.id!] = []
  } catch (err) {
    itemErrors.value[wl.id!] = err instanceof Error ? err.message : t("watchlists.addError")
  } finally {
    searching.value[wl.id!] = false
  }
}

async function removeItem(wl: Watchlist, symbol: string) {
  itemErrors.value[wl.id!] = ""
  try {
    await store.removeItem(wl.id!, symbol)
  } catch (err) {
    itemErrors.value[wl.id!] = err instanceof Error ? err.message : t("watchlists.removeError")
  }
}

function openLabelPopover(wl: Watchlist, item: WatchlistItem, event: Event | undefined) {
  labelPopover.watchlistId = wl.id!
  labelPopover.symbol = item.symbol
  labelPopover.currentLabels = item.labels ?? []
  labelPopover.trigger = event ? triggerRectFromEvent(event.currentTarget) : null
  labelPopover.open = true
}

function onLabelsSaved(labels: Label[]) {
  const wl = store.watchlists.find((w) => w.id === labelPopover.watchlistId)
  const item = wl?.items?.find((i) => i.symbol === labelPopover.symbol)
  if (item) item.labels = labels
}

function itemsFor(wl: Watchlist): WatchlistItem[] {
  return store.itemsFor(wl, selectedLabelIds.value, filterInputs.value[wl.id!] ?? "")
}

async function deleteWatchlist(wl: Watchlist) {
  try {
    await store.remove(wl.id!)
  } catch (err) {
    error.value = err instanceof Error ? err.message : t("watchlists.deleteError")
  }
}
</script>

<template>
  <div>
    <div class="mb-6 flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-semibold">{{ t("watchlists.title") }}</h1>
        <p class="text-sm text-slate-500 dark:text-slate-400">{{ t("watchlists.count", { count: store.watchlists.length }) }}</p>
        <p class="text-sm text-slate-400 dark:text-slate-500">{{ t("watchlists.description") }}</p>
      </div>
      <button type="button" class="btn-primary" data-testid="watchlist-new" @click="showCreate = true">{{ t("watchlists.newWatchlist") }}</button>
    </div>

    <InvestmentsTabs />

    <p v-if="error" class="rounded-lg bg-red-50 dark:bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-400">{{ error }}</p>
    <p v-if="loading" class="text-sm text-slate-500 dark:text-slate-400">{{ t("watchlists.loading") }}</p>

    <div v-if="!loading && !error && store.watchlists.length" class="space-y-4">
      <LabelFilterBar v-model="selectedLabelIds" data-testid="watchlist-label-filter" />

      <div v-for="wl in store.watchlists" :key="wl.id!" class="card p-5" data-testid="watchlist-card" :data-watchlist-id="wl.id!">
        <div class="mb-3 flex items-center justify-between">
          <div>
            <h2 class="font-semibold text-slate-900 dark:text-slate-100" data-testid="watchlist-name">{{ wl.name }}</h2>
            <p v-if="wl.description" class="text-xs text-slate-500 dark:text-slate-400">{{ wl.description }}</p>
            <p class="text-xs text-slate-500 dark:text-slate-400">{{ t("watchlists.itemsCount", { count: wl.items!.length }) }}</p>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" class="btn-ghost text-xs" data-testid="watchlist-rename" @click="openRename(wl)">{{ t("watchlists.rename") }}</button>
            <button type="button" class="btn-ghost text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10" data-testid="watchlist-delete" @click="deleteWatchlist(wl)">{{ t("watchlists.delete") }}</button>
          </div>
        </div>

        <div class="mb-2">
          <input
            v-model="filterInputs[wl.id!]"
            type="text"
            class="input w-full"
            data-testid="watchlist-filter-search"
            :placeholder="t('watchlists.filterPlaceholder')"
            :aria-label="t('watchlists.filterAria')"
          />
        </div>

        <form class="mb-3 flex gap-2" @submit.prevent="doSearch(wl)">
          <input
            v-model="searchInputs[wl.id!]"
            type="text"
            class="input flex-1"
            data-testid="watchlist-search"
            :placeholder="t('watchlists.addSymbolPlaceholder', { name: wl.name })"
            :aria-label="t('watchlists.addSymbolAria')"
            @input="doSearch(wl)"
          />
          <button type="submit" class="btn-secondary" :disabled="searching[wl.id!]">
            {{ searching[wl.id!] ? t("watchlists.adding") : t("watchlists.add") }}
          </button>
        </form>
        <ul v-if="(searchResults[wl.id!] ?? []).length" class="mb-3 divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-700/60" data-testid="watchlist-search-results">
          <li v-for="result in searchResults[wl.id!]" :key="result.symbol">
            <button
              type="button"
              class="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50"
              data-testid="watchlist-search-result"
              @click="selectResult(wl, result)"
            >
              <TickerBadge :symbol="result.symbol" :name="result.name" />
              <span class="text-xs text-slate-400 dark:text-slate-500">{{ result.type }}</span>
            </button>
          </li>
        </ul>
        <p v-if="itemErrors[wl.id!]" class="mb-3 text-sm text-red-600 dark:text-red-400">{{ itemErrors[wl.id!] }}</p>

        <ul v-if="itemsFor(wl).length" class="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-700/60">
          <li v-for="item in itemsFor(wl)" :key="item.symbol" class="flex items-center gap-3 px-3 py-2" data-testid="watchlist-item" :data-symbol="item.symbol">
            <!-- A watchlist item stores no country or asset class, so the
                 badge degrades to logo + ticker + name (§61.9). -->
            <router-link
              :to="researchRoute(item.symbol, route.fullPath)"
              class="min-w-0 flex-1 hover:opacity-80"
            >
              <TickerBadge :symbol="item.symbol" :name="item.name" />
            </router-link>
            <div class="flex flex-wrap items-center gap-1" data-testid="watchlist-item-labels">
              <LabelBadge
                v-for="label in item.labels ?? []"
                :key="label.id"
                :label="label"
                class="cursor-pointer"
                @click="openLabelPopover(wl, item, $event)"
              />
              <button
                type="button"
                class="btn-ghost px-2 py-0.5 text-xs text-slate-500 dark:text-slate-400"
                data-testid="watchlist-item-label-add"
                :aria-label="t('watchlists.editLabels')"
                @click="openLabelPopover(wl, item, $event)"
              >
                {{ t("watchlists.editLabels") }}
              </button>
            </div>
            <button type="button" class="btn-ghost px-2 py-0.5 text-xs text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400" data-testid="watchlist-item-remove" @click="removeItem(wl, item.symbol)">
              {{ t("watchlists.remove") }}
            </button>
          </li>
        </ul>
        <p v-else class="text-sm text-slate-500 dark:text-slate-400">{{ t("watchlists.noItems") }}</p>
      </div>
    </div>

    <div v-else-if="!loading && !error" class="card flex flex-col items-center gap-3 p-10 text-center">
      <p class="font-medium text-slate-900 dark:text-slate-100">{{ t("watchlists.emptyTitle") }}</p>
      <p class="text-sm text-slate-500 dark:text-slate-400">{{ t("watchlists.emptyBody") }}</p>
      <button type="button" class="btn-primary" @click="showCreate = true">{{ t("watchlists.createFirst") }}</button>
    </div>

    <div v-if="showCreate" class="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 p-4 pt-24" @click.self="showCreate = false">
      <div class="card w-full max-w-md p-6" role="dialog" aria-modal="true" :aria-label="t('watchlists.createAria')">
        <h3 class="mb-4 text-base font-semibold">{{ t("watchlists.createTitle") }}</h3>
        <form @submit.prevent="submitCreate">
          <label for="watchlist-name" class="mb-1 block text-sm text-slate-600 dark:text-slate-300">{{ t("watchlists.name") }}</label>
          <input id="watchlist-name" v-model="newName" type="text" required class="input mb-4" :placeholder="t('watchlists.namePlaceholder')" />
          <label for="watchlist-description" class="mb-1 block text-sm text-slate-600 dark:text-slate-300">{{ t("watchlists.descriptionLabel") }}</label>
          <textarea id="watchlist-description" v-model="newDescription" rows="2" class="input mb-4" :placeholder="t('watchlists.optional')"></textarea>
          <p v-if="createError" class="mb-3 text-sm text-red-600 dark:text-red-400">{{ createError }}</p>
          <div class="flex justify-end gap-2">
            <button type="button" class="btn-ghost" @click="showCreate = false">{{ t("watchlists.cancel") }}</button>
            <button type="submit" class="btn-primary" :disabled="creating || !newName.trim()">
              {{ creating ? t("watchlists.creating") : t("watchlists.create") }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <div v-if="renaming" class="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 p-4 pt-24" @click.self="renaming = null">
      <div class="card w-full max-w-md p-6" role="dialog" aria-modal="true" :aria-label="t('watchlists.renameTitle')">
        <h3 class="mb-4 text-base font-semibold">{{ t("watchlists.renameTitle") }}</h3>
        <form @submit.prevent="submitRename">
          <label for="watchlist-rename-name" class="mb-1 block text-sm text-slate-600 dark:text-slate-300">{{ t("watchlists.name") }}</label>
          <input id="watchlist-rename-name" v-model="renaming.name" type="text" required class="input mb-4" />
          <label for="watchlist-rename-description" class="mb-1 block text-sm text-slate-600 dark:text-slate-300">{{ t("watchlists.descriptionLabel") }}</label>
          <textarea id="watchlist-rename-description" v-model="renaming.description" rows="2" class="input mb-4" :placeholder="t('watchlists.optional')"></textarea>
          <p v-if="renameError" class="mb-3 text-sm text-red-600 dark:text-red-400">{{ renameError }}</p>
          <div class="flex justify-end gap-2">
            <button type="button" class="btn-ghost" @click="renaming = null">{{ t("watchlists.cancel") }}</button>
            <button type="submit" class="btn-primary" :disabled="renameBusy || !renaming.name.trim()">
              {{ renameBusy ? t("watchlists.creating") : t("watchlists.save") }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <LabelPickerPopover
      :open="labelPopover.open"
      entity-kind="watchlist-item"
      :entity-id="labelPopover.symbol"
      :watchlist-id="labelPopover.watchlistId"
      :current-labels="labelPopover.currentLabels"
      :trigger="labelPopover.trigger"
      @close="labelPopover.open = false"
      @saved="onLabelsSaved"
    />
  </div>
</template>