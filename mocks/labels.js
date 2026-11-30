import { requireAuth } from "./lib/auth.js"
import { uuid, nowIso } from "./lib/http.js"

const labels = new Map()
const transactionLabels = new Map()
const cashTransactionLabels = new Map()
const watchlistItemLabels = new Map()

// Demo labels seeded so the watchlist filter has something to show in the mock
// stack. Fixed ids let the raw watchlists.json fixture reference them.
const DEMO_LABELS = [
  { id: "11111111-1111-4111-8111-111111111111", name: "Long-term", color: "#10b981" },
  { id: "22222222-2222-4222-8222-222222222222", name: "Dividend", color: "#f59e0b" },
  { id: "33333333-3333-4333-8333-333333333333", name: "High growth", color: "#3b82f6" },
]
for (const label of DEMO_LABELS) labels.set(label.id, { ...label, createdAt: "2026-01-01T09:00:00.000Z" })

function ownedLabels(ids) {
  return ids.map((id) => labels.get(id)).filter(Boolean)
}

/** Resolve label ids to label objects, sorted by name (matches the real API). */
export function labelsForIds(ids) {
  return ownedLabels(ids).sort((a, b) => a.name.localeCompare(b.name))
}

export function setWatchlistItemLabels(itemId, ids) {
  watchlistItemLabels.set(itemId, [...ids])
  return labelsForIds(ids)
}

export function watchlistItemLabelIds(itemId) {
  return watchlistItemLabels.get(itemId) ?? []
}

function setLabels(map, entityId, ids) {
  map.set(entityId, [...ids])
  return ownedLabels(ids)
}

export function labelsForTransaction(id) {
  return ownedLabels(transactionLabels.get(id) ?? [])
}

export function labelsForCashTransaction(id) {
  return ownedLabels(cashTransactionLabels.get(id) ?? [])
}

export function matchesLabelFilter(id, raw) {
  const wanted = String(raw ?? "").split(",").map((value) => value.trim()).filter(Boolean)
  if (!wanted.length) return true
  const assigned = new Set(transactionLabels.get(id) ?? [])
  return wanted.every((labelId) => assigned.has(labelId))
}

export function matchesCashLabelFilter(id, raw) {
  const wanted = String(raw ?? "").split(",").map((value) => value.trim()).filter(Boolean)
  if (!wanted.length) return true
  const assigned = new Set(cashTransactionLabels.get(id) ?? [])
  return wanted.every((labelId) => assigned.has(labelId))
}

export function setTransactionLabels(id, ids) {
  return setLabels(transactionLabels, id, ids)
}

export function setCashTransactionLabels(id, ids) {
  return setLabels(cashTransactionLabels, id, ids)
}

export function register(app) {
  app.get("/api/labels", (ctx) => {
    if (!requireAuth(ctx)) return
    ctx.res.json([...labels.values()].sort((a, b) => a.name.localeCompare(b.name)))
  })

  app.post("/api/labels", (ctx) => {
    if (!requireAuth(ctx)) return
    const name = String(ctx.body?.name ?? "").trim()
    if (!name) return ctx.res.status(422).json({ error: "ValidationError", message: "name is required" })
    const label = { id: uuid(), name, color: ctx.body?.color ?? null, createdAt: nowIso() }
    labels.set(label.id, label)
    ctx.res.status(201).json(label)
  })

  app.patch("/api/labels/:id", (ctx) => {
    if (!requireAuth(ctx)) return
    const current = labels.get(ctx.params.id)
    if (!current) return ctx.res.status(404).json({ error: "NotFound", message: "Label not found" })
    const updated = { ...current, ...(ctx.body || {}) }
    labels.set(current.id, updated)
    ctx.res.json(updated)
  })

  app.delete("/api/labels/:id", (ctx) => {
    if (!requireAuth(ctx)) return
    if (!labels.delete(ctx.params.id)) return ctx.res.status(404).json({ error: "NotFound", message: "Label not found" })
    for (const map of [transactionLabels, cashTransactionLabels, watchlistItemLabels]) {
      for (const [entityId, ids] of map) map.set(entityId, ids.filter((id) => id !== ctx.params.id))
    }
    ctx.res.status(204).end()
  })

  app.post("/api/portfolios/:id/transactions/:transactionId/labels", (ctx) => {
    if (!requireAuth(ctx)) return
    ctx.res.json(setTransactionLabels(ctx.params.transactionId, ctx.body?.labelIds ?? []))
  })

  app.post("/api/portfolios/cash/transactions/:transactionId/labels", (ctx) => {
    if (!requireAuth(ctx)) return
    ctx.res.json(setCashTransactionLabels(ctx.params.transactionId, ctx.body?.labelIds ?? []))
  })
}
