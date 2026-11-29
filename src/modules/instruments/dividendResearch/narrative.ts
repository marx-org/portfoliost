/**
 * §294 — presentation-only helpers for the dividend narrative and archive tabs.
 *
 * Review text is versioned and dated. A section's copy is stored per locale so
 * a missing Polish translation is an explicit unavailable state, never a silent
 * English substitution. Source URLs are allowlisted (http/https only) so a
 * hostile `javascript:`/markup string can never execute.
 */

export type NarrativeSection = "quarter" | "thesis" | "risks" | "conclusion"
export type Locale = "en" | "pl"

export interface SectionCopy {
  en?: string
  pl?: string
  sourceUrl?: string
}

export interface ReviewConclusion {
  safetyRating: string
  valuation: string
  summary: string
}

export interface ReviewDoc {
  date: string
  author: string
  methodology: string
  sections: Partial<Record<NarrativeSection, SectionCopy>>
  conclusion: ReviewConclusion
}

export interface SectionContent {
  available: boolean
  text: string | null
  sourceUrl: string | null
}

/** Allow only absolute http(s) URLs; everything else is rejected (null). */
export function sanitizeSourceUrl(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : null
  } catch {
    return null
  }
}

/**
 * Resolve a section's text for the active locale. A missing translation for the
 * requested locale is unavailable — it does not fall back to the other language.
 */
export function sectionContent(
  review: ReviewDoc | null,
  section: NarrativeSection,
  locale: Locale,
): SectionContent {
  const copy = review?.sections[section]
  const text = copy?.[locale] ?? null
  return {
    available: text != null && text.trim().length > 0,
    text,
    sourceUrl: sanitizeSourceUrl(copy?.sourceUrl),
  }
}

/** Conclusion badges come from the same review object as the narrative. */
export function conclusionBadges(review: ReviewDoc | null): { safety: string; valuation: string } {
  return {
    safety: review?.conclusion.safetyRating ?? "Not available",
    valuation: review?.conclusion.valuation ?? "Not available",
  }
}

export type AnalysisKind = "update" | "deep-dive" | "mention" | "note"
export type AnalysisFilter = AnalysisKind | "all"

export interface AnalysisItem {
  id: string
  date: string
  kind: AnalysisKind
  title: string
  sourceUrl?: string
  reviewVersion?: string
}

export function filterAnalysisItems(items: AnalysisItem[], filter: AnalysisFilter): AnalysisItem[] {
  return filter === "all" ? items : items.filter((i) => i.kind === filter)
}

/** Show-more pagination: the first `page * size` items, newest first as given. */
export function pageAnalysisItems(items: AnalysisItem[], page: number, size: number): AnalysisItem[] {
  return items.slice(0, Math.max(0, page) * size)
}