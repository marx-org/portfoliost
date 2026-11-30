import { http } from "./client"
import type { components } from "../../generated/api-types"

export type Watchlist = components["schemas"]["Watchlist"]
export type WatchlistItem = components["schemas"]["WatchlistItem"]

export async function getWatchlists(): Promise<Watchlist[]> {
  return http.get<Watchlist[]>("/api/watchlists")
}

export async function getWatchlist(id: string): Promise<Watchlist> {
  return http.get<Watchlist>(`/api/watchlists/${id}`)
}

export async function createWatchlist(name: string, description?: string): Promise<Watchlist> {
  return http.post<Watchlist>("/api/watchlists", { name, description: description || undefined })
}

export async function renameWatchlist(
  id: string,
  patch: { name?: string; description?: string | null },
): Promise<Watchlist> {
  return http.patch<Watchlist>(`/api/watchlists/${id}`, patch)
}

export async function deleteWatchlist(id: string): Promise<void> {
  return http.delete<void>(`/api/watchlists/${id}`)
}

export async function addWatchlistItem(
  id: string,
  symbol: string,
  name?: string,
  assetType?: string,
): Promise<Watchlist> {
  return http.post<Watchlist>(`/api/watchlists/${id}/items`, { symbol, name, assetType })
}

export async function removeWatchlistItem(id: string, symbol: string): Promise<Watchlist> {
  return http.delete<Watchlist>(`/api/watchlists/${id}/items/${encodeURIComponent(symbol)}`)
}

export async function setItemLabels(
  id: string,
  symbol: string,
  labelIds: string[],
): Promise<Watchlist> {
  return http.put<Watchlist>(
    `/api/watchlists/${id}/items/${encodeURIComponent(symbol)}/labels`,
    { labelIds },
  )
}