# KQ browser acceptance — DEP-339

The suite runs against a built **synthetic preview**, using locked development dependencies Playwright and axe-core. It does not sign into a deployed Worker or prove live tenant isolation.

## Run

```sh
npm ci
npx playwright install chromium
npm run build
npm run test:e2e
```

CI uses `npx playwright install --with-deps chromium`, then the same required test command. Run acceptance before `build:deploy`, which removes preview data. Missing dependencies, browser binaries or synthetic preview files fail locally and in CI; the suite does not silently skip.

Optional environment variables:

- `KQ_ARTIFACTS`: output folder for screenshots and detailed `results.json`; otherwise a unique OS-temp folder is created.
- `KQ_REPORT`: optional Markdown summary path, used by CI.
- `KQ_PORT`: local preview port, default 4183; the server binds only to `127.0.0.1` and fails if the port is occupied.

PowerShell example:

```powershell
$env:KQ_ARTIFACTS = 'C:\path\outside-repo\kq-final'
$env:KQ_REPORT = 'C:\path\outside-repo\kq-final\summary.md'
npm run test:e2e
```

## Coverage

- All 16 screen routes at 1440×1100 and 390×900: identity, one h1, meaningful content, no framework overlay, page overflow, same-origin GET requests, HTTP/console/page errors, forbidden item-action controls, screenshots and axe scans with WCAG A/AA tags through 2.2.
- Keyboard definition navigation on S2; all four S7 measures, map/table parity, ward selection, table alternative, zero map tab stops, no tiles/markers/popups and bounded zoom; S9 header-only template downloads and upload-off UI.
- On S11 mobile, the dictionary table scrolls inside its own keyboard-accessible region, search filters it locally, and the result link moves keyboard focus to the selected definition.
- S11 publication-state cards are verified at both widths. The cards stack on mobile and share one row on desktop, with a screenshot of the group at each width.
- S7 tooltip intersection checks at both widths, initially and after each measure change. Full safe wording remains in the labels.
- S10 CSV contents retain published suppression/provenance and download without a network request.
- S17 accounts board stays off; the baseline position/quartile renders, and a simulated null-position response hides the council position.
- Officer UI behaviour is checked with a simulated operations.json 404. Worker ISO-01–ISO-06 run separately through `npm run test:isolation`.
- Source logo SHA matches the recorded live asset; S8 displays the required weekly/non-dispatch wording.

`results.json` records every registered test name, every executed outcome, failures and failure screenshots, invocation/filter arguments, expected 32 screen cases and reached rows. `completeRun` is false for a filtered run; a targeted pass must never be reported as full acceptance. Screenshots and results are evidence artifacts, not application assets.

Automated axe checks detect a subset of accessibility issues. They do not establish complete WCAG conformance or replace manual screen-reader testing. The separate visual ledger compares section-21 PRD images and keeps G5 open for unaccepted fidelity differences. A browser test PASS is not a production or merge approval.
