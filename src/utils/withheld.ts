import { i18n } from "@/i18n"

/**
 * Plain-language rendering of the contract's withheld reasons (#270).
 *
 * One mapping for every surface that renders a withheld rate — the Performance
 * summary's TWR/XIRR tiles and the Risk tab's MWR cell — so a new reason is a
 * one-file change instead of a copy-paste hunt. Unknown reasons fall back to
 * the generic "not available"; a caller that must tell "the backend sent no
 * reason" apart from "an unknown one" checks the reason before calling.
 */
export function withheldText(reason: string | null | undefined): string {
  const t = i18n.global.t
  if (reason === "insufficient_history") return t("perf.withheldNoHistory")
  if (reason === "no_capital") return t("perf.withheldNoCapital")
  if (reason === "invalid_data") return t("perf.withheldGaps")
  return t("perf.withheldNA")
}
