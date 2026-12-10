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
