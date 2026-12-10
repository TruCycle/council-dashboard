# KQ acceptance assessment — 10 December 2026

This is the initial assessment at `185db25`. The follow-up record in [HANDOFF.md](../../HANDOFF.md) gives the later executed results. The [visual reference ledger](KQ-VISUAL-LEDGER-2026-12-10.md) records the recovered PRD images and the differences still open under G5.

**Package:** [DEP-339](https://linear.app/macaddy/issue/DEP-339).
**Source baseline:** `185db25f8a145864ad2848c1e03cd165c40e8094`, branch `codex/silo-k0-assessment`.
**Working area:** `tests/e2e/` only. K0 owns the shared handoff and coordinates changes from the other silos.
**Result:** acceptance remains OPEN. One rendered R-28 mismatch is confirmed. All-screen visual, accessibility and network acceptance has not passed.

## Evidence and limits

- Read the repository instructions and the source of the existing screen, data, shell and KG browser tests.
- Read the [PRD v1.10](https://docs.google.com/document/d/12i-dEQD9R1TLkocylfgLolNspxn2WnpkHe4jbcxP5Mk/edit) through the Drive connector. Sections 20, 21, 22 and 23 supply the rule and acceptance definitions. The readable-text export omits the images after the 16 captions in section 21. It cannot prove visual fidelity.
- Ran the built local preview at `http://127.0.0.1:4182/`. Preview startup needed the approved filesystem sandbox override. This is a synthetic static preview, not an authenticated Worker deployment.
- Used the computer/browser connector in Chrome. Overview and Sign-in visibly loaded. At 1440 × 1100, Zones loaded the data, map, key and table; the synthetic and read-only banners were visible. The desktop screenshot was emitted in the browser tool output.
- The attempt to collect all-screen DOM metrics timed out on the first screen. Native accessibility snapshots then worked on Zones. The browser control connection stopped before the ward keyboard action and the mobile check. No mobile or keyboard PASS is claimed.
- No automated axe/WCAG scan, screen-reference image comparison, full console check, or full network check was completed in this KQ run. A build or unit-test PASS does not substitute for these checks.
- No change to app source, contract, fixtures, package manifests, CI or deployment settings was made by KQ.

## Findings

### KQ-01 — ward names are missing from the rendered map (R-28, owner KG)

**Observed:** open `/zones` at 1440 × 1100. The twelve polygons show numbers or “Suppressed”. They do not show ward names. The table below has the names. A user must select a ward or use the table to identify a polygon.

**Expected:** PRD section 20.7 says each ward shows its name and its value. This is separate from the table requirement.

**Source:** `web/src/parts/ZoneMap.tsx:109` sets the permanent tooltip text to `describeCell(ward.cell).visible` only. `MapWard.name` is supplied but is not included in the label.

**Disposition:** FAIL for that part of R-28. Send to KG for a small change and responsive verification. This finding does not assert that the suppression or tenant isolation is broken.

### KQ-02 — acceptance is not a required CI run (owner K0/KQ)

`package.json:25` runs typecheck, lint, unit tests, script tests, source checks and build. `.github/workflows/checks.yml:27` onwards adds built/deploy checks and audits. Neither executes a KQ browser/accessibility/image comparison suite. The only committed browser suite is `web/e2e/kg-map.e2e.mjs`; it covers S5, S6, S7, S8 and S16, and is explicitly outside `npm run check`. At lines 26–30 and 76 it skips its tests if the undeclared Playwright package is absent. Thus a green `checks` job is not evidence of the 16-screen acceptance gate.

**Disposition:** OPEN acceptance coverage gap. Agree a browser runner and approved reference images with K0, then make the KQ run explicit and fail if its browser dependency is unavailable. Do not interpret skipped tests as PASS.

### KQ-03 — reference images still need to be made available to the check

The PRD section 21 readable text gives all screen captions but no image pixels or source HTML. The repository contains no section-21 screenshot baselines. Pixel comparison at 1440 px is therefore NOT RUN. Fetch the original document images or the referenced design-board HTML before claiming G5.

### Clarification — map accessibility wording

PRD section 22.4 describes keyboard focus through wards; section 22.8 describes a labelled `role="img"` and table access to each ward. The implementation hides the map from assistive technology (`ZoneMap.tsx:116`) and uses ward buttons in the table (`S07Zones.tsx:117` onwards). The existing KG suite explicitly expects no tab stops inside the map (`kg-map.e2e.mjs:102`). The table alternative is present. Resolve the exact expected semantics before recording full conformance. This run did not complete the keyboard interaction and does not call it a failure.

## Sixteen-screen evidence table

“Source coverage” means test code was inspected, not that this KQ agent ran or passed it. The root verification log records actual unit-test results separately. Visual comparison with section 21 is NOT RUN for every screen.

| Screen | Route | Source coverage | Rendered observation in this run | Acceptance |
|---|---|---|---|---|
| S1 Sign in | `/sign-in` | `screens.test.tsx` | Correct title, sign-in heading, account link, banner and no password control in accessibility snapshot | Partial; references/mobile/interaction pending |
| S2 Overview | `/` | `screens.test.tsx`, `S02Guard.test.tsx` | Meaningful headings, scope and data content loaded | Partial; references/mobile/keyboard pending |
| S3 Outcomes | `/outcomes` | `screens.test.tsx` | Not run | Open |
| S4 Rehome funnel | `/outcomes/funnel` | `screens.test.tsx` | Not run | Open |
| S5 Exchange flows | `/exchange-flows` | `screensKg.test.tsx`, KG browser suite | Not run | Open |
| S6 Stayed with owner | `/outcomes/stayed-with-owner` | `screensKg.test.tsx`, KG browser suite | Not run | Open |
| S7 Zones | `/zones` | `screensKg.test.tsx`, `ZoneMap.test.tsx`, KG browser suite | Desktop map, key and table loaded; map names absent | FAIL KQ-01; other checks partial |
| S8 Fly-tipping | `/fly-tipping` | `screensKg.test.tsx`, KG browser suite | Not run | Open |
| S9 Council data | `/council-data` | `S09S10.test.tsx`, `S09Upload.test.tsx` | Not run | Open |
| S10 Exports | `/exports` | `S09S10.test.tsx`, `snapshotCsv.test.ts` | Not run | Open |
| S11 Definitions | `/definitions` | `kh.test.tsx` | Not run | Open |
| S12 Operations | `/staff/operations` | `kh.test.tsx`, `staff.test.ts` | Not run; static preview is not role-isolation evidence | Open |
| S13 Admin | `/staff/admin` | `kh.test.tsx`, `staff.test.ts` | Not run; static preview is not role-isolation evidence | Open |
| S16 Bulky waste chain | `/bulky-waste-chain` | `screensKg.test.tsx`, KG browser suite | Not run | Open |
| S17 Leaderboard | `/leaderboard` | `S17Leaderboard.test.tsx`, `S17Accounts.test.tsx` | Not run | Open |
| S18 States | `/states` | `screens.test.tsx` | Not run | Open |

## Rule evidence table

| Rule | Required result | Current evidence | KQ verdict |
|---|---|---|---|
| R-23 | No item action control, route or API call | Source check and component tests exist; K0 runs the source check | Full browser check pending |
| R-24 | Logo/tokens/type/spacing match the live source | Palette checks exist; section-21 pixels not available in text export | Visual comparison NOT RUN |
| R-25 | Council and TruCycle data side by side with provenance, never summed | S9/S16 source and tests exist | Browser check pending |
| R-26 | Council position only, pseudonyms, minimum cohorts | S17 component and data tests exist; accounts flag is false | Browser check pending |
| R-27 | S8 says “Weekly, not live. Not for dispatch.” | Exact string exists in `S08FlyTipping.tsx:9` | Browser check pending |
| R-28 | Ward names and values, suppression, selected panel, table, no tiles/pins, bounded zoom | Desktop map and table observed; existing KG checks cover several constraints | FAIL for ward names; remaining checks partial |

## Isolation evidence table

These are release tests owned and verified by KC. A static Vite preview does not enforce the token and tenant rules of the Worker. Use the KC report and exact-head test output for PASS/FAIL, then rerun on the staging Worker.

| ID | Required result | Existing test | KQ status |
|---|---|---|---|
| ISO-01 | Other council/traversal requests get 404 | `worker/src/iso-01-path.test.ts` | Delegated to KC; staging pending |
| ISO-02 | Only verified token determines council | `worker/src/iso-02-claim.test.ts` | Delegated to KC; staging pending |
| ISO-03 | Upload stays under caller council; originals not readable | `worker/src/iso-03-uploads.test.ts` | Delegated to KC; staging pending |
| ISO-04 | No foreign-council canary in output/export/rank | `worker/src/iso-04-canary.test.ts` | Delegated to KC; staging pending |
| ISO-05 | Same URL does not cross tenant/cache boundary | `worker/src/iso-05-cache.test.ts` | Delegated to KC; staging pending |
| ISO-06 | Bucket inaccessible directly; hidden figures unrecoverable | `worker/src/iso-06-origin.test.ts` | KC/KB verification; staging bucket check pending |

## Next execution

1. KG fixes KQ-01 with a failing test first. Recheck map labels at desktop and 390 px.
2. K0/KQ obtains the section-21 images/source HTML and selects a required browser runner. `acceptance-cases.json` records all routes, viewports, required interactions, rules and isolation references.
3. Complete rendered all-screen accessibility, console, same-origin request, keyboard, export/template-download and mobile checks. Keep failed and not-run rows open. Carry the same checks to the authenticated staging Worker before closure.

The build is synthetic only. Uploads and the accounts board remain off. This report is not release approval.
