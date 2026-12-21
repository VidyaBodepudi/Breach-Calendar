# World Breach Calendar

A calendar of cyber breaches and attacks in every country. The public feeds used here start in January 2023. They do not reach 2005.

Confirmed and reported events are the default list. Unconfirmed claims stay labelled and separate. The snapshot is filtered from two CC BY 4.0 feeds:

- [Privacy Unpacked data breach tracker](https://privacyunpacked.com/breaches/) — primary feed. Dates are the first reported date.
- [FM CyberSecurity](https://fmcybersecurity.com/en/insights/attacks/) — supplement. Dates follow the happened-or-public rule: when the attack happened or first became public, which is not always the reported date.

Have I Been Pwned is credited on rows that include an HIBP-derived record.

Religious observances checked for December 2026 are marked on that month only. They are labels, not the theme.

Notice size is shown only when Privacy Unpacked states one. FM CyberSecurity does not provide a size. Neither feed provides a cost, so no cost total is shown.

## Inclusion rule

A row needs a named organisation or public body, a date, a country, a clearweb source link, and a cyber breach or attack. Records with no country are dropped. Duplicate reports of the same organisation within 45 days collapse into one row. A later breach stays its own row. Supplier victims stay separate. Leak-site and ransomware.live URLs are not used as public links. No stolen data is published.

Coverage starts on 1 January 2023, the first date in Privacy Unpacked’s public file. FM CyberSecurity’s named attacks start in January 2024 and are thin that year, then sparse until November 2025. 2005 is not in either feed. That is the year the Identity Theft Resource Center and Privacy Rights Clearinghouse began public breach tracking, but those organisations are not sources for this calendar.

## How it runs

`public/index.html` is the only page. Month navigation, the day popup, and the country filter run in the browser. The page reads incidents from D1 through `/api/bootstrap` and `/api/incidents`. It does not ship a static incident file.

`src/index.js` is the Worker. Its scheduled handler runs at minute 0 of every hour (`0 * * * *` in `wrangler.toml`). It downloads the Privacy Unpacked and FM CyberSecurity feeds and writes a new D1 generation with the inclusion rules in `src/build.js`. Those rules match `scripts/build_calendar.py`.

The hourly job needs the Workers Paid plan. On the free plan a cron trigger gets 10 ms of CPU time, which cannot parse these feeds. `wrangler.toml` sets the paid CPU limit to 300,000 ms. Cron wall time for an hourly trigger is 15 minutes.

## Run locally

These commands do not create a Cloudflare account and do not deploy.

```bash
npm install
npm run check:rules
npx wrangler d1 migrations apply breach-calendar --local
npx wrangler dev --test-scheduled
```

`npm run check:rules -- pu-breaches.json fm-all-en.json` compares `src/build.js` with the Python builder against two saved feed files. It does not contact Cloudflare.

Wrangler prints a local URL, usually `http://127.0.0.1:8787`. In another terminal, fill the local D1 database once:

```bash
curl http://127.0.0.1:8787/__scheduled
```

That runs the same scheduled handler the hourly cron runs. The first request can take a few minutes because it downloads both feeds. Then open `http://127.0.0.1:8787`. A path with no file, such as `/2023/01`, returns `index.html`.

`database_id` in `wrangler.toml` is the placeholder `00000000-0000-0000-0000-000000000000`. Local Wrangler accepts it. It is not a credential.

## Deploy to Cloudflare Workers

Use a Cloudflare account you already have. Do not commit an API token. The commands below are for you to run. They are not run from this repository automatically.

### Create D1 and deploy from your computer

```bash
npm install
npx wrangler login
npx wrangler d1 create breach-calendar
```

`npx wrangler login` opens a browser so you can authorize your account. `npx wrangler d1 create breach-calendar` prints a `database_id`. Replace the placeholder in `wrangler.toml` with that id. The id identifies the database. It is not a secret, and the deployed Worker must have the same id committed in `wrangler.toml`.

```bash
npx wrangler d1 migrations apply breach-calendar --remote
npx wrangler deploy
```

`npx wrangler deploy` publishes the Worker, the static page, the D1 binding, and the hourly cron. It prints the `workers.dev` URL. The cron first runs at the next minute 0. To fill production D1 immediately, after the id in `wrangler.toml` is the remote database:

```bash
npx wrangler dev --remote --test-scheduled
curl http://127.0.0.1:8787/__scheduled
```

`--remote` writes to the D1 database in your account. Stop that dev process when the curl finishes. Do not leave it running.

### Connect this GitHub repository

Workers Builds deploys from GitHub. The steps match [Cloudflare's Builds documentation](https://developers.cloudflare.com/workers/ci-cd/builds/).

Create the D1 database and put its `database_id` in `wrangler.toml` before the first Git deploy. A push cannot create the database for you.

1. In the Cloudflare dashboard, open **Workers & Pages**.
2. Select **Create application**.
3. Select **GitHub**.
4. If prompted, authenticate with GitHub. Install and authorize the **Cloudflare Workers & Pages** GitHub app for the account that owns `VidyaBodepudi/Breach-Calendar`. You can limit the app to this repository.
5. Select `VidyaBodepudi/Breach-Calendar`.
6. Configure the project:
   - Production branch: `main` after this pull request is merged. To deploy this branch before that, choose `cursor/world-advent-calendar-256e`.
   - Build command: leave this blank. There is no compile step.
   - Deploy command: `npx wrangler deploy` (the default).
   - Root directory: the repository root, where `wrangler.toml` is.
7. Name the Worker `breachcalendar`. That must match `name` in `wrangler.toml`, or the build fails.
8. Select **Save and Deploy**.

Cloudflare creates the API token that Workers Builds uses. Do not add a token to the repository. After the first deploy, a push to the production branch deploys again, including the hourly cron from `wrangler.toml`. Other branches can get preview URLs. Until the custom domain is attached, the site address is the `breachcalendar` `workers.dev` hostname Cloudflare shows for the Worker. The page stays empty until the cron, or the `--remote` curl above, has written D1.

### breachcalendar.com

The domain is bought. The Worker is named `breachcalendar` so it can take that hostname later. The apex and `www` routes are comments at the bottom of `wrangler.toml`. Leave them commented. `npx wrangler deploy` does not create DNS while they are comments. Uncomment the two `[[routes]]` blocks only after `breachcalendar.com` is a zone on the Cloudflare account, then deploy again. That later deploy is what creates the DNS records. Do not add the domain in the dashboard before the zone is there.

## Licence

The calendar code is MIT. The incident data remains under the source licences and is republished with credit after filtering.
