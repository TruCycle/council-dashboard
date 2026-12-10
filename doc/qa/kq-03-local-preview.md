# KQ-03 local preview — PRD section 21

**Label:** local preview, not staging. This is not a review round 6 pass and it is not gate G5 closed.

**Triage.** Integration recorded the sort on DEP-339 at 15:47 UK. Fourteen differences are deliberate (the PRD image is stale). Seven are small gaps and wait until after review round 6, so they do not change `aaa7e53`. Seven need an owner decision or a contract change; those are listed on DEP-347 and are not decided. This file does not change a screen.

**What was compared.** The 16 images under the section 21 captions in the PRD (v1.10). They were read from the document. They are not copied into this repository.

**What was served.** `npm run build` on `silo-kq/r6-read`, snapshot `2026-11-30-r1`, then a local preview at 1440 px. The screen source matches `aaa7e53` except the leaderboard percent guard, which does not change a screen when both parts of a rate are already published. `npm run build:deploy` was not the preview: that build leaves out `web/public/data`, so the data screens would be empty rather than the pictures in section 21.

**How to read a row.** Match means the same layout and the same visible figures. Small difference means the same screen with noted copy or shell differences. Mismatch means a block in the section 21 image is absent, or the figures are a different design.

These differences are on every signed-in screen, so they are not repeated in each row. The preview banner says "Synthetic data. Every value is a sample." The section 21 banner says "Sample data. Every value is synthetic." The preview has no zone dropdown. The section 21 images use dropdowns, including "All zones". The preview nav adds Rehome funnel, Stayed with owner, States and the staff console. The signed-in label is "Council officer", not "A. Officer".

| Screen | Verdict | Notes |
|---|---|---|
| S1 Sign in | Small difference | The card matches: council account, read-only notice, privacy and accessibility links. The preview adds the synthetic banner. The section 21 image has no banner. |
| S2 Overview | Mismatch | Listed 412, handed over 97 and fly-tipping 31 match. The bar, the outcome rows and the zone names do not. The image uses North, Central, South and Riverside, and a recycling-point segment. The preview uses the snapshot wards and the published outcome rows. |
| S3 Outcomes | Mismatch | Same heading and item-type chips. The image has recycling-point and not-captured columns with numbers, and a handover-method chart. The preview keeps those cells as Not captured or no figure, and has no chart. |
| S4 Rehome funnel | Mismatch | Same stage idea. The image shows median times (2 days, 3 days) and one "handed over, all routes" bar of 166. The preview has no time figure and splits handed over into recorded (97) and partner route (69). The week table has two weeks, not four. |
| S5 Exchange flows | Mismatch | The four channel totals 97, 34, 12 and 23 appear in both. The image is four tiles, a day-of-week chart and a repeat-activity table. The preview is a channel table, a week table and a material table. |
| S6 Stayed with owner | Mismatch | Both say the count is not captured. The image adds a reasons table (withdrawn, expired, refused). The preview is the short C5 card. |
| S7 Zones | Mismatch | Both shade wards and show a table. The image is an outline map (Ashgrove and the other mock names), with an export, a scale and a north arrow. The preview is the synthetic ward grid, four measures, and no map tiles. |
| S8 Fly-tipping | Mismatch | Both show the weekly banner and the figures 31, 26, 19 and 4. The image is summary tiles, a tracking chain and a waste-type grid. The preview is a ward table and a council-clearance card. |
| S9 Council data | Mismatch | The image has an upload form and a Check file button. The preview says uploads are not open and offers the three templates. Some side-by-side figures match (1,574 items, 2,310 bookings, 18.4 tonnes). The rows are not the same set. |
| S10 Exports | Small difference | Both offer Download CSV and a history table. The image has snapshot, content and format pickers. The preview downloads the published file in the browser and says that download is not added to the history. |
| S11 Definitions | Mismatch | The image is one searchable table of seven counts. The preview is the longer dictionary, one block per count id. |
| S12 Operations | Mismatch | Both are staff-only and both show 9,412 events read. The image is summary tiles and a four-council run table. The preview is this council's run facts and ISO-01 to ISO-06, each passed. |
| S13 Admin | Mismatch | The image names officials and lists changes by named staff. The preview lists roles without names, shows k as 5, shows the accounts board off, and says the change record is not in the showcase. |
| S16 Bulky waste chain | Small difference | The four stage counts match: 412, 166, 540, 31. The pattern names match, and "estates with a bulky room" is Not captured in both. The image also has an item-type table and a commentary box. |
| S17 Leaderboard | Mismatch | Both say 7 of 12 councils. The image uses a rate per 1,000 households, trend words, and an accounts board. The preview ranks the snapshot wards by the handover percent and does not show the accounts board. |
| S18 States | Small difference | The same six examples are on the page: no published snapshot, load error, cell states, no uploads, session ended, loading. Wording differs (the hidden-total sentence, and "Open council data" instead of "Upload a file"). |

No screen is a match. The section 21 images are design pictures with their own sample figures. The preview shows snapshot `2026-11-30-r1`.
