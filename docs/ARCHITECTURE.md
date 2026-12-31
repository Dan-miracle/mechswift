# Architecture

One Node.js process serves the website (`/`), the app (`/app`) and the API (`/api`), with a Postgres database. There is no build step.

With `DATABASE_URL` set, `lib/db.js` connects to Postgres (Supabase). Without it, a small Postgres (PGlite) runs inside the app, so the demo and tests need no account. Both use the same SQL. In production `DATABASE_URL` is required.

    phone browser -> server.js -> lib/* -> Postgres (Supabase)
                                   \-> Claude API (optional)

The open page asks `/api/state` for changes every 3 seconds. That is simple and enough for a pilot.

## Data
- `users` (owner, mechanic, admin), `sessions`, `files` (photos and certificates)
- `mechanics`, `skills`, `qualifications`, `reviews`: see [MECHANICS.md](MECHANICS.md)
- `orgs`, `members`: a company and its people. One person belongs to one company.
- `cars`: personal, or shared when `org_id` is set
- `estimates`: answers, causes and ranges shown. `jobs`: the repair. `invites`: each mechanic asked. `events`: who did what.

## Job steps
`asking > booked > arrived > quoted > approved > done > closed`. A job can also end as `cancelled`, `refused` or `expired`. Fixed-price jobs go from `booked` to `approved`.

## Limits of this design
One server only, because sign-in limits are in memory. Photos sit in the database; move them to Supabase Storage when the database gets large.
