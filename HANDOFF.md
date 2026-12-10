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
