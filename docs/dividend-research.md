# Dividend research

Dividend research is an issuer-research view, not a portfolio dividend receipt
or an income dataset. It is separate from the preserved **General information**
Research pages; the old dividend-history tab remains there.

## Where to find it

Open a symbol in Research and choose **Dividends** in the sidebar. The first tab
is **Snapshot / Podsumowanie**. The eleven tabs are:

1. Snapshot / Podsumowanie
2. What changed / Co się zmieniło
3. Financial Overview / Przegląd finansowy
4. Company Profile / Profil spółki
5. Dividend Policy / Polityka dywidendowa
6. Recent Quarter / Ostatni kwartał
7. Investment Thesis / Teza inwestycyjna
8. Risks & Bear Case / Ryzyka i scenariusz pesymistyczny
9. Valuation / Wycena
10. Conclusion / Wnioski
11. All our analysis / Wszystkie analizy

The tab strip, search, recent symbols, watchlist action and safe back context
stay above the panel. Switching symbol keeps the current subsection and tab.
Bare `/research/:symbol/dividends` still opens the general dividend history;
`/dividends/snapshot` opens the new card.

## Data and freshness

The card is assembled from the instruments service's existing stores:

- issuer identity from `ticker_reference`;
- annual/quarterly statements and metrics from the fundamentals store;
- dividend history from the dividend store;
- prices from the stored price bars;
- authored review and analysis from the immutable review/archive tables.

Each section has its own availability and timestamps. A provider or review
outage produces a partial/unavailable section; the UI never substitutes
synthetic data in production. A known issuer with no review shows **Not
reviewed**, not a zero or a copied opinion. A review older than 365 days shows
an age warning. The review date, author, methodology and basis stay attached to
the authored review and are not replaced by a fresh quote.

## Definitions

- **TTM yield** is trailing-12-month paid **regular** DPS divided by the
  comparable current price. It is labelled TTM.
- A **confirmed forward annual** DPS is separate and is shown only when a
  source evidences it. A last payment is never multiplied by a guessed
  frequency.
- Regular, special, declared and forecast dividends are separate. Special
  dividends start hidden in the history chart.
- The current partial fiscal year is **YTD**, not a cut and not a full year.
- Zero means an evidenced suspension/non-payment with complete coverage.
  Unknown or gapped history is not zero.
- Historical yields use point-in-time prices and then-known denominators; no
  look-ahead is used.

## Valuation workbench

The Valuation tab contains the compact quick scenario and the full read-only
workbench. The five models are deliberately different:

- **Cash-flow DCF** starts only from explicit FCFE/share. Generic FCF cannot be
  relabelled as FCFE.
- **DDM** discounts projected dividends plus a terminal dividend perpetuity.
- **Discounted earnings** is an analytical proxy: it discounts EPS and an exit
  P/E terminal value. It is not cash flow and does not claim intrinsic equity
  cash value.
- **P/E exit** and **P/S exit** discount a future exit price. P/S remains valid
  with negative EPS when sales/share is positive.

The workbench compares optimistic/base/pessimistic scenarios, uses explicit
annual growth/discount vectors, and shows every year's flow, discount factor,
terminal value and present value. Price appreciation/CAGR uses the
**undiscounted** future price and excludes dividends. Upside uses
`(value − price)/price`; margin of safety uses `(value − price)/value`. The two
denominators are never interchanged and honest negatives are not clamped.

Historical P/E/P/S presets require at least 20 consecutive valid quarter-end
samples with then-known denominators. Consensus presets require at least three
compatible dated analysts; a target price alone is insufficient. Missing
presets stay unavailable and custom inputs remain available. Forecasts and
results are ephemeral: no forecast is saved and no portfolio/review row is
written.

## Missing or unsupported data

The UI says **Not available**, **Not reviewed**, or gives the section's
`not_applicable` state. It does not invent analyst consensus, FX, share basis,
forecast years or a review. A currency or share-basis mismatch disables the
comparison rather than relabelling the model value.

## Verification

- `npm run test:stack` — mock and real contract parity, including the new
  card/archive/valuation operations.
- `npx playwright test research-dividend-navigation.spec.ts` — data-agnostic
  tab/navigation/accessibility checks.
- `npx playwright test research-dividend-real-acceptance.spec.ts` — isolated
  real-stack acceptance and 1440/390 light/dark EN/PL captures.
- `npm run test:mock` and `npm test` — mock and component/unit gates.

Screenshots and the reference-to-tab mapping are recorded in
[`screenshots/dividend-research-real/manifest.md`](screenshots/dividend-research-real/manifest.md).
The content is original Portfoliost documentation; no Dividend Talk text,
scores, styling or licensed data are copied.