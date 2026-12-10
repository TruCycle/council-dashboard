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

## 2026-12-10 — Codex — Silo K0, CD#3 round-six privacy review

**Linear:** DEP-345 (integration), DEP-346 (suppression), DEP-333 (Worker), DEP-347 (owner decisions).
**Reviewed baseline:** `aaa7e5377a832146395d7475158712693c10631a` on `silo-k0/integration`, contract 1.4.0. Verified that the checkout, remote branch and open draft [CD#3](https://github.com/TruCycle/council-dashboard/pull/3) agree. The handoff is on a separate documentation branch. Product and test sources are unchanged.
**State: OPEN.** [GitHub Actions run 48560191461](https://github.com/TruCycle/council-dashboard/actions/runs/48560191461) passed both jobs on this SHA, including 1,333 unit tests, 61 checker tests, browser/Worker checks and the deploy artifact check. The local default Windows run passed 1,330 of 1,333 tests. Three builder tests exceeded their allotted time and Vitest recorded two worker RPC timeouts. The five builder category-material tests and 20 history tests passed in that run. A focused rerun with one worker passed all 517 tests across 20 files, including the three earlier timeouts, the Worker suite and category-group contract and browser-guard tests. No test source or timeout changed. Local checker, R-23 and deploy-artifact checks also passed. The production dependency audit reported zero vulnerabilities. The separate development audit reported three entries, including critical entries for Vitest and tinypool. Track a compatible upgrade and rerun CI separately from this reviewed commit.

**Source findings:**

- The builder derives category groups from one council-week, includes the associated equations before suppressing numeric cells, and emits the group metadata with the protected figures. Historical audits rebuild equations from published snapshots. The web validator rejects missing or structurally invalid version 1.4 groups and the display guard checks linked figures. The repository tests support those controls.
- `contracts/src/index.ts` and `builder/src/build.ts` show that group membership and link flags are derived from weekly observations and are published separately from the protected numeric cells. These metadata disclose relationships even where counts are hidden. This is an open review question about what the published metadata can reveal by itself or over time. No newly recoverable count was established in this source review.
- Worker routing checks the Access token and takes the council and role from verified claims. Data reads use the token's council, `operations.json` is staff-only and responses use `private, no-store`. Uploads are off by default. Local contract checks do not verify live Access or private R2 policy.

**Blockers:** The integration record requires separate external-suite evidence for the exact SHA, independent coverage of a new category-group inference class and a written independent verdict. The external suite is not in this checkout. CD#8's twelve-seed reader result is supporting evidence and runs on a different SHA. D-41 remains open before real pilot revisions. D-25 still gates authenticated staging. Keep CD#3 open as a draft and leave the merge for the owner.

## 2026-12-10 15:30 (UK) — Claude Code (integration session) — silo K0

**Linear:** DEP-345
**Done:** All round 5 fixes are merged into `silo-k0/integration`:
- `silo-kc/r5-upload-404`: m-A, m-B and K09.
- `silo-k0/r5-r23-gaps`: SF-A, and mutants R01 to R12.
- `silo-k0/r5-category-material`: BLK-A, and mutants B02 to B05. **Contract 1.4.0** adds `Flows.category_groups`. Every silo must use it.

HANDOFF.md is trimmed to the last five entries, as AGENTS.md requires. Older entries are in git history before this commit. They include the Antigravity, Codex assessment, KF, KG and KH entries, and the review 4 fix entries.

Review 5 m-C: silo KB's sessions (`e023f0e`, `8452ca6`, cross-week history rule) had no entry. Their work is in the K0 entries of 09:30 and 11:30, and on DEP-346.
**State:** on this commit, `npm run check` pass (1333 unit, 61 script, R-23 68 files), `check:dist` pass, `build:deploy` and `check:deploy` pass, `audit:prod` 0 vulnerabilities. Review round 6 comes next.
**Open PRs:** none new. After review round 6 passes, the owner opens the PR `silo-k0/integration` → `main`.
**Blockers:** review round 6.
**Next 3 actions:** 1. Review round 6. 2. Give the owner the PR text. 3. Staging after D-25.
**Waiting on the owner:** D-25 (no Worker, subdomain or R2 bucket until `main` is fixed), D-39 (a fixed category→material map could hide fewer cells than per-week groups), D-41, optional branch protection on `main`.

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
