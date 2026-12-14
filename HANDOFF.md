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

<<<<<<< HEAD
## 2026-12-14 20:45 (UK) — Antigravity — silo KC

**Linear:** DEP-333, DEP-342
**Done:** Added default-off Worker-native hashed access keys (`ACCESS_KEY_AUTH_ENABLED`, `COUNCIL_ACCESS_KEYS` supporting HTTP `Basic` browser prompt and `Bearer` API access without cookies or HTML forms) plus Cloudflare Access Service Token mapping (`COUNCIL_SERVICE_TOKEN_MAP`) in `worker/src/access-keys.ts` (`iso-08-access-keys.test.ts`), offline key minting script (`scripts/mint-access-key.mjs`), and operator guide (`doc/governance/l3-tester-and-api-access-guide.md`).
**State:** Local palette (`68 files`), `mint-access-key.test.mjs`, and CLI output pass (`node_modules` kept absent locally); CI (`checks` and `e2e`) and independent security review running on `CD#21`.
**Open PRs:** `CD#11`, `CD#16`–`CD#20`, `CD#21` (`silo-kc/access-keys-and-service-tokens` -> `main`).
**Blockers:** None for code/tests; enabling `ACCESS_KEY_AUTH_ENABLED` or configuring Zero Trust IdP / Service Tokens on staging awaits owner decision and Cloudflare settings.
**Next 3 actions:** 1. Verify `CD#21` CI (`checks` + `e2e`) and independent security review PASS. 2. Merge approved PR queue (`CD#16`–`CD#21`) in order. 3. Choose Option 1 (Access Keys), Option 2 (OAuth IdP), or Option 3 (Service Token) in Cloudflare for `dashboard.trucycle.co.uk`.
**Waiting on the owner:** Named merge approvals for `CD#16`–`CD#21` and choice of staging login method (`doc/governance/l3-tester-and-api-access-guide.md`).
=======
## 2026-12-13 02:59 (UK) — Cursor Grok Build — silo K0

**Linear:** DEP-331
**Done:** Email matching trims ASCII white space only (review 8 m-1). A no-break space, BOM, line separator or ideographic space around an address does not match a map entry, and the same character in a map line refuses the whole map (500). Ordinary spaces still match. The map stays the line format on `main`. CD#16, CD#17 and CD#18 merged to `main`. CD#11 merged to `silo-k0/integration`.
**State:** `worker/src/iso-07-email-map.test.ts` passed locally (43 tests). This pull request's CI is the check before any merge.
**Open PRs:** CD#19 (`cursor/ascii-email-trim-81e5` → `main`), updated with `main`.
**Blockers:** none in this match. Merge waits for the owner to name the pull request.
**Next 3 actions:** 1. CI on this branch. 2. Owner names this pull request if it should merge. 3. Proceed with CD#21 (close superseded CD#20).
**Waiting on the owner:** named merges. Trusted Types stays report-only. Residuals p15 and p17 (blocked at run time; the case text is not in the repo). D-25, D-27, D-38, D-39, D-41, S16, the seven screen questions, and legal sign-off of the drafts. Do not deploy `main`.

## 2026-12-13 02:58 (UK) — Cursor Grok Build — silo K0

**Linear:** DEP-331
**Done:** The publish self-audit test from review 7 m-3: a synthetic week where only a category-group line pins a hidden textiles total, and that output is refused and not written. `.gitignore` refuses a real `COUNCIL_MAP` file and a local wrangler file. The builder code is unchanged. CD#16 and CD#17 merged to `main`. CD#11 merged to `silo-k0/integration`.
**State:** `builder/src/publish.test.ts` passed locally (14 tests). This pull request's CI is the check before any merge.
**Open PRs:** CD#18 (`cursor/group-audit-81e5` → `main`), updated with `main`.
**Blockers:** none in this test. Merge waits for the owner to name the pull request.
**Next 3 actions:** 1. CI on this branch. 2. Owner names this pull request if it should merge. 3. Proceed with CD#19 and CD#21.
**Waiting on the owner:** named merges. Do not replace main's email map with the integration copy (the formats differ). Trusted Types stays report-only. Residuals p15 and p17. D-25, D-27, D-38, D-39, D-41, S16, the seven screen questions, and legal sign-off of the drafts. Do not deploy `main`.

## 2026-12-13 02:56 (UK) — Cursor Grok Build — silo K0

**Linear:** DEP-331
**Done:** One percent rule for the builder, the fixtures and the snapshot guard (`ratePercent` in `contracts`, review 7 BLK-1). An exact half rounds up (23/40 is 58, not the old floating-point 57). Synthetic counts only. CD#16 (`checks` and `e2e` passed on `c82fe10`) merged to `main`. CD#11 merged to `silo-k0/integration`.
**State:** Local unit tests 1470 passed (Vitest 4.1.12 already installed; CI installs Vitest 3 from this lockfile). This pull request's CI is the check before any merge.
**Open PRs:** CD#17 (`cursor/rate-percent-81e5` → `main`), updated with `main` (`CD#16` merged).
**Blockers:** none in this rule. Merge waits for the owner to name the pull request.
**Next 3 actions:** 1. CI on this branch. 2. Owner names this pull request if it should merge. 3. Proceed with CD#18, CD#19, CD#21.
**Waiting on the owner:** named merges. Trusted Types stays report-only. Residuals p15 and p17. D-25, D-27, D-38, D-39, D-41, S16, the seven screen questions, and legal sign-off of the drafts. Do not deploy `main`.

## 2026-12-13 02:48 (UK) — Cursor Grok Build — silo K0

**Linear:** DEP-331
**Done:** Started leftover security hardening on `cursor/security-hardening-81e5`, from `main` `9e263e4`. Tip `59147e4`. Brought the review 8–11 read-only check (R-23), `AppLink` (same-origin paths only), and the Worker CSP from integration: `object-src 'none'`, `form-action 'none'`, Trusted Types report-only. `CODEOWNERS` names the owner on the check, the headers and CI. Not CD#11. `worker/wrangler.toml` is unchanged.
**State:** Local unit tests 1470 passed (Vitest 4.1.12 was already installed here; CI installs Vitest 3 from this branch's lockfile). Script checks 108 passed. R-23 passed (72 files). Lint on the touched files passed. Local Worker typecheck still reports `node:fs` in two existing tests; GitHub `checks` on `main` `9e263e4` ran typecheck and continued, so this is checked again on CD#16. End-to-end not run locally.
**Open PRs:** CD#16 (`cursor/security-hardening-81e5` → `main`), not merged. CD#11 stays open and unmerged.
**Blockers:** none in this slice. Merge waits for the owner to name this pull request.
**Next 3 actions:** 1. CI on this branch. 2. Owner names this pull request if it should merge to `main`. 3. Leave CD#11 unmerged until the owner names it.
**Waiting on the owner:** a named merge. Trusted Types stays report-only. Review residuals p15 and p17 stay. D-25, D-27, D-38, D-39, D-41, the seven screen questions, S16, and legal sign-off of the drafts. Do not deploy `main`. No Access, DNS or production change.
>>>>>>> origin/main

## 2026-12-11 11:00 (UK) — Claude (integration, owner's browser) — silo K0

**Linear:** DEP-331 (package L3)
**Done:** Owner asked on 10 and 11 Dec for the staging address `dashboard.trucycle.co.uk`. Cloudflare Access app `council-dashboard` (Allow policy only, no bypass). R2 on (owner confirmed, $0 due), buckets `council-snapshots-staging` and `council-uploads-staging` (Western Europe, empty). CD#12 merged (`3854b51`): real values in `worker/wrangler.toml`, uploads still off. Worker `council-dashboard-staging` connected to `main`: build `npm ci && npm run build:deploy && npm run check:deploy`, deploy `npx wrangler deploy --config worker/wrangler.toml`, Node 24, preview builds off, own build token. Custom domain not attached yet.
**State:** CD#12: CI `checks` and `e2e` pass; independent review PASS (1406 tests, deploy build, no-data check, wrangler dry run).
**Open PRs:** CD#11 (dependency hardening), this entry.
**Blockers:** none for the address. Open item L3: the Worker reads `council_id` from the Access token; email one-time-PIN sign-in sends none, so signed-in users get 403 until an identity provider with that claim exists.
**Next 3 actions:** 1. First build of `main` (starts when this entry merges). 2. Attach `dashboard.trucycle.co.uk` to the Worker. 3. Check: no token → refused; signed in → 403 (L3).
**Waiting on the owner:** the identity provider for `council_id` (L3). D-25, D-38, D-39, D-41. The snapshot bucket stays empty: synthetic data only, Gate B closed.
<<<<<<< HEAD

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
**Next 3 actions:** 1. CI on this commit. 2. Owner names CD#4 if it should merge. 3. Wait for legal sign-off.
**Waiting on the owner:** Sign-off of the four drafts. D-25, D-33, D-38, D-39, D-41. Do not deploy `main`.
=======
>>>>>>> origin/main
