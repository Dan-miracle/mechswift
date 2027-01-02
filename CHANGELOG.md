# Changelog

## 0.12.1
- Mechanics have 10 minutes to answer a request, up from 3, so an email alert can reach them in time.

## 0.12.0
- Mechanics can get job alerts by email: new requests, being chosen, price approved or refused, cancelled jobs and being verified. They confirm the address with a code first. Off until Brevo is connected.

## 0.11.0
- Mechanics pay a fee on each finished job, 10% of labour. They see it before sending a price, and the admin page lists what is owed. The monthly company charge is gone.
- The car pictures on the home page slide by on their own, with a pause button.
- The car list grows from 92 to 490 models across 59 makes. New models show a drawing until their photos are added.

## 0.10.1
- "Join as a mechanic" opens a clear page when you are already signed in as a car owner or admin, not the garage. Admins and car owners can reach it from their own pages.

## 0.10.0
- Every country has its towns and areas: about 170,000 places. People type to find theirs, or share their exact location.
- Mechanics are matched by real distance: within 25 km first, then up to 60 km when nobody close is free.
- Early price estimates in the local currency for 232 countries and territories. See docs/PRICES.md.

## 0.9.0
- People can sign up and sign in from any country, with its own phone number rules and currency. The last country chosen is remembered.
- Nigeria, Ghana and Kenya keep the price guide. Elsewhere the app says there is none yet, and mechanics send their own price.

## 0.8.1
- The database password has its own setting, `DATABASE_PASSWORD`, so the Supabase address can be pasted as it is. A refused password is explained in plain words in the log.

## 0.8.0
- The top bar and the menu stay in place while you scroll, on every page.
- Every problem now asks "What do you think is wrong?". The mechanic sees the owner's idea.
- "Request a repair" opens a page for the car, the problem, when it started, if it can be driven, more details and a photo. "It doesn't feel safe" always gives a safety warning.
- On computers, the menu no longer covers the logo on Repairs and other pages.

## 0.7.1
- Final logo: an M made of a spanner and a lightning bolt, in lime and black. "Verified car mechanics" sits under the name on the sign-in page and in the website footer.

## 0.7.0
- New colours in the app and website: lime and black with a little lilac, in light and dark modes. They replace navy and amber.

## 0.6.1
- New logo: the car and bolt in a navy badge with cut corners, and racing letters with a bolt for the S.

## 0.6.0
- New colours in the app and website: midnight navy and amber.
- Light and dark modes. The button at the top switches between them, and "You" or "My profile" also offers Automatic, which follows the phone or computer.
- New logo: a realistic car with a lightning bolt behind it.

## 0.5.1
- New logo: a car seen from the front with a lightning bolt, in the headers, app icons and browser tab.

## 0.5.0
- Garavo is now called MechSwift. The sample password is now `mechswift-demo`.

## 0.4.0
- The database is now Postgres, ready for Supabase, with a Render setup file. Sample data from older versions is not carried over.
- Mechanics apply step by step with skills, levels, qualifications and certificates. The admin tests them, and a score out of 100 gives a level: Verified, Skilled or Expert.
- Car owners see each mechanic's level, tested skills, checked qualifications and comments, and can sort by best match, nearest or top rated.
- Requests go only to mechanics tested for that kind of problem.
- New page for mechanics at `/mechanics`. New look: problem icons, progress steps and a wide layout on computers.
- The product name can be changed in one place with `APP_NAME`.

## 0.3.0
- Public website at `/`, with photo credits at `/credits`. The app moved to `/app`.
- New garage screen: large car photo, detail tiles, a car switcher and tabs for Garage, Repairs and You.
- Cars can record mileage, gearbox and fuel, which mechanics see with a request.

## 0.2.0
- Company accounts: shared vehicles, drivers and managers, spending per vehicle, repair records, 30-day trial and monthly plan.
- Real photos for most models from Wikimedia Commons, each with its credit. Owners can also use a photo of their own car.
- Admin can see companies and record payments.
- Health check, database backup, automatic tests and project documents.

## 0.1.0
- First working version: accounts, garage, likely causes, requests, offers, firm price, ratings and admin.
