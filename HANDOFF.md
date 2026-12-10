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

## 2026-12-10 23:19 (UK) — Claude Code builder — silo K0

**Linear:** DEP-331
**Done:** Review round 7 fixes on `silo-k0/r7-fixes` (from `main` `72fd9de`). BLK-1: `ratePercent(n, d)` in `contracts/src/rate.ts` (exact, round half up); the builder `rate()`, `assertRate`, the leaderboard rank-row check, the showcase rate and `sharePercent` use it (`d76cbec`). Contract stays 1.4.0. Showcase output did not change. SF-1 and m-4: R-23 refuses link address parts and Attr nodes (`c9ead2a`). m-1 and m-2: data-issue text, S17 zone choices (`88e345e`). m-3: self-audit test that only a group line catches (`1a43747`). m-5: governance drafts (`9fa2b9a`).
**State:** `npm run check` pass (1434 unit, 72 script, palette 68 files, R-23 71 files, build). `check:dist`, `build:deploy` + `check:deploy`, `audit:prod` (0), `test:isolation` (187), `build` + `test:e2e` (7 of 7) pass. Mutants R01, M2 and 6 new R-23 mutants are killed.
**Open PRs:** none from this branch. The owner or integration opens the PR.
**Blockers:** none in the code. An independent review of this branch is needed.
**Next 3 actions:** 1. Fresh reviewer checks this branch head. 2. Owner decides on a PR to `main`. 3. Do not deploy `main` before BLK-1 is merged.
**Waiting on the owner:** a PR and a named merge. D-25, D-39, D-41, and sign-off of the L3/L4 drafts.

## 2026-12-10 21:31 (UK) — Cursor Grok Build — silo KG

**Linear:** DEP-339
**Done:** CD#10 took in `main` at `7d5d793` (CD#9 merged; merge follows). Gaps 1 to 6 stay: zone filter on S2, S7, S8 and S17, S5 channel tiles, S7 scale bar, north arrow and zones export link, S8 tiles, S10 pickers, S11 group picker. The footer acceptance stays. Gap 7 and an S11 search box are not built.
**State:** GitHub `checks` and `e2e` on this commit are the check before merge. The owner named the open green pull requests.
**Open PRs:** CD#10 (`silo-kg/screen-gaps` → `main`). CD#9 is merged. CD#4, CD#6, CD#7 and CD#8 are merged. CD#5 is closed.
**Blockers:** none in the built screens.
**Next 3 actions:** 1. CI on this commit. 2. Merge CD#10 once CI passes. 3. Leave production, DNS and Access unchanged.
**Waiting on the owner:** D-25, D-27, D-33, D-35, D-36, D-38, D-39, D-41, and sign-off of the L3/L4 drafts. Do not deploy `main`.

## 2026-12-10 21:13 (UK) — Cursor Grok Build — silo KG

**Linear:** DEP-339
**Done:** Opened CD#10 from `silo-kg/screen-gaps`. It took in `main` at `4b239a5` (merge `2ebcb27`). Gaps 1 to 6 stay: zone filter on S2, S7, S8 and S17, S5 channel tiles, S7 scale bar, north arrow and zones export link, S8 tiles, S10 pickers, S11 group picker. The footer acceptance stays, and this commit adds the KQ-03 screen-gap browser check beside it. Gap 7 and an S11 search box are not built.
**State:** The branch's own check, before this merge, passed (1380 unit, 61 script, R-23 70 files, local e2e 6 of 6). GitHub `checks` and `e2e` on this commit are the check for CD#10. Not merged.
**Open PRs:** CD#10 (`silo-kg/screen-gaps` → `main`). CD#9 (`silo-k0/r6-hardening` → `main`). CD#4, CD#6, CD#7 and CD#8 are merged. CD#5 is closed.
**Blockers:** none in the built screens. Merge waits for the owner to name CD#10.
**Next 3 actions:** 1. CI on this commit. 2. Owner names CD#10 if it should merge. 3. Leave Gap 7 and the S11 search box until the owner changes the contract or R-23.
**Waiting on the owner:** a named merge of CD#10 and CD#9. D-25, D-39, D-41. Do not deploy `main`.

## 2026-12-10 21:12 (UK) — Cursor Grok Build — silo K0

**Linear:** DEP-331
**Done:** Opened CD#9 from `silo-k0/r6-hardening`. It took in `main` at `4b239a5` (merge `e40b441`). The review 6 findings stay: SF-1 R-23 copy check, SF-2 mutant tests, m-1 publish audit before any write, m-3 flag-off note, CI runner `ubuntu-24.04` with browser-install retries. Contract stays 1.4.0.
**State:** The branch's own check, before this merge, passed (1343 unit, 65 script, R-23 68 files, local e2e 5 of 5). GitHub `checks` and `e2e` on this commit are the check for CD#9. Not merged.
**Open PRs:** CD#9 (`silo-k0/r6-hardening` → `main`). CD#4, CD#6, CD#7 and CD#8 are merged. CD#5 is closed.
**Blockers:** none in the code. Merge waits for the owner to name CD#9.
**Next 3 actions:** 1. CI on this commit. 2. Owner names CD#9 if it should merge. 3. Screen gaps on `silo-kg/screen-gaps` still need their own pull request.
**Waiting on the owner:** a named merge of CD#9. D-25, D-39, D-41. Do not deploy `main`.

## 2026-12-10 21:01 (UK) — Cursor Grok Build — silo KH

**Linear:** DEP-342 (L3), DEP-343 (L4)
**Done:** CD#4 took in `main` at `d916d02` (merge `9f72132`). Commit `d0700c4` rewrote the four drafts in `doc/governance/` for contract `1.4.0`. Weekly category groups are labels and relationship flags, with no extra group count. A flag-off `POST /upload` is `405` with `Allow: GET, HEAD`. The cited code baseline remains `8c66573`, the same tree as integration `aaa7e53`.
**State:** GitHub `checks` and `e2e` passed on `5c704ab`. CI on this handoff commit is the check before merge. These drafts are not a legal sign-off. Category-group metadata is still an open privacy question.
**Open PRs:** CD#4 (`silo-kh/l3-l4-governance-drafts` → `main`). CD#5 is closed. CD#6, CD#7 and CD#8 are merged.
**Blockers:** Owner and legal sign-off of the four drafts before any production step.
**Next 3 actions:** 1. CI on this commit. 2. Merge CD#4 once CI passes. 3. Leave production, DNS and Access unchanged.
**Waiting on the owner:** Sign-off of the four drafts. D-25, D-33, D-38, D-39, D-41. Do not deploy `main`.

## 2026-12-10 20:55 (UK) — Cursor Grok Build — silo KQ

**Linear:** DEP-339
**Done:** CD#8 took in `main` at `52e2721` (CD#6 and CD#7 merged; merge `6950d35`). The footer acceptance stays. This branch still adds the twelve-seed category-group reader, the leaderboard percent check (the published percent must be the rounded share), and the QA notes in `doc/qa/`. Those notes record a read. They are not a review round 6 pass.
**State:** On `5e31e91`, before this merge, GitHub `checks` and `e2e` passed. Locally the twelve seed tests and `leaderboard.test.ts` passed (43 tests). CI on this handoff commit is the check before merge.
**Open PRs:** CD#8 (`silo-kq/r6-read` → `main`). CD#4 is still open. CD#5 is closed. CD#6 and CD#7 are merged.
**Blockers:** none for this merge. KQ-03 (PRD section 21 images) is not in this run. Category-group metadata remains an open privacy question.
**Next 3 actions:** 1. CI on this commit. 2. Merge CD#8 once CI passes. 3. Update CD#4 onto that `main` and merge it.
**Waiting on the owner:** D-25, D-39, D-41, and sign-off of the L3/L4 drafts. Do not deploy `main`.
