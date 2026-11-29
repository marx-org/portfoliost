/**
 * §294 — presentation-only view models for the dividend stock card.
 *
 * These are NOT API response types: the container maps already-supported
 * existing values (quote, profile, dividends) into these shapes and leaves the
 * review/safety/fair-value signals null until a real review source exists. The
 * UI phase ships no synthetic analyst figures — an absent signal renders
 * "Not available", never a guessed number.
 */
import type { CurrencySource } from "@/utils/instrumentCurrency"

export type ReviewBasis = "TTM" | "forward"

export interface ReviewIdentity {
  /** ISO date the review was authored. */
  date: string
  author: string
  methodology: string
  basis: ReviewBasis
}

export interface SafetySignal {
  rating: string
  explanation: string
}

export interface ValuationSignal {
  fairValue: number
  currency: string
}

export interface SnapshotModel {
  symbol: string
  name?: string | null
  /** Current market price, or null when no quote is available. */
  price: number | null
  currency: string | null
  currencySource?: CurrencySource | null
  /** Quote timestamp (epoch ms), distinct from any review date. */
  marketTimestamp: number | null
  review: ReviewIdentity | null
  safety: SafetySignal | null
  valuation: ValuationSignal | null
}

export interface SnapshotTile {
  key: string
  label: string
  value: string
  hint?: string
  unavailable: boolean
}

export interface ReviewVersion {
  date: string
  author: string
  fairValue: number
  currency: string
  safetyRating: string
  safetyExplanation: string
}

export interface ReviewDelta {
  changed: boolean
  date: string
  author: string
  previousFairValue: number
  currentFairValue: number
  currency: string
  absoluteDelta: number
  percentDelta: number | null
  previousSafety: string
  currentSafety: string
  safetyChanged: boolean
}

/** A review older than this warns (§294: reviews older than 365 days warn). */
export const REVIEW_STALE_DAYS = 365

const DAY_MS = 86_400_000

export interface Staleness {
  ageDays: number | null
  stale: boolean
}

/**
 * Age of a review against an explicit clock. A missing/invalid review date has
 * no age and is not "stale" by age — the caller shows "Not reviewed" instead.
 */
export function reviewStaleness(
  review: Pick<ReviewIdentity, "date"> | null,
  now: number,
): Staleness {
  if (!review) return { ageDays: null, stale: false }
  const then = new Date(review.date).getTime()
  if (Number.isNaN(then)) return { ageDays: null, stale: false }
  const ageDays = Math.floor((now - then) / DAY_MS)
  return { ageDays, stale: ageDays > REVIEW_STALE_DAYS }
}

/**
 * The evidence tab a signal links to. Safety/quality evidence lives beside the
 * financial overview, valuation beside the valuation tab, and yield beside the
 * dividend policy — never a fabricated "sources" page.
 */
export function targetEvidenceTab(key: "safety" | "valuation" | "yield"): string {
  switch (key) {
    case "safety":
      return "research-div-financial-overview"
    case "valuation":
      return "research-div-valuation"
    case "yield":
      return "research-div-dividend-policy"
  }
}

export interface SnapshotTileOptions {
  t: (key: string, params?: Record<string, unknown>) => string
  money: (value: number | null | undefined, currency: string | null | undefined) => string
  percent: (value: number | null | undefined) => string
  now: number
}

/**
 * The Snapshot tiles, in display order. Every tile is explicit about whether it
 * is backed by data: `unavailable` tiles carry the "Not available" copy rather
 * than a zero or a guess.
 */
export function buildSnapshotTiles(model: SnapshotModel, opts: SnapshotTileOptions): SnapshotTile[] {
  const { t, money, percent, now } = opts
  const tiles: SnapshotTile[] = []

  tiles.push({
    key: "price",
    label: t("research.divSnapshotPrice"),
    value: model.price == null ? t("research.notAvailable") : money(model.price, model.currency),
    hint:
      model.marketTimestamp == null
        ? undefined
        : t("research.divSnapshotMarketAsOf", { date: new Date(model.marketTimestamp).toISOString() }),
    unavailable: model.price == null,
  })

  const staleness = reviewStaleness(model.review, now)
  tiles.push({
    key: "review",
    label: t("research.divSnapshotReview"),
    value: model.review ? model.review.date : t("research.notReviewed"),
    hint: model.review
      ? staleness.stale
        ? t("research.divReviewStale", { days: staleness.ageDays })
        : t("research.divReviewFresh", { days: staleness.ageDays })
      : undefined,
    unavailable: !model.review,
  })

  tiles.push({
    key: "basis",
    label: t("research.divSnapshotBasis"),
    value: model.review ? model.review.basis : t("research.notAvailable"),
    unavailable: !model.review,
  })

  tiles.push({
    key: "safety",
    label: t("research.divSnapshotSafety"),
    value: model.safety ? model.safety.rating : t("research.notAvailable"),
    hint: model.safety?.explanation,
    unavailable: !model.safety,
  })

  if (model.valuation) {
    const { fairValue, currency } = model.valuation
    const delta = model.price == null ? null : fairValue - model.price
    const pct = model.price ? (delta! / model.price) * 100 : null
    tiles.push({
      key: "valuation",
      label: t("research.divSnapshotFairValue"),
      value: money(fairValue, currency),
      hint:
        delta == null
          ? undefined
          : t("research.divSnapshotUpside", { value: percent(pct) }),
      unavailable: false,
    })
  } else {
    tiles.push({
      key: "valuation",
      label: t("research.divSnapshotFairValue"),
      value: t("research.notAvailable"),
      unavailable: true,
    })
  }

  return tiles
}

/**
 * Compare two review versions. Returns null when there is no earlier version —
 * the caller then shows an honest empty panel, never a fabricated "update".
 */
export function formatReviewDelta(
  previous: ReviewVersion | null,
  current: ReviewVersion,
): ReviewDelta | null {
  if (!previous) return null
  const absoluteDelta = current.fairValue - previous.fairValue
  const percentDelta = previous.fairValue !== 0 ? (absoluteDelta / previous.fairValue) * 100 : null
  const safetyChanged = previous.safetyRating !== current.safetyRating
  return {
    changed: absoluteDelta !== 0 || safetyChanged,
    date: current.date,
    author: current.author,
    previousFairValue: previous.fairValue,
    currentFairValue: current.fairValue,
    currency: current.currency,
    absoluteDelta,
    percentDelta,
    previousSafety: previous.safetyRating,
    currentSafety: current.safetyRating,
    safetyChanged,
  }
}