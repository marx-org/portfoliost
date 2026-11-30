import { requireAuth } from "../lib/auth.js"
import { loadRaw, loadUniverse } from "../lib/data.js"
import { uuid, nowIso } from "../lib/http.js"
import {
  labelsForIds,
  setWatchlistItemLabels,
  watchlistItemLabelIds,
} from "../labels.js"

const watchlists = new Map()
let baseSeeded = false

/** Attach resolved label objects to each item (matches the real API shape). */
function hydrate(wl) {
  if (!wl || !Array.isArray(wl.items)) return wl
  return {
    ...wl,
    items: wl.items.map((item) => {
      const { labelIds, ...rest } = item
      return { ...rest, labels: labelsForIds(watchlistItemLabelIds(item.id)) }
    }),
  }
}

/** Seed the item-label map from the raw fixture's `labelIds` once per process. */
function seedBaseLabels() {
  if (baseSeeded) return
  baseSeeded = true
  const base = loadRaw("watchlists.json")
  if (!Array.isArray(base)) return
  for (const wl of base) {
    for (const item of wl.items ?? []) {
      if (Array.isArray(item.labelIds) && item.labelIds.length) {
        setWatchlistItemLabels(item.id, item.labelIds)
      }
    }
  }
}

export function register(app) {
  app.get("/api/watchlists", (ctx) => {
    if (!requireAuth(ctx)) return
    seedBaseLabels()
    const base = loadRaw("watchlists.json") ?? []
    ctx.res.json(base.concat([...watchlists.values()]).map(hydrate))
  })

  app.post("/api/watchlists", (ctx) => {
    if (!requireAuth(ctx)) return
    const { name, description } = ctx.body || {}
    if (!name) return ctx.res.status(422).json({ error: "ValidationError", message: "name is required" })
    const wl = { id: uuid(), name, description: description ?? null, createdAt: nowIso(), updatedAt: nowIso(), items: [] }
    watchlists.set(wl.id, wl)
    ctx.res.status(201).json(hydrate(wl))
  })

  function find(id) {
    const base = loadRaw("watchlists.json")
    if (Array.isArray(base)) {
      const existing = base.find((w) => w.id === id)
      if (existing) return existing
    }
    return watchlists.get(id)
  }

  app.get("/api/watchlists/:id", (ctx) => {
    if (!requireAuth(ctx)) return
    seedBaseLabels()
    const wl = find(ctx.params.id)
    if (!wl) return ctx.res.status(404).json({ error: "NotFound", message: "Watchlist not found" })
    ctx.res.json(hydrate(wl))
  })

  app.patch("/api/watchlists/:id", (ctx) => {
    if (!requireAuth(ctx)) return
    const wl = find(ctx.params.id)
    if (!wl) return ctx.res.status(404).json({ error: "NotFound", message: "Watchlist not found" })
    const { name, description } = ctx.body || {}
    if (name !== undefined) wl.name = name
    if (description !== undefined) wl.description = description
    wl.updatedAt = nowIso()
    ctx.res.json(hydrate(wl))
  })

  app.delete("/api/watchlists/:id", (ctx) => {
    if (!requireAuth(ctx)) return
    watchlists.delete(ctx.params.id)
    ctx.res.status(204).end()
  })

  app.post("/api/watchlists/:id/items", (ctx) => {
    if (!requireAuth(ctx)) return
    const wl = find(ctx.params.id)
    if (!wl) return ctx.res.status(404).json({ error: "NotFound", message: "Watchlist not found" })
    const { symbol } = ctx.body || {}
    const universe = loadUniverse()
    const inst = universe.find((u) => u.symbol === String(symbol).toUpperCase())
    if (!inst) return ctx.res.status(422).json({ error: "ValidationError", message: `Unknown symbol ${symbol}` })
    if (!Array.isArray(wl.items)) wl.items = []
    if (!wl.items.some((i) => i.symbol === inst.symbol)) {
      wl.items.push({ id: uuid(), symbol: inst.symbol, name: inst.name, assetType: inst.type, addedAt: nowIso(), labels: [] })
    }
    wl.updatedAt = nowIso()
    ctx.res.status(201).json(hydrate(wl))
  })

  app.delete("/api/watchlists/:id/items/:symbol", (ctx) => {
    if (!requireAuth(ctx)) return
    const wl = find(ctx.params.id)
    if (!wl) return ctx.res.status(404).json({ error: "NotFound", message: "Watchlist not found" })
    const symbol = ctx.params.symbol.toUpperCase()
    if (Array.isArray(wl.items)) wl.items = wl.items.filter((i) => i.symbol !== symbol)
    wl.updatedAt = nowIso()
    ctx.res.json(hydrate(wl))
  })

  app.put("/api/watchlists/:id/items/:symbol/labels", (ctx) => {
    if (!requireAuth(ctx)) return
    const wl = find(ctx.params.id)
    if (!wl) return ctx.res.status(404).json({ error: "NotFound", message: "Watchlist not found" })
    const symbol = ctx.params.symbol.toUpperCase()
    const item = Array.isArray(wl.items) ? wl.items.find((i) => i.symbol === symbol) : undefined
    if (!item) return ctx.res.status(404).json({ error: "NotFound", message: "Watchlist item not found" })
    const labelIds = ctx.body?.labelIds ?? []
    setWatchlistItemLabels(item.id, labelIds)
    wl.updatedAt = nowIso()
    ctx.res.json(hydrate(wl))
  })
}