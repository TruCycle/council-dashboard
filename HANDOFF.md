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

## 2026-12-10 — Codex continuation — KG, KQ, KA with K0 coordination (IN PROGRESS)

**Linear:** KG DEP-337; KQ DEP-339; KA DEP-332; K0 DEP-345.
**Baseline:** `0ef339e` on `codex/silo-k0-assessment` (already pushed). Owner asked to continue ward labels, remaining acceptance, and the timeout with subagents.
**Active file ownership:**

| Owner | Silo | Files owned | Work |
|---|---|---|---|
| `ward_labels` subagent | KG | `web/src/parts/ZoneMap.tsx`, `web/src/parts/ZoneMap.test.tsx`; any extra map CSS needs K0 coordination | R-28 ward name + safe published value, regression tests; no token or contract changes. |
| `fixture_timeout` subagent | KA | `fixtures/src/events.test.ts`; fixture implementation changes only after K0 coordination | Diagnose slow validation, preserve coverage, make runtime reliable without increasing timeouts. |
| `acceptance_checks` subagent | KQ | `tests/e2e/`; read-only app inspection | All-screen desktop/mobile, keyboard, console/network and automated accessibility checks; reference evidence and remaining limits. |
| Codex coordinator | K0 | `HANDOFF.md`, `ASSESSMENT.md`, root `package.json`/lockfile, `.github/`, runner integration if needed | Dependency/CI coordination, full verification and fresh independent reviews. |

**Coordination:** shared branch; no agent switches branches or commits/pushes. Only K0 updates HANDOFF.md. No concurrent app edits outside these ownership areas. Agents report before expanding scope. Heavy tests are coordinated to avoid CPU contention.
**State:** work started, no new PASS claimed. Synthetic data only; upload and accounts flags remain off. No production/DNS/Access/data change is part of this continuation.
**Next 3 actions:** 1. Reproduce map and timeout failures. 2. Fix narrowly and run KQ against the built result. 3. Independently review and verify the combined branch, record results and push.
**Waiting on owner:** none for this authorised local continuation. Existing merge/deploy and real-data gates remain.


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

## 2026-12-10 07:55 (UK) — Claude Code (builder subagent) — silo KE

**Linear:** DEP-335
**Done:** Screen S17 Leaderboard on branch `silo-ke/leaderboard` (commit 6544d23). RankTable part. Build flag `ACCOUNTS_BOARD = false` in `web/src/flags.ts`. Leaderboard checks in `assertSnapshot.ts`. S17 lines in `guards.ts` (same ward ids as zones.json, partners against b2c + b2b). Route `/leaderboard`.
**State:** `npm run check` and `npm run check:dist` pass (785 unit tests, 40 files). S17 checked in a built preview with Playwright.
**Open PRs:** none. The owner opens PRs.
**Blockers:** none.
**Next 3 actions:** 1. Independent review of the S17 commit. 2. Owner opens the PR from `silo-ke/leaderboard`. 3. K0 merges the one-line conflicts in `App.tsx` and `screens.test.tsx` with the S9 and S10 branch.
**Waiting on the owner:** D-35 (accounts board). The flag stays off until then.

## 2026-12-10 04:15 (UK) — Claude Code (cloud session) — silos K0, KA, KD

**Linear:** DEP-345 (K0), DEP-332 (KA), DEP-334 (KD)
**Done:**
- K0: workspaces, CI, contract 1.1 (`contracts/src/index.ts`), shared suppression helpers, R-23, palette and bundle checks, snapshot writer (`scripts/write-snapshots.ts`).
- KA: three invented councils, event generator, expected totals, edge events, showcase from one raw model, uploads, boundaries.
- KD: shell, shared parts, screens S1, S2, S3, S4, S18. The web app reads published files from `/data/` and checks them at run time.
- All three are merged on `silo-k0/integration`. Nothing is on `main`.
**State:** `npm run check` and `npm run check:dist` pass on `silo-k0/integration` (228 unit tests, 11 script tests). Review round 1: KA failed, K0 and KD passed with fixes. The fixes are in. Review round 2 was started on the integration head; read Linear DEP-345 for its result.
**Open PRs:** none. The owner opens PRs.
**Blockers:** No `main` branch yet. The organisation is on the GitHub Free plan, so this private repository has no branch protection. The tag `contract-v1` could not be pushed.
**Next 3 actions:** 1. Close the round 2 review findings. 2. Owner opens the PR from `silo-k0/integration`. 3. Start KC (Worker and isolation) and KB (builder).
**Waiting on the owner:** GitHub plan and repository visibility. D-25 (subdomain). D-33. D-39 (material list). Contract gaps for version 2 are listed on DEP-345.

## 2026-12-10 02:30 (UK) — Claude Code (cloud session) — silo K0

**Linear:** DEP-331 (tracker)
**Done:** Planning setup only. Linear project "TruCycle Council Dashboard" with tracker DEP-331 and 13 packages (DEP-332 to DEP-344). Notion plan page. These three agent files. No application code exists.
**State:** No code, no tests, no CI. Nothing to run.
**Open PRs:** none
**Blockers:** Linear has no package yet for K0, KB or the owner decisions. Contract v1 is not written.
**Next 3 actions:** 1. K0: scaffold the workspaces and CI, then fill the Commands table in `AGENTS.md`. 2. K0: write and freeze contract v1. 3. KA and KD start from the contract.
**Waiting on the owner:** D-19 (silo assignment), D-25 (subdomain), D-33 (screen-share or officer sign-in), and the three Linear packages that were not created.
