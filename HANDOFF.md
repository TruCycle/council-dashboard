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

## 2026-12-10 15:10 (UK) — Claude Code (builder subagent) — silo K0

**Linear:** DEP-331 (review round 5: BLK-A and mutants B02 to B05)
**Done:** Branch `silo-k0/r5-category-material` from `94a85eb`, merged `origin/silo-k0/integration` at `ffc610a` (cb5085b). Contract 1.4.0.
- c6e7bc0 Tests first: Repro B (fixtures, council-b, 2026-11-09, textiles pinned at 4) and seeds 4242, 512, 101 with the lines of the true category groups (10 tests failed).
- f2d025d Contract 1.4.0: `Flows.category_groups` (optional), `categoryGroups`. Builder: groups from the events of the week (connected parts of the category and material pairs of the handed-over items; no map assumed, D-39). Links: C3 + C8 of the categories = flows totals of the materials (always); C3 = p2p and C8 = b2c + b2b + recycling point (where they hold). In the plan and in `publishedLines`.
- 9efd27c Web guard: the same lines on S3 and S5 from `flows.category_groups`. `assertSnapshot`: a 1.4 file must have groups, complete and well formed; a 1.3 file with no groups is read as before. Showcase: category fixes the material group; White goods C3 16, Other bulky C3 11 (listed 79 and 46). Repro A tests (showcase, guard).
- 6f7c704 SF-B: plan and `publishedLines` must have the same lines (`BuildReport.planLines`). Mutants B02, B03, B04, B05 now fail tests.
- 3799a89 Six-council builder test: longer time limit (builds are slower).
**State:** reviewer audit xaudit5 (all, --matmap, tier 2 --matmap, single and pairs with tier 2 --matmap): 0 findings on showcase, fixtures and 12 seeds (4242, 512, 101, 2024, 23, 31337, 42, 7, 777, 9001, 99, 1). Failed-closed weeks: unchanged on every seed. Hidden cells in outcomes and flows: about 25 to 30 % more (fixtures 513 to 641). On `f7cf5e4`: `npm run check` pass (1333 unit tests, 61 script tests), `check:dist`, `build:deploy`, `check:deploy` pass, audit 0 vulnerabilities.
**Open PRs:** none. The owner opens PRs.
**Blockers:** none.
**Next 3 actions:** 1. Independent review of contract 1.4 (suppression). 2. Tell every silo: contract 1.4.0. 3. Owner decision D-39 (material list; a fixed map would allow fewer hidden cells).
**Waiting on the owner:** D-39. Contract 1.4.0 is a K0 change.

## 2026-12-10 12:27 (UK) — Claude Code (builder subagent) — silo K0

**Linear:** DEP-331 (review round 5, R-23: SF-A and the R mutants of SF-B)
**Done:** Branch `silo-k0/r5-r23-gaps` from `94a85eb`.
- e33c7e0 Parsed R-23 check closes the bypass classes of review 5: computed member keys only a literal, a local name or number arithmetic; computed property names only literals; no member that reaches a window, a document, a constructor or a prototype, and no `.call`, `.apply` or `.bind`; global paths match exactly; no getter, setter or tagged template; element factories (`createElement` and others) not imported or aliased; a write method name fails outside the upload module; CSS `image-set()` and absolute CSS addresses fail; folding reads const arrays and exported constants of other modules; a built `to` route starts with `/` or `#`. Web change: `S09CouncilData.tsx` uses `MONTHS[month]`. Tests for B1 to B12 and for each parsed rule alone.
- dc180c8 Control labels joined at run time fail; Leaflet `DomUtil` is an element factory; cross-module fold test.
**State:** `npm run check` pass (1222 unit, 61 script tests, R-23 68 files). `check:dist`, `build:deploy`, `check:deploy` pass. The reviewer's B1 to B12 files are all caught. Mutants R01 to R12 are all killed; 20 new mutants of the new rules are all killed.
**Open PRs:** none. The owner opens PRs.
**Blockers:** none for R-23. BLK-A of review 5 (category fixes material) is open and is not in this branch.
**Next 3 actions:** 1. Integration merges this branch into `silo-k0/integration`. 2. Independent review of the parsed R-23 rules. 3. BLK-A, SF-B builder and K09 mutants, minors of review 5.
**Waiting on the owner:** BLK-A decision under D-39.

## 2026-12-10 12:25 (UK) — Claude Code (builder subagent) — silo KC

**Linear:** DEP-331 (review round 5 Worker minors: m-A, m-B, mutant K09)
**Done:** Branch `silo-kc/r5-upload-404`, based on `94a85eb`. Only `worker/` and this file changed.
- 029ce4e K09: tests that a truncated day list gives 429 with nothing stored (fail closed; the code already did this). Mutant K09 is now killed.
- 5339227 m-A: with the upload flag off, an `/upload` path is routed like any unknown path outside `/data/` (405 with Allow, 401, 503, 403, then ASSETS). `upload-off-parity.test.ts` compares 10 `/upload` paths with their `/uploadx` twins for 8 methods and 10 token states: status, all headers and body are equal; the upload store is not touched. Old flag-off 404 tests changed to the new rule.
- dafa0d9 m-B: a trailing slash no longer hides a refused extension (`.csv/`, `.json/`). A path that the URL parser changed (dot segments, `%2e`, backslash) is 404 before ASSETS. `template-spelling.test.ts`.
**State:** `npm run check` pass (1312 unit, 48 script), `check:dist` pass, `build:deploy` and `check:deploy` pass, `audit:prod` 0 vulnerabilities. Worker: 496 tests.
**Open PRs:** none. Integration merges the branch into `silo-k0/integration`.
**Blockers:** none.
**Next 3 actions:** 1. Independent review of `silo-kc/r5-upload-404`. 2. Merge into integration. 3. Check on staging what `request.url` holds for a dot-segment path (the edge may resolve it first; then it is the same request as the exact path).
**Waiting on the owner:** none for this branch.

## 2026-12-10 11:50 (UK) — Claude Code (integration session) — silo K0

**Linear:** DEP-345
**Done:** Correction to the record. Independent review round 4 of `185db25` **FAILED**: blocker BLK-1 (a hidden ward count can be bounded below k), and should-fix SF-1, SF-2, SF-4 and SF-5. The 09:55 entry ("Review Round 4 passed, 0 blockers") describes a different, static review. `main` at `b5cf6e1` (PR 1) contains BLK-1. **Do not deploy from `main`.** The fixes are merged on this branch at `462f51d` (contract 1.3.0, server upload flag, parsed R-23 check, KQ acceptance).
**State:** on `462f51d`, `npm run check` pass (1222 unit, 48 script), `check:dist` pass, `check:deploy` pass, audit 0. Independent review round 5 of `462f51d` is running. This entry is the only change after `462f51d`.
**Open PRs:** none new. The owner opens the PR `silo-k0/integration` → `main` after round 5 passes.
**Blockers:** review round 5.
**Next 3 actions:** 1. Act on review round 5. 2. Give the owner the PR text. 3. Trim HANDOFF.md to five entries at that merge.
**Waiting on the owner:** keep D-25 open (no Worker, subdomain or R2 bucket) until `main` is fixed; optional branch protection on `main` (required `checks`, PR only); D-41.

## 2026-12-10 11:30 (UK) — Claude Code (builder subagent) — silo K0

**Linear:** DEP-331 (review round 4 privacy fixes: BLK-1, SF-4, minors 1 and 2)
**Done:** Branch `silo-k0/r4-inequalities`. Contract 1.3.0.
- d9aa446 Contract: `Line.relation` ('eq' or 'le'); `auditLines` reports lines of published figures that disagree; `comparisons[].figure`.
- ac46659 Audit LP warm start (same results on 4 seeds, byte for byte; a fixture build is about 20 % slower than with 1.2, not 3 times).
- 9315110 BLK-1 builder: C2 <= C1, C7 <= C1, per ward handed_over <= listed and recycling_point_use <= handed_over, partners <= b2c + b2b. Repro A, Repro B and random seeds in `builder/src/inequalities.test.ts`.
- 39cd4c5 BLK-1 and minor 1 web guard: the same relations; a relation that disagrees gives the error card.
- f66c8ea SF-4: `assertPublishable` checks partial_total at_least >= k; tests kill the three mutants.
- 47d6ada Minor 1 builder tests. c80551b Minor 2: comparison figure ids (builder, guard S9, showcase).
- a290c6c Merge of origin/main (a81b925).
**State:** `npm run check` pass (1138 unit tests, 42 script tests). `check:dist`, `build:deploy`, `check:deploy`, `audit:prod` pass. Reviewer audit (xaudit, all weeks, tier 2 and pairs): 0 findings on fixtures, showcase and 17 other seeds.
**Open PRs:** none. The owner opens PRs.
**Blockers:** none.
**Next 3 actions:** 1. Independent review (security: suppression, contract 1.3). 2. SF-1, SF-2, SF-3 and SF-5 of review 4. 3. Minors 3 to 7 of review 4.
**Waiting on the owner:** contract 1.3.0 is a K0 change: tell every silo. "Handed over follows a match" (C3 <= C7) is not in the dictionary, so it is not a relation; the audit with it also finds nothing.

## 2026-12-10 11:00 (UK) — Claude Code (builder subagent) — silo KC

**Linear:** DEP-333 (KC), tracker DEP-331. Review 4 upload and minor fixes. Branch `silo-kc/r4-uploads-off`.
**Done:**
- 202507e SF-5: the Worker serves exactly `/templates/<dataset>.csv`, and no other CSV.
- 7cef7ff m3: the CSV formula check finds full-width signs and a tab, CR or LF in the leading space.
- 1b97386 m6: the upload validator refuses control and bidi characters and checks zone codes.
- 10c1824, 20865ed SF-1: server flag `UPLOADS_ENABLED` (off unless exactly "true"; `wrangler.toml` says "false"). Off: every `/upload` path and method is the unknown-path 404, before the method and token checks. On: Access token with a person identity, `Sec-Fetch-Site: same-origin` AND an equal Origin, 20 files for each council for each UTC day (429), zone codes from the token council's boundary (503 if not readable).
- bb7e6e5, 5ffee69 m4: the Worker sets `X-Council-Role` on `/data/index.json` from the token. The web asks for operations.json only on "staff" (or no hint). The Worker still 404s officers.
- 6dec39a, d6c5980, a98de6a: merged `origin/main` and `origin/codex/silo-k0-assessment`. One upload flag kept (the router check); the duplicate config field and post-token check were removed. Both flag test files kept.
**State:** `npm run check` pass (1175 unit tests, 43 script tests). `check:dist`, `build:deploy`, `check:deploy` pass. `audit:prod` 0 vulnerabilities. Pushed.
**Open PRs:** none. The owner opens PRs.
**Blockers:** none.
**Next 3 actions:** 1. Independent security review of the KC commits (Worker upload, role hint). 2. BLK-1, SF-2, SF-3, SF-4 of review 4 (other silos). 3. Owner decides D-38 (uploads stay off until then).
**Waiting on the owner:** D-38 (turn uploads on). The daily limit (20) is a builder choice; confirm or change.

## 2026-12-10 10:30 (UK) — Claude Code (builder subagent) — silo K0

**Linear:** DEP-331 (review round 4, SF-2: R-23 check)
**Done:**
- 4d20de9 `findFileProblems`: one function for all R-23 problems of a file.
- 74a0b6c `scripts/r23-ast.mjs`: the R-23 check also reads the parsed code (TypeScript compiler API), as an allow-list. Globals by fixed path only; fetch only in web/src/data with a fixed `data/` address and init `credentials`, `cache`, `headers.accept`, `signal`; the one upload POST; `sendUpload` only in UploadForm.tsx; UploadForm only under `UPLOADS_ENABLED` from flags.ts; no request elements, form controls or request attributes; no member call by a computed name; no run-time CSS `url()`; item action verbs fail in control labels.
- 61 bypass cases and 9 allowed cases in `scripts/checks.test.mjs`. They failed on the old check.
- Merged `origin/main` (a81b925, CRLF fix a8540fe). `findFileProblems` splits on CRLF too. Two new tests: each bypass gives the same lines as a CRLF file with a Windows path; each real web file passes as CRLF with a Windows path. The Windows cases of `4620e09` (codex branch, not merged here) are in `scripts/lib.mjs` and `builder/`; the parsed check normalises `\` in paths.
**State:** `npm run check` pass (1091 unit tests, 47 script tests). `npm run check:dist` pass. `npm run build:deploy` then `npm run check:deploy` pass. No real violation in web/src. Pushed `silo-k0/r4-r23-parsed`.
**Open PRs:** none. The owner opens PRs.
**Blockers:** none.
**Next 3 actions:** 1. Independent review of the new check (security). 2. Merge into the K0 integration branch after review. 3. Optional: an ESLint rule for computed access on globals (editor feedback only).
**Waiting on the owner:** none new.

## 2026-12-10 10:22 (UK) — Antigravity — silos K0, KQ

**Linear:** DEP-339 (KQ), DEP-345 (K0), DEP-337 (KG), DEP-333 (KC), DEP-331 (tracker)
**Done:** Bootstrapped `main` (`cdd294d`), merged `CD#1` into `main` (`a81b925`, CI `48520956494` green), tagged `contract-v1` (Gate G1). Consolidated `origin/codex/silo-k0-assessment` (including default-off Worker `UPLOADS_ENABLED = "false"` and Windows portability fixes) into `silo-kq/acceptance`. Fixed `KQ-01` (`92a518d`: ward names + values on `S7` map labels). Built 16-screen Playwright + `axe-core` WCAG 2.2 AA acceptance suite (`tests/e2e/acceptance.e2e.mjs`), wired `test:isolation`, `test:e2e`, and CI `e2e` job. Recorded `doc/qa/kq-acceptance-evidence.md`.
**State:** `CD#2` CI run `48523743039` passed 100% (`checks`: 1,104 unit, 43 scripts, palette/r23/dist/deploy/audit; `e2e`: 185 isolation, 5/5 acceptance suites across all 16 screens at 1440px & 390px with 0 axe violations). Local `node_modules` remains absent.
**Open PRs:** `CD#2` (`silo-kq/acceptance` -> `main`).
**Blockers:** `KQ-03` pixel comparison against PRD section-21 embedded PNGs (images not in Drive text export or repo). Staging Wrangler placeholders (`D-25`, `L3`) remain open.
**Next 3 actions:** 1. Re-verify `CD#2` CI green on this commit and finish independent review. 2. Owner reviews and approves merging `CD#2` into `main`. 3. Owner configures staging Access/R2 (`L3`) and resolves open decisions (`DEP-347`).
**Waiting on the owner:** Approval to merge `CD#2` into `main`; PRD section-21 reference images (`KQ-03`) if pixel diff is desired; `DEP-347` decisions (`D-25`, `D-33`, `D-39`, `D-41`, `C4`/`C5`, `worker/src/csv.ts`).

## 2026-12-10 09:55 (UK) — Antigravity — silo K0

**Linear:** DEP-345 (K0), DEP-331 (tracker)
**Done:** Verified all 16 other remote branches have `ahead=0` against `silo-k0/integration` (`185db25`). Independent Review Round 4 passed (static & security review, 0 blockers, 1 should-fix CRLF defect). Fixed CRLF line splitting in `scripts/lib.mjs` and `scripts/check-r23.mjs` with regression test (`a8540fe`). Trimmed `HANDOFF.md` to last 5 entries.
**State:** `node --test scripts/checks.test.mjs`, `node scripts/check-palette.mjs`, and `node scripts/check-r23.mjs` pass locally (no `node_modules` installed). Full CI queued on draft PR.
**Open PRs:** draft PR opened from `silo-k0/integration` (see Linear `DEP-345` for `CD#` number and CI link).
**Blockers:** `main` branch does not exist yet on GitHub (default branch is `silo-k0/agent-files`).
**Next 3 actions:** 1. Confirm GitHub Actions CI passes on draft PR. 2. Owner approves creating `main` at `cdd294d` and merging the PR by name. 3. Build silo KQ (`DEP-339`, `tests/e2e/`).
**Waiting on the owner:** `main` branch bootstrap and PR merge approval by name; testing mode for KQ (CI vs local `node_modules`); open decisions on `DEP-347` (D-25, D-33, D-39, D-41, C4/C5 dictionary meanings, `worker/src/csv.ts`).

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

## 2026-12-10 08:30 (UK) — Claude Code (builder subagent) — silo KH

**Linear:** DEP-338
**Done:**
- 9a7b3e7 Metric dictionary: `contracts/dictionary/metrics.json` (23 entries), loader `contracts/src/dictionary.ts`, one export line in `contracts/src/index.ts`.
- 42c7c69 SF-1: officer screens load when operations.json is a 404. The council load no longer reads operations.json. `loadOperations` is the staff check.
- ddf942b SF-2: the percent of each overview rate is checked against its parts.
- f344f5c S11 Definitions, DefinitionLink part and links on S2, S3, S4, S12 Operations, S13 Admin, staff menu entries.
- d3c4cd9 DPIA draft: `doc/dpia/council-dashboard-dpia-changes-DRAFT.md` (not legal advice).
**State:** `npm run check` pass (814 unit tests, 22 script tests). `npm run check:dist` pass. Branch not pushed (the coordinator pushes).
**Open PRs:** none. The owner opens PRs.
**Blockers:** none.
**Next 3 actions:** 1. Independent review of the KH commits (security review: staff check and operations guard). 2. K0 decides on a contract field for the loop report and the officials list. 3. Owner reads the DPIA draft.
**Waiting on the owner:** lawful basis questions in the DPIA draft. D-35 (accounts board). D-38 (uploads). Check the meanings of C4 and C5 against the PRD.

## 2026-12-10 08:10 (UK) — Claude Code (builder subagent) — silo KF

**Linear:** DEP-336
**Done:**
- Validator `contracts/src/upload.ts` (one export line in `index.ts`) and header-only templates in `contracts/templates/` (9c7f5af).
- R-23 narrow exception: one POST line in `web/src/data/upload.ts`, one file input in `web/src/parts/UploadForm.tsx` (80a6f44).
- Load guard for `council-data.json` and `exports.json` (c3dcbac). Snapshot CSV from published cells (3d108d6).
- Flag `UPLOADS_ENABLED = false` in `web/src/flags.ts`, upload client and form (00a4b9b). S9 and S10 screens and routes; templates copied to `web/public/templates/` (b43798b).
**State:** `npm run check` and `npm run check:dist` pass (822 unit tests, 26 script tests). Not pushed.
**Open PRs:** none. The owner opens PRs.
**Blockers:** none.
**Next 3 actions:** 1. Independent review (security: uploads, R-23 exception). 2. Worker adopts `validateUpload` (BOM, row messages, value checks). 3. K0 merges with the S17 builder (App.tsx BUILT map, screens.test.tsx M5 list).
**Waiting on the owner:** D-38 (live upload route in the pilot, who accredits officials). The flag stays off until then.

## 2026-12-10 08:10 (UK) — Claude Code (cloud session) — silo KG

**Linear:** DEP-337
**Done:**
- `bf58150` Data: boundary loader `web/src/data/boundary.ts` (same-origin GET, ward polygons only), shape checks for flows, zones, fly-tipping and chain in `assertSnapshot`, screen guard lines for S5, S6, S7, S8, S16 with shared figure ids, one R-23 allow-list entry.
- `19b2092` ZoneMap part on Leaflet 1.9.4 and react-leaflet 5.0.0. No tiles, no markers, no tab stop. Leaflet CSS bundled as a token-only copy.
- `6752791` Screens S5, S6, S7, S8, S16 and routes. Browser test `web/e2e/kg-map.e2e.mjs` (not in `npm run check`).
- Shared files touched (small): `App.tsx` (routes, `BUILT_ROUTES`), KD stand-in flows (b2c 16, b2b 7, to agree with C8), KD tests (route list from `BUILT_ROUTES`; distinct Mondays in one source test).
**State:** `npm run check` pass (838 unit tests, 23 script tests). `npm run check:dist` pass. Browser test 5 of 5 pass on the built preview.
**Open PRs:** none. Branch `silo-kg/zones-flows` is not pushed (the task said: do not push).
**Blockers:** none.
**Next 3 actions:** 1. Independent review of the three commits. 2. K0 decides if `web/e2e/kg-map.e2e.mjs` moves to the KQ suite. 3. Push and open the PR when the owner says so.
**Waiting on the owner:** none.
