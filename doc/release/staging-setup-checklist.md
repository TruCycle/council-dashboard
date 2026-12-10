# Staging setup checklist (owner decision D-25)

**For:** the owner (Ade). Only the owner does these steps.
**Result:** the read-only council dashboard on `<STAGING_HOST>`, behind Cloudflare Access, with synthetic data only.
**Requires:** `silo-kc/email-map` merged into `main`. That branch adds `CLAIM_SOURCE = "email_map"` and the Worker secret `COUNCIL_MAP`. Without it, a One-time PIN sign-in gets 403 (see the triage table).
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
   2. `git checkout <RELEASE_COMMIT>` (a commit on `main` that has `silo-kc/email-map` merged).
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
   2. `echo "worker/wrangler.local.toml" >> .git/info/exclude` (local only; this does not change `.gitignore`).
   3. `git status` must not list `worker/wrangler.local.toml`.
3. In `worker/wrangler.local.toml`, set:
   1. `[[r2_buckets]]` `SNAPSHOTS` → `bucket_name = "council-snapshots-staging"`.
   2. `[[r2_buckets]]` `UPLOADS` → `bucket_name = "council-uploads-staging"`.
   3. `ACCESS_TEAM_DOMAIN = "<TEAM>.cloudflareaccess.com"`.
   4. `ACCESS_AUD = "<AUD_TAG>"`.
   5. `ALLOWED_COUNCILS = "council-a,council-b"`.
   6. `CLAIM_SOURCE = "email_map"` (if the merged file does not have it yet).
   7. `UPLOADS_ENABLED = "false"`. Do not change it.
4. Check that no placeholder is left: `grep -n -i "replace" worker/wrangler.local.toml`. Expect no output.
5. Make the map text in your password manager, not in a file. Shape (synthetic example):

   ```json
   [
     { "email": "owner@example.org", "council": "council-a", "role": "officer" },
     { "service_token": "<CLIENT_ID_A>", "council": "council-a", "role": "officer" },
     { "service_token": "<CLIENT_ID_B>", "council": "council-b", "role": "officer" }
   ]
   ```

   Rules: exact lower-case emails, no domain patterns, no duplicate entry, each council in `ALLOWED_COUNCILS`, role `officer` or `staff`. A bad map fails closed (see the triage table). For the showcase, use role `officer` for your email, so you see what an officer sees. To show S12 and S13, add a second exact address with role `staff` (for example `owner+staff@example.org`) and add it to the `staging-people` policy too.
6. Set the secret: `npx wrangler@4 secret put COUNCIL_MAP --config worker/wrangler.local.toml`. Paste the map at the prompt. Do not pass it as an argument or with `echo`: that puts it in the shell history. If wrangler says that the Worker does not exist, answer yes to create it **(unverified prompt)**, or do step 5 (deploy) first and then come back to this sub-step.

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
7. Delete `worker/wrangler.local.toml` from your machine. Remove its line from `.git/info/exclude`.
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
| 500 | Worker | `REPLACE_ME` left in `ACCESS_TEAM_DOMAIN` or `ACCESS_AUD`, or a value that is not a host name or AUD form. | `grep -n -i replace worker/wrangler.local.toml`. | Set the value. Deploy again. |
| 500 | Worker | `ALLOWED_COUNCILS` empty or bad, or a bucket binding missing. | Read the `[vars]` and `[[r2_buckets]]` blocks. | Fix and deploy again. |
| Deploy fails | wrangler | `bucket_name` still `replace-me-…`, or the bucket does not exist. | wrangler error text. | Use the bucket names from step 1. |
| 500 or 403 | Worker | `COUNCIL_MAP` not valid: not JSON, a duplicate, a domain pattern, an upper-case email, a council not allowed, a bad role. It fails closed. **Check the merged `silo-kc/email-map` code and tests for which status it gives.** | `npx wrangler@4 secret list --config worker/wrangler.local.toml` shows that the name exists (not the value). | Make the map again from the rules in step 4. Put it again. |
| 403 | Worker | Email (or service token Client ID) not in `COUNCIL_MAP`. The email in the map must be the exact lower-case email of the sign-in. | Step 7: compare the email in the token with the map. | Add the exact entry. Put the secret again. Sign in again. |
| 403 for everyone | Worker | `CLAIM_SOURCE` missing or wrong. Without `email_map`, the Worker looks for a `council_id` claim, and a One-time PIN token has none. | Read `[vars]`. | Set `CLAIM_SOURCE = "email_map"`. Deploy again. |
| 401 | Worker | `ACCESS_AUD` does not match the AUD tag of this application. | Compare with the application Overview. | Copy the tag again. Deploy again. |
| 401 | Worker | `ACCESS_TEAM_DOMAIN` is another real team. The token issuer does not match. | Compare with Zero Trust settings. | Fix the team domain. |
| 503 | Worker | `ACCESS_TEAM_DOMAIN` is not a real team: the key set cannot be fetched. | Open `https://<TEAM>.cloudflareaccess.com/cdn-cgi/access/certs`. Expect JSON keys. | Fix the team domain. |
| 401 | Worker | Clock skew: the token time is outside the 60-second margin. Rare on Cloudflare. | Check the clock of the test machine; sign in again. | Sign in again. |
| 401 | Worker | The request did not pass through Access, so there is no `Cf-Access-Jwt-Assertion` header. The route covers a host or path that the application does not cover. | Compare the custom domain with the application domain. | Make the application cover the whole host. |
| 404 on `/data/index.json` for council-a | Worker | No index in the bucket: upload not done, wrong bucket, or uploaded without `--remote`. | R2 dashboard → Objects. | Run step 6 again. |
| 404 on a data file | Worker | Expected for `operations.json` as an officer, and for council-b. | — | None. |
| 405 | Worker | Method other than GET or HEAD. Expected for `POST` and `OPTIONS`. | — | None. |
