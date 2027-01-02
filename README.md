# MechSwift

MechSwift is a SaaS that bridges the gap between car owners and competent mechanics close to them, for fast repairs and services.

Car owners describe a problem, get offers from verified mechanics nearby, and approve a firm price before any repair starts.

## Try it on your computer

1. Install Node.js 22.13 or newer from https://nodejs.org.
2. Windows: double-click `start-demo.bat`. Mac: open Terminal in this folder and run `sh start-demo.command`.
3. The website opens at http://localhost:3000. Go to http://localhost:3000/app?signin and sign in with a sample account. The password for all of them is `mechswift-demo`.

| Account | Phone number |
|---|---|
| Car owner | 01000000001 |
| Emeka Auto Works | 01000000010 |
| Tunde Motors | 01000000011 |
| Bright Car Clinic (waiting to be checked) | 01000000012 |
| Admin | 01000000009 |

Use a normal window for the owner and a private window for the mechanic, so you can play both sides.
Sample data is kept in `data-demo`. Delete that folder to start again.

## Run it for real

MechSwift runs on Render with a Supabase database. Follow [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

Settings are environment variables:

| Name | What it does |
|---|---|
| `NODE_ENV=production` | Secure cookies. Use it on any public server, which must have HTTPS. |
| `DATABASE_URL` | The Supabase address. Needed in production. |
| `DATABASE_PASSWORD` | The database password. It replaces the one in the address. |
| `APP_NAME` | The product name shown in the app and on the website. The default is MechSwift. Screenshots in `public/site/` still show the old name until retaken. The logo files `public/brand/logo-wide-*.svg` hold the name too. |
| `ADMIN_PHONE`, `ADMIN_PASSWORD` | Creates the first admin when the app starts, if there is none. |
| `BREVO_API_KEY`, `MAIL_FROM` | Turn on job alerts by email. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). |
| `SITE_URL` | The address used in emails. On Render it defaults to the onrender.com address, so set it once you use your own domain. |
| `ANTHROPIC_API_KEY` | Turns on AI suggestions. Without it the app uses fixed question rules. |
| `AI_MODEL` | Optional. The default is `claude-opus-5-6`, which needs 30-day data retention at Anthropic. |
| `CLIENT_IP_HEADER` | The header your host fills in with the visitor's address, so sign-in limits see the real visitor. On Render: `cf-connecting-ip`. |
| `PORT` | The default is 3000. |

With AI on, the car details, answers, description and photo are sent to Anthropic. Say so in your privacy policy. With email alerts on, mechanics' email addresses and the car, problem, area and price of each request are sent to Brevo. Say that too.

## Documents

| File | What it covers |
|---|---|
| [docs/PRODUCT.md](docs/PRODUCT.md) | Who MechSwift is for, how a repair works, the plan |
| [docs/ROADMAP.md](docs/ROADMAP.md) | What is done and what comes next |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the code and data fit together |
| [docs/API.md](docs/API.md) | Every address the app calls |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Putting it online, backups, updates |
| [docs/MECHANICS.md](docs/MECHANICS.md) | How mechanics join, are tested and scored |
| [docs/PHOTOS.md](docs/PHOTOS.md) | Car photos and their licences |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How to make a change |
| [SECURITY.md](SECURITY.md) | How data is protected, and known gaps |
| [CHANGELOG.md](CHANGELOG.md) | What changed in each version |
| [CLAUDE.md](CLAUDE.md) | Rules for AI coding assistants |

Prices, areas and fees are in `lib/config.js`. They are early estimates, not market rates: see [docs/PRICES.md](docs/PRICES.md). `npm run world` updates towns and exchange rates.
