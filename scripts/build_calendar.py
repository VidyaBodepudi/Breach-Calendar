#!/usr/bin/env python3
"""Build the world breach calendar snapshot.

Primary feed: Privacy Unpacked data breach tracker (CC BY 4.0).
Supplement: FM CyberSecurity attack list (CC BY 4.0).
Every dated record the feeds actually contain is kept. Neither feed
goes back to 2005.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import unicodedata
import urllib.request
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse

PU_URL = "https://privacyunpacked.com/breaches/data/breaches.json"
FM_URL = "https://fmcybersecurity.com/data/attacks/all-en.json"
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
MERGE_WINDOW_DAYS = 45

BLOCKED_HOSTS = {
    "ransomware.live",
    "www.ransomware.live",
    "ransomlook.io",
    "www.ransomlook.io",
    "ransomwatch.telemetry.ltd",
}

LEGAL_SUFFIX = re.compile(
    r"\b(incorporated|corporation|company|limited|ltd|llc|llp|plc|inc|corp|gmbh|pty|ag)\b",
    re.UNICODE,
)
CLAIM_RE = re.compile(
    r"("
    r"\bclaims?\b|"
    r"leak site|"
    r"group's listing|"
    r"hacker's|"
    r"hacker posted|"
    r"seller's own claims|"
    r"from the attackers|"
    r"ransom note"
    r")",
    re.IGNORECASE,
)

COUNTRY_NAMES = {
    "AD": "Andorra",
    "AE": "United Arab Emirates",
    "AL": "Albania",
    "AI": "Anguilla",
    "AR": "Argentina",
    "AT": "Austria",
    "AU": "Australia",
    "BA": "Bosnia and Herzegovina",
    "BD": "Bangladesh",
    "BE": "Belgium",
    "BG": "Bulgaria",
    "BH": "Bahrain",
    "BJ": "Benin",
    "BR": "Brazil",
    "CA": "Canada",
    "CD": "DR Congo",
    "CH": "Switzerland",
    "CL": "Chile",
    "CN": "China",
    "CO": "Colombia",
    "CR": "Costa Rica",
    "CU": "Cuba",
    "CY": "Cyprus",
    "CZ": "Czechia",
    "DE": "Germany",
    "DK": "Denmark",
    "DO": "Dominican Republic",
    "EC": "Ecuador",
    "EE": "Estonia",
    "EG": "Egypt",
    "ES": "Spain",
    "EU": "European Union",
    "FI": "Finland",
    "FR": "France",
    "GB": "United Kingdom",
    "GR": "Greece",
    "HK": "Hong Kong",
    "HN": "Honduras",
    "HR": "Croatia",
    "HU": "Hungary",
    "ID": "Indonesia",
    "IE": "Ireland",
    "IL": "Israel",
    "IN": "India",
    "IO": "British Indian Ocean Territory",
    "IR": "Iran",
    "IS": "Iceland",
    "IT": "Italy",
    "JO": "Jordan",
    "JP": "Japan",
    "KE": "Kenya",
    "KR": "South Korea",
    "KW": "Kuwait",
    "KY": "Cayman Islands",
    "KZ": "Kazakhstan",
    "LI": "Liechtenstein",
    "LT": "Lithuania",
    "LU": "Luxembourg",
    "LV": "Latvia",
    "MA": "Morocco",
    "MD": "Moldova",
    "ME": "Montenegro",
    "MK": "North Macedonia",
    "MT": "Malta",
    "MX": "Mexico",
    "MY": "Malaysia",
    "NG": "Nigeria",
    "NL": "Netherlands",
    "NO": "Norway",
    "NZ": "New Zealand",
    "PA": "Panama",
    "PE": "Peru",
    "PH": "Philippines",
    "PK": "Pakistan",
    "PL": "Poland",
    "PS": "Palestine",
    "PT": "Portugal",
    "RO": "Romania",
    "RS": "Serbia",
    "RU": "Russia",
    "RW": "Rwanda",
    "SA": "Saudi Arabia",
    "SC": "Seychelles",
    "SE": "Sweden",
    "SG": "Singapore",
    "SI": "Slovenia",
    "SK": "Slovakia",
    "TH": "Thailand",
    "TR": "Türkiye",
    "TT": "Trinidad and Tobago",
    "TW": "Taiwan",
    "TZ": "Tanzania",
    "UA": "Ukraine",
    "US": "United States",
    "UY": "Uruguay",
    "VN": "Vietnam",
    "XK": "Kosovo",
    "ZA": "South Africa",
    "ZM": "Zambia",
}

STATUS_RANK = {"confirmed": 3, "reported": 2, "claimed": 1}


def fetch_json(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": "Breach-Calendar/1.0"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))


def load_json(path: Path | None, url: str) -> dict:
    if path:
        return json.loads(path.read_text(encoding="utf-8"))
    return fetch_json(url)


def host_of(url: str) -> str:
    try:
        return urlparse(url).netloc.lower()
    except Exception:
        return ""


def allowed_url(url: object) -> bool:
    if not isinstance(url, str):
        return False
    value = url.strip()
    if not (value.startswith("http://") or value.startswith("https://")):
        return False
    lowered = value.lower()
    if ".onion" in lowered:
        return False
    host = host_of(value)
    if host in BLOCKED_HOSTS or host.endswith(".ransomware.live"):
        return False
    return True


def country_name(code: str) -> str:
    return COUNTRY_NAMES.get(code, code)


def abbreviated_country_name(name: str) -> bool:
    parts = (name or "").split()
    if len(parts) < 2:
        return False
    suffix = parts[-1].upper()
    return suffix == "UK" or suffix in COUNTRY_NAMES


def display_org(name: str) -> str:
    text = re.sub(r"\s+", " ", (name or "").strip())
    if text and text == text.lower() and " " not in text:
        return text[:1].upper() + text[1:]
    return text


def norm_org(name: str) -> str:
    text = unicodedata.normalize("NFKC", name or "")
    text = text.casefold()
    text = text.replace("&", " and ")
    text = re.sub(r"\([^)]*\)", " ", text)
    text = re.sub(r"[^\w]+", " ", text, flags=re.UNICODE)
    text = LEGAL_SUFFIX.sub(" ", text)
    text = re.sub(r"_+", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    parts = text.split()
    if len(parts) >= 2:
        suffix = parts[-1].upper()
        if suffix == "UK":
            parts[-1] = "united kingdom"
        elif suffix in COUNTRY_NAMES:
            parts[-1] = COUNTRY_NAMES[suffix].casefold()
        text = " ".join(parts)
    return text


def fm_status(attack: dict) -> str:
    if attack.get("confirmed"):
        return "confirmed"
    blob = f"{attack.get('caveat') or ''} {attack.get('summary') or ''}"
    if CLAIM_RE.search(blob):
        return "claimed"
    return "reported"


def prefer_sources(sources: list[dict]) -> list[dict]:
    order = {"official": 0, "news": 1, "database": 2, "tracker": 3, "claim": 9}
    unique = []
    seen = set()
    for source in sources:
        url = source["url"]
        if url in seen:
            continue
        seen.add(url)
        unique.append(source)
    unique.sort(key=lambda item: (order.get(item.get("kind") or "news", 5), item["label"].lower()))
    return unique[:8]


def merge_into(rows: dict, key: str, incoming: dict) -> None:
    if not key:
        return
    current = rows.get(key)
    if current is None:
        rows[key] = incoming
        return

    if STATUS_RANK[incoming["status"]] > STATUS_RANK[current["status"]]:
        current["status"] = incoming["status"]
        if incoming.get("caveat"):
            current["caveat"] = incoming["caveat"]
    elif incoming["status"] == current["status"] and incoming.get("caveat") and not current.get("caveat"):
        current["caveat"] = incoming["caveat"]

    if incoming["date"] < current["date"]:
        current["date"] = incoming["date"]
        current["dateFrom"] = incoming["dateFrom"]
        current["dateRule"] = incoming["dateRule"]

    for code in incoming["countries"]:
        if code not in current["countries"]:
            current["countries"].append(code)

    current["sources"] = prefer_sources(current["sources"] + incoming["sources"])
    current["feeds"] = sorted(set(current["feeds"] + incoming["feeds"]))
    current["hibp"] = bool(current.get("hibp") or incoming.get("hibp"))
    if incoming.get("people") and not current.get("people"):
        current["people"] = incoming["people"]
        current["peopleUnit"] = incoming.get("peopleUnit")
    if incoming.get("attackType") and not current.get("attackType"):
        current["attackType"] = incoming["attackType"]
    current_short = abbreviated_country_name(current["org"])
    incoming_short = abbreviated_country_name(incoming["org"])
    if current_short and not incoming_short and len(incoming["org"]) > len(current["org"]):
        current["org"] = incoming["org"]
    elif incoming.get("nameFrom") == "privacy-unpacked" and not (
        incoming_short and not current_short
    ):
        current["org"] = incoming["org"]
        current["nameFrom"] = "privacy-unpacked"


def valid_date(value: str) -> bool:
    if not DATE_RE.match(value or ""):
        return False
    try:
        datetime.strptime(value, "%Y-%m-%d")
    except ValueError:
        return False
    return True


def as_people(value) -> int | None:
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, (int, float)) and value > 0:
        return int(value)
    return None


def days_between(start: str, end: str) -> int:
    return (datetime.strptime(end, "%Y-%m-%d") - datetime.strptime(start, "%Y-%m-%d")).days


def pu_records(payload: dict) -> tuple[list[dict], Counter]:
    dropped = Counter()
    kept = []
    for breach in payload.get("breaches") or []:
        reported = breach.get("reported") or ""
        if not valid_date(reported):
            dropped["bad_date"] += 1
            continue
        org = display_org(breach.get("org") or "")
        if not org:
            dropped["missing_org"] += 1
            continue
        country = breach.get("country")
        if not country:
            dropped["missing_country"] += 1
            continue
        method = ((breach.get("origin") or {}).get("method") or {}).get("value")
        if method == "lost or stolen device":
            dropped["not_cyber"] += 1
            continue
        sources = []
        hibp = False
        for source in breach.get("sources") or []:
            url = source.get("url")
            if "haveibeenpwned.com" in (url or ""):
                hibp = True
            if not allowed_url(url):
                continue
            sources.append(
                {
                    "label": source.get("name") or "Source",
                    "url": url,
                    "kind": source.get("kind") or "news",
                }
            )
        if breach.get("page") and allowed_url(breach.get("page")):
            sources.append(
                {
                    "label": "Privacy Unpacked",
                    "url": breach["page"],
                    "kind": "tracker",
                }
            )
        sources = prefer_sources(sources)
        if not sources:
            dropped["missing_source"] += 1
            continue
        status = breach.get("status")
        if status not in STATUS_RANK:
            dropped["bad_status"] += 1
            continue
        kept.append(
            {
                "org": org,
                "status": status,
                "date": reported,
                "dateFrom": "privacy-unpacked",
                "dateRule": "reported",
                "countries": [country],
                "sources": sources,
                "feeds": ["privacy-unpacked"],
                "hibp": hibp,
                "people": as_people(breach.get("people")),
                "peopleUnit": breach.get("unit") if as_people(breach.get("people")) else None,
                "attackType": method,
                "caveat": None,
                "nameFrom": "privacy-unpacked",
            }
        )
    return kept, dropped


def fm_records(payload: dict) -> tuple[list[dict], Counter]:
    dropped = Counter()
    kept = []
    for attack in payload.get("attacks") or []:
        date = attack.get("date") or ""
        if not valid_date(date):
            dropped["bad_date"] += 1
            continue
        org = display_org(attack.get("title") or "")
        if not org:
            dropped["missing_org"] += 1
            continue
        countries = [code for code in (attack.get("countries") or []) if code]
        if not countries:
            dropped["missing_country"] += 1
            continue
        if attack.get("attackType") == "privacy-incident":
            dropped["not_cyber"] += 1
            continue
        sources = []
        for source in attack.get("sources") or []:
            url = source.get("url")
            if not allowed_url(url):
                continue
            sources.append(
                {
                    "label": source.get("publisher") or "Source",
                    "url": url,
                    "kind": "news",
                }
            )
        if allowed_url(attack.get("url")):
            sources.append(
                {
                    "label": "FM CyberSecurity",
                    "url": attack["url"],
                    "kind": "tracker",
                }
            )
        sources = prefer_sources(sources)
        if not sources:
            dropped["missing_source"] += 1
            continue
        kept.append(
            {
                "org": org,
                "status": fm_status(attack),
                "date": date,
                "dateFrom": "fm",
                "dateRule": "happened-or-public",
                "countries": countries,
                "sources": sources,
                "feeds": ["fm"],
                "hibp": False,
                "people": None,
                "peopleUnit": None,
                "attackType": attack.get("attackTypeLabel") or attack.get("attackType"),
                "caveat": attack.get("caveat"),
                "nameFrom": "fm",
            }
        )
    return kept, dropped


def cluster_rows(records: list[dict]) -> dict[str, dict]:
    grouped: dict[str, list[dict]] = {}
    for record in records:
        grouped.setdefault(norm_org(record["org"]), []).append(record)
    rows: dict[str, dict] = {}
    for key, group in grouped.items():
        group.sort(key=lambda item: item["date"])
        clusters: list[list[dict]] = []
        for record in group:
            if clusters and days_between(clusters[-1][0]["date"], record["date"]) <= MERGE_WINDOW_DAYS:
                clusters[-1].append(record)
            else:
                clusters.append([record])
        for index, cluster in enumerate(clusters):
            row_key = key if len(clusters) == 1 else f"{key} {cluster[0]['date']}"
            if index:
                row_key = f"{row_key} {index}"
            for record in cluster:
                merge_into(rows, row_key, record)
    return rows


def month_span(start: str, end: str) -> list[str]:
    cursor = datetime.strptime(start[:7] + "-01", "%Y-%m-%d")
    last = datetime.strptime(end[:7] + "-01", "%Y-%m-%d")
    months = []
    while cursor <= last:
        months.append(cursor.strftime("%Y-%m"))
        cursor = (cursor.replace(day=28) + timedelta(days=4)).replace(day=1)
    return months


def build_snapshot(pu: dict, fm: dict) -> dict:
    pu_kept, pu_dropped = pu_records(pu)
    fm_kept, fm_dropped = fm_records(fm)
    rows = cluster_rows(pu_kept + fm_kept)

    incidents = []
    for key, row in rows.items():
        countries = row["countries"]
        incidents.append(
            {
                "id": key.replace(" ", "-"),
                "org": row["org"],
                "status": row["status"],
                "date": row["date"],
                "year": int(row["date"][:4]),
                "month": row["date"][:7],
                "day": int(row["date"][8:10]),
                "dateFrom": row["dateFrom"],
                "dateRule": row["dateRule"],
                "countries": countries,
                "countryNames": [country_name(code) for code in countries],
                "sources": row["sources"],
                "feeds": row["feeds"],
                "hibp": bool(row.get("hibp")),
                "people": row.get("people"),
                "peopleUnit": row.get("peopleUnit"),
                "attackType": row.get("attackType"),
                "caveat": row.get("caveat") if row["status"] != "confirmed" else None,
            }
        )

    incidents.sort(key=lambda item: (item["date"], item["org"].casefold()))
    default = [item for item in incidents if item["status"] in ("confirmed", "reported")]
    claims = [item for item in incidents if item["status"] == "claimed"]
    countries = sorted(
        {code for item in incidents for code in item["countries"]},
        key=lambda code: country_name(code),
    )

    leaked = [
        source["url"]
        for item in incidents
        for source in item["sources"]
        if not allowed_url(source["url"])
    ]
    if leaked:
        raise SystemExit(f"blocked source leaked into snapshot: {leaked[:3]}")

    generated = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    earliest = incidents[0]["date"] if incidents else None
    latest = incidents[-1]["date"] if incidents else None
    year_rows: dict[int, list[dict]] = {}
    for item in incidents:
        year_rows.setdefault(item["year"], []).append(item)
    years = []
    for year in sorted(year_rows):
        group = year_rows[year]
        default_n = sum(1 for item in group if item["status"] != "claimed")
        fm_n = sum(1 for item in group if "fm" in item["feeds"])
        pu_n = sum(1 for item in group if "privacy-unpacked" in item["feeds"])
        with_people = sum(1 for item in group if item.get("people"))
        if pu_n and not fm_n:
            note = "Privacy Unpacked only. FM CyberSecurity has no named attacks this year."
        elif fm_n < 50:
            note = "Thin on the FM side. FM CyberSecurity contributes only a small number of named attacks."
        elif pu_n and fm_n / pu_n < 0.25:
            note = f"FM CyberSecurity is sparse in {year}. Privacy Unpacked supplies most rows."
        else:
            note = "Both feeds contribute named attacks."
        years.append(
            {
                "year": year,
                "default": default_n,
                "claimed": sum(1 for item in group if item["status"] == "claimed"),
                "withPeople": with_people,
                "missingPeople": len(group) - with_people,
                "privacyUnpacked": pu_n,
                "fm": fm_n,
                "note": note,
            }
        )
    with_people = [item for item in incidents if item.get("people")]
    unit_counts = Counter(item.get("peopleUnit") or "unspecified" for item in with_people)
    return {
        "title": "World Breach Calendar",
        "generatedAt": generated,
        "filtered": True,
        "dateNotes": {
            "privacyUnpacked": "Privacy Unpacked dates are the first reported date.",
            "fmCyberSecurity": "FM CyberSecurity dates are when the attack happened or first became public, which is not always the reported date.",
            "merged": "Reports of the same organisation within 45 days collapse into one row. A later breach stays its own row. The row keeps the earliest date in that window.",
        },
        "coverage": {
            "requestedFrom": 2005,
            "earliest": earliest,
            "latest": latest,
            "months": month_span(earliest, latest) if earliest else [],
            "doesNotReach2005": True,
            "whyNot2005": "Privacy Unpacked’s public file starts in January 2023. FM CyberSecurity’s named-attack file starts in January 2024. Neither feed includes 2005, the year the Identity Theft Resource Center and Privacy Rights Clearinghouse began public breach tracking.",
            "years": years,
            "people": {
                "providedBy": ["Privacy Unpacked"],
                "notProvidedBy": ["FM CyberSecurity"],
                "recordsWithSize": len(with_people),
                "recordsMissingSize": len(incidents) - len(with_people),
                "statedSum": sum(item["people"] for item in with_people),
                "units": dict(unit_counts.most_common()),
                "note": "A stated size is the notice figure on a Privacy Unpacked record. Units are not all people: some are patients, accounts, or residents of one US state. The sum is the sum of those stated figures, not a count of distinct people, and records with no figure are left out.",
            },
            "cost": {
                "provided": False,
                "recordsWithCost": 0,
                "recordsMissingCost": len(incidents),
                "total": None,
                "note": "Neither Privacy Unpacked nor FM CyberSecurity provides a cost, loss, or fine amount. No cost total is shown.",
            },
        },
        "sources": {
            "privacyUnpacked": {
                "name": "Privacy Unpacked data breach tracker",
                "url": "https://privacyunpacked.com/breaches/",
                "feed": PU_URL,
                "updatedAt": pu.get("updatedAt"),
                "license": "CC BY 4.0",
            },
            "fmCyberSecurity": {
                "name": "FM CyberSecurity",
                "url": "https://fmcybersecurity.com/en/insights/attacks/",
                "feed": FM_URL,
                "month": fm.get("month"),
                "license": "CC BY 4.0",
            },
            "haveIBeenPwned": {
                "name": "Have I Been Pwned",
                "url": "https://haveibeenpwned.com/",
                "license": "CC BY 4.0",
            },
        },
        "counts": {
            "default": len(default),
            "confirmed": sum(1 for item in default if item["status"] == "confirmed"),
            "reported": sum(1 for item in default if item["status"] == "reported"),
            "claimed": len(claims),
            "countries": len(countries),
            "hibp": sum(1 for item in incidents if item["hibp"]),
            "privacyUnpackedKept": len(pu_kept),
            "fmKept": len(fm_kept),
        },
        "dropped": {
            "privacyUnpacked": dict(pu_dropped),
            "fmCyberSecurity": dict(fm_dropped),
        },
        "countries": [{"code": code, "name": country_name(code)} for code in countries],
        "incidents": incidents,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pu-file", type=Path)
    parser.add_argument("--fm-file", type=Path)
    parser.add_argument(
        "--out",
        type=Path,
        default=Path(__file__).resolve().parents[1] / "data" / "calendar.json",
    )
    args = parser.parse_args()

    pu = load_json(args.pu_file, PU_URL)
    fm = load_json(args.fm_file, FM_URL)
    snapshot = build_snapshot(pu, fm)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    counts = snapshot["counts"]
    print(
        f"Wrote {args.out} · {counts['default']} default · "
        f"{counts['claimed']} claims · {counts['countries']} countries"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
