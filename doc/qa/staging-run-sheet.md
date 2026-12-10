# KQ staging run sheet

Use this sheet when the owner has published the staging Worker (D-25). Do not write a hostname in this file. In the run record, write the staging origin once, and the date. The steps below stay as they are.

**Staging origin.** The origin the owner names for the staging Worker. Every path below is on that origin.

**Session.** A verified Access session for one allowed council, as the owner configures it. Where a step says "the other council", use the second test identity the owner adds. Do not put a name, an email or a token in the run record. Write only the council code the product already uses in synthetic tests (`council-a`, `council-b`) if that is the identity under test.

**Build under test.** The build the staging Worker is serving. Record its commit. This sheet does not name a commit.

**Evidence for every row.** A short note of pass or fail, the staging origin, the commit, and a screenshot or response status where the row asks for one. Store screenshots outside this repository. Do not copy the PRD into the repository.

## Screens

Open each path. Check one h1, the synthetic banner, the read-only line, no sideways scroll at 390 px, and no request to a host other than the staging origin.

| TC | Steps | Expected | Evidence |
|---|---|---|---|
| S1 | Open `/sign-in` signed out. | Heading "Sign in". Continue goes to Overview. No password field. | Screenshot at 1440 px. |
| S2 | Open `/`. Follow one Definition link with the keyboard. | Heading "Overview". Focus lands on the Definitions heading for that anchor. | Screenshot. Note the anchor id. |
| S3 | Open `/outcomes`. | Heading "Outcomes". The chart and the table use the same published cells. A suppressed cell is not a number from 1 to k−1. | Screenshot. |
| S4 | Open `/outcomes/funnel`. | Heading "Rehome funnel". A stage is not labelled as an outcome. | Screenshot. |
| S5 | Open `/exchange-flows`. | Heading "Exchange flows". Channels and materials load. No request leaves the staging origin. | Screenshot and the request list. |
| S6 | Open `/outcomes/stayed-with-owner`. | Heading "Stayed with owner". Not captured is shown. No invented zero. | Screenshot. |
| S7 | Open `/zones`. Change the measure. Select a ward from the table with Enter. Toggle Table only. | Heading "Zones". The map is not a tab stop. Ward names and values match the table. No tile, pin or outside image request. Zoom stays bounded. | Screenshot and the request list. This is also KQ-01 and R-28. |
| S8 | Open `/fly-tipping`. | Heading "Fly-tipping". The line "Weekly, not live. Not for dispatch." is present. Council figures are labelled apart from TruCycle figures. | Screenshot. This is also R-27. |
| S9 | Open `/council-data`. | Heading "Council data". Template links work. No file input while uploads are off. | Screenshot. Note whether the upload flag is on or off. |
| S10 | Open `/exports`. Download the CSV. | Heading "Exports". The file is a CSV. The download sends no request. Suppressed cells stay words, not hidden numbers. | The filename and a note that the request count did not rise. |
| S11 | Open `/definitions` and one hash from S2. | Heading "Definitions". The named count is on the page. | Screenshot of the anchor. |
| S12 | Open `/staff/operations` as staff, then as an officer whose token cannot read that file. | Staff sees the run facts. Officer sees "Not available". | Both screenshots. |
| S13 | Open `/staff/admin` the same way. | Staff sees the settings. Officer sees "Not available". No control writes a setting. | Both screenshots. |
| S16 | Open `/bulky-waste-chain`. | Heading "Bulky waste chain". TruCycle figures and council figures stay in separate rows. | Screenshot. This is also R-25 on this screen. |
| S17 | Open `/leaderboard`. | Heading "Leaderboard". Position shows only for five or more councils. The accounts board stays off unless the owner has turned that flag on. | Screenshot. This is also R-26. |
| S18 | Open `/states`. | Heading "States". Zero, suppressed, not captured, a partial total and no figure are different from each other. | Screenshot. |

## Rules

| TC | Steps | Expected | Evidence |
|---|---|---|---|
| R-23 | On each screen, read the controls and the requests. | No control, route or call lists, claims, collects, edits or removes an item. | The request list. The source check stays in CI. |
| R-24 | Compare the logo file hash with the live logo, and the colours with the token palette. | The logo hash matches. No colour sits outside the tokens. | The hash and the palette check. Pixel comparison is KQ-03, not this row. |
| R-25 | On S9 and S16, read the two sources. | Council figures sit beside TruCycle figures. They are labelled. They are not added into one total. | Screenshot. |
| R-26 | On S17, read the position and the accounts area. | Position only. Code names. The accounts board follows the flag. | Screenshot. |
| R-27 | On S8, read the banner. | The exact line "Weekly, not live. Not for dispatch." | Screenshot. |
| R-28 | On S7, read the map and the table. | Ward names and counts, a selected ward, a table, no pins, no tiles, zoom bounded. | Screenshot and the request list. |

## KQ-03

| TC | Steps | Expected | Evidence |
|---|---|---|---|
| KQ-03 | At 1440 px, compare each of the 16 screens with its image in PRD section 21. | Each screen recorded as match, small difference (with a note) or mismatch. | One row per screen in the run record. Mark it "staging", not "local preview". The local preview is `doc/qa/kq-03-local-preview.md` and does not close this row. |

## Footer pages

Run these when the deployed build includes the pages. If a path is absent, record "not in this build". Do not change this sheet.

| TC | Steps | Expected | Evidence |
|---|---|---|---|
| P1 | Open `/data-issue`. | Heading "Report a data issue". No form, no send, no mailto, no `/data/` request. | Screenshot and the request list. |
| P2 | Open `/privacy`. | Heading "Privacy notice". Synthetic showcase copy. No form. | Screenshot. |
| P3 | Open `/accessibility`. | Heading "Accessibility". No form. | Screenshot. |

## Isolation on the Worker

These are the live forms of ISO-01 to ISO-06. A unit test pass does not close the row.

| TC | Steps | Expected | Evidence |
|---|---|---|---|
| ISO-01 | With council A's token, request council B's data path and a traversal path. | 404. The body matches a missing file. No council B bytes. | Status and a note that the body matched the missing-file text. |
| ISO-02 | Send council B's name in a header, query or cookie, with council A's token. | The response is council A's data. The extra name is ignored. | Which file came back. |
| ISO-03 | If uploads are off, POST `/upload`. If they are on, POST a synthetic file and name the other council in the form. | Off: the same sequence as an unknown path (405, then 401, 503 or 403, then the app). On: the stored key is under the token's council, not the named one. | Status. Do not copy the file. |
| ISO-04 | Read the served JSON, an export and a rank for council A. | No council B canary string. | A note of the search, not the file dump. |
| ISO-05 | Request the same data URL with council A's token and then council B's. | Each response is that council's file. A shared cache does not swap them. | The two statuses. |
| ISO-06 | Read one data file twice, and with an extra query. | The bytes match the stored file. The query does not change them. No route lists or combines files. | A checksum note. |

## CQ batches

CQ-01 to CQ-06 are the PRD test batches. On this Worker, run only the part that the dashboard can show. The rest stay "not this deployment".

| TC | Steps | Expected | Evidence |
|---|---|---|---|
| CQ-01 | Do not call the resident API from this run. | Not this deployment. Contract checks stay in the dashboard unit tests and in backend-api. | The note "not this deployment". |
| CQ-02 | Do not recalculate metrics in the browser. | Not this deployment. Fixture totals stay in the builder tests. | The note "not this deployment". |
| CQ-03 | Do not open a database. | Not this deployment. Suppression on the published files stays in the builder and the web guard. | The note "not this deployment". |
| CQ-04 | Open a data URL with no token, with a bad token, and with the other council's name in the path. | No token or a bad token is 401. The other council's path is 404. | The three statuses. |
| CQ-05 | Sign in, open Overview, Outcomes, one definition, and the CSV. Then tab through S2, S7 and S9. | The journey completes. Scope and freshness are visible. Keyboard steps match the screen rows. | Screenshots of S2, S3, S11 and S10. |
| CQ-06 | Do not run a load test or a relay restart from this sheet. | Not this deployment. | The note "not this deployment". |
