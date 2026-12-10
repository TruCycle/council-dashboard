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

## 2026-12-10 14:38 (UK) — Cursor Grok Build — silo KQ
**Linear:** DEP-339
**Done:** The leaderboard guard now rejects a whole percent that is not `Math.round(100 * numerator / denominator)` when both parts are published values. The test failed first, then the check was added in `assertRankRows`. A null percent is still allowed. This does not hide or reveal a count: both parts are already published. It stops a file from showing a share its parts do not support.
**State:** `web/src/data/leaderboard.test.ts` passed, 29 tests. The full `npm run check` was not re-run after this change. CI on CD#8 will run again when this commit is pushed.
**Open PRs:** CD#8 (this branch, draft, CI was green on `96baf100`). CD#3, CD#6, CD#7, CD#4.
**Blockers:** review round 6. KQ-03.
**Next 3 actions:** 1. CI on the new head of CD#8. 2. Integration answers the DEP-345 question. 3. Do not merge CD#3 or CD#8, and do not deploy `main`.
**Waiting on the owner:** D-25, D-39, D-41.

## 2026-12-10 14:29 (UK) — Cursor Grok Build — silo KQ
**Linear:** DEP-339
**Done:** `npm run check` passed on `silo-kq/r6-read` (typecheck, lint, 1342 unit tests, 61 script tests, palette 65 files, R-23 68 files, build). The nine extra category-group seeds are in that 1342. Then `check:dist` passed (built CSS and bundle, 17 files, 36 patterns) and `audit:prod` reported 0 vulnerabilities. `build:deploy` and `check:deploy` were not re-run. This is not a review round 6 pass.
**State:** Those commands passed at 14:25 to 14:29 UK.
**Open PRs:** CD#3, CD#6, CD#7, CD#4. No new PR.
**Blockers:** review round 6. KQ-03.
**Next 3 actions:** 1. Integration answers the DEP-345 question. 2. Owner names the merge of CD#3 after a pass. 3. Do not deploy `main`.
**Waiting on the owner:** D-25, D-39, D-41.

## 2026-12-10 14:24 (UK) — Cursor Grok Build — silo KQ
**Linear:** DEP-339
**Done:** On `silo-kq/r6-read`, `npm run test:isolation` passed (6 files, 187 tests: ISO-01 62, ISO-02 32, ISO-03 57, ISO-04 7, ISO-05 22, ISO-06 7). `npm run check:r23` passed (web, 68 files). `npm run check:palette` passed (web/src, 65 files). The evidence file records these. Live staging probes were not run.
**State:** Those three commands passed at 14:23 UK. `npm run check` was not re-run. This is not a review round 6 pass.
**Open PRs:** CD#3, CD#6, CD#7, CD#4. No new PR.
**Blockers:** review round 6. KQ-03. D-25 for live isolation probes.
**Next 3 actions:** 1. Integration answers the DEP-345 question. 2. Owner names the merge of CD#3 after round 6. 3. Do not deploy `main`.
**Waiting on the owner:** D-25, D-39, D-41.

## 2026-12-10 14:22 (UK) — Cursor Grok Build — silo KQ
**Linear:** DEP-339
**Done:** Re-ran the browser acceptance suite on this branch (built snapshot `2026-11-30-r1`, contract 1.4.0). `npm run build` then `npm run test:e2e`: 5 tests passed. Sixteen screens at 1440 and 390, axe 0, same-origin GET, keyboard on S2, S7 and S9, and rules R-23 to R-28. The evidence file `doc/qa/kq-acceptance-evidence.md` now describes this run. The older CD#2 write-up is in git history. KQ-03 (PRD section 21 images) was not run.
**State:** e2e 5 passed. `npm run check` was not re-run. This is not a review round 6 pass, and it does not close G2 or G6.
**Open PRs:** CD#3, CD#6, CD#7, CD#4. No new PR from this run.
**Blockers:** review round 6. KQ-03 still needs the PRD images, which are not in the repo.
**Next 3 actions:** 1. Integration answers the DEP-345 question on round 6. 2. Owner names the merge of CD#3 after a pass. 3. Leave KQ-03 open until the images are available without copying the confidential PRD into the repo.
**Waiting on the owner:** D-25, D-39, D-41. Do not deploy `main`.

## 2026-12-10 14:20 (UK) — Cursor Grok Build — silo KQ
**Linear:** DEP-339
**Done:** On `silo-kq/r6-read`, the category-group reader now covers the twelve seeds named in the 15:10 UK entry. Seeds 4242, 512 and 101 were already tested. Seeds 2024, 23, 31337, 42, 7, 777, 9001, 99 and 1 were added and run: 9 passed, 0 findings. The reader is the in-repo one (`auditCouncil` plus the true groups and the guessed map). This is not the external xaudit5 run, and it is not a review round 6 pass.
**State:** Those 9 tests passed (about 20 to 28 seconds each). `npm run check` was not re-run.
**Open PRs:** CD#3, CD#6, CD#7, CD#4. No new PR.
**Blockers:** review round 6. The questions on DEP-345 are still open.
**Next 3 actions:** 1. Integration says whether these twelve seeds close round 6. 2. Act on that answer. 3. Owner names the merge of CD#3 after a pass.
**Waiting on the owner:** D-25, D-39, D-41. Do not deploy `main`.
