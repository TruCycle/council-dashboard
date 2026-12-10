# Pilot Council Data-Sharing & Processing Agreement Schedule (DEP-343 — DRAFT)

> **DRAFT FOR OWNER AND LEGAL REVIEW — NOT LEGAL ADVICE.**
> Covers aggregated statistical reporting and optional council CSV uploads between TruCycle (`Platform Operator`) and each participating pilot council (`Receiving Council`), prepared for `DEP-343` (Council Later L4).

- **Agreement Type:** Data Sharing Schedule (TruCycle -> Council aggregated statistics) + Optional Data Processing Clause (Council -> TruCycle quarantined CSV uploads under `D-38`).
- **Technical baseline:** `main` at `8c66573` (CD#3 merged; same tree as integration `aaa7e53`), contract `1.4.0`. Review round 6 (PASS on `aaa7e53`) assessed the category-group metadata with the external attack suite and found no leak. This draft is still not a legal sign-off.
- **Pilot Scope:** Synthetic showcase until Gate B; real aggregated pilot metrics thereafter for `<COUNCIL_ID>` (`<BOUNDARY_VERSION>`).

---

## 1. Parties & Roles

1. **Aggregated Dashboard Statistics (`TruCycle -> Receiving Council`):**
   - TruCycle shares aggregated weekly snapshot artifacts (`snapshots/<council_id>/index.json` plus per-snapshot `snapshots/<council_id>/<snapshot_id>/*.json` and `boundary.geojson`) containing statistical counts subject to threshold `k = 5` (contract `1.4.0`), ward boundaries, and reporting metadata. The metadata includes weekly category and material group labels and relationship flags. It carries no additional group count field.
   - Zero resident names, emails, phone numbers, street addresses, full postcodes, item photos, item titles, or user identifiers are made available to the Receiving Council.
2. **Optional Council CSV Uploads (`Receiving Council -> TruCycle`, gated by `D-38`):**
   - When enabled by the owner (`UPLOADS_ENABLED = "true"`), accredited council users (`officer` or `staff`) may upload aggregated returns for three fixed templates:
     - `bulky_waste_collections` (`period_start`, `period_end`, `zone_code`, `collections`, `items_collected`)
     - `flytipping_clearance` (`period_start`, `period_end`, `zone_code`, `incidents_reported`, `incidents_cleared`)
     - `reuse_shop_tonnage` (`period_start`, `period_end`, `site`, `tonnes_received`, `tonnes_reused`)
   - TruCycle acts solely as a processor storing quarantined CSVs under the council's isolated R2 namespace (`uploads/<council_id>/quarantine/`) for side-by-side comparison display (`CouncilData.comparisons`, never added to TruCycle counts).

---

## 2. Strict Statistical Disclosure & Non-Re-Identification Obligations

The Receiving Council agrees that:
1. **No re-identification:** It will not attempt to combine TruCycle snapshots with other datasets to infer individual households, donors, collectors, or residents represented in suppressed (`1..4`) or `"Area not known"` cells.
2. **Accredited access only:** Access to `council.trucycle.co.uk` is restricted strictly to named council officers enrolled in MFA via Cloudflare Access and listed in the Owner Accreditation Register (`DEP-342`). Credentials and tokens must not be shared across organisations or non-accredited staff.
3. **Fail-closed suppression:** Where TruCycle cannot guarantee `k = 5` disclosure safety across equality, inequality and category-to-material checks (contract `1.4.0`, decision `D-40`), TruCycle will withhold affected cells or weekly snapshots without penalty.

---

## 3. Council CSV Upload Controls (`D-38`)

When CSV uploads are enabled:
1. **Zero Personal Data Covenant:** The Receiving Council warrants that uploaded CSV files contain **only** aggregated counts/tonnages and approved ward/site codes — **never** personal data, resident names, street addresses, or free-text case notes.
2. **Technical Guardrails:** Requests enforce person identity (no service tokens), `Sec-Fetch-Site: same-origin`, `Origin` verification, `1 MiB` max payload, `5,000` row max, strict template headers, rejection of spreadsheet formula triggers (`=`, `+`, `-`, `@`, full-width equivalents, leading tabs/CR/LF) and control/bidi Unicode characters, and a `20 files per council per UTC day` cap.
3. **Quarantine & Retention:** Files enter `in_quarantine` until reviewed; rejected uploads are purged per owner retention schedule (`<RETENTION_DAYS>` days — owner to specify).

---

## 4. Security & Breach Notification

1. Cross-tenant isolation is enforced server-side (`worker/src/index.ts`, `ISO-01`–`ISO-06`).
2. Each party notifies the other without undue delay (`<= 24 hours` recommended) upon suspecting unauthorized Access token compromise or accidental upload of personal data into an aggregated CSV.

---

## 5. Schedule Sign-Off (Owner & Council Legal Signatories)

| Signatory | Organisation | Title | Signature / Reference | Date (UTC) |
|---|---|---|---|---|
| Ade (Owner) | TruCycle | Authorised Signatory | Pending | — |
| `<Council Officer>` | `<Pilot Council>` | Data Protection / Head of Service | Pending | — |
