# Review round 6 — read only (not a pass)

Silo KQ. Base: `silo-k0/integration` at `aaa7e53`, contract 1.4.0. This note records a read. It is not an independent review pass.

## What was read

- `builder/src/build.ts`: category groups are built from the week's handed-over items and added as plan lines before suppression. They are published on `flows.json`.
- `contracts/src/index.ts`: `categoryGroups` and `auditLines`. A suppressed cell is an unknown from 1 upward. A line that pins it, or bounds it below k, is a finding.
- `web/src/data/assertSnapshot.ts`: a 1.4 file must have `category_groups`. A material that is not zero, and a category whose C3 or C8 is not zero, must be in a group.
- `worker/src/index.ts`: when `UPLOADS_ENABLED` is not exactly `"true"`, an `/upload` path is not special. It follows the same steps as any unknown path outside `/data/` (405, 401, 503, 403, then the app). No body is read.

## What was run

On this tree, 10 December 2026, 14:13 UK: `category-material.test.ts`, `guardsCategoryGroups.test.ts` and `upload-off-parity.test.ts` — 3 files, 91 tests, all passed.

On 10 December 2026, 14:16 to 14:20 UK: the in-repo category-group reader (`auditCouncil`, true groups, and the guessed map) was run for the nine seeds that the 15:10 UK entry names and that the unit tests did not yet cover: 2024, 23, 31337, 42, 7, 777, 9001, 99 and 1. All 9 passed, with 0 findings. Together with 4242, 512 and 101, that is the twelve-seed list. This is the in-repo reader, not the external xaudit5 tool.

## Full check

On 10 December 2026, 14:25 to 14:29 UK, `npm run check` passed: typecheck, lint, 1342 unit tests, 61 script tests, palette (65 files), R-23 (68 files) and the build. `check:dist` passed (17 files, 36 patterns). `audit:prod` reported 0 vulnerabilities. `build:deploy` and `check:deploy` were not re-run.

## What was not done

- The external `xaudit5` run named in the 15:10 UK HANDOFF entry was not repeated.
- This is not a pass of review round 6.

## Mismatch seen, not edited here

CD#4 (`silo-kh/l3-l4-governance-drafts`) still describes contract 1.3.0, and it says a flag-off `POST /upload` returns 404. The Worker on `aaa7e53` does not do that. Those files were left on KH's branch.
