# Staging setup checklist (owner decision D-25)

**For:** the owner (Ade). Only the owner does these steps.
**Result:** the read-only council dashboard on `<STAGING_HOST>`, behind Cloudflare Access, with synthetic data only.
**Code:** this branch includes `silo-kc/email-map`. It adds `CLAIM_SOURCE = "email_map"` (set in `worker/wrangler.toml`) and the Worker secret `COUNCIL_MAP`. Deploy from a `main` commit that has this branch merged.
**Values:** write each value in your private copy of `doc/release/staging-values-sheet.md`. Do not commit a real value.

Rules for every step:

- Do not put a real host name, email, account id, token or AUD tag in git.
- Do not use real resident or council data. The bucket holds the synthetic showcase only.
- Keep `UPLOADS_ENABLED = "false"`.
- Mark each step done in your private record, with the date.

Items marked **(unverified)** come from memory, not from a check in this session. The Cloudflare docs were not reachable. Do the verify step that goes with each one.

---

## 0. Prerequisites

1. Make sure that you can open the Cloudflare dashboard for the account that holds the TruCycle zone. You need the roles for Workers, R2, DNS and Zero Trust.
2. Make sure that the zone for `<STAGING_HOST>` is in that account and is proxied by Cloudflare (orange cloud).
3. On your machine, check Node: `node -v`. Expect `v24.x`.
4. Get the repo at the release commit:
   1. `git fetch origin`
   2. `git checkout <RELEASE_COMMIT>` (a commit on `main` that has this branch merged, so it includes `silo-kc/email-map`).
   3. `git status` must say "nothing to commit, working tree clean".
   4. `npm ci`
5. Check CI: GitHub `checks` and `e2e` must be green on `<RELEASE_COMMIT>`.
6. Log in to wrangler on your machine: `npx wrangler@4 login`. Then `npx wrangler@4 whoami`. Expect your account name.
7. If `whoami` lists more than one account, set the account for this shell only: `export CLOUDFLARE_ACCOUNT_ID=<ACCOUNT_ID>`. Do not write it in a file in the repo.

## 1. Create two private R2 buckets

1. In the Cloudflare dashboard, open **R2 Object Storage**.
2. Click **Create bucket**. Name: `council-snapshots-staging`. Location: automatic. Click **Create bucket**.
3. Click **Create bucket** again. Name: `council-uploads-staging`. Click **Create bucket**.
4. For each bucket, open **Settings**:
   1. **Public access → R2.dev subdomain:** must be **Disabled**. Do not allow it.
   2. **Custom Domains:** must be empty. Do not add one.
   3. **CORS policy:** must be empty.
5. Write the two names in the values sheet (rows R2-1 and R2-2).

The CLI form is `npx wrangler@4 r2 bucket create council-snapshots-staging` (and the same for the uploads bucket). A new bucket is private by default **(unverified)**. Check step 4 in the dashboard all the same.

## 2. Create the Access application

1. Open **Zero Trust** (one.dash.cloudflare.com).
2. Find your team domain: **Settings → Custom Pages** (or **Settings → General**) **(unverified menu path)**. It has the form `<TEAM>.cloudflareaccess.com`. Write it in the values sheet (row ACC-1).
3. Turn on One-time PIN: **Settings → Authentication → Login methods → Add new → One-time PIN**. Save.
4. Open **Access → Applications → Add an application → Self-hosted**.
5. Fill in:
   1. **Application name:** `council-dashboard-staging`.
   2. **Session duration:** `8 hours`.
   3. **Application domain:** `<STAGING_HOST>`. Leave the path empty, so that the whole host is covered.
   4. **Identity providers:** select **One-time PIN** only. Turn off "Accept all available identity providers" and instant auth if offered.
   5. **Use One-time PIN only, or only identity providers that verify email. email_map trusts the email claim.** The Worker gives the council and role of the `COUNCIL_MAP` entry for the email in the token. An identity provider that lets a user set an unverified email would let that user take the council of that email.
6. Add the first policy:
   1. **Policy name:** `staging-people`.
   2. **Action:** `Allow`.
   3. **Include → Emails:** each exact email, one by one. Example: `owner@example.org`. Do not use "Emails ending in". Do not use "Everyone".
7. MFA **(unverified)**: One-time PIN is one factor (access to the email inbox). Access can require MFA only if the plan has it or the identity provider reports MFA. If your plan offers an MFA requirement for this application, turn it on. If not, write "MFA not available on the staging plan" in your record. Production needs MFA (see `doc/governance/l3-cloudflare-access-mfa-runbook-DRAFT.md`).
8. Leave **CORS settings** off. The Worker must send no CORS header.
9. Save the application.
10. Open the application again. Copy the **Application Audience (AUD) Tag** (on the Overview or Basic information tab). Write it in the values sheet (row ACC-2).

Do not add the Worker route before this step is done. If the route exists without Access, the Worker answers 401 to everyone. It fails closed, but do not rely on that.

## 3. Create two service tokens for the smoke test

1. In Zero Trust, open **Access → Service auth → Service Tokens → Create Service Token**.
2. Name: `smoke-council-a`. Duration: `30 days` or less. Click **Generate token**.
3. Copy the **Client ID** and the **Client Secret** to your password manager now. The secret is shown one time only.
4. Do it again with the name `smoke-council-b`.
5. Open the Access application `council-dashboard-staging` again. Add a second policy:
   1. **Policy name:** `staging-smoke`.
   2. **Action:** `Service Auth`.
   3. **Include → Service Token:** `smoke-council-a` and `smoke-council-b`.
6. Save.
7. The token claim `common_name` is the **Client ID** of the token **(unverified)**. The Worker reads it from `COUNCIL_MAP`. Put each Client ID only in the private `COUNCIL_MAP` (step 4). Do not put it in git, chat or a ticket.

## 4. Fill the values and the Worker configuration

1. Complete your private copy of the values sheet. Every row needs a value.
2. Make a local config that git does not track:
   1. `cp worker/wrangler.toml worker/wrangler.local.toml`
   2. `.gitignore` already ignores `worker/wrangler.local.toml` and `worker/COUNCIL_MAP*.json` (except `worker/COUNCIL_MAP.example.json`). Check: `git check-ignore -v worker/wrangler.local.toml worker/COUNCIL_MAP.json`. Expect one `.gitignore` line for each path.
   3. `git status` must not list `worker/wrangler.local.toml`.
3. In `worker/wrangler.local.toml`, set:
   1. `[[r2_buckets]]` `SNAPSHOTS` → `bucket_name = "council-snapshots-staging"`.
   2. `[[r2_buckets]]` `UPLOADS` → `bucket_name = "council-uploads-staging"`.
   3. `ACCESS_TEAM_DOMAIN = "<TEAM>.cloudflareaccess.com"`.
   4. `ACCESS_AUD = "<AUD_TAG>"`.
   5. `ALLOWED_COUNCILS = "council-a,council-b"`. Every council in `COUNCIL_MAP` must be in this list, or the whole map is invalid and every request gets 500. If you change the councils later: to remove a council, change `COUNCIL_MAP` first, then `ALLOWED_COUNCILS`. To add a council, change `ALLOWED_COUNCILS` first, then `COUNCIL_MAP`.
   6. `CLAIM_SOURCE = "email_map"`. `worker/wrangler.toml` already has it. Do not change it.
   7. `UPLOADS_ENABLED = "false"`. Do not change it.
4. Check that no placeholder is left: `grep -n -i -E '=[[:space:]]*"[^"]*replace' worker/wrangler.local.toml`. Expect no output. The check reads the quoted values only. The comments of the file still say `REPLACE_ME`, and that is correct.
5. Write the map as the file `worker/COUNCIL_MAP.json` only. Git ignores that name (check in step 4.2). Do not use another name or folder. Use the format of `worker/COUNCIL_MAP.example.json` (example addresses only):

   ```json
   [
     { "email": "owner@example.org", "council": "council-a", "role": "officer" },
     { "service_token": "<CLIENT_ID_A>", "council": "council-a", "role": "officer" },
     { "service_token": "<CLIENT_ID_B>", "council": "council-b", "role": "officer" }
   ]
   ```

   Rules (from `worker/src/council-map.ts`). If one rule fails, the WHOLE map is invalid and every request gets 500:
   1. A JSON array of 1 to 500 entries.
   2. Each entry is an object with exactly three keys: `email` or `service_token` (one of them, not both), `council` and `role`. No other key. No key two times in one entry.
   3. `email`: the exact address, lower case, printable ASCII, no space, one `@`, a domain with a dot, at most 254 characters. No domain pattern, no `*`. The Worker trims and lower-cases the email of the token, then looks it up.
   4. `service_token`: the exact Client ID of the token (step 3), case as shown, no space, at most 254 characters.
   5. `council`: a council in `ALLOWED_COUNCILS`. `role`: `officer` or `staff`.
   6. No email or service token two times.

   For the showcase, use role `officer` for your email, so you see what an officer sees. To show S12 and S13, add a second exact address with role `staff` (for example `owner+staff@example.org`) and add it to the `staging-people` policy too.
6. Set the secret from the file, through stdin:
   `npx wrangler@4 secret put COUNCIL_MAP --config worker/wrangler.local.toml < worker/COUNCIL_MAP.json`
   Or run the command without `<` and paste the map at the prompt. Never give the map as a command-line argument or with `echo`: that puts it in the shell history and the process list. Reading the value from stdin is **(unverified for your wrangler version)**: after the put, run `npx wrangler@4 secret list --config worker/wrangler.local.toml` and expect `COUNCIL_MAP`. If wrangler says that the Worker does not exist, answer yes to create it **(unverified prompt)**, or do step 5 (deploy) first and then come back to this sub-step. Until the map is set and valid, every request gets 500.
7. `worker/COUNCIL_MAP.json` holds personal data. Keep it only while you need it for the next change. `git status` must not list it.

Alternative to the local file for the two Access values only: `--var ACCESS_TEAM_DOMAIN:<TEAM>.cloudflareaccess.com --var ACCESS_AUD:<AUD_TAG>` on the deploy command. The bucket names cannot be set with `--var`, so the local file is still needed for them.

## 5. Build, deploy and add the domain

1. Build the Worker assets without data: `npm run build:deploy`.
2. Check them: `npm run check:deploy`. Expect "Deploy check passed".
3. Optional: build the Worker without upload: `npx wrangler@4 deploy --config worker/wrangler.local.toml --dry-run`. Expect no error.
4. Deploy: `npx wrangler@4 deploy --config worker/wrangler.local.toml`. Paths in the config are read from the `worker/` folder, so `main` and `assets` stay correct.
5. Write the Version ID that wrangler prints in your record.
6. Add the domain. Dashboard: **Workers & Pages → council-dashboard-staging → Settings → Domains & Routes → Add → Custom domain → `<STAGING_HOST>`**. Cloudflare makes the DNS record.
7. Do not turn on `workers.dev` or preview URLs. The config keeps both off.
8. Check that the edge protects the host: open `https://<STAGING_HOST>/` in a private browser window. Expect the Cloudflare Access sign-in page, not the dashboard.

## 6. Upload the synthetic snapshots

1. Dry run first: `npm run staging:upload:dry -- council-snapshots-staging`. It prints 14 keys under `snapshots/council-a/`, with `index.json` last. It uploads nothing.
2. Check that the keys match: `snapshots/council-a/index.json` and `snapshots/council-a/<snapshot id>/<file>`, including `boundary.geojson`.
3. Upload: `node scripts/staging/upload-snapshots.mjs council-snapshots-staging`. It calls `npx wrangler@4 r2 object put … --remote` for each key. Without `--remote`, wrangler 4 writes to a local store, not to Cloudflare **(unverified for your wrangler version; the script always passes it)**.
4. The script refuses a snapshot whose manifest is not `"synthetic": true`, an unknown file or a missing file. Do not work around a refusal.
5. Check in the dashboard: **R2 → council-snapshots-staging → Objects**. Expect the folder `snapshots/council-a/`.
6. council-b gets no data. That is on purpose: the smoke test checks that council-b sees 404, not council-a data.

## 7. Verify the claim shape (One-time PIN)

The Worker reads the email from the Access token. Check where Access puts it **(unverified)**.

1. In a normal browser window, open `https://<STAGING_HOST>/`. Sign in with your email and the PIN.
2. Open `https://<STAGING_HOST>/cdn-cgi/access/get-identity` **(path from memory, unverified)**. Expect JSON with your `email` at the top level. This is the identity, not the token.
3. Check the token itself:
   1. Open the browser developer tools → **Application → Cookies → `<STAGING_HOST>`**. Copy the value of `CF_Authorization`.
   2. In a terminal, run:
      `node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const p=JSON.parse(Buffer.from(s.trim().split(".")[1],"base64url"));console.log(Object.keys(p).sort().join(", "));console.log("email top level:",typeof p.email==="string")})'`
   3. Paste the value. Press Enter, then Ctrl-D.
   4. Expect `email top level: true`. Expect `aud`, `iss`, `exp` and `iat` in the list. Expect no `council_id` claim.
4. Do not paste the token into a web site. Do not save it. It is a live session.
5. If `email` is not at the top level, stop. Report it to integration (K0). The Worker claim reader must change before staging goes on.

## 8. Run the smoke test

1. In one shell, set the inputs from your password manager. Do not put them in a file:
   ```sh
   export STAGING_HOST=<STAGING_HOST>
   read -rs CF_ACCESS_CLIENT_ID_A && export CF_ACCESS_CLIENT_ID_A
   read -rs CF_ACCESS_CLIENT_SECRET_A && export CF_ACCESS_CLIENT_SECRET_A
   read -rs CF_ACCESS_CLIENT_ID_B && export CF_ACCESS_CLIENT_ID_B
   read -rs CF_ACCESS_CLIENT_SECRET_B && export CF_ACCESS_CLIENT_SECRET_B
   ```
2. Run: `npm run staging:smoke`.
3. Expect a PASS/FAIL table and exit code 0. The output shows statuses only. It never shows a token.
4. If a row fails, use the triage table below. Then run the test again.
5. Close the shell when done (`exit`), so the variables go.
6. Send the table (not the inputs) to KQ. KQ then runs `doc/qa/staging-run-sheet.md` with you.

What the smoke test checks: the edge refuses no credential and a wrong token (EDGE-01 to 03); council-a reads its own index and manifest, and gets 404 for `operations.json` as an officer (A-01 to 03); a council name in a query, header or cookie is ignored (ISO-02); traversal probes get 400, 403 or 404 (ISO-01); council-b gets no council-a data (B-01, B-02); security headers and no CORS (ISO-05); `POST /upload` gets 405 with `Allow: GET, HEAD` (ISO-03); `OPTIONS` gets 405 (ISO-06).

If Access answers a service-token `OPTIONS` or `POST` itself, ISO-03 or ISO-06 can fail at the edge, not at the Worker **(unverified)**. Look at the response: a Worker response has `X-Robots-Tag: noindex, nofollow` and a short plain-text body.

## 9. Teardown and rollback

Before you delete anything, check that it holds nothing of value. Staging holds synthetic data only. Write each step in your record.

**Stop traffic at once (no deletion):**

1. **Workers & Pages → council-dashboard-staging → Settings → Domains & Routes**. Remove `<STAGING_HOST>`. The host stops serving the Worker.
2. Or, in Zero Trust, edit `staging-people` and remove every email. Nobody can sign in.

**Go back to the last good version:**

1. `npx wrangler@4 deployments list --config worker/wrangler.local.toml`. Find the last good Version ID in your record.
2. `npx wrangler@4 rollback <VERSION_ID> --config worker/wrangler.local.toml`. A version cannot be deleted one by one **(unverified)**; roll back instead.

**Full teardown (owner permission, after the showcase):**

1. Remove the custom domain (above).
2. Delete the Worker: `npx wrangler@4 delete --config worker/wrangler.local.toml`. This also removes its secrets, `COUNCIL_MAP` included.
3. Empty the snapshot bucket: `npm run staging:upload:dry -- council-snapshots-staging` lists the keys. Delete each with `npx wrangler@4 r2 object delete council-snapshots-staging/<KEY> --remote`, or delete the objects in the dashboard.
4. Delete the buckets: `npx wrangler@4 r2 bucket delete council-snapshots-staging` and the same for `council-uploads-staging`. A bucket must be empty first.
5. Revoke the service tokens: **Zero Trust → Access → Service auth → Service Tokens → `smoke-council-a` → Revoke** (and `smoke-council-b`).
6. Delete the Access application `council-dashboard-staging`.
7. Delete `worker/wrangler.local.toml` and `worker/COUNCIL_MAP.json` from your machine.
8. Tell integration (K0). Integration records it on Linear.

---

## 403 / 401 / 500 triage

First find who answered:

- **The edge (Access):** an HTML page from Cloudflare, or a redirect to `<TEAM>.cloudflareaccess.com`.
- **The Worker:** a short plain-text body (`Unauthorized`, `Forbidden`, `Server error`) with the headers `X-Robots-Tag: noindex, nofollow` and `Content-Security-Policy`.

| Status | Who | Likely cause | How to check | Fix |
|---|---|---|---|---|
| 403 page | Edge | Email not in the `staging-people` policy, or a service token not in `staging-smoke`. | Zero Trust → Logs → Access. | Add the exact email or token to the policy. |
| Redirect to sign-in for a service token | Edge | Wrong Client ID or secret, or the token expired. | The smoke row EDGE-03 passes but A-01 fails. | Copy the values again. Renew the token. |
| 500 | Worker | `REPLACE_ME` left in `ACCESS_TEAM_DOMAIN` or `ACCESS_AUD`, or a value that is not a host name or AUD form. | `grep -n -i -E '=[[:space:]]*"[^"]*replace' worker/wrangler.local.toml` (as step 4.4). | Set the value. Deploy again. |
| 500 | Worker | `ALLOWED_COUNCILS` empty or bad, or a bucket binding missing. | Read the `[vars]` and `[[r2_buckets]]` blocks. | Fix and deploy again. |
| Deploy fails | wrangler | `bucket_name` still `replace-me-…`, or the bucket does not exist. | wrangler error text. | Use the bucket names from step 1. |
| 500 for every request | Worker | `COUNCIL_MAP` missing, or not valid: not JSON, not an array, empty, more than 500 entries, an extra or missing key, a key two times in one entry, an email or service token two times, a domain pattern, an upper-case or non-ASCII email, a council not in `ALLOWED_COUNCILS`, a role other than `officer` or `staff`. The whole map is refused (fail closed). The Worker checks the configuration first, so the 500 comes before the method and token checks, also for `/`. | `npx wrangler@4 secret list --config worker/wrangler.local.toml` shows that the name exists (not the value). Check `worker/COUNCIL_MAP.json` against the rules in step 4.5. | Make the map again from the rules in step 4.5. Put it again (step 4.6). |
| 500 for every request, after a council change | Worker | `ALLOWED_COUNCILS` no longer has a council that `COUNCIL_MAP` uses. | Compare the councils in the map with `ALLOWED_COUNCILS`. | Order: to remove a council, change `COUNCIL_MAP` first, then `ALLOWED_COUNCILS`. To add a council, change `ALLOWED_COUNCILS` first, then `COUNCIL_MAP`. |
| 500 for every request | Worker | `CLAIM_SOURCE` missing, or not exactly `email_map` or `token_claims` (case, spaces and other words count as wrong). | Read `[vars]`. | Set `CLAIM_SOURCE = "email_map"`. Deploy again. |
| 403 for every sign-in | Worker | `CLAIM_SOURCE = "token_claims"`. That mode reads a `council_id` claim and ignores `COUNCIL_MAP`. A One-time PIN token has no such claim. | Read `[vars]`. | Set `CLAIM_SOURCE = "email_map"`. Deploy again. |
| 403 | Worker | Email not in `COUNCIL_MAP` (unmapped email). Or a token with no email and a service token Client ID that is not in the map. There is no fallback from the email to the Client ID or to a token claim. The map entry must be the lower-case form of the sign-in email. | Step 7: compare the email in the token with the map. | Add the exact entry. Put the secret again. Sign in again. |
| 401 | Worker | `ACCESS_AUD` does not match the AUD tag of this application. | Compare with the application Overview. | Copy the tag again. Deploy again. |
| 401 | Worker | `ACCESS_TEAM_DOMAIN` is another real team. The token issuer does not match. | Compare with Zero Trust settings. | Fix the team domain. |
| 503 | Worker | `ACCESS_TEAM_DOMAIN` is not a real team: the key set cannot be fetched. | Open `https://<TEAM>.cloudflareaccess.com/cdn-cgi/access/certs`. Expect JSON keys. | Fix the team domain. |
| 401 | Worker | Clock skew: the token time is outside the 60-second margin. Rare on Cloudflare. | Check the clock of the test machine; sign in again. | Sign in again. |
| 401 | Worker | The request did not pass through Access, so there is no `Cf-Access-Jwt-Assertion` header. The route covers a host or path that the application does not cover. | Compare the custom domain with the application domain. | Make the application cover the whole host. |
| 404 on `/data/index.json` for council-a | Worker | No index in the bucket: upload not done, wrong bucket, or uploaded without `--remote`. | R2 dashboard → Objects. | Run step 6 again. |
| 404 on a data file | Worker | Expected for `operations.json` as an officer, and for council-b. | — | None. |
| 405 | Worker | Method other than GET or HEAD. Expected for `POST` and `OPTIONS`. | — | None. |
