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

## 2026-12-10 15:48 (UK) — Cursor Grok Build — silo KQ
**Linear:** DEP-339, DEP-347
**Done:** Integration posted the KQ-03 triage on DEP-339 at 15:47 UK. Fourteen differences are deliberate. Seven gaps wait until after review round 6. Seven owner questions are listed on DEP-347 and are not decided. `doc/qa/kq-03-local-preview.md` now points at that triage. No screen changed.
**State:** No new test. CI on `b6efa4d` was already green. This is not a review round 6 pass.
**Open PRs:** CD#8 (this branch, draft). CD#7 at `a3b83bf`. CD#3, CD#6, CD#4, CD#5.
**Blockers:** review round 6. The seven gaps stay unbuilt until after that pass. KQ-03 on staging. D-25.
**Next 3 actions:** 1. Owner restarts review round 6. 2. After a pass, one small package for the seven gaps. 3. Do not merge CD#3 or CD#8, and do not deploy `main`.
**Waiting on the owner:** restart of review round 6, named merge of CD#3 after a pass, the seven open questions on DEP-347, D-25, D-39, D-41.

## 2026-12-10 15:40 (UK) — Cursor Grok Build — silo KQ
**Linear:** DEP-345, DEP-339
**Done:** Integration's 15:32 UK answer is recorded here. `silo-kq/footer-acceptance` at `a3b83bf` already contains `aaa7e53`, so there is no merge commit. The local section 21 comparison is `doc/qa/kq-03-local-preview.md` (local preview, not staging). The staging run sheet is `doc/qa/staging-run-sheet.md`. No screen was a pixel match.
**State:** The comparison used `npm run build` and a local preview at 1440 px. `npm run build:deploy` was not the preview, because that build omits the snapshot. No new unit test. This is not a review round 6 pass.
**Open PRs:** CD#8 (this branch, draft). CD#7 at `a3b83bf`. CD#3, CD#6, CD#4, CD#5.
**Blockers:** review round 6. KQ-03 on staging. D-25 before the staging sheet can be run.
**Next 3 actions:** 1. CI on this commit. 2. Owner restarts review round 6. 3. Do not merge CD#3 or CD#8, and do not deploy `main`.
**Waiting on the owner:** restart of review round 6, named merge of CD#3 after a pass, D-25, D-39, D-41.

## 2026-12-10 15:04 (UK) — Cursor Grok Build — silo KQ
**Linear:** DEP-345, DEP-342, DEP-343
**Done:** Integration answered the two questions on DEP-345 (14:46 and 14:47 UK). The twelve-seed reader does not close review round 6. It is supporting evidence. Round 6 is the external suite on `aaa7e53`, plus a new attacker class, plus a reviewer who wrote no code on that commit. Integration runs it when the owner restarts it. KH updates the CD#4 drafts. I posted the contract 1.4.0 and flag-off `/upload` differences on DEP-342 and DEP-343. I did not edit those drafts and I did not push `silo-kh/l3-l4-governance-drafts`.
**State:** No new tests. CI on `d7c7607` already passed (run 48574063295). This entry is a record of that answer.
**Open PRs:** CD#8 (this branch, draft). CD#3, CD#6, CD#7, CD#4. CD#4 stays a draft for KH.
**Blockers:** review round 6, which waits on the owner to restart the external tools. KQ-03 waits for staging.
**Next 3 actions:** 1. KH updates the drafts. 2. Owner restarts review round 6. 3. Do not merge CD#3 or CD#8, and do not deploy `main`.
**Waiting on the owner:** restart of review round 6, named merge of CD#3 after a pass, D-25, D-39, D-41.

## 2026-12-10 14:57 (UK) — Cursor Grok Build — silo KQ
**Linear:** DEP-339
**Done:** The acceptance suite no longer records R-24 as a full pass. The logo-hash check is "Pass (logo hash only)". KQ-03 (PRD section 21 pixel comparison) is listed under `notAutomated` and the suite report says Not run. `npm run build` then `npm run test:e2e`: 5 passed. The first attempt failed because `web/dist` had no `data/` folder after `build:deploy`. Rebuilding the showcase restored it.
**State:** e2e 5 passed at 14:57 UK. CI on `e67f4c6` had already passed (`checks` and `e2e`, run 48570340281). This commit will start a new run.
**Open PRs:** CD#8 (this branch, draft). CD#3, CD#6, CD#7, CD#4.
**Blockers:** review round 6. KQ-03.
**Next 3 actions:** 1. CI on this commit. 2. Integration answers the DEP-345 question. 3. Do not merge CD#3 or CD#8, and do not deploy `main`.
**Waiting on the owner:** D-25, D-39, D-41.

## 2026-12-10 14:38 (UK) — Cursor Grok Build — silo KQ
**Linear:** DEP-339
**Done:** The leaderboard guard now rejects a whole percent that is not `Math.round(100 * numerator / denominator)` when both parts are published values. The test failed first, then the check was added in `assertRankRows`. A null percent is still allowed. This does not hide or reveal a count: both parts are already published. It stops a file from showing a share its parts do not support.
**State:** `web/src/data/leaderboard.test.ts` passed, 29 tests. The full `npm run check` was not re-run after this change. CI on CD#8 will run again when this commit is pushed.
**Open PRs:** CD#8 (this branch, draft, CI was green on `96baf100`). CD#3, CD#6, CD#7, CD#4.
**Blockers:** review round 6. KQ-03.
**Next 3 actions:** 1. CI on the new head of CD#8. 2. Integration answers the DEP-345 question. 3. Do not merge CD#3 or CD#8, and do not deploy `main`.
**Waiting on the owner:** D-25, D-39, D-41.
