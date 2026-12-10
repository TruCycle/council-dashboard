# Resident Privacy Notice Addendum — Local Reuse & Council Impact Reporting (DEP-343 — DRAFT)

> **DRAFT FOR OWNER AND LEGAL REVIEW — NOT PUBLISHED.**
> Plain-English addendum to the TruCycle resident privacy notice explaining local council statistical reporting (`DEP-340`–`DEP-343`) before Gate B real-data enablement.

---

## Summary: What We Share With Councils

When you list an item, complete a handover, or report fly-tipping on TruCycle, TruCycle only shares **anonymous, combined statistics** with the relevant local council dashboard — **never your personal details**.

---

## 1. What Information Is Used

To generate local council reuse statistics, TruCycle's system uses:
- **Item lifecycle events:** when an item is listed, matched, handed over, or withdrawn, or when a fly-tipping report is logged (`item_id` is omitted on fly-tipping events).
- **Approximate ward area (`zone_code`):** before any reporting event is stored, TruCycle converts the item's location inside our own system into a local council ward code (or `"Area not known"` if outside a mapped ward).
- **Broad category and route:** general item category/material (for example `furniture` or `electricals`) and exchange channel (`p2p`, `b2c`, `b2b`, or `recycling_point`).

## 2. What Is Never Shared With Councils

Local councils using `council.trucycle.co.uk` **never receive**:
- Your name, email address, phone number, or account ID.
- Your street address, full postcode, or map pin / exact coordinates.
- Item photos, item titles, descriptions, or chat messages.

## 3. How Small Numbers Are Protected (`k = 5` Rule)

To prevent anyone from working out an individual household from small local numbers:
- Counts of `1`, `2`, `3`, or `4` are **hidden** on every screen, chart, table, and ward map.
- Related totals and cross-screen combinations are also hidden automatically whenever publishing them could reveal a hidden small count.
- If a council area has too few events in a week to protect small counts safely, no weekly report is published for that week.

## 4. Community Leaderboards (Optional Opt-In Only — Currently Off)

- Resident opt-in account leaderboards (`D-35`) are **turned off** by default.
- If ever enabled in a future update, participation will require your separate, clear opt-in consent, will use rotating code names with banded activity ranges only, and you will be able to opt out at any time.

## 5. Lawful Basis & Your Rights

- **Lawful basis (`UK GDPR`):** `[Owner / Legal to confirm: Legitimate Interests (Art. 6(1)(f)) / Public Task support via council reuse partnership (Art. 6(1)(e))]`.
- **Rights:** Under UK GDPR, you retain full rights of access, correction, erasure (`DELETE /users/me` when enabled), objection, and complaint to the ICO (`ico.org.uk`). Contact: `[support/privacy email — owner to insert]`.
