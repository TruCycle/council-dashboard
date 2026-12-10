# Council Dashboard — UK GDPR Data Protection Impact Assessment (DRAFT)

> **DRAFT FOR OWNER AND LEGAL / DATA PROTECTION LEAD REVIEW — NOT LEGAL ADVICE.**
> Prepared from the implemented `TruCycle/council-dashboard` (Contract `1.4.0`) and `TruCycle/backend-api` (`DEP-340`, `DEP-341`) codebase for `DEP-343` (Council Later L4). No real resident data or pilot council data is processed until the owner completes this DPIA, signs Data-Sharing Agreements, updates the resident Privacy Notice, and opens Gate B.

- **Status:** Draft (`2026-12-10`), technical baseline `main` `8c66573` (CD#3 merged; same tree as integration `aaa7e53`). Review round 6 (PASS on `aaa7e53`) assessed the category-group metadata with the external attack suite and found no leak. This draft is still not a legal sign-off. Builds on silo KH's change inventory ([council-dashboard-dpia-changes-DRAFT.md](../dpia/council-dashboard-dpia-changes-DRAFT.md)).
- **System boundary:** Resident operational API (`backend-api`, private schema `reporting_in`) -> offline snapshot builder (`builder/`, Contract `1.4.0`) -> private R2 snapshot store -> Cloudflare Access MFA Worker (`worker/`, `council.trucycle.co.uk`) -> read-only SPA (`web/`).

---

## 1. Processing Overview & Architecture Controls

1. **Collection in `backend-api` (`DEP-340`, `DEP-341`):**
   - Behind default-off flag `COUNCIL_REPORTING_OUTBOX_ENABLED`, transactional outbox hooks record minimal event rows (`id`, `event_type`, `occurred_at`, `council_id`, `zone_code`, `item_id`, `actor_class`, `partner_org_id`, `channel`, `partner_route`, `material`, `category`) inside `reporting_in.council_event_outbox`.
   - **Data minimisation:** Resident names, emails, phone numbers, street addresses, full postcodes, exact coordinates, and user/donor/collector IDs are excluded from `reporting_in.council_event_outbox` at schema level (`1700000000040-CreateReportingOutbox.ts`), enforced with RLS enabled and `REVOKE ALL` from `PUBLIC`, `anon`, `authenticated`, and `service_role`.
   - **In-API ward resolution (`DEP-341`):** Point-in-polygon lookup (`zone-lookup.ts`) runs inside `backend-api` against loaded ward GeoJSON boundaries (`COUNCIL_WARD_BOUNDARIES_PATH`), emitting only safe ward codes (`^[a-z0-9][a-z0-9-]{0,62}$`) or `null` (`"Area not known"`). Exact listing coordinates never enter the outbox or snapshot builder.
2. **Aggregation & Statistical Disclosure Control (`builder/`, Contract `1.4.0`):**
   - Primary threshold `k = 5` (`SUPPRESSION_K = 5`): raw counts from `1` to `4` are never published.
   - Complementary suppression & inequality linear programming (`auditLines`, `protectTable`, `protectList` in `contracts/src/index.ts`): audits row/column totals, cross-file totals, `"not captured"` residuals, and inequality bounds (`C2 <= C1`, `C7 <= C1`, per-ward `handed_over <= listed`, `recycling_point_use <= handed_over`, `partners <= b2c + b2b`), resolving Review Round 4 finding `BLK-1`.
   - Weekly `flows.json` includes `category_groups` for observed category and material relationships. The builder audits the associated cross-table constraints before release. The groups include labels and relationship flags. They carry no additional count field. Review round 6 (PASS on `aaa7e53`) assessed what these metadata reveal alone and across weeks, with the external attack suite, and found no leak. D-39 remains open for a fixed mapping.
   - `partial_total.at_least >= k` verified by `assertPublishable`; web client independently re-checks suppression lines and fails closed (`web/src/data/guards.ts`, `assertSnapshot.ts`).
   - Small councils fail closed (`D-40`): when safe suppression cannot be proved for a council-week, no snapshot is published (`"no_figure"` / omitted week).
3. **Browser & Transport Isolation (`worker/`, `web/`, AST R-23):**
   - Frontend build runs `scripts/check-r23.mjs` (which invokes TypeScript AST checker `scripts/r23-ast.mjs`) enforcing read-only `GET /data/*`, no unapproved globals/forms/external requests, no tile servers or pins on S7 map (`ZoneMap.tsx`), and conditional `UploadForm` only under `UPLOADS_ENABLED`.
   - Worker verifies `Cf-Access-Jwt-Assertion` JWT signature, audience, issuer, allowed council list, role (`officer` vs `staff`), and routes `/upload/*` like an ordinary app path while `UPLOADS_ENABLED` is off (`D-38`). A `POST` receives `405` with `Allow: GET, HEAD`. The upload handler reads no body and writes nothing to storage. The L3 runbook records the full Worker response expectations.

---

## 2. Data Flows, Lawful Basis Questions & Residual Risks

| Processing Activity | Data Categories | Owner Lawful Basis Decision Needed | Key Risk | Built Mitigation |
|---|---|---|---|---|
| **Ward-level event derivation (`zone_code`)** | Aggregated ward counts; intermediate in-API geo lookup (`null` if unmatched) | Legitimate interests (Art. 6(1)(f)) vs public task (Art. 6(1)(e)) via council agreement | Re-identification of sparse households/wards via small counts or differencing | `k = 5`, Contract `1.4.0` inequality LP audit, unmatched/out-of-boundary folded into `"Area not known"` under map (never plotted on S7) |
| **Actor & channel breakdown (`actor_class`, `channel`)** | `resident` / `business` / `partner`; `p2p`, `b2c`, `b2b`, `recycling_point` | Privacy notice transparency covering sole-trader / resident analytics | Small ward/business cell identifying one trader | Table suppression (`protectTable`, `k = 5`); counts only, never item-level actor records |
| **Partner pseudonyms (`partner_org_id` -> `RankRow.label`)** | Pseudonymous partner code names + item counts | Legitimate interests / partner agreement | Small council inferring single partner identity | Partner consent/code-name mapping off-chain; cross-tenant bundle check (`scripts/check-bundle.mjs`); `protectList` against channel totals |
| **Accounts leaderboard (`D-35` — OFF)** | Opt-in resident rank + coarse band (`ACCOUNT_BANDS`) | Consent (Art. 6(1)(a)) — currently **disabled** (`enabled: false`, `MIN_ACCOUNTS_FOR_BOARD = 20`) | Profiling & neighbourhood re-identification | Disabled by default; **Recommendation:** keep off for Pilot Release 1 |
| **Council CSV uploads (`D-38` — OFF)** | Aggregated bulky waste / clearance / tonnage CSVs; uploader role only | Council as controller / TruCycle as processor (requires DSA clause) | Accidental PII column entry, CSV formula injection, cross-council upload | `UPLOADS_ENABLED = "false"` by default; strict schema/header check, formula/tab/CR/LF/bidi rejection, quarantine folder under verified token council only, 20 files/UTC-day/council limit |

---

## 3. Open Owner Decisions Before Gate B

1. **D-25 & D-33 (Production subdomain & named officer sign-in):** Subdomain routing (`council.trucycle.co.uk`) and named council officer Access onboarding (`DEP-342`).
2. **D-36 (Small-group threshold & council position floor):** Confirm `SUPPRESSION_K = 5` and `MIN_COUNCILS_FOR_POSITION = 5` (plus `D-34` partner code names).
3. **D-41 (Snapshot revisions / corrections):** Accept minimal cross-revision risk vs disable corrections (`no corrections` recommended for pilot).
4. **D-35 (Accounts leaderboard):** Confirm keeping `Leaderboard.accounts.enabled = false` for Pilot Release 1.
5. **D-38 (Council CSV uploads):** Confirm whether uploads launch off for Pilot Phase 1 until staff quarantine review SOP and council DSA clauses are signed.
6. **D-27 & D-39 (Boundaries & material categories):** Confirm official ward GeoJSON boundary version per pilot council and canonical material list.

---

## 4. Sign-Off Record (Owner & DPO Review Required)

| Role | Name | Decision (`Approve` / `Changes Required`) | Date (UTC) | Notes |
|---|---|---|---|---|
| Data Controller / Product Owner | Ade (Owner) | Pending | — | — |
| Legal / Data Protection Advisor | Pending | Pending | — | — |
