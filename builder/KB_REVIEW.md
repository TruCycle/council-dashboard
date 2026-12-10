# KB suppression and history review — 10 December 2026

Baseline: `185db25f8a145864ad2848c1e03cd165c40e8094`.
Scope: `builder/`, with read-only inspection of the shared contract.
Tracker: [DEP-346](https://linear.app/macaddy/issue/DEP-346).
Owner decisions: [DEP-347](https://linear.app/macaddy/issue/DEP-347).

## Result

No new suppression or reconciliation defect was reproduced in this review.
This is a local source and unit-test review, not deployment or real-data acceptance.

One test portability defect was reproduced and fixed. Before the fix,
`npx vitest run builder` passed 70 tests in seven files, but failed to collect
`builder/src/build.test.ts`. Its source scan used a URL pathname as a filesystem
path. On Windows, this resolved to `C:\C:\Users\...`, which does not exist.
The fix converts the URL with `fileURLToPath`. Application code is unchanged.

After the fix, `npx vitest run builder` passed **104 tests in eight files**.
The command used Node 24.18.0 and Vitest 3.2.7. It required execution outside
the filesystem sandbox because esbuild could not read the configuration's
ancestor directory inside the sandbox.

## Evidence checked

- `build.ts` filters events by council before validation and reconciliation.
- `reconcile.test.ts` compares all fixture council-weeks with the independent
  expected-total pass and checks the sum rule for combinations of captured counts.
- `suppress.test.ts` includes a bounded brute-force reader for 200 random small
  tables. These tests passed.
- `history.ts` reads the newest revision of each of the three preceding weeks.
  A missing snapshot folder gives no earlier snapshot. All revisions of the
  current week must be readable.
- `build.ts` copies earlier published cells instead of recounting earlier events.
  Earlier snapshot lines enter the audit. The 15 history tests passed, including
  the independent integer checks for the three formerly leaking week pairs and
  all fixture snapshot pairs.
- D-40 is covered by a test in which council-c's failed-closed week has no figure
  in the next snapshot. No coarser layout was introduced.
- Revision tests prove that hidden cells remain hidden, a hidden cell that becomes
  zero fails closed, unsafe publication is refused, and rerunning unchanged output
  creates no new revision. The existing snapshot bytes stay unchanged.

## Limits and open decision

D-41 is **open**, not accepted. The 10 December Linear comment lists residual
risks when readers combine revisions. The current revision rules do not replace
that owner decision. The comment says this must be resolved before real pilot
data, and the synthetic showcase does not make revisions.

The reviewed tests use synthetic fixtures. They do not prove the full space of
integer constraints, the live event feed, real-data input quality, R2 publication,
Cloudflare configuration, or a deployed browser journey. No external state was
changed and no production approval is implied.

## Files changed

- `builder/src/build.test.ts`: portable URL-to-path conversion only.
- `builder/KB_REVIEW.md`: this evidence report.

K0 owns the corresponding entry in `HANDOFF.md`.
