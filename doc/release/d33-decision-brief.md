# Decision brief D-33: how to show the first council the dashboard

**For:** the owner. **Decision needed:** pick option A or option B for the first showcase.
**Recommendation:** option A, screen-share.

## Option A: screen-share (recommended)

You sign in to staging. You share your screen in a call. The officer watches and asks questions. The officer does not sign in.

Why we recommend it:

1. No third-party personal data. `COUNCIL_MAP` and the Access policy hold only your own email.
2. No DPIA change for the showcase. Nobody outside TruCycle gets an account.
3. The Access behaviour with One-time PIN is not verified yet (claim shape, MFA on the staging plan). If something fails, it fails for you, not in front of an officer.
4. You control the story. Use `doc/release/showcase-demo-script.md`.

What it needs from you:

1. Staging set up with `doc/release/staging-setup-checklist.md`, steps 0 to 8, all green.
2. Your email in `COUNCIL_MAP` with role `officer`. Optional: a second exact address with role `staff`, to show S12 and S13.
3. A call slot. A rehearsal of the demo script one day before.

## Option B: named officer sign-in

The officer signs in to staging with One-time PIN on their own device.

What it needs from you:

1. Your approval of this officer by name, in writing.
2. The officer's exact email in `COUNCIL_MAP` and in the `staging-people` Access policy.
3. A DPIA note: the officer's email is processed by Cloudflare Access and stored in a Worker secret. State the purpose, the retention (removed after the showcase), and who can see it.
4. An entry in the accredited officials register (`doc/governance/l3-cloudflare-access-mfa-runbook-DRAFT.md` section 5), kept private.
5. The claim-shape check (checklist step 7) passed before the officer is invited.
6. A teardown date: remove the email from the map and the policy after the showcase.

Risks: an unverified Access step can block the officer; the officer can see synthetic data without a guide and read it as real; more personal data to manage.

## What happens next

- If you pick A: tell integration (K0). K0 records D-33 = screen-share. No change to the Access policy.
- If you pick B: give K0 the approval by name (not the email). You add the email yourself.
