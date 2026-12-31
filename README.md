# Garavo

Garavo is a SaaS that bridges the gap between car owners and competent mechanics close to them, for fast repairs and services.

Car owners describe a problem, get offers from verified mechanics nearby, and approve a firm price before any repair starts.

## Try it on your computer

1. Install Node.js 22.13 or newer from https://nodejs.org.
2. Windows: double-click `start-demo.bat`. Mac: open Terminal in this folder and run `sh start-demo.command`.
3. The website opens at http://localhost:3000. Go to http://localhost:3000/app?signin and sign in with a sample account. The password for all of them is `garavo-demo`.

| Account | Phone number |
|---|---|
| Car owner | 01000000001 |
| Emeka Auto Works | 01000000010 |
| Tunde Motors | 01000000011 |
| Admin | 01000000009 |

Use a normal window for the owner and a private window for the mechanic, so you can play both sides.
Sample data is kept in `data-demo`. Delete that folder to start again.

## Run it for real

    npm install
    npm run make-admin -- 08012345678 "a long password" NG
    npm start

Settings are environment variables:

| Name | What it does |
|---|---|
| `NODE_ENV=production` | Secure cookies. Use it on any public server, which must have HTTPS. |
| `DATA_DIR` | Where the database and photos are kept. It must be on a disk that survives restarts. Back it up. |
| `ADMIN_PHONE`, `ADMIN_PASSWORD` | Creates the first admin when the app starts, if there is none. |
| `ANTHROPIC_API_KEY` | Turns on AI suggestions. Without it the app uses fixed question rules. |
| `AI_MODEL` | Optional. The default is `claude-opus-5-6`, which needs 30-day data retention at Anthropic. |
| `TRUST_PROXY=1` | Set this when the app is behind one hosting proxy, so sign-in limits see the real visitor. |
| `PORT` | The default is 3000. |

The `Dockerfile` works on hosts that run containers. Attach a disk at `/data` and run one copy of the app.

With AI on, the car details, answers, description and photo are sent to Anthropic. Say so in your privacy policy.

## Documents

| File | What it covers |
|---|---|
| [docs/PRODUCT.md](docs/PRODUCT.md) | Who Garavo is for, how a repair works, the plan |
| [docs/ROADMAP.md](docs/ROADMAP.md) | What is done and what comes next |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the code and data fit together |
| [docs/API.md](docs/API.md) | Every address the app calls |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Putting it online, backups, updates |
| [docs/PHOTOS.md](docs/PHOTOS.md) | Car photos and their licences |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How to make a change |
| [SECURITY.md](SECURITY.md) | How data is protected, and known gaps |
| [CHANGELOG.md](CHANGELOG.md) | What changed in each version |
| [CLAUDE.md](CLAUDE.md) | Rules for AI coding assistants |

Prices, areas and fees are in `lib/config.js`. They are placeholders, not market rates.
