# Dividend research — mock acceptance manifest (pfire-docs#295 / portfoliost#230)

End-to-end acceptance of every dividend tab against the **original virtual data**
served by the mock over real HTTP (no interception, no production data).

## How to run

```bash
# 1. point the gateway's instruments/news/logos upstreams at the mock
docker compose -f docker-compose.yml -f docker-compose.mock.yml up -d gateway
# 2. run the acceptance spec
npx playwright test research-dividend-mock.spec.ts
# 3. restore the real instruments backend
docker compose up -d gateway
```

`docker-compose.mock.yml` only overrides the gateway upstream env; it changes no
data and seeds nothing in production.

## Fixture identity (all `synthetic: true`)

| Listing | Profile | Review | Edge cases |
|---------|---------|--------|-----------|
| AAPL.US | stable USD quarterly | fresh (2026-10-20) | mentions but no update |
| SNT.WA | EUR semiannual | changed (2026-10-15) | two payments/year |
| AMD.US | stressed USD quarterly | stale (2024-11-01, 758 days) | analyst Overvalued + Weiss Undervalued, missing FX, gap, zero/negative EPS, negative FCF, YTD |
| NOPAY.US | equity non-payer | none | dividend policy `not_applicable` |
| BST0327 | non-equity (bond) | none | all sections `not_applicable` |

Fixed as-of `2026-11-01`; no live/provider network dependency.

## Coverage

- `research-dividend-mock.spec.ts`: card price/review over HTTP, EUR vs USD,
  stale + disagreement, six charts, archive paginate/filter, input-dependent
  workbench result (growth 3 vs 6), CAGR is price appreciation.
- `mocks/tests/dividend-research.mjs` (via `npm run test:mock`): auth, 404 vs
  not_applicable, year/review/kind/cursor validation, model-specific and
  input-dependent valuation, r<=g/min>max/negative-baseline 422.
- Viewports: 1440 desktop and 390 mobile; light/dark; EN/PL via the i18n
  catalogue parity test. General information regression: `research.spec.ts`,
  `research-currency.spec.ts`.