# Council Dashboard Login & API Access Guide (L3 / DEP-342)

This guide explains the three supported ways to sign in to `dashboard.trucycle.co.uk` and query its read-only `/data/*` JSON API without depending on Cloudflare Access One-Time PIN (OTP) email delivery.

## Recommended Options

### Option 1: Worker-Native Tester & API Access Keys (`CD#21`, Zero OTP Email)
Use this option when Cloudflare Access OTP emails do not arrive, or when testers need one simple credential that works in both a web browser and API scripts.

- **How it works:**
  - Flag `ACCESS_KEY_AUTH_ENABLED` defaults to `"false"`.
  - When Ade sets `ACCESS_KEY_AUTH_ENABLED = "true"` and configures Worker secret `COUNCIL_ACCESS_KEYS`, the Worker accepts both:
    - **Browser login:** HTTP `Basic` prompt (`WWW-Authenticate: Basic`) triggered once per browser session, requiring zero cookies, zero `<form>` elements inside the React app (preserving `R-23` and `form-action 'none'`), and zero external scripts (`script-src 'self'`).
    - **Programmatic API access:** `Authorization: Bearer <key_id>.<secret>` (or HTTP Basic) on `GET /data/index.json` and `GET /data/<snapshot_id>/*.json`.
  - Secrets are SHA-256 hashed in `COUNCIL_ACCESS_KEYS`, compared in constant time, strictly bound to one `council[:role]` and UTC expiry timestamp, and **refuse** `POST /upload/*` (`403`).
- **Owner setup steps (when bypassing Cloudflare OTP on a tester route or app):**
  1. Generate a credential locally (writes nothing to disk):
     ```bash
     node scripts/mint-access-key.mjs --id demo-council-a --council council-a --role officer --days 14
     ```
  2. Put the printed hashed line into Cloudflare Worker secret `COUNCIL_ACCESS_KEYS` (via Cloudflare Dashboard or `npx wrangler secret put COUNCIL_ACCESS_KEYS`). Never commit plaintext tokens or hashes into Git.
  3. Set Worker variable `ACCESS_KEY_AUTH_ENABLED = "true"` and configure the Access policy on the tester hostname (or temporary Access policy bypass during testing) so browser/API requests reach the Worker.
     > **Security boundary:** Under an Access policy bypass, `COUNCIL_ACCESS_KEYS` is the sole authentication perimeter for that hostname. Keep synthetic data only (Gate B closed) while using Access bypass.
  4. Give the tester `Username` + `Password` for the browser prompt, or the `Bearer` token for API requests:
     ```bash
     curl -sS -H "Authorization: Bearer <key_id>.<secret>" https://dashboard.trucycle.co.uk/data/index.json
     ```
  5. To revoke any tester early, remove that entry from `COUNCIL_ACCESS_KEYS` or set `ACCESS_KEY_AUTH_ENABLED = "false"`.

### Option 2: Cloudflare Access with Social / SSO Identity Provider (Zero OTP Email)
Use this option to keep Cloudflare Access in front of `dashboard.trucycle.co.uk` while removing OTP email failures for interactive users.

- Add **Google** (or **Microsoft Entra ID** / **GitHub**) as an Identity Provider in Cloudflare Zero Trust (`Settings -> Authentication -> Login methods`).
- Remove `One-time PIN` from the `council-dashboard` Access application login methods, or lock Access rules to an explicit allow-list of exact verified tester emails (`Include -> Emails`).
- Because Cloudflare Access issues a signed JWT carrying the verified `email` claim without `council_id`, keep `COUNCIL_EMAIL_MAP` populated with exact `<email>=<council>[:<role>]` entries (Stage 1 of `worker/src/claims.ts`).
- Do **not** switch from `email` allow-lists to unverified email domains in `COUNCIL_EMAIL_MAP` unless the Access policy explicitly permits only that Google Workspace / Entra ID tenant.

### Option 3: Programmatic API Access Through Active Cloudflare Access (`COUNCIL_SERVICE_TOKEN_MAP`)
Use this option when Cloudflare Access stays active in front of `dashboard.trucycle.co.uk` and automated scripts or external reviewers need API access.

- Create a Cloudflare Access Service Token in Zero Trust (`Access -> Service Auth -> Service Tokens`) and attach a `Service Auth` Access policy on `council-dashboard`.
- Put its Client ID (`common_name`) into Worker secret `COUNCIL_SERVICE_TOKEN_MAP`:
  ```text
  <cf_access_client_id>=council-a:officer
  ```
- Call the Worker API with standard Cloudflare headers:
  ```bash
  curl -sS \
    -H "CF-Access-Client-Id: <client_id>" \
    -H "CF-Access-Client-Secret: <client_secret>" \
    https://dashboard.trucycle.co.uk/data/index.json
  ```
- Service tokens are read-only (`POST /upload/*` returns `403` via `hasPersonIdentity`).

## Merge & Precedence Summary
1. If `Cf-Access-Jwt-Assertion` is present, it is verified exclusively (never falling back to `Authorization`). Claims resolve via `council_id` (Stage 2) -> `COUNCIL_EMAIL_MAP` (Stage 1) -> `COUNCIL_SERVICE_TOKEN_MAP` (Service Tokens).
2. Only when `ACCESS_KEY_AUTH_ENABLED === "true"` and `Cf-Access-Jwt-Assertion` is absent does the Worker evaluate `Authorization: Bearer ...` / `Basic ...` against `COUNCIL_ACCESS_KEYS`.
