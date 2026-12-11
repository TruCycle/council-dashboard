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

## 2026-12-11 01:27 (UK) — Cursor Grok Build — silo K0

**Linear:** [DEP-345](https://linear.app/macaddy/issue/DEP-345)
**Done:** Fresh review of `36cddb1`: pass with one finding. Node types were on the Worker program that also typechecks production source. `worker/tsconfig.json` is back to `types: []` and excludes `src/**/*.test.ts`. `worker/tsconfig.test.json` typechecks the tests with Node types. `@council/worker` typecheck runs both.
**State:** Production `tsc -p worker/tsconfig.json` passes, and a probe `import from 'node:fs'` in `worker/src` fails there. `tsc -p worker/tsconfig.test.json` passes. The review also checked the lockfile: `36cddb1` has no `tinypool`, `@vitest/mocker` and Vitest are 4.1.12, and `npm audit --package-lock-only` is 0 on that tree (the parent had 2 critical and 1 moderate). `vite-node` 3.2.4 still runs the snapshot script. CI on `36cddb1` remains the green run 48688791007. CI on `688ab51` was in progress when this commit was made.
**Open PRs:** [CD#11](https://github.com/TruCycle/council-dashboard/pull/11). Not merged.
**Blockers:** none in this patch.
**Next 3 actions:** 1. CI on this commit. 2. Leave the merge for the owner. 3. Do not deploy `main`.
**Waiting on the owner:** Named approval before any merge.

## 2026-12-11 01:26 (UK) — Cursor Grok Build — silo K0

**Linear:** [DEP-345](https://linear.app/macaddy/issue/DEP-345)
**Done:** CI on the dependency patch `36cddb1`, and a longer limit for the fixture case that timed out. Pull request [CD#11](https://github.com/TruCycle/council-dashboard/pull/11) is `silo-k0/test-dependency-hardening` into `silo-k0/integration`. It is not merged. The all-council, all-week case in `fixtures/src/events.test.ts` now has a 20-second limit. Idle time for that case under Vitest 4.1.12 was 991ms.
**State:** GitHub run [48688791007](https://github.com/TruCycle/council-dashboard/actions/runs/48688791007) on `36cddb1` passed `checks` (01:22 UK) and `e2e` (01:23 UK), including `npm run test:unit`. `npm ci` reported 0 vulnerabilities. On this machine, with two workers, the unit suite passed 1,653 tests in 85 files (294s). The fixture file passed 31 of 31 after the limit change. The five-second miss did not repeat on this Linux run or on the GitHub unit step. The 20-second limit is for the recorded Windows miss, where that one case failed and a one-worker rerun passed.
**Open PRs:** CD#11. Not merged.
**Blockers:** The fresh review of `36cddb1` was still running when this entry was written. Its verdict is not in this entry.
**Next 3 actions:** 1. Record the fresh review when it finishes. 2. Let CI run on this timeout commit. 3. Leave the merge for the owner.
**Waiting on the owner:** Named approval before any merge. Do not deploy `main`.
