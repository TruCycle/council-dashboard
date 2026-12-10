# Cloudflare Access MFA & Production Deployment Runbook (DEP-342 — DRAFT)

> **DRAFT FOR OWNER EXECUTION — NOT DEPLOYED.**
> Owner decisions `D-25` (production subdomain `council.trucycle.co.uk`) and `D-33` (named officer sign-in) must be open before any step here is executed. Only the owner creates production infrastructure, secrets, or Access rules.

- **Linear package:** `DEP-342` (Council Later L3)
- **Prerequisite:** `CD#3` (Contract `1.3.0`, AST R-23 checker, Worker `UPLOADS_ENABLED` flag) merged to `TruCycle/council-dashboard` `main` and CI (`checks` + `e2e`) passing.
- **Scope:** Deploy the read-only Council Dashboard Worker on `council.trucycle.co.uk` behind Cloudflare Access with MFA, per-council group isolation, and an official accreditation log.

---

## 1. Cloudflare Infrastructure Setup (Owner Only)

1. **Create private R2 buckets** (same Cloudflare account; zero public bucket URLs or custom public domains):
   - `<SNAPSHOTS_BUCKET>` (binds to `SNAPSHOTS` in `worker/wrangler.toml`)
   - `<UPLOADS_BUCKET>` (binds to `UPLOADS` in `worker/wrangler.toml`)
2. **Create production `wrangler` configuration (never commit real IDs/domains/secrets if restricted):**
   - Set `workers_dev = false` and `preview_urls = false`.
   - Set `UPLOADS_ENABLED = "false"` until `D-38` and `DEP-343` (L4 governance) are complete.
   - Set `ALLOWED_COUNCILS` to the exact CSV of active pilot `council_id` slugs (`^[a-z0-9][a-z0-9-]{0,62}$`).
   - Set `ACCESS_TEAM_DOMAIN` (`<team>.cloudflareaccess.com`) and `ACCESS_AUD` (Application Audience tag from step 2).
3. **Upload initial synthetic or Gate-B-approved snapshots** matching `CONTRACT_VERSION = "1.3.0"` into `snapshots/<council_id>/<snapshot_id>/` and `boundaries/<council_id>/<boundary_version>.geojson`.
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
3. **Token claims (`council_id`, `council_role`):**
   - Configure custom OIDC / SAML or Cloudflare Access custom claims matching `contracts/src/index.ts`:
     - `COUNCIL_CLAIM = 'council_id'` (`^[a-z0-9][a-z0-9-]{0,62}$`, present in `ALLOWED_COUNCILS`)
     - `ROLE_CLAIM = 'council_role'` (`'officer'` or `'staff'`)
   - **Service tokens (`common_name`):** For automated smoke checks ONLY; service tokens are read-only and are rejected on `/upload/*` (`hasPersonIdentity` in `worker/src/upload.ts`).

---

## 3. Plan Limit & Session Checklist

Confirm the active Cloudflare Zero Trust & Workers plan covers:
- **Seats:** Total accredited officers across pilot councils + TruCycle staff fits comfortably within Access seat allowance.
- **Claim / Header size:** Custom claims (`council_id`, `council_role`) are included inside `Cf-Access-Jwt-Assertion` and verified via `ACCESS_TEAM_DOMAIN` JWKS (`worker/src/jwt.ts`).
- **Session duration:** Recommended `8h`–`12h` maximum Access session duration (`Session Duration` policy setting) matching council working day without long-lived cookies.
- **No cookie fallback:** `worker/src/index.ts` reads `Cf-Access-Jwt-Assertion` exclusively; browsers without Access edge termination receive `401`.

---

## 4. Live Isolation Verification (`ISO-01`–`ISO-06`) Before Enabling Real Data

Run read-only verification requests against `https://council.trucycle.co.uk` with `D-38` uploads off (`UPLOADS_ENABLED = "false"`):

| Check ID | Expected Result | Pass Criteria |
|---|---|---|
| `ISO-01` | Unauthenticated GET `/data/index.json` | HTTP `401` |
| `ISO-02` | Officer token for `council-a` requesting `/data/<snap>/operations.json` | HTTP `404` |
| `ISO-03` | `POST /upload/flytipping_clearance` while `UPLOADS_ENABLED = "false"` | HTTP `404` before upload read; storage unchanged |
| `ISO-04` | Forged `council_id` not in `ALLOWED_COUNCILS` or mismatched JWT `aud`/`iss` | HTTP `401` / `403` |
| `ISO-05` | Cross-tenant read (`council-a` token attempting to load `council-b` prefix or assets) | Impossible: Worker derives R2 key prefix strictly from verified token `council_id` claim |
| `ISO-06` | `Cache-Control`, `Content-Security-Policy`, `X-Frame-Options` | Present per `worker/src/headers.ts` (`no-store`, strict CSP) |

---

## 5. Accredited Officials Register Template (Owner Maintained)

Keep this register in the owner's private governance workspace (never commit real resident/officer names, emails, or council identifiers to git):

| Official ID (Opaque) | Accredited Council (`council_id`) | Role (`officer` / `staff`) | Access Group | MFA Enrolled (Yes/No) | Approved By (Owner / Council Lead) | Approved Date (UTC) | Revoked Date (UTC) |
|---|---|---|---|---|---|---|---|
| `off-001` | `<council_id>` | `officer` | `<access-group>` | Pending | Owner (`Ade`) | YYYY-MM-DD | — |
