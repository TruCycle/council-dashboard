# Council dashboard: DPIA changes (DRAFT)

> **Draft for the owner. Not legal advice.**
> A builder agent (silo KH, Linear DEP-338) wrote this list from the code of this repo. It is input for the DPIA. It is not the DPIA. A data protection lead must check it. The owner decides each lawful basis.

- **Status:** draft, 2026-12-10. Synthetic data only (Gate B is closed).
- **Scope:** five data changes that the council dashboard adds to the resident app's data flows.
- **Not in scope:** the resident app itself, sign-in (D-33), hosting.

Each section has the same parts: data, purpose, lawful basis question, risk, mitigation already built, open question.

---

## 1. Zone codes (ward of an event)

**Data.** `zone_code` on each reporting event: a ward code, or null. Never an address or a postcode (`contracts/src/index.ts`, `ReportingEvent`). Published as counts per ward (`zones.json`).

**Purpose.** Show the council where items are listed and handed over, and where residents report fly-tipping, by ward.

**Lawful basis question for the owner.** Is the ward of a listing personal data in the hands of TruCycle (it comes from the resident's listing location)? If yes, which basis applies to the derivation of the ward and to the weekly count: legitimate interests, or public task through the council contract?

**Risk.**
- A small ward count can point to one household.
- A ward count plus a council total can give a hidden count by subtraction.
- A wrong ward set can put events in the wrong area.

**Mitigation already built.**
- Counts below k = 5 are suppressed: `cellFromCount` in `contracts/src/index.ts`.
- Complementary suppression across rows, columns, totals and files: `protectTable`, `protectList`, `auditLines` in `contracts/src/index.ts`; the cross-file plan in `builder/src/suppress.ts` and `builder/src/build.ts`.
- The web app checks every line of S2, S3 and S4 again before it shows a figure: `web/src/data/guards.ts`.
- An event with no ward, or a ward outside the boundary set, counts under "Area not known", shown under the map, never on it: `UNKNOWN_ZONE` in `contracts/src/index.ts`; `builder/src/build.ts`.
- The zone code must be a safe id: `builder/src/validate.ts`.

**Open question.** How exact is the listing location in the resident app, and how does the app turn it into a ward? Is the point kept after the ward is set?

## 2. Actor class

**Data.** `actor_class` on each event: `resident`, `business` or `partner` (`ACTOR_CLASSES`, `contracts/src/index.ts`). It drives the exchange channels (`p2p`, `b2c`, `b2b`, `recycling_point`).

**Purpose.** Show the council how items move: between residents, from businesses or partners, or to recycling points.

**Lawful basis question for the owner.** Does the resident app's privacy notice cover the use of "resident or business" for council reporting? Is a sole trader a "business" here, and so a person?

**Risk.**
- A small business count in a small ward can point to one trader.
- A sole trader is a person, so a "business" figure can be personal data.

**Mitigation already built.**
- Channel and material tables use `protectTable` with k = 5: `builder/src/build.ts` (flows).
- An event with a bad actor class is rejected, not guessed: `builder/src/validate.ts`.
- The class is never shown for one item. Only counts are published.

**Open question.** Can the resident app record a sole trader as a resident? Who sets the class: the user or TruCycle?

## 3. Partner ids

**Data.** `partner_org_id` on events where a partner organisation takes part (`contracts/src/index.ts`). Published as a code name, never the id or the legal name (`RankRow.label`; `builder/src/build.ts`, partner ranks).

**Purpose.** Show partner-route handovers (C8) and rank partners on the leaderboard (S17).

**Lawful basis question for the owner.** Partner data is about organisations, mostly not people. Is a contract or data sharing term with each partner needed before its handovers are shown, even by code name?

**Risk.**
- A code name can be linked back to a partner when a council knows its few partners.
- A small partner (one person) is a person.
- Partner figures of one council must not show in another council's files.

**Mitigation already built.**
- Partner lists use `protectList` against the partner channels: `builder/src/build.ts`.
- The bundle check fails the build when a partner id or code name of another council is in the web app: `scripts/check-bundle.mjs`.
- Each council reads its own folder only; the council comes from the verified token: `worker/src/data.ts`, `worker/src/claims.ts`; tests ISO-01 to ISO-06 in `worker/src/`.

**Open question.** Who chooses the code names, and does a partner agree to be ranked?

## 4. Accounts leaderboard (D-35)

**Data.** A board of resident accounts that opted in: rank, code name and a band of handovers (`ACCOUNT_BANDS`: 1 to 4, 5 to 9, 10 to 19, 20 or more). `Leaderboard.accounts` in `contracts/src/index.ts`.

**Purpose.** Recognise residents who reuse a lot. It is not needed for the council's own reporting.

**Lawful basis question for the owner.** This is the clearest personal data in the dashboard. Is consent (opt-in in the resident app) the basis? How does a resident withdraw, and how fast does the board change after that?

**Risk.**
- A code name can be linked to a person by neighbours or by council staff.
- A band of "20 or more" in a small council can single out one person.
- Profiling: ranking people by activity.

**Mitigation already built.**
- The board is off: `enabled: false`, `rows: null` until D-35 and the DPIA: `contracts/src/index.ts`; `builder/src/build.ts`; `fixtures/src/showcase.ts`. S13 shows it as Off: `web/src/screens/S13Admin.tsx`.
- The board stays hidden below `MIN_ACCOUNTS_FOR_BOARD` = 20 accounts: `contracts/src/index.ts`.
- Bands, not exact counts.

**Open question.** Is the board worth the risk? Recommendation for the owner to consider: keep it off for the first release.

## 5. Council uploads (D-38)

**Data.** CSV files that a council uploads: bulky waste collections, fly-tipping clearance, reuse shop tonnage (`UPLOAD_DATASETS`, `UPLOAD_TEMPLATES` in `contracts/src/index.ts`). Columns are periods, ward codes or a site, and counts. The upload record keeps the role of the uploader, not the name (`UploadRecord.uploaded_by_role`).

**Purpose.** Show council figures next to TruCycle counts. They are never added together (`CouncilData.comparisons`).

**Lawful basis question for the owner.** TruCycle is then a processor of council data. Is a data processing agreement with each council needed before Gate B? Who is the controller of the comparison view?

**Risk.**
- A council can upload a file with personal data (names, addresses) by mistake.
- A formula in a cell can run in a spreadsheet when the file is opened later (CSV injection).
- A file can be stored under the wrong council.

**Mitigation already built.**
- The council of the file comes from the verified token only: `worker/src/upload.ts`; test ISO-03 in `worker/src/iso-03-uploads.test.ts`.
- Each file goes to quarantine first (`uploads/<council>/quarantine/`): `worker/src/upload.ts`.
- Size limit 1 MiB and 5,000 rows; exact header row per template; a formula cell is refused: `worker/src/upload.ts`, `worker/src/csv.ts`, `isFormulaCell` in `contracts/src/index.ts`.
- Same-origin check on the upload: `isSameOrigin` in `worker/src/upload.ts`.

**Open question.** Who reviews the quarantine, and how long are rejected files kept? A free-text column (for example `site`) can hold a name: should it be a fixed list?

---

## Also for the DPIA (found in this build)

- **operations.json.** Staff only. It holds run times, event counts of one council and isolation results, no resident data. The Worker gives it to role `staff` only: `worker/src/data.ts`. The web app checks that it has no figure cell: `assertOperations` in `web/src/data/assertSnapshot.ts`.
- **Accredited officials.** S13 shows roles only, never names. No snapshot file lists officials today.
