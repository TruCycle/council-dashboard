# Showcase demo script (screen-share, 10 minutes)

**For:** the owner, for the first council showcase (D-33 option A).
**Data:** synthetic only ("Sample Borough Council", code `council-a`). Say this at the start and at the end.
**Before the call:**

1. Staging passes the smoke test (`doc/release/staging-setup-checklist.md` step 8).
2. Sign in on `https://<STAGING_HOST>/` with your officer address. Leave the tab open.
3. Browser at 1440 px wide, zoom 100 %. Close other tabs. Turn off notifications.
4. Rehearse once with a timer.

Screen labels below are the real headings and labels of `web/src/screens/`.

## Click path

| Time | Screen | Click | What to say | Privacy point to show |
|---|---|---|---|---|
| 0:00 | S1 Sign in (`/sign-in`) | Open `/sign-in`. | "Officials sign in through Cloudflare Access. TruCycle keeps no council password. The page says: This dashboard is read only." | Box "This dashboard is read only". |
| 0:45 | S2 Overview (`/`) | Click **Overview**. | "One screen for the week: items listed, items handed over, fly-tipping reports, and where the listed items are now." | Banner at the top: "Synthetic data. Every value is a sample. Weekly snapshot, not real time." and "Read only · No item actions". |
| 1:30 | S2 Overview | In **By zone**, pick a zone in **Zone**. | "Each figure is for your council area only. You never pick a council: the sign-in decides it." | If shown, the note "Some figures are hidden on this view". |
| 2:00 | S3 Outcomes (`/outcomes`) | Click **Outcomes**. Pick an **Item type**. | "One outcome for each listed item, by item type. The chart and the table use the same published figures." | A cell that says **Suppressed**: small groups are hidden, never shown as a number. |
| 2:45 | S4 Rehome funnel | Click **Rehome funnel**. | "How far items went this week. A stage is not an outcome." | "Week by week" shows fixed weeks only. |
| 3:10 | S6 Stayed with owner | Click **Stayed with owner**. | "Items that were listed and stayed with their owner." | **Not captured** is shown as words, not as zero. |
| 3:30 | S5 Exchange flows | Click **Exchange flows**. | "How items moved: by channel, by material type, week by week." | No request goes to another site. |
| 4:15 | S7 Zones | Click **Zones**. Change **Measure on the map**. Select a ward in **Wards in a table**. | "Four weekly measures for each ward, on a map and in a table. Same figures in both." | No pins, no street tiles, no address. Ward shapes only. Show **Table only**. |
| 5:15 | S8 Fly-tipping | Click **Fly-tipping**. | "Reports from residents in the TruCycle app, and your clearance figures, side by side." | The line **"Weekly, not live. Not for dispatch."** Council figures carry the label "Council-supplied, not verified by TruCycle". |
| 6:00 | S16 Bulky waste chain | Click **Bulky waste chain**. | "Bulky items stage by stage, each with its source. A pattern is not a cause." | TruCycle and council figures stay in separate rows. They are not added. |
| 6:45 | S17 Leaderboard | Click **Leaderboard**. | "How your wards and partners compare this week." | **Council position**: "Shown when 5 or more councils take part". Partners by code name. No account is named. |
| 7:30 | S9 Council data | Click **Council data**. | "Where your own uploaded figures will sit, beside TruCycle figures. The templates are CSV header rows only." | No file input: uploads are off in this build. |
| 8:00 | S10 Exports | Click **Exports**. Click **Download CSV**. | "Your browser makes the file from the published figures. Nothing is sent." | A suppressed figure shows the word "Suppressed". A hidden figure shows "Hidden on this view". |
| 8:45 | S11 Definitions | Click **Definitions**. | "What each count means, where it comes from and its limits. Every screen links here." | — |
| 9:15 | S18 States | Click **States**. | "How every screen shows zero, suppressed, not captured and late data. Nothing missing is shown as zero." | Each state looks different. |
| 9:45 | Close | Go back to **Overview**. | "All figures today are synthetic. Real data starts only after the data sharing agreement and Gate B." | Banner again. |

**Staff screens (only if you signed in with the staff address):** under **Staff console** in the menu, open **Operations** (S12, how the snapshot was built and checked) and **Admin** (S13, the settings of this council, read only; "Accredited officials" shows roles and counts, never a name). An officer sees "Not available" on these pages. Do not show them in the 10 minutes unless the council asks.

## Privacy points (say them once, short)

1. Your council sees its own data only. The council comes from the sign-in, never from the address bar.
2. Small groups are suppressed. A hidden figure cannot be found by subtraction, in one file or across files.
3. Read only. No one can list, claim, collect, edit or remove an item here.
4. Weekly, not live. Not for dispatch.
5. No resident is named. No address, no pin, no street map.

## Questions the council may ask

| Question | Short answer |
|---|---|
| Is this real data? | No. Every value today is synthetic. Real data waits for the data sharing agreement and the DPIA. |
| Can we see other councils? | No. Each sign-in gets one council. The leaderboard shows only a position, and only when 5 or more councils take part. |
| How often does it update? | Once a week. It is a snapshot, not real time. |
| Can we use it to send crews to fly-tipping? | No. It is weekly and not for dispatch. Use your own reporting system for that. |
| Why is this figure "Suppressed"? | The group is small. We hide it so that no resident can be identified. |
| Can we upload our own figures? | It is designed for that (S9), but uploads are off in this build. It is an open decision. |
| Who can sign in? | Only people that we add by exact email, with multi-factor sign-in in production. |
| Where is the data stored? | Cloudflare, in private storage. No public link. |
| Can we download it? | Yes. Exports (S10) gives a CSV of the published figures. |
| Is it accessible? | It is built for keyboard and screen readers. The map has a table with the same figures. |
| What does it cost / when does it go live? | Do not commit on the call. Say you will follow up in writing. |
