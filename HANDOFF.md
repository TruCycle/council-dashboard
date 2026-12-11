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

## 2026-12-11 08:50 (UK) — Claude Code builder — silo K0

**Linear:** DEP-331
**Done:** Review round 11 fixes on `silo-k0/r11-fixes` (from `silo-k0/integration` `79409a1`). F-1, app part (`d95dd42`): `parts/AppLink.tsx` wraps `Link` and throws a render error unless `to` is a string that starts with `/`, not `//`, with no control character, white space or backslash. `LinkButton` and every former `<Link>` use it. F-1, R-23 (`4a3e141`, `33504de`): `Link` is imported only in `parts/AppLink.tsx`, which does not export it again. The `to` (or `…To`) of a component, and a `to` key of an object, must be a fixed same-origin path, a call of `definitionPath` imported from `parts`, `DATA_ISSUE_ROUTE` imported from `parts`, a choice of two of these, or, in a link part only, its own prop (`ROUTE_FORWARDS`). A prop, a member, `import.meta.env.*` or data fails. `definitionPath` must return only fixed paths; `DATA_ISSUE_ROUTE` must be one. F-2, e2e (`34d7721`): the behaviour test waits for a settled control count, requires the same count after each return (else it reloads, then fails), treats a missing control as a failure, and gets each CSP report through a page binding (plus Chromium CSP console errors), so a reload cannot erase it.
**State:** `npm run check` pass (1688 unit, 137 script, palette 69 files, R-23 72 files, build). `check:dist`, `build:deploy` + `check:deploy`, `test:isolation` (231), `audit:prod` (0), `build` + `test:e2e` (8 of 8, with `KQ_TOOLS_DIR`) pass, 3 clean runs. Reviewer cases: round 11 h/h2/h3/d 61 of 62 refused (h42 is a clipboard copy, not a finding); round 9 33 of 33; round 10 18 of 20 (p11 now refused; p15, p17 stay residual). Hand mutants: R-23 27 of 27 killed; AppLink 11 of 12 killed, 1 equivalent. Behaviour-test mutants in a scratch S03 (outside `location.assign`, outside fetch, same-origin POST): 12 of 12 runs fail.
**Open PRs:** none from this branch. The owner or integration opens the PR.
**Blockers:** none in the code. An independent review of this branch is needed.
**Next 3 actions:** 1. Fresh reviewer checks this branch head. 2. Integration merges it into `silo-k0/integration` after the review. 3. Owner decides branch protection on `main`, so CODEOWNERS review is enforced.
**Waiting on the owner:** a PR and a named merge. Branch protection on `main`. Trusted Types path. D-25, D-33, D-39, D-41, and sign-off of the L3/L4 drafts.

---

## 2026-12-11 03:39 (UK) — Claude Code builder — silo K0

**Linear:** DEP-331
**Done:** Review round 10 fixes on `silo-k0/r10-fixes` (from `silo-k0/integration` `4a3b236`). R-23 (`1aa90fb`): SF-1, `o[k] = v` needs a number literal key; a computed member goes only into an app function; no call gives a `this` argument (`forEach(fn, obj)`, `Array.from(xs, fn, obj)`, Leaflet `on(type, fn, obj)`). SF-2, `parentNode`, `parentElement`, `location`, `write` and `writeln` are forbidden members, also as destructured keys. SF-3, `openPopup`, `openTooltip`, `zoomControl`, `zoomInText` and `zoomOutText` are Leaflet sinks; a member `options` fails; a computed literal key is read. SF-3/SF-4, a spread of props fails on every component. SF-5, a blob `href` passes only in `S10Exports.tsx`, for a `text/csv` Blob with `download` set. m-1, a test kills mutant M31. `data/assertSnapshot.ts` uses `Object.fromEntries` (same object). Worker CSP (`d25ec9e`): `object-src 'none'`, `form-action 'none'`; `base-uri`, `frame-ancestors` and `Referrer-Policy` were already set and are now pinned by `worker/src/headers.test.ts`. Trusted Types report-only header (`aee1517`); e2e runs under the Worker headers and fails on a CSP violation. e2e behaviour test (`3bd72e5`). `.github/CODEOWNERS` (`d47f34b`).
**Trusted Types:** enforced in a local trial (`KQ_ENFORCE_TRUSTED_TYPES=1`), no screen renders: Leaflet 1.9 sets `innerHTML = '<svg/>'` when the bundle loads, and that throws. Report-only stays. Two known Leaflet reports (that probe, and the scale text) are allowed in e2e; any other report fails.
**State:** `npm run check` pass (1682 unit, 129 script, palette 68 files, R-23 71 files, build). `check:dist`, `build:deploy` + `check:deploy`, `test:isolation` (231), `audit:prod` (0), `build` + `test:e2e` (8 of 8, with `KQ_TOOLS_DIR`) pass. Reviewer cases: p01–p20 17 of 20 refused (p11, p15 and p17 pass; the reviewer found each blocked at run time); j01–j22 and k01–k11 33 of 33. 40 hand mutants: 39 killed, 1 equivalent.
**Open PRs:** none from this branch. The owner or integration opens the PR.
**Blockers:** none in the code. An independent review of this branch is needed.
**Next 3 actions:** 1. Fresh reviewer checks this branch head. 2. Integration merges it into `silo-k0/integration` after the review. 3. Owner decides how to reach Trusted Types enforcement (a Leaflet default policy, a patch, or report-only for now).
**Waiting on the owner:** a PR and a named merge. The R-23 scope change in AGENTS.md. D-25, D-33, D-39, D-41, and sign-off of the L3/L4 drafts.

---

## 2026-12-11 02:40 (UK) — Claude Code builder — silo K0

**Linear:** DEP-331
**Done:** Review round 9 fixes on `silo-k0/r9-fixes` (from `silo-k0/integration` `cf52dbd`). SF-1: a link, route or data address has no C0 control character, space, DEL, backslash or `&` entity in its fixed text, no `?` (a route may have one), no `//`; `BASE_URL` counts as `/`; the fixed start is `/x` or `#`; in a link or route no text after `${…}` starts with `/` (`0afb156`). SF-2: `navigation` and `history` are globals with no allowed path; `navigate` is a forbidden member; react-router-dom names are an allow-list (no `useNavigate`) (`6cda793`). SF-3: leaflet and react-leaflet names are an allow-list (those of `ZoneMap.tsx`); `divIcon`, `bindPopup`, `setContent`, `attribution` and the other HTML sinks fail; `bindTooltip` passes only with a `document.createElement` node and fixed options; the global `L` fails (`9e578d1`). m-1: NFKC and a Cyrillic/Greek look-alike fold before the word checks; `_` is a space in a Tailwind `content-[…]` class (`865241a`). m-2: tests for N09 and N13; a name built with `join` is checked too (`b527a4a`, `763470d`). `worker/wrangler.toml` `ALLOWED_COUNCILS` is `council-a,council-b`, as checklist step 4.3.5, with a test (`8f2b618`).
**Correction (m-3):** the entry below says `silo-k0/r8-fixes` merges into `silo-k0/integration` after the review. That is out of date: those commits are already on `silo-k0/integration` at `cf52dbd`.
**State:** `npm run check` pass (1673 unit, 120 script, palette 68 files, R-23 71 files, build). `check:dist`, `build:deploy` + `check:deploy`, `test:isolation` (231), `audit:prod` (0), `build` + `test:e2e` (7 of 7, with `KQ_TOOLS_DIR`) pass. Reviewer cases j01–j22 and k01–k11: 33 of 33 caught. 31 hand mutants of the new rules killed.
**Open PRs:** none from this branch. The owner or integration opens the PR.
**Blockers:** none in the code. An independent review of this branch is needed.
**Next 3 actions:** 1. Fresh reviewer checks this branch head. 2. Integration merges it into `silo-k0/integration` after the review. 3. Owner runs the staging checklist.
**Waiting on the owner:** a PR and a named merge. D-25, D-33, D-39, D-41, and sign-off of the L3/L4 drafts.

---

## 2026-12-11 01:24 (UK) — Claude Code builder — silo K0

**Linear:** DEP-331
**Done:** Review round 8 fixes on `silo-k0/r8-fixes` (from `silo-k0/integration` `53221d0`). SF-1: R-23 refuses HTML parsers and markup sinks (`DOMParser`, `parseFromString`, `setHTMLUnsafe`, `parseHTMLUnsafe`, `setHTML`, `createHTMLDocument`, `Range`, `execCommand`, `XSLTProcessor`, `importNode`, `pushState`, ...), also as a destructured key; SVG animation elements (`animate`, `set`, `animateMotion`, `animateTransform`, ...) and `attributeName`; `setAttributeNS` by local name (`x:href`) (`a22b53f`). m-4: tests for S09, S10 (`fb05a29`) and E20 (`ac98fd5`). m-1: the email claim is trimmed of ASCII white space only (`0cd528a`). m-5: example map has council-a and council-b only (`d82f040`). m-3: six smoke fault tests (`1204274`). m-2: placeholder grep reads quoted values only, step 4.4 and triage row (`5e6364b`, `84b973c`). m-6: L3 runbook draft describes `email_map` (`810a45b`). Contract stays 1.4.0.
**State:** `npm run check` pass (1672 unit, 109 script, palette 68 files, R-23 71 files, build). `check:dist`, `build:deploy` + `check:deploy`, `test:isolation` (231), `audit:prod` (0), `build` + `test:e2e` (7 of 7, with `KQ_TOOLS_DIR`) pass. Reviewer R-23 cases: 72 of 73 caught; d24 passes (a link with no address, see the PR text). 26 hand mutants killed.
**Open PRs:** none from this branch. The owner or integration opens the PR.
**Blockers:** none in the code. An independent review of this branch is needed.
**Next 3 actions:** 1. Fresh reviewer checks this branch head. 2. Merge into `silo-k0/integration` after the review. 3. Owner runs the staging checklist.
**Waiting on the owner:** a PR and a named merge. D-25, D-33, D-39, D-41, and sign-off of the L3/L4 drafts.

---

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
