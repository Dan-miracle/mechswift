# Product

**Problem.** Car owners struggle to find a mechanic they trust and often learn the real price too late.

**Promise.** A verified mechanic nearby, and no repair until you approve a firm price.

## Who uses it
| Who | What they get | Pays |
|---|---|---|
| Car owner | Likely causes, offers, firm price, repair history | Free |
| Mechanic | A tested skill level, and nearby jobs they can accept, re-price or decline | A fee on each finished job |
| Company | Shared vehicles, manager approval, cost per vehicle | Free |
| MechSwift admin | Checks mechanics, records the fees mechanics pay | |

## How MechSwift earns
Mechanics pay a share of each finished job (decided 2 January 2027, in place of a monthly charge for companies). Owners and companies pay nothing.

- The rate is `JOB_FEE` in `lib/config.js`: 10% of labour. Parts are left out, because the mechanic only passes that cost on. Set `of` to `'bill'` to charge on the full price.
- The mechanic sees the fee, and what they keep, before sending a price. Owners don't see it.
- The fee is fixed on the job when it is marked done. Changing the rate later never changes old jobs.
- Owners pay mechanics directly, so the fee is a debt. The admin page lists what each mechanic owes and records payments. Nothing is collected automatically yet.

## How a repair works
1. Choose a saved car and a problem, and answer a few questions. A photo is requested only when it helps.
2. See likely causes, a price range and any safety warning.
3. Send to mechanics nearby, or pick one. They have 10 minutes to accept, change the price or decline.
4. Choose an offer. The mechanic arrives and inspects the car.
5. The mechanic sends a firm price. Approve it, refuse and pay the call-out, or ask another mechanic.
6. Repair, payment and rating. The real fault and price are recorded.

Oil changes have a fixed price and skip step 5.

Mechanics are tested and given a level before they get requests. See [MECHANICS.md](MECHANICS.md).

## What to measure
- Requests that get an offer within 15 minutes (first target: 70%)
- Offers that become finished jobs
- How often the first suggested cause was right
- Fees owed against fees paid
- Labour as a share of each bill, to spot labour being called parts
