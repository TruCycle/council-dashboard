# Silo KQ — Acceptance End-to-End Suite (`DEP-339`)

Runs browser acceptance checks against the built app (`web/dist`) using Playwright and `axe-core`, driven by `tests/e2e/acceptance-cases.json`.

## What it checks

1. **All 16 screens at `1440x1100`:** single `h1`, zero horizontal overflow, zero console/page/HTTP errors, same-origin `GET` only, no forbidden item-action buttons (`R-23`), and zero `axe-core` WCAG 2.2 AA violations.
2. **All 16 screens at `390x900`:** zero horizontal overflow (`scrollWidth <= innerWidth`) and same-origin `GET` only.
3. **Keyboard navigation (`S2`, `S7`, `S9`):** `Definition` link navigation, `S7` map skipped by `Tab` + keyboard `Table only`/measure/ward selection, `S9` template download links and disabled upload state.
4. **Leaflet map (`S7`, `KQ-01`, `R-28`):** ward names and values rendered on every polygon matching the table, `"Suppressed"` hatched wards with no digits, zero tiles/markers/popups/outside requests, and bounded zoom.
5. **Rules `R-24`, `R-25`, `R-26`, `R-27`, and staff `404` guard:** live `logo.svg` SHA-256 check, in-browser `S10` CSV export without network requests, `< 5` councils position hide rule, `S8` non-dispatch banner, and officer `404` on `/staff/operations` and `/staff/admin`.

6. **Worker headers (review 10):** every response gets the headers of `worker/src/headers.ts` (CSP and the report-only Trusted Types policy). A CSP violation fails, except the two known Leaflet Trusted Types reports. `KQ_ENFORCE_TRUSTED_TYPES=1` enforces Trusted Types for a local trial; today no screen renders under it, because Leaflet sets `innerHTML` when it loads.
7. **Behaviour (review 10):** as staff (1440px and 390px) and as officer (the Worker role hint and a `404` for `operations.json`), visits every route (all screens, support pages, staff pages, a not-found route, and every in-app link found), clicks every link and button and the map wards (a link with the same markup as one already clicked, such as the menu, once for each run; the skip link by keyboard), and fails on an outside request, a navigation out of the app, a new window, a non-`GET` request or a CSP violation. Outside requests are aborted, so they never leave the machine.

## Run locally or in CI

```sh
npm run build
KQ_TOOLS_DIR=/tmp/e2e-tools KQ_REPORT=/tmp/kq-report.md npm run test:e2e
```

In CI (`CI=true`), missing Playwright or `axe-core` fails the run rather than skipping. Outside CI, tests skip cleanly when Playwright is not installed.
