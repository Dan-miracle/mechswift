# Starting prices

They are early estimates to help an owner set a budget. They are not quotes or market rates, and the mechanic always sets the firm price.

## Where they come from
1. **Nigeria:** naira figures in `PROBLEMS` (`lib/config.js`). They are placeholders until your mechanics confirm them.
2. **United States:** dollar figures beside them, set by us to fit published guides: [Kelley Blue Book](https://www.kbb.com/car-advice/average-vehicle-repair-costs) and [CarWhere](https://www.carwhere.com/car-repair-cost), read in January 2027. Oil, battery, brake fluid, head gasket and body repair figures are our own judgement.
3. **Everywhere else:** worked out between those two from the country's price level (World Bank), then changed into its own money at the exchange rate in `lib/price-levels.js`.

**Check so far:** UK averages from [WhoCanFixMyCar](https://www.whocanfixmycar.com/advice/how-much-do-car-repairs-cost) (battery £227, brakes £129, starter motor £387) fall inside our UK ranges. No other country has been checked.

## No price guide
Cuba, Iran, Myanmar, North Korea, South Sudan, Sudan, Syria, Venezuela, Yemen, Zimbabwe and the British Indian Ocean Territory. Official and street exchange rates differ too much there, or figures are missing. Mechanics send their own price.

## Keep them fresh
Run `npm run world` about once a month. It updates the exchange rates, price levels and towns. Then run `npm test` and push.

The best fix is real prices. The admin page's spreadsheet lists the final price of every job.
