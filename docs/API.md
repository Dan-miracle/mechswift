# API

All calls use JSON and the sign-in cookie. Errors look like `{"error": "message"}`.

| Call | Who | What |
|---|---|---|
| `GET /api/config` | anyone | App settings, countries, problems |
| `POST /api/areas` | signed in | Towns and areas in the person's country that match `q`, at most 8 |
| `POST /api/register` | anyone | Create an owner or mechanic account |
| `POST /api/login` | anyone | Sign in |
| `POST /api/logout` | anyone | Sign out |
| `GET /api/state` | anyone | Everything the signed-in person can see |
| `POST /api/cars` | owner | Add a car |
| `POST /api/cars/remove` | owner | Remove a car |
| `POST /api/cars/details` | owner | Change year, colour, plate, VIN, fuel, gearbox, mileage |
| `POST /api/cars/photo` | owner | Set the owner's photo of a car |
| `POST /api/org` | owner | Start a company account |
| `POST /api/org/join` | owner | Join with a code |
| `POST /api/org/leave` | owner | Leave the company |
| `POST /api/org/member` | owner | Change or remove a person |
| `POST /api/org/code` | owner | Make a new join code |
| `POST /api/photos` | owner | Upload a photo |
| `POST /api/estimates` | owner | Get likely causes and ranges. Optional: `guess` (what the owner thinks is wrong), `details`, `started`, `drives`, `photo` |
| `POST /api/nearby` | owner | Verified mechanics nearby, for a `problem` |
| `POST /api/mechanic` | owner | A mechanic's profile |
| `POST /api/jobs` | owner | Send a repair request |
| `POST /api/act` | signed in | Take the next step on a job |
| `POST /api/available` | mechanic | Turn "Available now" on or off |
| `POST /api/join/profile`, `/skills`, `/references` | mechanic | Save a step of the application |
| `POST /api/join/qualification`, `/qualification/remove` | mechanic | Add or remove a qualification |
| `POST /api/join/submit` | mechanic | Send the application |
| `POST /api/certificates` | mechanic | Upload a certificate photo or PDF |
| `POST /api/admin/review` | admin | Save marks, verify, send back or suspend |
| `POST /api/admin/org` | admin | Record months paid |
| `POST /api/admin/password` | admin | Reset someone's password |
| `GET /api/files/:id` | people allowed to see it | A private photo or certificate |
| `GET /api/org/repairs.csv` | company manager | Repair records |
| `GET /api/admin/jobs.csv` | admin | All jobs |
| `GET /healthz` | anyone | Health check |

## Steps for `POST /api/act`

Send `jobId` and `action`.

| Who | Actions |
|---|---|
| Owner | `choose` (`mechanicId`), `retry`, `cancel`, `approve`, `refuse`, `another`, `rate` (`rating`, `comment`) |
| Invited mechanic | `accept`, `counter` (`price`), `decline` |
| Chosen mechanic | `arrive`, `release`, `quote` (`fault`, `parts`, `labour`), `done` |

On a company vehicle, only a manager can `approve`, `refuse`, ask `another`, or `choose` a fixed-price offer.
