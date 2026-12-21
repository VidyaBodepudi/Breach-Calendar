# World Breach Calendar

A calendar of cyber breaches and attacks in every country. The public feeds used here start in January 2023. They do not reach 2005.

Confirmed and reported events are the default list. Unconfirmed claims stay labelled and separate. The snapshot is filtered from two CC BY 4.0 feeds:

- [Privacy Unpacked data breach tracker](https://privacyunpacked.com/breaches/) — primary feed. Dates are the first reported date.
- [FM CyberSecurity](https://fmcybersecurity.com/en/insights/attacks/) — supplement. Dates follow the happened-or-public rule: when the attack happened or first became public, which is not always the reported date.

Have I Been Pwned is credited on rows that include an HIBP-derived record.
   we're till working on validating data sources. teehee.
Notice size is shown only when Privacy Unpacked states one. FM CyberSecurity does not provide a size. Neither feed provides a cost, so no cost total is shown.

## Inclusion rule

A row needs a named organisation or public body, a date, a country, a clearweb source link, and a cyber breach or attack. Records with no country are dropped. Duplicate reports of the same organisation within 45 days collapse into one row. A later breach stays its own row. Supplier victims stay separate. Leak-site and ransomware.live URLs are not used as public links. No stolen data is published.

Coverage starts on 1 January 2023, the first date in Privacy Unpacked’s public file. FM CyberSecurity’s named attacks start in January 2024 and are thin that year, then sparse until November 2025. 2005 is not in either feed. That is the year the Identity Theft Resource Center and Privacy Rights Clearinghouse began public breach tracking, but those organisations are not sources for this calendar.

## Configuration

`wrangler.toml` records the live Cloudflare deployment. Editing it does not deploy.

`database_id` is `126f6ebc-afb1-42f5-930c-e12e50ce83fd`, the live `breach-calendar` database. The id identifies that database. It is not a credential.

The routes for `breachcalendar.com` and `www.breachcalendar.com` are enabled, with `custom_domain = true`. A later `npx wrangler deploy` is what attaches those hostnames. This does not change DNS until that deploy.

The schedule is daily at 8:00am Pacific (`0 16 * * *`). A manual refresh can be run on request.

## Licence

The calendar code is MIT. The incident data remains under the source licences and is republished with credit after filtering.
