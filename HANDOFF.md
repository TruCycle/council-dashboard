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

## 2026-12-10 13:23 (UK) — Cursor Grok Build — silo KD
**Linear:** DEP-334 (KD), tracker DEP-331
**Done:** Branch `silo-kd/support-pages` from `silo-k0/integration` (`ffc610a`). Built the three static footer pages that were still placeholders: `/data-issue` (what to note; no form, no send), `/privacy` (synthetic showcase only; formal notice waits for L4), `/accessibility` (keyboard and heading behaviour; axe is a check, not a certificate). Exported `StaticPage` from `Placeholder.tsx`. Six unit tests in `SupportPages.test.tsx`. Updated `web/README.md`.
**State:** `npm run check` pass. `check:dist`, `build:deploy`, `check:deploy` pass. R-23 69 web files. No network load on the three routes.
**Open PRs:** none opened by this session. Ready text for the owner: stack on `silo-k0/integration` or open `silo-kd/support-pages` → `silo-k0/integration`. Also open: CD#3 draft (`silo-k0/integration` → `main`), CD#4 governance drafts.
**Blockers:** none for these pages. Showcase silos K0–KQ are already built. L1–L5 stay gated (owner decisions, real data, or `backend-api`).
**Next 3 actions:** 1. Owner reviews and merges CD#3 (round 4/5 fixes) into `main` by name. 2. Owner merges this KD support-pages branch after review. 3. Owner resolves DEP-347 (D-25 staging, D-39/BLK-A, D-41) before L packages.
**Waiting on the owner:** Merge approval for CD#3 and this branch by name; D-25 (subdomain, Access, R2); D-39; D-41; do not start L1–L5 without those gates.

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

