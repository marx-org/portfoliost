import { defineStore } from "pinia"
import { ref } from "vue"
import * as watchlistsApi from "@/api/watchlists"
import type { Watchlist, WatchlistItem } from "@/api/watchlists"

/**
 * Client-side filter (Feature #291): labels first (AND semantics — an item must
 * carry every selected label), then a free-text search over symbol and name.
 * Mirrors HoldingsTable's order (labels, then search).
 */
export function filterWatchlistItems(
  items: WatchlistItem[],
  labelIds: string[],
  query: string,
): WatchlistItem[] {
  const wanted = labelIds.filter(Boolean)
  const byLabel = wanted.length
    ? items.filter((item) => {
        const ids = new Set((item.labels ?? []).map((l) => l.id))
        return wanted.every((id) => ids.has(id))
      })
    : items
  const q = query.trim().toLowerCase()
  if (!q) return byLabel
  return byLabel.filter(
    (item) =>
      String(item.symbol ?? "").toLowerCase().includes(q) ||
      String(item.name ?? "").toLowerCase().includes(q),
  )
}

export const useWatchlistsStore = defineStore("watchlists", () => {
  const watchlists = ref<Watchlist[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function fetchAll(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      watchlists.value = await watchlistsApi.getWatchlists()
    } catch (err) {
      error.value = err instanceof Error ? err.message : "Failed to load watchlists"
      throw err
    } finally {
      loading.value = false
    }
  }

  async function create(name: string, description?: string): Promise<void> {
    const created = await watchlistsApi.createWatchlist(name, description)
    watchlists.value.push(created)
  }

  async function rename(id: string, patch: { name?: string; description?: string | null }): Promise<void> {
    const updated = await watchlistsApi.renameWatchlist(id, patch)
    const idx = watchlists.value.findIndex((w) => w.id === id)
    if (idx >= 0) watchlists.value[idx] = updated
  }

  async function remove(id: string): Promise<void> {
    await watchlistsApi.deleteWatchlist(id)
    watchlists.value = watchlists.value.filter((w) => w.id !== id)
  }

  async function addItem(id: string, symbol: string, name?: string, assetType?: string): Promise<void> {
    const updated = await watchlistsApi.addWatchlistItem(id, symbol, name, assetType)
    const idx = watchlists.value.findIndex((w) => w.id === id)
    if (idx >= 0) watchlists.value[idx] = updated
  }

  async function removeItem(id: string, symbol: string): Promise<void> {
    const updated = await watchlistsApi.removeWatchlistItem(id, symbol)
    const idx = watchlists.value.findIndex((w) => w.id === id)
    if (idx >= 0) watchlists.value[idx] = updated
  }

  async function setItemLabels(id: string, symbol: string, labelIds: string[]): Promise<void> {
    const updated = await watchlistsApi.setItemLabels(id, symbol, labelIds)
    const idx = watchlists.value.findIndex((w) => w.id === id)
    if (idx >= 0) watchlists.value[idx] = updated
  }

  function itemsFor(watchlist: Watchlist, labelIds: string[], query: string): WatchlistItem[] {
    return filterWatchlistItems(watchlist.items ?? [], labelIds, query)
  }

  return {
    watchlists,
    loading,
    error,
    fetchAll,
    create,
    rename,
    remove,
    addItem,
    removeItem,
    setItemLabels,
    itemsFor,
  }
})