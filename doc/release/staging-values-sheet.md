# Staging values sheet (D-25)

**For:** the owner. Copy this table to your private workspace (password manager or private note). Fill it there.
**Do not** fill it in this file. **Do not** commit a real value. The examples below are placeholders.
**Used by:** `doc/release/staging-setup-checklist.md`.

Key to "Goes to":

- **toml var:** `[vars]` in your local `worker/wrangler.local.toml` (not tracked by git), or `--var` on the deploy command.
- **toml binding:** `[[r2_buckets]]` in the same local file.
- **secret:** a Worker secret, set with `npx wrangler@4 secret put <NAME>`. Never in a file.
- **Access:** a field in the Cloudflare Zero Trust dashboard.
- **shell:** an environment variable in one owner shell only, for a script. Never in a file.

| ID | Value | Example placeholder | Where it comes from | Goes to | Secret | In git |
|---|---|---|---|---|---|---|
| HOST-1 | Staging host name | `<STAGING_HOST>` (form: `dash-staging.example.org`) | Owner decision D-25, in a zone of the TruCycle Cloudflare account | Worker custom domain; Access application domain; shell `STAGING_HOST` | No | No. Write it only in the private run record. |
| ACCT-1 | Cloudflare account id | `<ACCOUNT_ID>` | `npx wrangler@4 whoami` | shell `CLOUDFLARE_ACCOUNT_ID` (only if you have more than one account) | No, but private | No |
| ACC-1 | Access team domain | `<TEAM>.cloudflareaccess.com` | Zero Trust → Settings (checklist step 2.2) | toml var `ACCESS_TEAM_DOMAIN` | No, but private | No |
| ACC-2 | Access application AUD tag | `<AUD_TAG>` | Access application → Overview (checklist step 2.10) | toml var `ACCESS_AUD` | No, but private | No |
| ACC-3 | Session duration | `8 hours` | Owner choice | Access application | No | Yes (this sheet) |
| R2-1 | Snapshots bucket name | `council-snapshots-staging` | Checklist step 1 | toml binding `SNAPSHOTS`; argument of `scripts/staging/upload-snapshots.mjs` | No | The suggested name may be in git. Keep the real name private if it differs. |
| R2-2 | Uploads bucket name | `council-uploads-staging` | Checklist step 1 | toml binding `UPLOADS` | No | As R2-1 |
| VAR-1 | Allowed councils | `council-a,council-b` | Synthetic council codes | toml var `ALLOWED_COUNCILS` | No | Yes |
| VAR-2 | Upload flag | `false` | Owner decision D-38 (open) | toml var `UPLOADS_ENABLED` | No | Yes. Do not change it. |
| VAR-3 | Claim source | `email_map` | Requires `silo-kc/email-map` merged | toml var `CLAIM_SOURCE` | No | Yes (after that merge) |
| EM-1 | Owner sign-in email | `owner@example.org` | You | Access policy `staging-people`; `COUNCIL_MAP` (role `officer`) | Personal data | No |
| EM-2 | Owner staff email (optional) | `owner+staff@example.org` | You (only to show S12 and S13) | Access policy `staging-people`; `COUNCIL_MAP` (role `staff`) | Personal data | No |
| EM-3 | Officer email (only if D-33 picks named sign-in) | `officer@example.org` | The officer, with your approval by name | Access policy `staging-people`; `COUNCIL_MAP` | Personal data | No |
| ST-A1 | Service token A: Client ID | `<CLIENT_ID_A>` | Zero Trust → Service Tokens → `smoke-council-a` | `COUNCIL_MAP` (`service_token`); shell `CF_ACCESS_CLIENT_ID_A` | Treat as secret | No |
| ST-A2 | Service token A: Client Secret | `<CLIENT_SECRET_A>` | Shown one time at creation | shell `CF_ACCESS_CLIENT_SECRET_A` only | **Yes** | No |
| ST-B1 | Service token B: Client ID | `<CLIENT_ID_B>` | Zero Trust → Service Tokens → `smoke-council-b` | `COUNCIL_MAP` (`service_token`); shell `CF_ACCESS_CLIENT_ID_B` | Treat as secret | No |
| ST-B2 | Service token B: Client Secret | `<CLIENT_SECRET_B>` | Shown one time at creation | shell `CF_ACCESS_CLIENT_SECRET_B` only | **Yes** | No |
| ST-3 | Service token expiry date | `YYYY-MM-DD` | Zero Trust, at creation | Your record (renew or revoke before it) | No | No |
| SEC-1 | `COUNCIL_MAP` | JSON array (shape in checklist step 4.5) | You make it from EM-1 to EM-3, ST-A1 and ST-B1 | secret `COUNCIL_MAP` | **Yes** | No |
| REL-1 | Release commit | `<RELEASE_COMMIT>` | `main` with green CI and `silo-kc/email-map` merged | Your record; the KQ run record | No | Yes (commit id only) |
| VER-1 | Worker Version ID | `<VERSION_ID>` | Output of `wrangler deploy` | Your record (for rollback) | No | No |

Checks before you deploy:

1. No row is empty.
2. No value still has `<`, `>` or `REPLACE_ME`.
3. Every email in `COUNCIL_MAP` is also in the `staging-people` policy, exact and lower case.
4. Both Client IDs in `COUNCIL_MAP` belong to tokens in the `staging-smoke` policy.
5. `git status` shows no change to a tracked file.
