# MechSwift: rules for coding assistants

Marketplace where car owners get offers from verified mechanics and approve a firm price before repairs. Companies pay for shared vehicles.

## Commands
- `npm install`, `npm test`, `npm run demo` (sample data in `data-demo`, accounts in README)

## Layout
- `server.js` routes and file serving. `lib/jobs.js` the job steps. `lib/orgs.js` company accounts. `lib/estimate.js` causes and AI. `lib/config.js` prices, areas, problems. `lib/countries.js` every country's phone rules and currency. `lib/places.js` towns and areas, `lib/price-levels.js` exchange rates and price levels (both made by `npm run world`, see `docs/PRICES.md`). `lib/db.js` tables and the Postgres connection, with `lib/dblink.js` for its address and password. `lib/mechanics.js` applications, tests and levels (see `docs/MECHANICS.md`).
- `public/app.js` all app screens at `/app`. `public/site.html`, `site.css`, `site.js` the public website at `/`, with `mechanics.html`. Plain JavaScript, no build step. `public/theme.js` handles light and dark mode.
- Website pictures in `public/site/` are screenshots of the app with sample data. Retake them when those screens change.

## Rules that must not break
- Say "likely causes", never a confirmed diagnosis. AI may add a safety warning but never remove one, and never sets prices.
- No repair starts before the firm price is approved. On company vehicles only a manager approves, refuses or moves the job.
- A mechanic sees no phone number, plate or exact location until chosen. Unverified mechanics get no requests. Owners see only passed skills and checked qualifications.
- Every job change goes through `act()` in `lib/jobs.js`, which checks who may do it.
- Escape anything a person typed with `E()` before it goes into HTML. SQL uses `?` values only and must be `await`ed.
- Never edit a shipped step in `STEPS` (`lib/db.js`). Add a new one at the end.
- Use only car photos listed with author, licence and source in `public/car-photos.json`.
- The database is Postgres. Every table keeps row level security on, with no rules.
- Certificates open only for their mechanic and admins. Never store ID numbers.
- Emails go out only through `lib/mail.js`, only to an address confirmed with a code, and never hold an owner's name, phone number, plate or exact location.
- The job fee comes only from `JOB_FEE` in `lib/config.js`, is saved on the job when it is done, and is never shown to owners.
- Never show a price for a country missing from `lib/price-levels.js`. Mechanics there send their own. Always call starting prices early estimates, never quotes.
- Money is a whole number in the country's main unit. Times are milliseconds in UTC.
- Colours are variables with a light and a dark value, at the top of `style.css` and `site.css`. Check both modes. Lime on white is too faint for text, icons or lines. Text on lime is always dark.
- Keep words short and plain. Add a test for every rule you add.
