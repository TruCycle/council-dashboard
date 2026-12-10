# HANDOFF.md — TruCycle council-dashboard

The baton between agent sessions. Read the newest entry before you start. Add one entry when you stop.

## Rules

- Newest entry at the top. Keep the last five entries. Older entries stay in git history.
- Write only what you checked. Mark a guess as a guess.
- No secrets. No real data. No copy of the backlog: link to Linear.
- Each silo commits its entry on its own branch. Integration (K0) keeps every entry at merge.

## Template

```
## YYYY-MM-DD HH:MM (UK) — <agent and tool> — silo <letter>
**Linear:** <package id>
**Done:** <what changed, with commit ids>
**State:** <tests and checks: pass, fail, not run>
**Open PRs:** <CD# numbers, or none>
**Blockers:** <what stops the work, or none>
**Next 3 actions:** 1. … 2. … 3. …
**Waiting on the owner:** <decisions, or none>
```

---

## 2026-12-10 — Codex — KH metric search with K0 checker review

**Linear:** DEP-338 (KH), DEP-339 (browser acceptance).
**Baseline:** `9cdc4a6` on `codex/silo-k0-assessment`.
**Ownership:** Codex owns `web/src/screens/S11Definitions.tsx` and `web/src/screens/kh.test.tsx` for KH. K0 owns `scripts/check-r23.mjs`, `scripts/checks.test.mjs` and this handoff. KQ browser coverage lives in `tests/e2e/acceptance.e2e.mjs` and its README.
**Done:** Filter the index by metric ID, label or group. Keep all definition anchors mounted so links from other screens still work. Announce the result count and the empty state. R-23 accepts the exact local search input on S11 and still rejects a form or the same input elsewhere.
**State:** Verified locally. `npm run check` passed 1,109 unit tests and 44 checker tests. Built palette and bundle checks passed. All 44 browser checks passed. At 390 px, the search showed the empty state, found C3 without making a network request, and moved keyboard focus to the definition. Evidence is in `../kq-evidence/run-s11-search/` beside the checkout.
**Follow-up, compact dictionary table:** Codex owns `web/src/screens/S11Definitions.tsx` and `web/src/screens/kh.test.tsx` (KH), `tests/e2e/acceptance.e2e.mjs`, its README and the visual ledger (KQ), and this handoff (K0). Baseline `86f6afb`. The search results now show each metric, its meaning, source and known limits in the shared accessible table. Existing definition anchors remain in place. Verified 1,109 unit tests, 44 checker tests and all 44 browser checks. At 390 px, keyboard scrolling stayed inside the table and filtered results still moved focus to the selected definition. Built palette, bundle and deploy checks passed. Browser evidence is in `../kq-evidence/run-s11-table/` beside the checkout.
**Follow-up, reference state cards:** Codex owns `web/src/screens/S11Definitions.tsx` and `web/src/screens/kh.test.tsx` (KH), and `tests/e2e/acceptance.e2e.mjs`, its README and the visual ledger (KQ). Baseline `4a1e8e4`. Added the three explanatory cards immediately below the dictionary. The cards remain available when search returns no matches. The test reproduced the missing section before the change. This work is isolated on the continuation branch and still needs integration with contract 1.4.0.
**State-card verification:** 1,110 unit tests and 44 checker tests passed. Both S11 browser cases passed in both runs. The cards form a row at 1440 px and stack without overlap at 390 px. The full browser rerun passed 44/44; a mobile Exports load error in the first run did not reproduce. Screenshots and results are in `../kq-evidence/run-s11-states-confirmed/` beside the checkout.
**Open items:** The S11 method selector remains open. The current dictionary supplies method v1. The [council build plan](https://app.notion.com/p/432dcc63d275810e8956df697d0ec4d5) and [CD#3](https://github.com/TruCycle/council-dashboard/pull/3) record round-six review on `aaa7e53` and the owner-approved merge. D-25 staging needs a hostname, Access and private R2 before live acceptance. The [KQ-03 triage](https://linear.app/macaddy/issue/DEP-339#comment-4cbfe6d3-e7c2-4e7f-b47c-630409599a65) records seven build gaps, including S11 on the integration branch, and seven questions needing a decision or contract work. The continuation supplies the S11 search, table and cards for a later port. The [owner decision log](https://linear.app/macaddy/issue/DEP-347) retains D-35, D-38 and D-41. [CD#4](https://github.com/TruCycle/council-dashboard/pull/4), [CD#6](https://github.com/TruCycle/council-dashboard/pull/6) and [CD#7](https://github.com/TruCycle/council-dashboard/pull/7) remain open for governance, support pages and their acceptance.



## 2026-12-10 — Codex continuation — KG, KQ, KA, KH with K0 coordination (VERIFIED LOCALLY)

**Linear:** KG DEP-337; KQ DEP-339; KA DEP-332; K0 DEP-345.
**Baseline:** `0ef339e` on `codex/silo-k0-assessment` (already pushed). Owner asked to continue ward labels, remaining acceptance, and the timeout with subagents.
**Active file ownership:**

| Owner | Silo | Files owned | Work |
|---|---|---|---|
| `ward_labels` subagent | KG | `web/src/parts/ZoneMap.tsx`, `web/src/parts/ZoneMap.test.tsx`; any extra map CSS needs K0 coordination | R-28 ward name + safe published value, regression tests; no token or contract changes. |
| `fixture_timeout` subagent | KA | `fixtures/src/events.test.ts`; fixture implementation changes only after K0 coordination | Diagnose slow validation, preserve coverage, make runtime reliable without increasing timeouts. |
| `acceptance_checks` subagent | KQ | `tests/e2e/`; read-only app inspection | All-screen desktop/mobile, keyboard, console/network and automated accessibility checks; reference evidence and remaining limits. |
| Codex coordinator | K0 | `HANDOFF.md`, `ASSESSMENT.md`, root `package.json`/lockfile, `.github/`, `vitest.config.ts`, merged checker files | Dependency/CI coordination, bounded test concurrency, full verification and fresh independent reviews. |

**Coordination:** shared branch; no agent switches branches or commits/pushes. Only K0 updates HANDOFF.md. No concurrent app edits outside these ownership areas. Agents report before expanding scope. Heavy tests are coordinated to avoid CPU contention.

**Resumed team (same authorised work):** `kg_finish` now owns the two ZoneMap files for mobile label layout; `kq_finish` owns `tests/e2e/` and browser/reference evidence; `timeout_review` has read-only review of timeout logs, K0 configuration and the KQ runner. K0 retains shared records, package/CI/configuration and combined checks. Previous subagent work remains attributed above. The interrupted combined run finished with six five-second timeouts and one S17 heading-wait failure (1,100 passed / 1,107); the optimized fixture validation was not a failing test. Run the full suite without simultaneous browser/build/typecheck load before drawing a product conclusion.

**Reconciliation and current ownership:** The exclusive unit run passed all 1,107 tests in 60 files (111.58 s), with the five-second limits unchanged. GitHub now has main at `a81b925` and open `CD#2` at `b9f1ca9`; that PR independently incorporated earlier work and overlapping labels/acceptance. K0 merged that head into this continuation as `f503849`, preserving both handoffs. `kg_finish` also owns `web/src/parts/zoneMap.css`, `web/src/screens/screensKg.test.tsx` and `web/e2e/kg-map.e2e.mjs` if selector adaptation is needed, to retain the existing PR's grouped label markup while adding mobile wrapping and name-update safety. `kq_finish` reconciles and strengthens the durable runner, README and 16-screen reference ledger. K0 owns the merged CI workflow: one separate e2e job using locked dev dependencies. No main merge or deployment is authorised here.

**Final verification owner:** K0 took over `web/src/parts/zoneMap.css` and `tests/e2e/acceptance.e2e.mjs` when the subagents reached their usage limit. The first full rebuilt run passed all 32 screen/viewport cases and 40 of 43 tests overall. K0 fixed two browser timing assertions and the remaining 1 px mobile label overlap. The next complete run is in progress. The original PRD images have been recovered and compared for all 16 screens. See the KQ visual ledger for differences still open under G5.

**Next silo task (KH, DEP-338):** K0 owns `web/src/screens/S11Definitions.tsx` and `web/src/screens/kh.test.tsx` for a local metric index using existing definition anchors. This addresses the findability gap recorded by KQ. Method selection and the wider reference layout remain separately tracked.

**Final results:** KG `fcb28ce` keeps complete ward names and published values visible with no label intersections at 390 px or 1440 px across all four measures. KH `1b903cb` adds the metric index and focus navigation. KQ `3f192e6` records the 16-screen reference comparison and saves CI screenshots/results. `npm run check` passed 1,108 unit tests and 43 checker tests. Built palette/bundle checks passed. `npm run test:e2e` passed 44/44, including 32 screen/viewport scans, S2/S7/S9 interactions, S10 downloads, S11 mobile index navigation and simulated officer/staff display. Local evidence is in `../kq-evidence/run-complete/` beside the checkout. These are synthetic-preview results. G5 still has reference differences, and G6 still requires live staging verification.

**Repository state:** `CD#2` was merged separately at `f3f8dd5`. This continuation includes its head and adds the verified follow-ups above. The continuation is published on `codex/silo-k0-assessment` for review. No merge to main or deployment was performed for this continuation.
**State:** KG fix committed `4bbda09`; 70 focused tests pass and independent review passes. KA optimization committed `3363a44`; 31 fixture tests pass and independent review passes (509 ms for the formerly slow validation). Merged upstream integration `b5cf6e1` via `4bcc80f`, keeping both handoff records; corrected a duplicate import from the automatic merge. All 43 script tests pass. KQ runner and reference-image comparisons are running. K0 limits unit workers to two without changing timeouts or test coverage. Synthetic data only; upload and accounts flags remain off. No production/DNS/Access/data change is part of this continuation.
**Next actions:** Review the continuation against main. Use the visual ledger to decide which remaining reference differences need implementation or acceptance. Verify the authenticated staging Worker after its Access and storage configuration is ready.
**Waiting on owner:** none for this authorised local continuation. Existing merge/deploy and real-data gates remain.


## 2026-12-10 10:22 (UK) — Antigravity — silos K0, KQ

**Linear:** DEP-339 (KQ), DEP-345 (K0), DEP-337 (KG), DEP-333 (KC), DEP-331 (tracker)
**Done:** Bootstrapped `main` (`cdd294d`), merged `CD#1` into `main` (`a81b925`, CI `48520956494` green), tagged `contract-v1` (Gate G1). Consolidated `origin/codex/silo-k0-assessment` (including default-off Worker `UPLOADS_ENABLED = "false"` and Windows portability fixes) into `silo-kq/acceptance`. Fixed `KQ-01` (`92a518d`: ward names + values on `S7` map labels). Built 16-screen Playwright + `axe-core` WCAG 2.2 AA acceptance suite (`tests/e2e/acceptance.e2e.mjs`), wired `test:isolation`, `test:e2e`, and CI `e2e` job. Recorded `doc/qa/kq-acceptance-evidence.md`.
**State:** `CD#2` CI run `48523743039` passed 100% (`checks`: 1,104 unit, 43 scripts, palette/r23/dist/deploy/audit; `e2e`: 185 isolation, 5/5 acceptance suites across all 16 screens at 1440px & 390px with 0 axe violations). Local `node_modules` remains absent.
**Open PRs:** `CD#2` (`silo-kq/acceptance` -> `main`).
**Blockers:** `KQ-03` pixel comparison against PRD section-21 embedded PNGs (images not in Drive text export or repo). Staging Wrangler placeholders (`D-25`, `L3`) remain open.
**Next 3 actions:** 1. Re-verify `CD#2` CI green on this commit and finish independent review. 2. Owner reviews and approves merging `CD#2` into `main`. 3. Owner configures staging Access/R2 (`L3`) and resolves open decisions (`DEP-347`).
**Waiting on the owner:** Approval to merge `CD#2` into `main`; PRD section-21 reference images (`KQ-03`) if pixel diff is desired; `DEP-347` decisions (`D-25`, `D-33`, `D-39`, `D-41`, `C4`/`C5`, `worker/src/csv.ts`).



## 2026-12-10 — Codex assessment team — silos K0, KQ, KC, KB (ASSESSMENT COMPLETE; ACCEPTANCE OPEN)

**Linear:** K0 DEP-345; KQ DEP-339; KC DEP-333; KB DEP-346. Decisions: DEP-347.
**Baseline:** integration commit `185db25f8a145864ad2848c1e03cd165c40e8094`. Local assessment branch `codex/silo-k0-assessment`.
**Owner request:** Assess GitHub, Notion, Linear and the build Markdown; continue with designated silos. Parallel subagents explicitly requested.
**Files taken and work completed in this session:**

| Owner | Silo | Files owned for this session | Work |
|---|---|---|---|
| Codex coordinator | K0 | `HANDOFF.md`; `ASSESSMENT.md`; `scripts/lib.mjs`; `scripts/checks.test.mjs`; `scripts/build-deploy.mjs` | Reconcile sources, run repository checks, coordinate findings and the merge gate. Read-only review of root CI/configuration and build Markdown. Fix CRLF source-reader and Windows deploy-launcher portability with before/after verification. |
| `kq_acceptance` subagent | KQ | `tests/e2e/` | Acceptance inventory and evidence for screens and rules; identify missing browser/visual coverage. Application code is read-only. |
| `kc_isolation` subagent | KC | `worker/` | Independent token, tenant, staff, cache, origin and upload review; K0-approved default-off Worker upload switch and tests (local code only). |
| `kb_suppression` subagent | KB | `builder/` | Independent reconciliation, cross-week suppression, D-40 history and revision review; focused tests and narrow reproducers only. |

**Shared files:** `contracts/`, app code, CI and package manifests are read-only during these reviews. Subagents do not edit this handoff or switch the shared branch. Coordinator owns generated build output. No overlapping source edits are assigned.
**State:** Connected Notion and Linear. GitHub connector cannot read this private repo, but the existing GitHub CLI can. Cloned integration into this workspace. Locked dependencies installed with lifecycle scripts disabled. Commits: `4620e09` Windows test-path/CRLF fixes; `da5f287` default-off Worker upload capability; `01ec954` Windows deploy typecheck launcher. Independent reviews passed for Worker and both K0 changes. KB: 104 tests pass. KC: 368 tests pass. Script checks: 42 pass. Typecheck/lint/palette/R-23/build/bundle/deploy-build/deploy-safety/audit pass separately. Final serial unit run: 1103 pass, 1 fixture test times out at 5 seconds; isolated fixture rerun passes all 31 tests unchanged. No single final all-suite green run is claimed. KQ confirmed missing ward names on map; acceptance remains open.
**Open PRs:** none created by this team.
**Blockers:** KQ completion needs PRD visual references and remaining all-screen/mobile/keyboard/accessibility/network evidence. KQ-01: ward map names absent (KG). Full-suite timeout sensitivity remains open. No main/PR/remote CI run existed at baseline. Staging config still has Access and R2 placeholders. D-41 remains an owner decision before real data.
**Next 3 actions:** 1. KG: fix KQ-01 ward labels with responsive tests. 2. K0/KQ: obtain reference images and establish mandatory browser acceptance. 3. Resolve fixture test runtime sensitivity, then owner-led staging configuration and exact-head CI/review gate. See ASSESSMENT.md and the three silo reports.
**Waiting on the owner:** No decision needed for these local reviews. Existing production, DNS, Access, data, merge and owner-only decisions retain their gates.

## 2026-12-10 09:55 (UK) — Antigravity — silo K0

**Linear:** DEP-345 (K0), DEP-331 (tracker)
**Done:** Verified all 16 other remote branches have `ahead=0` against `silo-k0/integration` (`185db25`). Independent Review Round 4 passed (static & security review, 0 blockers, 1 should-fix CRLF defect). Fixed CRLF line splitting in `scripts/lib.mjs` and `scripts/check-r23.mjs` with regression test (`a8540fe`). Trimmed `HANDOFF.md` to last 5 entries.
**State:** `node --test scripts/checks.test.mjs`, `node scripts/check-palette.mjs`, and `node scripts/check-r23.mjs` pass locally (no `node_modules` installed). Full CI queued on draft PR.
**Open PRs:** draft PR opened from `silo-k0/integration` (see Linear `DEP-345` for `CD#` number and CI link).
**Blockers:** `main` branch does not exist yet on GitHub (default branch is `silo-k0/agent-files`).
**Next 3 actions:** 1. Confirm GitHub Actions CI passes on draft PR. 2. Owner approves creating `main` at `cdd294d` and merging the PR by name. 3. Build silo KQ (`DEP-339`, `tests/e2e/`).
**Waiting on the owner:** `main` branch bootstrap and PR merge approval by name; testing mode for KQ (CI vs local `node_modules`); open decisions on `DEP-347` (D-25, D-33, D-39, D-41, C4/C5 dictionary meanings, `worker/src/csv.ts`).

## 2026-12-10 09:30 (UK) — Claude Code (builder subagent) — silo K0

**Linear:** DEP-331 (review round 3 hardening)
**Done:**
- d083a37 Worker upload uses `validateUpload` of the contract (dates, counts, tonnes, empty text cells, BOM, `UPLOAD_MAX_ROWS`). HTTP checks stay in the Worker. A file rule failure is 422 with the short body (ISO-05 needs under 40 characters). `MAX_UPLOAD_ROWS` removed.
- 2f3476f SF-3: the R-23 check reads all bundled web files, refuses dot, dist and node_modules folders under web/src, and closes each listed bypass. Allow-list: three exact "take" sentences (UploadForm, S17). Two comment URLs in `leaflet-tokens.css` became issue numbers.
- 7d7da62 `npm run build:deploy` and `npm run check:deploy`: the Worker assets hold no showcase data.
- d78ee00 CI: action comments say v4.4.0; CI runs the deploy build and check.
**State:** `npm run check` pass (1069 unit tests, 41 script tests). `npm run check:dist` pass. `npm run check:deploy` pass after `build:deploy`. Not pushed.
**Open PRs:** none. The owner opens PRs.
**Blockers:** none.
**Next 3 actions:** 1. Independent review (security: Worker upload, R-23 check). 2. BLK-1 and SF-4 to SF-7 of review 3 (builder). 3. Push when the owner says so.
**Waiting on the owner:** none new. `worker/src/csv.ts` is now only a syntax pre-check (400 for broken CSV); delete it only with the owner's permission.

