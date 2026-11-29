# Dividend research UI — acceptance evidence (pfire-docs#294)

UI-phase acceptance for the tabbed dividend stock card. This directory maps each
panel to the inspected reference and to the automated evidence that exercises it.
Screenshots are a representative sample; the component and Compose suites cover
every state below (unavailable, stale, partial/gapped, analyst/Weiss disagreement).

## Reference → tab mapping

| # | Tab (EN / PL) | Route | Component | Inspected reference |
|---|---------------|-------|-----------|---------------------|
| 1 | Snapshot / Podsumowanie | `dividends/snapshot` | `DividendSnapshotTab.vue` | dividendtalk stock card header |
| 2 | What changed / Co się zmieniło | `dividends/what-changed` | `DividendChangesTab.vue` | Ahold "What changed" update |
| 3 | Financial Overview / Przegląd finansowy | `dividends/financial-overview` | `DividendFinancialsTab.vue` | six fundamentals charts |
| 4 | Company Profile / Profil spółki | `dividends/company-profile` | `DividendCompanyTab.vue` | issuer facts/description |
| 5 | Dividend Policy / Polityka dywidendowa | `dividends/dividend-policy` | `DividendPolicyTab.vue` | dividend history + safety |
| 6 | Recent Quarter / Ostatni kwartał | `dividends/recent-quarter` | `DividendNarrativeTab.vue` | review narrative |
| 7 | Investment Thesis / Teza inwestycyjna | `dividends/investment-thesis` | `DividendNarrativeTab.vue` | review narrative |
| 8 | Risks & Bear Case / Ryzyka i scenariusz pesymistyczny | `dividends/risks` | `DividendNarrativeTab.vue` | review narrative |
| 9 | Valuation / Wycena | `dividends/valuation` | `DividendValuationTab.vue` | fair value, Weiss, yield bands |
| 10 | Conclusion / Wnioski | `dividends/conclusion` | `DividendNarrativeTab.vue` | Overvalued/Undervalued conclusion |
| 11 | All our analysis / Wszystkie analizy | `dividends/all-analysis` | `DividendAnalysisArchiveTab.vue` | analysis archive |
| — | Quick DCF/DDM dialog | (within Valuation) | `DividendValuationScenarioDialog.vue` | Stoxly DCF/DDM workbench (quick) |
| — | Full workbench | (within Valuation) | `DividendValuationWorkbench.vue` | Stoxly three-scenario workbench |

General information keeps every existing tab under `general/<tab>`; bare old
`/dividends` still redirects to the general dividend history.

## Evidence

- Component/state captures: `tests/unit/modules/instruments/dividendResearch/uiAcceptance.test.ts`
  mounts all eleven panels + dialog and asserts the partial/gapped and unavailable
  states; per-panel suites cover stale reviews (fixed clock), missing PL, unsafe
  source rejection, special-dividend toggle, P/E vs P/S applicability, min>max,
  comma-decimal input, reset, CSV escaping and the disabled compute action.
- Navigation/regression: `tests/e2e/research-dividend-navigation.spec.ts` (old deep
  links, sidebar submenu, symbol switch, `from` context, all panels) plus the
  unchanged `research.spec.ts` / `research-currency.spec.ts`.
- i18n parity: `tests/unit/i18n/catalogue.test.ts` (EN/PL key parity).

## Screenshot matrix (reproduce)

Viewport 1440×900 desktop and 390×844 mobile; theme light/dark; locale EN/PL.
No page-level horizontal overflow; tab strip and dialog are keyboard/focus safe.
Capture with the persistent Playwright daemon against the isolated Compose stack,
saving into this directory as `<panel>-<viewport>-<theme>-<locale>.png`.