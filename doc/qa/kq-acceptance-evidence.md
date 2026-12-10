# Silo KQ — Acceptance evidence (DEP-339)

This file records the run on 10 December 2026, 14:22 UK. An older write-up of CD#2 is in git history. It is not the status of this tree.

**Branch:** `silo-kq/r6-read`, from `silo-k0/integration` at `aaa7e53` (contract 1.4.0).
**Build:** `npm run build` wrote snapshot `2026-11-30-r1` and the web app.
**Command:** `npm run test:e2e` (Playwright and axe from the local tools directory).
**Result:** 5 tests passed, 0 failed. Duration about 17 seconds after the build.

This run does not close review round 6, gate G2, or gate G6. It does not compare pixels with PRD section 21 (KQ-03). The PRD images are not in the repo, and the PRD is confidential, so they are not copied here. The three footer pages are on CD#7, not on this branch, so they are not in this table.

## Sixteen screens

| Screen | Route | Heading | 1440px | 390px | WCAG 2.2 AA | Same-origin GET |
|---|---|---|---|---|---|---|
| S1 | `/sign-in` | Sign in | Pass | Pass (0px) | Pass (0 violations) | Pass |
| S2 | `/` | Overview | Pass | Pass (0px) | Pass (0 violations) | Pass |
| S3 | `/outcomes` | Outcomes | Pass | Pass (0px) | Pass (0 violations) | Pass |
| S4 | `/outcomes/funnel` | Rehome funnel | Pass | Pass (0px) | Pass (0 violations) | Pass |
| S5 | `/exchange-flows` | Exchange flows | Pass | Pass (0px) | Pass (0 violations) | Pass |
| S6 | `/outcomes/stayed-with-owner` | Stayed with owner | Pass | Pass (0px) | Pass (0 violations) | Pass |
| S7 | `/zones` | Zones | Pass | Pass (0px) | Pass (0 violations) | Pass |
| S8 | `/fly-tipping` | Fly-tipping | Pass | Pass (0px) | Pass (0 violations) | Pass |
| S9 | `/council-data` | Council data | Pass | Pass (0px) | Pass (0 violations) | Pass |
| S10 | `/exports` | Exports | Pass | Pass (0px) | Pass (0 violations) | Pass |
| S11 | `/definitions` | Definitions | Pass | Pass (0px) | Pass (0 violations) | Pass |
| S12 | `/staff/operations` | Operations | Pass | Pass (0px) | Pass (0 violations) | Pass |
| S13 | `/staff/admin` | Admin | Pass | Pass (0px) | Pass (0 violations) | Pass |
| S16 | `/bulky-waste-chain` | Bulky waste chain | Pass | Pass (0px) | Pass (0 violations) | Pass |
| S17 | `/leaderboard` | Leaderboard | Pass | Pass (0px) | Pass (0 violations) | Pass |
| S18 | `/states` | States | Pass | Pass (0px) | Pass (0 violations) | Pass |

Keyboard: the same run passed Tab and Enter on S2 (definition link), S7 (map skipped, Table only, measure, ward) and S9 (template links, upload off).

## Rules R-23 to R-28

| Rule | Verdict in this browser run | Not claimed |
|---|---|---|
| R-23 | Pass (no forbidden item-action control on the 16 screens) | The source check `npm run check:r23` was not re-run in this command |
| R-24 | Pass (logo hash in the e2e suite) | KQ-03 pixel comparison against PRD section 21 was not run |
| R-25 | Pass (S10 CSV download sent no request) | |
| R-26 | Pass (position rules and accounts board off) | |
| R-27 | Pass (S8 banner) | |
| R-28 | Pass (ward names and values, no tiles, zoom cap) | |

## Isolation ISO-01 to ISO-06

Not re-run in this command. Live staging probes stay with L3, after the owner opens D-25. Do not treat an older CI count as this run.

## Gates

| Gate | Status on this run |
|---|---|
| G4 | Browser R-23 check passed. Source check not re-run here. |
| G5 | Layout, overflow and axe passed for the 16 screens. KQ-03 remains open. |
| G6 | Open. Review round 6 has not passed. |
