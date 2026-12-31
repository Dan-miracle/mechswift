# Architecture

One Node.js process serves the website (`/`), the app (`/app`) and the API (`/api`), with a SQLite database and photo files in `DATA_DIR`. There is no build step. The only package is the Anthropic SDK, used when a key is set.

    phone browser -> server.js -> lib/* -> garavo.db + photos/
                                   \-> Claude API (optional)

The open page asks `/api/state` for changes every 3 seconds. That is simple and enough for a pilot.

## Data
- `users` (owner, mechanic, admin), `sessions`, `mechanics`
- `orgs`, `members`: a company and its people. One person belongs to one company.
- `cars`: personal, or shared when `org_id` is set
- `estimates`: answers, causes and ranges shown. `jobs`: the repair. `invites`: each mechanic asked. `events`: who did what.

## Job steps
`asking > booked > arrived > quoted > approved > done > closed`. A job can also end as `cancelled`, `refused` or `expired`. Fixed-price jobs go from `booked` to `approved`.

## Limits of this design
One server only: SQLite, photo files and rate limits are local. Move to Postgres and file storage when one server is not enough or you need zero-downtime updates.
