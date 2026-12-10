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

## 2026-12-10 08:10 (UK) — Claude Code (cloud session) — silo KG

**Linear:** DEP-337
**Done:**
- `bf58150` Data: boundary loader `web/src/data/boundary.ts` (same-origin GET, ward polygons only), shape checks for flows, zones, fly-tipping and chain in `assertSnapshot`, screen guard lines for S5, S6, S7, S8, S16 with shared figure ids, one R-23 allow-list entry.
- `19b2092` ZoneMap part on Leaflet 1.9.4 and react-leaflet 5.0.0. No tiles, no markers, no tab stop. Leaflet CSS bundled as a token-only copy.
- `6752791` Screens S5, S6, S7, S8, S16 and routes. Browser test `web/e2e/kg-map.e2e.mjs` (not in `npm run check`).
- Shared files touched (small): `App.tsx` (routes, `BUILT_ROUTES`), KD stand-in flows (b2c 16, b2b 7, to agree with C8), KD tests (route list from `BUILT_ROUTES`; distinct Mondays in one source test).
**State:** `npm run check` pass (838 unit tests, 23 script tests). `npm run check:dist` pass. Browser test 5 of 5 pass on the built preview.
**Open PRs:** none. Branch `silo-kg/zones-flows` is not pushed (the task said: do not push).
**Blockers:** none.
**Next 3 actions:** 1. Independent review of the three commits. 2. K0 decides if `web/e2e/kg-map.e2e.mjs` moves to the KQ suite. 3. Push and open the PR when the owner says so.
**Waiting on the owner:** none.

## 2026-12-10 04:15 (UK) — Claude Code (cloud session) — silos K0, KA, KD

**Linear:** DEP-345 (K0), DEP-332 (KA), DEP-334 (KD)
**Done:**
- K0: workspaces, CI, contract 1.1 (`contracts/src/index.ts`), shared suppression helpers, R-23, palette and bundle checks, snapshot writer (`scripts/write-snapshots.ts`).
- KA: three invented councils, event generator, expected totals, edge events, showcase from one raw model, uploads, boundaries.
- KD: shell, shared parts, screens S1, S2, S3, S4, S18. The web app reads published files from `/data/` and checks them at run time.
- All three are merged on `silo-k0/integration`. Nothing is on `main`.
**State:** `npm run check` and `npm run check:dist` pass on `silo-k0/integration` (228 unit tests, 11 script tests). Review round 1: KA failed, K0 and KD passed with fixes. The fixes are in. Review round 2 was started on the integration head; read Linear DEP-345 for its result.
**Open PRs:** none. The owner opens PRs.
**Blockers:** No `main` branch yet. The organisation is on the GitHub Free plan, so this private repository has no branch protection. The tag `contract-v1` could not be pushed.
**Next 3 actions:** 1. Close the round 2 review findings. 2. Owner opens the PR from `silo-k0/integration`. 3. Start KC (Worker and isolation) and KB (builder).
**Waiting on the owner:** GitHub plan and repository visibility. D-25 (subdomain). D-33. D-39 (material list). Contract gaps for version 2 are listed on DEP-345.

## 2026-12-10 02:30 (UK) — Claude Code (cloud session) — silo K0

**Linear:** DEP-331 (tracker)
**Done:** Planning setup only. Linear project "TruCycle Council Dashboard" with tracker DEP-331 and 13 packages (DEP-332 to DEP-344). Notion plan page. These three agent files. No application code exists.
**State:** No code, no tests, no CI. Nothing to run.
**Open PRs:** none
**Blockers:** Linear has no package yet for K0, KB or the owner decisions. Contract v1 is not written.
**Next 3 actions:** 1. K0: scaffold the workspaces and CI, then fill the Commands table in `AGENTS.md`. 2. K0: write and freeze contract v1. 3. KA and KD start from the contract.
**Waiting on the owner:** D-19 (silo assignment), D-25 (subdomain), D-33 (screen-share or officer sign-in), and the three Linear packages that were not created.
