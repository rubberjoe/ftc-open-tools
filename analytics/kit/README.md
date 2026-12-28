# Analytics kit: setup

Self-hosted visit counting for a static team website. It runs on a Cloudflare Worker with a D1 database.
Check Cloudflare's current free-plan limits; a typical team site is small.

## What you need
- A free Cloudflare account
- Node.js installed
- This `kit` folder

## Deploy, step by step

1. Open a terminal in this `kit` folder and sign in:
   ```
   npx wrangler login
   ```
2. Create the database:
   ```
   npx wrangler d1 create team-analytics
   ```
   Copy the `database_id` it prints into `wrangler.toml` in place of `YOUR_DATABASE_ID`.
3. Edit `wrangler.toml`:
   - `ALLOWED_ORIGINS`: your website, for example `https://example.github.io` (no path, no trailing slash).
   - `DASHBOARD_ORIGINS`: where you will open the dashboard (same format).
4. Create the tables:
   ```
   npx wrangler d1 execute team-analytics --remote --file=schema.sql
   ```
5. Deploy:
   ```
   npx wrangler deploy
   ```
   Note the address it prints. That is `YOUR_WORKER_URL`.
6. Set the admin token (at least 20 characters, randomly generated, from a password manager):
   ```
   npx wrangler secret put ADMIN_TOKEN
   ```
   Never commit it or put it in a web page.
7. Copy `track.js` to your website and add this to every page:
   ```html
   <script defer src="/track.js" data-endpoint="YOUR_WORKER_URL"></script>
   ```
   For a GitHub Pages project site, use the right path, for example `src="/my-repo/track.js"`.
8. Open the dashboard page (`analytics/index.html`), expand "Connect your own Worker", and enter
   the Worker address and admin token. To prefill the address, set `WORKER_URL` in `analytics/config.js`.

## Check that it works
Visit your site in a normal browser, wait a few seconds, then reload the dashboard. Nothing showing?
- The origin in `ALLOWED_ORIGINS` must match your site exactly.
- Browsers with "Do Not Track" or Global Privacy Control, and some ad blockers, are not counted.
- `npx wrangler tail` shows server errors.

## What is stored
Per event: time, page path (no query string), referring host or `utm_source`, country, device type,
browser, operating system, time on page, outbound host or downloaded file name, and a hash that changes daily.

Not stored: IP addresses, cookies or anything on the visitor's device, names, city or coordinates,
screen size, fingerprints.

Notes:
- "Visitors" over several days is the sum of daily visitors: one person on three days counts three times.
- Days are UTC.
- Two people with the same browser behind one network count as one visitor that day.
- Don't put personal information into custom event labels.
- Privacy laws differ by place and by school. This design minimizes data but is not legal advice; tell
  visitors what you count, for example in a short privacy note.

## Limits of the protections
The tracker endpoint is public, so someone could send fake events. The Worker checks the origin header and
caps events per visitor and per day, which stops accidents rather than a determined person.
