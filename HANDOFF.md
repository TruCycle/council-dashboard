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

## 2026-12-11 11:00 (UK) — Claude (integration, owner's browser) — silo K0

**Linear:** DEP-331 (package L3)
**Done:** Owner asked on 10 and 11 Dec for the staging address `dashboard.trucycle.co.uk`. Cloudflare Access app `council-dashboard` (Allow policy only, no bypass). R2 on (owner confirmed, $0 due), buckets `council-snapshots-staging` and `council-uploads-staging` (Western Europe, empty). CD#12 merged (`3854b51`): real values in `worker/wrangler.toml`, uploads still off. Worker `council-dashboard-staging` connected to `main`: build `npm ci && npm run build:deploy && npm run check:deploy`, deploy `npx wrangler deploy --config worker/wrangler.toml`, Node 24, preview builds off, own build token. Custom domain not attached yet.
**State:** CD#12: CI `checks` and `e2e` pass; independent review PASS (1406 tests, deploy build, no-data check, wrangler dry run).
**Open PRs:** CD#11 (dependency hardening), this entry.
**Blockers:** none for the address. Open item L3: the Worker reads `council_id` from the Access token; email one-time-PIN sign-in sends none, so signed-in users get 403 until an identity provider with that claim exists.
**Next 3 actions:** 1. First build of `main` (starts when this entry merges). 2. Attach `dashboard.trucycle.co.uk` to the Worker. 3. Check: no token → refused; signed in → 403 (L3).
**Waiting on the owner:** the identity provider for `council_id` (L3). D-25, D-38, D-39, D-41. The snapshot bucket stays empty: synthetic data only, Gate B closed.

## 2026-12-10 21:31 (UK) — Cursor Grok Build — silo KG

**Linear:** DEP-339
**Done:** CD#10 took in `main` at `7d5d793` (CD#9 merged; merge follows). Gaps 1 to 6 stay: zone filter on S2, S7, S8 and S17, S5 channel tiles, S7 scale bar, north arrow and zones export link, S8 tiles, S10 pickers, S11 group picker. The footer acceptance stays. Gap 7 and an S11 search box are not built.
**State:** GitHub `checks` and `e2e` on this commit are the check before merge. The owner named the open green pull requests.
**Open PRs:** CD#10 (`silo-kg/screen-gaps` → `main`). CD#9 is merged. CD#4, CD#6, CD#7 and CD#8 are merged. CD#5 is closed.
**Blockers:** none in the built screens.
**Next 3 actions:** 1. CI on this commit. 2. Merge CD#10 once CI passes. 3. Leave production, DNS and Access unchanged.
**Waiting on the owner:** D-25, D-27, D-33, D-35, D-36, D-38, D-39, D-41, and sign-off of the L3/L4 drafts. Do not deploy `main`.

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

## 2026-12-10 15:32 (UK) — Cursor Grok Build — silo KQ
**Linear:** DEP-339
**Done:** On `silo-kq/footer-acceptance`, the acceptance report no longer calls R-24 a full pass. The logo-hash check is "Pass (logo hash only)". KQ-03 (PRD section 21 pixel comparison) is listed under `notAutomated` and the suite report says Not run. The three footer pages stay in the same run.
**State:** `npm run build` then `npm run test:e2e`: 6 passed at 15:32 UK. Screens S1–S18 and P1–P3 passed. R-23 and R-25 to R-28 passed. R-24 is the logo hash only. KQ-03 was not run.
**Open PRs:** CD#7 (this branch, draft, base `silo-kd/support-1-4`). CD#6, CD#8, CD#3, CD#4, CD#5.
**Blockers:** review round 6. KQ-03. This commit does not merge CD#7.
**Next 3 actions:** 1. CI on this commit. 2. Owner reviews CD#6 and CD#7. 3. Do not merge CD#3 or CD#8, and do not deploy `main`.
**Waiting on the owner:** restart of review round 6, named merge of CD#3 after a pass, D-25, D-39, D-41.

