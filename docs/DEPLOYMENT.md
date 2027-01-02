# Putting MechSwift online

Supabase keeps the data. Render runs the app. Both can start free.

Vercel is not used: it runs short functions, while MechSwift is one server that stays on, checks waiting requests every few seconds and counts sign-in tries in memory. Its free plan is also for personal or non-commercial use only.

## 1. Supabase (the database)
1. Create an account and a project at https://supabase.com. Region: Central EU (Frankfurt). Choose a long database password and save it in a password manager.
2. Open the project, press **Connect** at the top, then **Direct > Session pooler**. Copy the address. This is `DATABASE_URL`. Leave `[YOUR-PASSWORD]` in it as it is. It should contain `pooler.supabase.com:5432`; the direct connection does not work from Render without a paid add-on.
3. Your database password is `DATABASE_PASSWORD`. Never put it in a file, a chat or GitHub.

There is no SQL to run. MechSwift makes its tables when it first starts.

## 2. Render (the server)
1. Create an account at https://render.com with GitHub, and give it access to this repository.
2. Choose **New > Blueprint**, then **Connect** next to this repository. Give it a name and keep the branch `main`. Render reads `render.yaml`.
3. Fill in `DATABASE_URL`, `DATABASE_PASSWORD`, `ADMIN_PHONE` (for example 08012345678) and `ADMIN_PASSWORD` (a long one). Then press **Deploy Blueprint**.
4. When it is live, open the address Render gives you, sign in as admin and change the password with "Reset a password". Then delete `ADMIN_PASSWORD` from the settings.

## 3. Your own domain
1. In Render open the service, then **Settings > Custom Domains > Add Custom Domain**. Add `mechswift.com`. Render adds `www` by itself and sends it to the main address.
2. Where you bought the domain, open its DNS records. Delete the ready-made parking records for the main address and `www`, and any `AAAA` records. Leave the others.
3. Add these two records, using the address Render gave your service:

| Type | Host | Answer |
|---|---|---|
| ALIAS | empty (the main address) | `your-service.onrender.com` |
| CNAME | `www` | `your-service.onrender.com` |

If ALIAS is not offered, use an A record to `216.24.57.1`. If Render shows other values, use Render's.

4. Press **Verify** in Render. If it fails, wait a while and try again. Render adds HTTPS.

## 4. Job alerts by email (Brevo)
1. Create a free account at brevo.com. In **Settings > Senders, Domains, IPs**, add a sender and enter the code Brevo emails to that address. Best is an address on your own domain, with the domain authenticated there, because emails from a free address often go to spam.
2. Create an API key under **Settings > SMTP & API > API keys**.
3. In Render, open the service, then **Environment**. Add `BREVO_API_KEY` (the key) and `MAIL_FROM` (the sender address). Save and deploy.
4. Sign in as a mechanic, open **My profile**, add an email address and type in the code. If no code comes, the Render log says why.

If the log says the IP address is not recognised, open **Security > Authorized IPs** in Brevo. Render's address can change, so a fixed list of addresses will break alerts.

## Before real customers
| | Free | Paid |
|---|---|---|
| Render | Sleeps after 15 quiet minutes, then takes about a minute to wake | From $7 a month: always on |
| Supabase | 500 MB, no backups, pauses after a quiet week | From $25 a month: 8 GB, daily backups kept 7 days, never pauses |

Prices were checked on 31 December 2026. While Render sleeps, requests do not expire or move on, so use the paid server once mechanics depend on it. Photos and certificates are kept in the database; watch its size.

## Good to know
- If a launch fails, the last lines of the Render log say why in plain words.
- Run one copy of the app. Limits are kept in memory.
- The database connection is encrypted and checked against Supabase's certificate in `certs/`. If Supabase changes it, download the new one from Database Settings and put its text in `DATABASE_CA`.
- Every table has row level security with no rules, so Supabase's public API cannot read them. Do not add rules or turn it off.
- Every push to `main` goes live once the GitHub tests pass. Table changes run by themselves at start, so take a backup first.
- On the free Supabase plan, make backups yourself: `pg_dump "<the address>" > mechswift.sql`. It asks for the password.
