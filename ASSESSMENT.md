# Council dashboard assessment — 10 December 2026

## Scope and source baseline

Repository: [TruCycle/council-dashboard](https://github.com/TruCycle/council-dashboard), integration commit `185db25f8a145864ad2848c1e03cd165c40e8094`. Local continuation branch: `codex/silo-k0-assessment`.

Read the [Notion build plan](https://www.notion.so/432dcc63d275810e8956df697d0ec4d5), the [Linear project](https://linear.app/macaddy/project/trucycle-council-dashboard-8a876b6dd283), K0/KQ/KC/KB packages and owner-decision comments. Read `AGENTS.md`, `HANDOFF.md`, `CLAUDE.md`, `web/README.md`, the draft DPIA change list, CI/configuration and selected implementation/tests. KQ fetched PRD v1.10 text through Drive. The original Claude session showed a blank page and supplied no readable evidence.

## Source reconciliation

- Notion's latest status says all build silos are integrated, with review round 4 and KQ still open. The checked-out integration commit matches the recorded `185db25`.
- Linear's project description and tracker retain early planning text saying no repository/code exists. Package descriptions often still say evidence pending; later comments contain build/review results. Do not treat those early descriptions as current implementation status.
- Live repository inspection found no `main` branch, no open PR and no Actions runs at the time of the check. CI triggers on pull requests and pushes to `main`; local tests do not establish a remote CI pass.
- `web/README.md` still describes S5–S17 as placeholders. `web/src/App.tsx` implements these menu routes; the three footer support pages remain placeholders. The documentation needs a K0/KD reconciliation.
- D-40 is decided: sparse council-weeks fail closed. D-41 remains open before real pilot data; its revision risks are not accepted merely because tests pass.

## Chosen silos and ownership

| Silo | Owner | Files | Purpose |
|---|---|---|---|
| K0 | Coordinator | `HANDOFF.md`, `ASSESSMENT.md`, `scripts/lib.mjs`, `scripts/checks.test.mjs`, `scripts/build-deploy.mjs` | Baseline, records, verification and Windows checker portability |
| KQ | `kq_acceptance` | `tests/e2e/` | PRD acceptance matrix and browser evidence |
| KC | `kc_isolation` | `worker/` | Independent isolation review and default-off upload capability correction |
| KB | `kb_suppression` | `builder/` | Independent suppression/history review and Windows test-path correction |

The original K0/KA/KD bootstrap sequence is already implemented. Acceptance and privacy checks are the useful continuation. No shared contract, design token or resident-app change is assigned.

## Confirmed findings and work

1. **Worker uploads were not disabled by the browser flag.** An authenticated valid upload could return 202 and write to quarantine while `web/src/flags.ts` was false. Fixed locally: the Worker switch defaults off, with zero-write and no-body-read tests. Independent review passed; all 368 Worker tests passed serially. See `worker/KC-REVIEW-2026-12-10.md`.
2. **Windows builder test collection failed.** `new URL(...).pathname` produced an invalid drive path. KB changed the test to `fileURLToPath`; application logic is unchanged. All 104 builder tests passed after the fix. See `builder/KB_REVIEW.md`.
3. **Windows CRLF caused R-23 false positives.** The source reader retained trailing carriage returns, so comment removal failed. A regression test failed before the change. Splitting CRLF/LF correctly fixes the issue without changing allow-lists. All 42 script tests and the R-23 check pass; a separate reviewer passed the change.
4. **Staging is not configured.** Wrangler still contains Access and R2 placeholders and disables workers.dev/preview routes. Configuration fails closed. Local checks cannot prove real Access policy coverage, claim mapping, R2 permissions or live tenant isolation.

## Verification so far

- Node 24; locked npm dependencies installed with lifecycle scripts disabled.
- Full unit suite: 1,091 passed after the builder test-path fix, before the new Worker capability tests.
- Worker baseline: 355 tests passed, including ISO-01–ISO-06.
- Builder: 104 tests passed, including 15 history tests and the fixture cross-week integer checks.
- Script tests: 42 passed after the CRLF regression fix.
- Local synthetic build, palette checks, R-23 source check and built bundle check passed.
- KQ evidence is in `tests/e2e/KQ-ACCEPTANCE-2026-12-10.md`. Overview, Sign-in and desktop Zones loaded; R-28 ward labels omit names. Full visual/mobile/keyboard/accessibility/network acceptance remains open. Final verification is recorded below; acceptance remains open. No deployment, real-data or production-readiness pass is claimed.

## Remaining gates

- Finish KQ visual, keyboard, accessibility, responsive and no-outside-request evidence for each required screen/rule. PRD text omits embedded reference images; visual fidelity needs those images or the source design.
- Independently review the upload capability fix on its final commit.
- Complete staging configuration with the owner; then prove Access and isolation on the deployed hostname.
- Obtain named merge approval. Real data, accounts leaderboard and live uploads retain their separate decisions and governance gates.

## Continuation evidence

- KQ confirmed KQ-01 in the rendered Zones map: names are absent from permanent ward labels. It remains unfixed in KG. The acceptance cases file covers 16 screens, 6 rules and 6 ISO references. It is a matrix, not an executed all-screen browser suite.
- KQ confirmed that acceptance does not run in required CI; the existing optional KG browser suite skips without Playwright. G5/G6 must remain open.
- The deploy-build script also failed on Windows because `execFileSync('npm', ...)` cannot launch npm's command wrapper. K0 changed it to launch the installed TypeScript CLI through Node, preserving the same web tsconfig. The failure was reproduced before the fix. `build:deploy` and `check:deploy` now pass: no data directory or data files are in the Worker assets.
- Production dependency audit: zero reported vulnerabilities at this check. This does not cover deployment configuration or all future advisories.
- Worker fix independent review: PASS; Windows line-reader independent review: PASS. Build-launcher independent review: PASS.
- Initial final parallel unit run: 1,101 passed and 3 timed out at five seconds. Serial rerun: 1,103 passed, one fixture test hit the same five-second limit. The isolated fixture file then passed all 31 tests unchanged (the slow test took 4.375 seconds). This establishes a runtime-sensitive test, not a single green final full-suite run. Do not present the parallel run as green.
## Final state for handover

- Typecheck, lint, source palette/R-23, 42 script tests, local synthetic build, built palette/bundle, deploy build, deploy-data exclusion and production dependency audit each passed. No deployment was performed.
- Final serial unit suite: 1,103 pass and one five-second fixture timeout; isolated fixture rerun: 31/31 pass unchanged. Worker independent review: 368/368 pass. Keep the exact-head CI gate open until a complete stable run is recorded.
- Source commits: `4620e09` (Windows tests/checker), `da5f287` (Worker upload capability), `01ec954` (deploy typecheck launcher).
- KQ report and JSON matrix are complete assessment artifacts; acceptance is not complete. Ward names remain a KG fix. Staging placeholders and owner decisions remain unchanged.
- Linear and Notion were read; their remote records were not changed in this session. HANDOFF.md records exact file ownership and the continuation tasks.