# Cloudflare Access MFA & Production Deployment Runbook (DEP-342 — DRAFT)

> **DRAFT FOR OWNER EXECUTION — NOT DEPLOYED.**
> Owner decisions `D-25` (production subdomain `council.trucycle.co.uk`) and `D-33` (named officer sign-in) must be decided/approved by the owner before any step here is executed. Only the owner creates production infrastructure, secrets, or Access rules.

- **Linear package:** `DEP-342` (Council Later L3)
- **Technical baseline:** `main` at `8c66573` (CD#3 merged; same tree as integration `aaa7e53`), contract `1.4.0`. Review round 6 (PASS on `aaa7e53`) assessed the category-group metadata with the external attack suite and found no leak. This draft is still not a legal sign-off.
- **Prerequisite:** CI (`checks` + `e2e`) passes on the release commit. Do not run this runbook until `D-25`, `D-33`, and owner sign-off of this draft.
- **Scope:** Deploy the read-only Council Dashboard Worker on `council.trucycle.co.uk` behind Cloudflare Access with MFA, per-council group isolation, and an official accreditation log.

---

## 1. Cloudflare Infrastructure Setup (Owner Only)

1. **Create private R2 buckets** (same Cloudflare account; zero public bucket URLs or custom public domains):
   - `<SNAPSHOTS_BUCKET>` (binds to `SNAPSHOTS` in `worker/wrangler.toml`)
   - `<UPLOADS_BUCKET>` (binds to `UPLOADS` in `worker/wrangler.toml`)
2. **Create production `wrangler` configuration** (Note: `worker/wrangler.toml` currently holds the staging placeholder environment `council-dashboard-staging`; keep staging and production separate and never commit real IDs/domains/secrets):
   - Set `workers_dev = false` and `preview_urls = false`.
   - Set `UPLOADS_ENABLED = "false"` until `D-38` and `DEP-343` (L4 governance) are complete.
   - Set `ALLOWED_COUNCILS` to the exact CSV of active pilot `council_id` slugs (`^[a-z0-9][a-z0-9-]{0,62}$`).
   - Set `ACCESS_TEAM_DOMAIN` (`<team>.cloudflareaccess.com`) and `ACCESS_AUD` (Application Audience tag created in Section 2 step 1).
3. **Upload initial synthetic or Gate-B-approved snapshots** matching the deployed contract (`CONTRACT_VERSION = "1.4.0"` at this baseline, with `category_groups` in `flows.json`) into `snapshots/<council_id>/<snapshot_id>/` (including `boundary.geojson` at `snapshots/<council_id>/<snapshot_id>/boundary.geojson` and `snapshots/<council_id>/index.json` per `worker/src/paths.ts`, `worker/src/wards.ts`, and `scripts/write-snapshots.ts`).
4. **Bind custom domain / Worker route:** Attach `council.trucycle.co.uk/*` to the Worker with Cloudflare proxy (orange cloud) enabled so `Cf-Access-Jwt-Assertion` is stripped/re-signed exclusively by Cloudflare Access.

---

## 2. Cloudflare Access Application & MFA Rules

1. **Create a Self-Hosted Access Application** in Cloudflare Zero Trust:
   - Domain: `council.trucycle.co.uk`
   - Identity providers: Approved SSO / OTP email restricted strictly to accredited council emails (`@<council>.gov.uk`) and designated TruCycle staff.
   - **Mandatory MFA policy:** Require hardware key / TOTP / WebAuthn (`Require` rule: `Authentication Method` in `[hwk, totp, mfa]`). Deny sessions without MFA.
2. **Per-council Access Groups:**
   - Create one Access Group per pilot council (for example `council-group-<council_id>`) and one staff group (`trucycle-council-staff`).
   - Enforce Access Group membership in application Allow policies so no unaccredited email can obtain a valid token.
3. **Token claims (`council_id`, `council_role`) & L3 open item:**
   - Configure Cloudflare Access custom claims matching `contracts/src/index.ts`:
     - `COUNCIL_CLAIM = 'council_id'` (`^[a-z0-9][a-z0-9-]{0,62}$`, present in `ALLOWED_COUNCILS`)
     - `ROLE_CLAIM = 'council_role'` (`'officer'` or `'staff'`)
   - **Open L3 verification item (`worker/src/claims.ts:3-8`):** `councilFromClaims()` currently reads `council_id` and `council_role` strictly at the **top level** of the JWT payload (and rejects nested custom claims in `iso-02-claim.test.ts`). Before production cutover, verify the exact top-level claim placement emitted by Cloudflare Access (or update `claims.ts` with tests if Access nests them).
   - **Service tokens (`common_name`):** For automated smoke checks ONLY; service tokens are read-only. When uploads are enabled, the upload handler rejects service tokens (`hasPersonIdentity` in `worker/src/upload.ts`).

---

## 3. Plan Limit & Session Checklist

Confirm the active Cloudflare Zero Trust & Workers plan covers:
- **Seats:** Total accredited officers across pilot councils + TruCycle staff fits comfortably within Access seat allowance.
- **Claim / Header size:** Custom claims (`council_id`, `council_role`) are included inside `Cf-Access-Jwt-Assertion` and verified via `ACCESS_TEAM_DOMAIN` JWKS (`worker/src/jwt.ts`).
- **Session duration:** Recommended `8h`–`12h` maximum Access session duration (`Session Duration` policy setting) matching council working day without long-lived cookies.
- **No cookie fallback:** `worker/src/index.ts` reads `Cf-Access-Jwt-Assertion` exclusively; browsers without Access edge termination receive `401`.

---

## 4. Live Isolation Verification (`ISO-01`–`ISO-06`) Before Enabling Real Data

Use synthetic fixtures on the approved staging hostname before repeating release checks on the approved production hostname. Keep `UPLOADS_ENABLED = "false"` throughout this run. Evaluate the Worker responses separately from any Cloudflare Access challenge at the edge.

| Check ID | Scope / Request | Pass Criteria |
|---|---|---|
| `ISO-01` | Path traversal & encoding probes (`/data/../council-b/index.json`, encoded slashes, backslashes, null bytes) | HTTP `404` before storage; never reaches another council (`iso-01-path.test.ts`) |
| `ISO-02` | Unauthenticated `GET /data/index.json`, cookie-only session, forged `aud`/`iss`/`exp`/`nbf`, or invalid `council_id` claim | HTTP `401` (missing/bad JWT) or `403` (disallowed `council_id`); zero cookie fallback (`iso-02-claim.test.ts`) |
| `ISO-03` | With uploads off, confirm `/upload/*` follows ordinary app routing. Use an empty request body for the method check. | `POST` returns `405` with `Allow: GET, HEAD` at the Worker. The upload handler reads no body and the upload store is untouched. See the flag-off expectations below. |
| `ISO-04` | Canary & role sweep: `council-a` token across 50+ crafted paths + officer token requesting `/data/<snap>/operations.json` | Zero leakage of other councils' canaries; `operations.json` returns `404` for officers and `200` for `staff` (`iso-04-canary.test.ts`) |
| `ISO-05` | Response cache & security headers across app, data, upload, and error paths | `Cache-Control: private, no-store`, strict CSP, `X-Frame-Options: DENY`, no CORS, no Cache API (`iso-05-cache.test.ts`) |
| `ISO-06` | Origin-only immutability: query strings on `/data/*`, byte-for-byte R2 pass-through, `OPTIONS` preflight | One R2 `get` per request ignoring queries; no compute/list endpoints; `OPTIONS` returns `405` without CORS (`iso-06-origin.test.ts`) |

### Flag-off expectations at the Worker

With valid Worker configuration and the flag off, methods other than `GET` and `HEAD` receive `405` with `Allow: GET, HEAD`. For `GET` and `HEAD`, a missing or invalid token receives `401`, an unavailable verification key set receives `503`, and a disallowed council or role receives `403`. A request with an authorized token follows normal app asset routing. A valid `/upload/*` path can return the app shell where the asset fallback serves it. The Worker leaves the upload handler and store unused. Use `worker/src/upload-off-parity.test.ts` for local evidence and keep any enabled-upload validation in a separately approved synthetic environment.

---

## 5. Accredited Officials Register Template (Owner Maintained)

Keep this register in the owner's private governance workspace (never commit real resident/officer names, emails, or council identifiers to git):

| Official ID (Opaque) | Accredited Council (`council_id`) | Role (`officer` / `staff`) | Access Group | MFA Enrolled (Yes/No) | Approved By (Owner / Council Lead) | Approved Date (UTC) | Revoked Date (UTC) |
|---|---|---|---|---|---|---|---|
| `off-001` | `<council_id>` | `officer` | `<access-group>` | Pending | Owner (`Ade`) | YYYY-MM-DD | — |
