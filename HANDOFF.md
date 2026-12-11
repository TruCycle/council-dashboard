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

## 2026-12-11 00:37 (UK) — Codex — silo K0

**Linear:** [DEP-345](https://linear.app/macaddy/issue/DEP-345)
**Done:** Development dependency hardening on `silo-k0/test-dependency-hardening`, based on integration `53221d0`. Codex owns `package.json`, `package-lock.json`, `worker/tsconfig.json` and this handoff entry for this change. Vitest 4.1.12 picks up the patched `@vitest/mocker` and removes `tinypool` from the dependency tree. `vite-node` stays at the existing 3.2.4 as an explicit development dependency for the snapshot, builder and staging scripts. The Worker test typecheck now loads the Node types Vitest 3 previously supplied.
**State:** The full npm audit went from two critical and one moderate dependency entries to zero. Production audit reports zero. Typecheck, lint, 231 Worker isolation tests, 89 script tests, source and built palette checks, R-23, showcase and deploy builds, bundle checks, and all 7 local browser acceptance checks passed. The browser suite covered desktop and mobile for 16 showcase screens and 3 support pages. With two workers, the Windows unit run passed 1,652 of 1,653 tests. `fixtures/src/events.test.ts` hit the 5-second timeout in the all-council, all-week case. The file passed all 31 tests on a one-worker rerun.
**Open PRs:** None for this branch. GitHub shows CD#3 merged.
**Blockers:** Round 8 review and exact-head CI on integration `53221d0` remain separate from this patch. D-25 still gates authenticated staging verification.
**Next 3 actions:** 1. Run CI on the exact patch head and check the fixture timing. 2. Independently review the dependency change. 3. Integrate after the round-eight gate and named owner approval.
**Waiting on the owner:** The integration draft PR and named merge approval after review and CI. D-25 staging setup and the outstanding pilot and governance decisions remain open.

## 2026-12-10 23:19 (UK) — Claude Code builder — silo K0

**Linear:** DEP-331
**Done:** Review round 7 fixes on `silo-k0/r7-fixes` (from `main` `72fd9de`). BLK-1: `ratePercent(n, d)` in `contracts/src/rate.ts` (exact, round half up); the builder `rate()`, `assertRate`, the leaderboard rank-row check, the showcase rate and `sharePercent` use it (`d76cbec`). Contract stays 1.4.0. Showcase output did not change. SF-1 and m-4: R-23 refuses link address parts and Attr nodes (`c9ead2a`). m-1 and m-2: data-issue text, S17 zone choices (`88e345e`). m-3: self-audit test that only a group line catches (`1a43747`). m-5: governance drafts (`9fa2b9a`).
**State:** `npm run check` pass (1434 unit, 72 script, palette 68 files, R-23 71 files, build). `check:dist`, `build:deploy` + `check:deploy`, `audit:prod` (0), `test:isolation` (187), `build` + `test:e2e` (7 of 7) pass. Mutants R01, M2 and 6 new R-23 mutants are killed.
**Open PRs:** none from this branch. The owner or integration opens the PR.
**Blockers:** none in the code. An independent review of this branch is needed.
**Next 3 actions:** 1. Fresh reviewer checks this branch head. 2. Owner decides on a PR to `main`. 3. Do not deploy `main` before BLK-1 is merged.
**Waiting on the owner:** a PR and a named merge. D-25, D-39, D-41, and sign-off of the L3/L4 drafts.

## 2026-12-10 22:55 (UK) — Claude Code — silo K0

**Linear:** DEP-331 (staging kit for D-25 and D-33)
**Done:** Branch `silo-k0/staging-kit` from `main` at `72fd9de`. Added the owner's staging kit: `doc/release/staging-setup-checklist.md` (steps 0 to 9 and a 401/403/500 triage table), `doc/release/staging-values-sheet.md`, `doc/release/d33-decision-brief.md` (recommends screen-share), `doc/release/showcase-demo-script.md` (16 screens, 10 minutes). Added `scripts/staging/upload-snapshots.mjs` (owner-run; `--dry-run`; refuses a snapshot that is not marked synthetic) and `scripts/staging/smoke.mjs` (owner-run; service tokens from environment variables only; PASS/FAIL table). Tests in `scripts/staging/staging.test.mjs` (17, no network): the upload keys match the Worker `dataKey`, and the smoke test passes on a good mock, fails on five faults, and never prints a credential. `test:scripts` now runs them. New npm scripts `staging:upload:dry` and `staging:smoke`. No wrangler call, no Cloudflare resource, no secret.
**State:** Typecheck, lint, `test:scripts` (82, of which 17 new), palette, R-23, build, `check:dist`, `build:deploy` and `check:deploy` pass. `test:unit`: 1404 of 1406 pass. The 2 that fail are timeouts in `builder/src/publish.test.ts` (5 s limit) and `builder/src/cli.test.ts` (60 s limit), on a machine with load from other sessions. This branch does not change `builder/`. `cli.test.ts` passed when it ran alone. `publish.test.ts` passed alone once (3.1 s) and timed out alone once. CI is the check.
**Open PRs:** none from this branch. The owner opens it if he wants it.
**Update (2026-12-10):** merged `silo-kc/email-map` (with review fixes) into this branch. Checklist and values sheet now match `worker/src/`: missing or invalid `COUNCIL_MAP` or bad `CLAIM_SOURCE` gives 500; unmapped email gives 403; `token_claims` with One-time PIN gives 403; council change order in both directions; One-time PIN or email-verifying IdPs only (SF-2); map file only as git-ignored `worker/COUNCIL_MAP.json`, put through stdin or the prompt.
**Blockers:** Unverified: the One-time PIN claim shape, `/cdn-cgi/access/get-identity`, `common_name` = Client ID, MFA on the staging plan, wrangler 4 `--remote`, prompts and stdin for `secret put`. Each has a verify step.
**Next 3 actions:** 1. Independent review of this branch. 2. Merge `silo-kc/email-map`, then check the triage table against its code. 3. Owner runs the checklist.
**Waiting on the owner:** D-25 (host, Access app, buckets), D-33 (screen-share or named sign-in). Do not deploy `main`.

## 2026-12-10 22:36 (UK) — Claude Code — silo KC

**Linear:** DEP-333
**Done:** `c28729e` on `silo-kc/email-map` (from `main` at `72fd9de`). New Worker config `CLAIM_SOURCE`: exactly `token_claims` (unchanged) or `email_map`; any other value or none gives 500. In `email_map` mode the council and role come from the `COUNCIL_MAP` secret, by the verified `email` (trim, ASCII only, lower case) or, with no email, the service token `common_name` (exact). Token council and role claims are ignored, top level or nested. No fallback between sources. One bad entry makes the whole map invalid (500): not an array, extra or missing key, both or neither of email/service_token, upper case or non-ASCII email, domain or wildcard entry, unknown council, council not in `ALLOWED_COUNCILS`, bad role, duplicate key, empty, more than 500 entries. Service-token tenants still cannot upload. `wrangler.toml` sets `CLAIM_SOURCE = "email_map"`; `COUNCIL_MAP` is not in it. `worker/COUNCIL_MAP.example.json` has example addresses only. Contract unchanged (1.4.0).
**State:** `npm run check` pass (1564 unit, 65 script, palette, R-23). `check:dist`, `build:deploy` + `check:deploy`, `audit:prod` (0) pass. `test:e2e` 7 of 7. 158 new tests (116 in `council-map.test.ts`, 42 new ISO-02 cases with an email_map canary sweep). 15 of 15 hand mutants killed.
**Review fixes (2026-12-10):** SF-1 a key repeated in one map object (also via a `\u` escape, any depth) makes the whole map invalid (500); m-1 `.gitignore` keeps `worker/COUNCIL_MAP*.json` (not the example) and `worker/wrangler.local.toml` out of git; m-3, m-4 tests (null/empty email with a mapped common_name, 254-character cap, own-property claims); m-6 order note in `wrangler.toml` (remove a council: map first; add a council: `ALLOWED_COUNCILS` first). `npm run check` pass (1625 unit), `check:dist`, `check:deploy`, `audit:prod` (0), `test:isolation` (231), `test:e2e` 7 of 7.
**Open PRs:** none from this branch. A draft PR `[KC] Council from COUNCIL_MAP by verified email (ISO-02)` is for the owner to open.
**Blockers:** none in the code. Staging answers 500 until the owner sets `COUNCIL_MAP`.
**Next 3 actions:** 1. Independent security review of `worker/` on `c28729e` or later. 2. Owner sets `COUNCIL_MAP` with `wrangler secret put COUNCIL_MAP` (real staging emails never in git). 3. Silo KH updates the L3 Access runbook draft for `email_map`.
**Waiting on the owner:** the `COUNCIL_MAP` secret; approval of the PR after the gate. Do not deploy `main`.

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
