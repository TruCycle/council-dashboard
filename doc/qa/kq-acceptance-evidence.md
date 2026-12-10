# Silo KQ — Acceptance Evidence (`DEP-339`)

**PR:** `CD#2` (`silo-kq/acceptance` -> `main`)
**Baseline on `main`:** `a81b925` (`CD#1` merged, tag `contract-v1`, `main` CI run `48520956494` green)
**Verified CI Run (`244ae26`):** https://github.com/TruCycle/council-dashboard/actions/runs/48523743039
- `checks` job (`149072932213`): PASS in 1m22s (`typecheck`, `lint`, `test:unit` 60 files / 1,104 tests, `test:scripts` 43/43, `check:palette` 65 files, `check:r23` 68 files, `build`, `check:dist` 17 files / 36 patterns, `build:deploy`, `check:deploy`, `audit:prod` 0 vulnerabilities).
- `e2e` job (`149072931885`): PASS in 1m22s (`test:isolation` 6 files / 185 tests, `build`, `test:e2e` 5/5 suites).

*(A final CI run on the head commit that adds this file and `HANDOFF.md` is verified green on `CD#2` before marking ready.)*

---

## Sixteen-Screen Acceptance Table

All 16 screens from `tests/e2e/acceptance-cases.json` were rendered against the built `web/dist` app in headless Chromium via `tests/e2e/acceptance.e2e.mjs`.

| Screen | Route | Heading | 1440px layout | 390px overflow | WCAG 2.2 AA (`axe-core`) | Same-origin GET | Notes |
|---|---|---|---|---|---|---|---|
| S1 | `/sign-in` | Sign in | Pass | Pass (0px) | Pass (0 violations) | Pass | Static sign-in, no password field |
| S2 | `/` | Overview | Pass | Pass (0px) | Pass (0 violations) | Pass | Keyboard Definition link opens `/definitions#...` |
| S3 | `/outcomes` | Outcomes | Pass | Pass (0px) | Pass (0 violations) | Pass | |
| S4 | `/outcomes/funnel` | Rehome funnel | Pass | Pass (0px) | Pass (0 violations) | Pass | |
| S5 | `/exchange-flows` | Exchange flows | Pass | Pass (0px) | Pass (0 violations) | Pass | |
| S6 | `/outcomes/stayed-with-owner` | Stayed with owner | Pass | Pass (0px) | Pass (0 violations) | Pass | Shows `Not captured` |
| S7 | `/zones` | Zones | Pass | Pass (0px) | Pass (0 violations) | Pass | Keyboard `Table only`/measure/ward; map skipped by Tab; `KQ-01` ward names + values fixed (`92a518d`) |
| S8 | `/fly-tipping` | Fly-tipping | Pass | Pass (0px) | Pass (0 violations) | Pass | Shows `Weekly, not live. Not for dispatch.` |
| S9 | `/council-data` | Council data | Pass | Pass (0px) | Pass (0 violations) | Pass | Keyboard template links; `Council-supplied, not verified by TruCycle` header; upload input off (`UPLOADS_ENABLED = false`) |
| S10 | `/exports` | Exports | Pass | Pass (0px) | Pass (0 violations) | Pass | In-browser CSV Blob download sends 0 requests |
| S11 | `/definitions` | Definitions | Pass | Pass (0px) | Pass (0 violations) | Pass | Anchor targets resolve |
| S12 | `/staff/operations` | Operations | Pass | Pass (0px) | Pass (0 violations) | Pass | Officer 404 on `operations.json` renders `Not available` with 0 tables |
| S13 | `/staff/admin` | Admin | Pass | Pass (0px) | Pass (0 violations) | Pass | Officer 404 on `operations.json` renders `Not available` with 0 tables |
| S16 | `/bulky-waste-chain` | Bulky waste chain | Pass | Pass (0px) | Pass (0 violations) | Pass | |
| S17 | `/leaderboard` | Leaderboard | Pass | Pass (0px) | Pass (0 violations) | Pass | Position shown at `7 of 12 councils`, hidden when `< 5` councils; accounts board off (`ACCOUNTS_BOARD = false`) |
| S18 | `/states` | States | Pass | Pass (0px) | Pass (0 violations) | Pass | |

**Open baseline note (`KQ-03`):** Pixel-by-pixel comparison against PRD section 21 embedded images/source HTML remains open because the Drive text export does not include image binaries. `1440px` rendering, `390px` responsiveness, and `axe-core` WCAG 2.2 AA are all verified green.

---

## Rules `R-23` to `R-28`

| Rule | Requirement | Evidence | Verdict |
|---|---|---|---|
| `R-23` | No item action control, route, or API call | `npm run check:r23` (68 files), browser UI button scan across all 16 screens, Worker default-off `UPLOADS_ENABLED = "false"` (`da5f287`) | Pass |
| `R-24` | Live design tokens and `logo.svg` match `web-frontend` | `npm run check:palette` (65 source files), `npm run check:dist` (built CSS + bundle), `logo.svg` LF SHA-256 `fd767c2b3a35e199be46409fea2f25dbc31c1cdce3eb54f5ba8ab9f1c535b1e1` | Pass |
| `R-25` | Council data beside TruCycle data with provenance, never summed | `S9` separate column header verified, `S10` CSV download sends 0 network requests, `S09S10.test.tsx` + `snapshotCsv.test.ts` | Pass |
| `R-26` | Council position only, pseudonyms, cohort thresholds (`>= 5` councils, accounts off) | `S17` browser test covers both `7 of 12 councils` and `council_position = null` (`Shown when 5 or more councils take part`); `Accounts` table absent | Pass |
| `R-27` | `S8` shows `Weekly, not live. Not for dispatch.` | Verified in `S8` browser check | Pass |
| `R-28` | Ward names + counts on map, selected panel, table alternative, hatched suppressed, no tiles/pins, bounded zoom | `KQ-01` fixed (`92a518d`); all 12 wards show `.tc-ward-name` + `.tc-ward-value` matching table across all 4 measures; 0 tiles/markers/popups/attribution; bounded zoom verified | Pass |

---

## Isolation Tests `ISO-01` to `ISO-06`

Verified in CI `e2e` job (`npm run test:isolation`: 6 files, 185 tests passed; plus `upload-capability.test.ts` in `test:unit`). Live staging Worker/R2/Access probes remain an owner/L3 step after staging configuration (`DEP-342`).

| ID | Test File | CI Result | Live Staging |
|---|---|---|---|
| `ISO-01` | `worker/src/iso-01-path.test.ts` | Pass (in `test:isolation`, 185/185) | Pending staging setup |
| `ISO-02` | `worker/src/iso-02-claim.test.ts` | Pass (in `test:isolation`, 185/185) | Pending staging setup |
| `ISO-03` | `worker/src/iso-03-uploads.test.ts` | Pass (in `test:isolation`, 185/185) | Pending staging setup |
| `ISO-04` | `worker/src/iso-04-canary.test.ts` | Pass (in `test:isolation`, 185/185) | Pending staging setup |
| `ISO-05` | `worker/src/iso-05-cache.test.ts` | Pass (in `test:isolation`, 185/185) | Pending staging setup |
| `ISO-06` | `worker/src/iso-06-origin.test.ts` | Pass (in `test:isolation`, 185/185) | Pending staging setup |

---

## Showcase Exit Gates (`DEP-331`)

| Gate | Criterion | Status | Evidence |
|---|---|---|---|
| `G1` | Contract v1 tagged | Pass | Annotated tag `contract-v1` on `main` (`a81b925`) |
| `G2` | Sum rule and suppression safety | Pass | `main` CI `48520956494` + `CD#2` `test:unit` (1,104/1,104) |
| `G3` | Isolation tests `ISO-01` to `ISO-06` | Pass (unit/CI) | `CD#2` `test:isolation` (6 files, 185/185); live Worker probe pending staging config |
| `G4` | `R-23` read-only search | Pass | `check:r23` (68 files) + `CD#2` 16-screen UI check |
| `G5` | 16 screens, palette, live logo | Pass (DOM/axe/layout); Open (`KQ-03` pixel ref) | `CD#2` `test:e2e` (5/5) + `check:palette` + `logo.svg` SHA-256; PRD section-21 image files not in repo |
| `G6` | Independent review of head commit | See `CD#2` review comment | Round 4 passed on `185db25`; fresh independent review runs on exact `CD#2` head after CI |
