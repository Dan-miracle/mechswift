# Putting MechSwift online

Supabase keeps the data. Render runs the app. Both can start free.

Vercel is not used: it runs short functions, while MechSwift is one server that stays on, checks waiting requests every few seconds and counts sign-in tries in memory. Its free plan is also for personal or non-commercial use only.

## 1. Supabase (the database)
1. Create an account and a project at https://supabase.com. Region: Central EU (Frankfurt). Use a database password made of letters and numbers only, and save it in a password manager.
2. Open the project, press **Connect** and choose **Session pooler**. Copy the address and put your password in place of the placeholder. This is `DATABASE_URL`. Treat it like a password: never put it in a file, a chat or GitHub.

There is no SQL to run. MechSwift makes its tables when it first starts.

## 2. Render (the server)
1. Create an account at https://render.com with GitHub, and give it access to this repository.
2. Choose **New > Blueprint** and pick this repository. Render reads `render.yaml`.
3. Fill in `DATABASE_URL`, `ADMIN_PHONE` (for example 08012345678) and `ADMIN_PASSWORD` (a long one).
4. When it is live, open the address Render gives you, sign in as admin and change the password with "Reset a password". Then delete `ADMIN_PASSWORD` from the settings.

## 3. Your own domain
In Render open the service, then **Settings > Custom Domains**, add the domain and copy the DNS records it shows to the company where you bought it. Render adds HTTPS.

## Before real customers
| | Free | Paid |
|---|---|---|
| Render | Sleeps after 15 quiet minutes, then takes about a minute to wake | From $7 a month: always on |
| Supabase | 500 MB, no backups, pauses after a quiet week | From $25 a month: 8 GB, daily backups kept 7 days, never pauses |

Prices were checked on 31 December 2026. While Render sleeps, requests do not expire or move on, so use the paid server once mechanics depend on it. Photos and certificates are kept in the database; watch its size.

## Good to know
- Run one copy of the app. Limits are kept in memory.
- The database connection is encrypted and checked against Supabase's certificate in `certs/`. If Supabase changes it, download the new one from Database Settings and put its text in `DATABASE_CA`.
- Every table has row level security with no rules, so Supabase's public API cannot read them. Do not add rules or turn it off.
- Every push to `main` goes live once the GitHub tests pass. Table changes run by themselves at start, so take a backup first.
- On the free Supabase plan, make backups yourself: `pg_dump "$DATABASE_URL" > mechswift.sql`.
