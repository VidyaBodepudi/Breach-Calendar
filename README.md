# World Breach Calendar

A December 2026 calendar of cyber breaches and attacks in every country.

Confirmed and reported events are the default list. Unconfirmed claims stay labelled and separate. The snapshot is filtered from two CC BY 4.0 feeds:

- [Privacy Unpacked data breach tracker](https://privacyunpacked.com/breaches/) — primary feed. Dates are the first reported date.
- [FM CyberSecurity](https://fmcybersecurity.com/en/insights/attacks/) — supplement. Dates follow the happened-or-public rule: when the attack happened or first became public, which is not always the reported date.

Have I Been Pwned is credited on rows that include an HIBP-derived record.

Religious observances that fall in December 2026 are marked on those days. They are labels on a neutral calendar, not its theme.

## Inclusion rule

A row needs a named organisation or public body, a December 2026 date, a country, a clearweb source link, and a cyber breach or attack. Records with no country are dropped. Duplicate reports of the same organisation collapse into one row. Supplier victims stay separate. Leak-site and ransomware.live URLs are not used as public links. No stolen data is published.

## Run locally

```bash
python3 scripts/build_calendar.py
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

Rebuild the snapshot from the live feeds with `python3 scripts/build_calendar.py`. Cached copies can be passed with `--pu-file` and `--fm-file`.

## Licence

The calendar code is MIT. The incident data remains under the source licences and is republished with credit after filtering.
