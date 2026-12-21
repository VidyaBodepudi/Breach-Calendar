// Inclusion rules shared with scripts/build_calendar.py.
// A row needs a named organisation, a valid date, a country, a clearweb
// source, and a cyber breach or attack. Same-organisation reports within
// 45 days collapse. A later breach stays its own row.

export const PU_URL = "https://privacyunpacked.com/breaches/data/breaches.json";
export const FM_URL = "https://fmcybersecurity.com/data/attacks/all-en.json";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MERGE_WINDOW_DAYS = 45;
const BLOCKED_HOSTS = new Set([
  "ransomware.live",
  "www.ransomware.live",
  "ransomlook.io",
  "www.ransomlook.io",
  "ransomwatch.telemetry.ltd",
]);
const LEGAL_SUFFIX = /\b(incorporated|corporation|company|limited|ltd|llc|llp|plc|inc|corp|gmbh|pty|ag)\b/giu;
const CLAIM_RE = /\bclaims?\b|leak site|group's listing|hacker's|hacker posted|seller's own claims|from the attackers|ransom note/i;
const STATUS_RANK = { confirmed: 3, reported: 2, claimed: 1 };

export const COUNTRY_NAMES = {
  AD: "Andorra",
  AE: "United Arab Emirates",
  AL: "Albania",
  AI: "Anguilla",
  AR: "Argentina",
  AT: "Austria",
  AU: "Australia",
  BA: "Bosnia and Herzegovina",
  BD: "Bangladesh",
  BE: "Belgium",
  BG: "Bulgaria",
  BH: "Bahrain",
  BJ: "Benin",
  BR: "Brazil",
  CA: "Canada",
  CD: "DR Congo",
  CH: "Switzerland",
  CL: "Chile",
  CN: "China",
  CO: "Colombia",
  CR: "Costa Rica",
  CU: "Cuba",
  CY: "Cyprus",
  CZ: "Czechia",
  DE: "Germany",
  DK: "Denmark",
  DO: "Dominican Republic",
  EC: "Ecuador",
  EE: "Estonia",
  EG: "Egypt",
  ES: "Spain",
  EU: "European Union",
  FI: "Finland",
  FR: "France",
  GB: "United Kingdom",
  GR: "Greece",
  HK: "Hong Kong",
  HN: "Honduras",
  HR: "Croatia",
  HU: "Hungary",
  ID: "Indonesia",
  IE: "Ireland",
  IL: "Israel",
  IN: "India",
  IO: "British Indian Ocean Territory",
  IR: "Iran",
  IS: "Iceland",
  IT: "Italy",
  JO: "Jordan",
  JP: "Japan",
  KE: "Kenya",
  KR: "South Korea",
  KW: "Kuwait",
  KY: "Cayman Islands",
  KZ: "Kazakhstan",
  LI: "Liechtenstein",
  LT: "Lithuania",
  LU: "Luxembourg",
  LV: "Latvia",
  MA: "Morocco",
  MD: "Moldova",
  ME: "Montenegro",
  MK: "North Macedonia",
  MT: "Malta",
  MX: "Mexico",
  MY: "Malaysia",
  NG: "Nigeria",
  NL: "Netherlands",
  NO: "Norway",
  NZ: "New Zealand",
  PA: "Panama",
  PE: "Peru",
  PH: "Philippines",
  PK: "Pakistan",
  PL: "Poland",
  PS: "Palestine",
  PT: "Portugal",
  RO: "Romania",
  RS: "Serbia",
  RU: "Russia",
  RW: "Rwanda",
  SA: "Saudi Arabia",
  SC: "Seychelles",
  SE: "Sweden",
  SG: "Singapore",
  SI: "Slovenia",
  SK: "Slovakia",
  TH: "Thailand",
  TR: "Türkiye",
  TT: "Trinidad and Tobago",
  TW: "Taiwan",
  TZ: "Tanzania",
  UA: "Ukraine",
  US: "United States",
  UY: "Uruguay",
  VN: "Vietnam",
  XK: "Kosovo",
  ZA: "South Africa",
  ZM: "Zambia",
};

function casefold(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replaceAll("ß", "ss")
    .replaceAll("ς", "σ");
}

function countryName(code) {
  return COUNTRY_NAMES[code] || code;
}

function hostOf(url) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function allowedUrl(url) {
  if (typeof url !== "string") return false;
  const value = url.trim();
  if (!(value.startsWith("http://") || value.startsWith("https://"))) return false;
  const lowered = value.toLowerCase();
  if (lowered.includes(".onion")) return false;
  const host = hostOf(value);
  if (BLOCKED_HOSTS.has(host) || host.endsWith(".ransomware.live")) return false;
  return true;
}

function abbreviatedCountryName(name) {
  const parts = String(name || "").split(" ");
  if (parts.length < 2) return false;
  const suffix = parts[parts.length - 1].toUpperCase();
  return suffix === "UK" || Object.hasOwn(COUNTRY_NAMES, suffix);
}

function displayOrg(name) {
  const text = String(name || "").trim().replace(/\s+/g, " ");
  if (text && text === text.toLowerCase() && !text.includes(" ")) {
    return text.slice(0, 1).toUpperCase() + text.slice(1);
  }
  return text;
}

function normOrg(name) {
  let text = casefold(String(name || "").normalize("NFKC"));
  text = text.replaceAll("&", " and ");
  text = text.replace(/\([^)]*\)/g, " ");
  text = text.replace(/[^\p{L}\p{N}_]+/gu, " ");
  text = text.replace(LEGAL_SUFFIX, " ");
  text = text.replace(/_+/g, " ");
  text = text.replace(/\s+/g, " ").trim();
  const parts = text.split(" ").filter(Boolean);
  if (parts.length >= 2) {
    const suffix = parts[parts.length - 1].toUpperCase();
    if (suffix === "UK") parts[parts.length - 1] = "united kingdom";
    else if (Object.hasOwn(COUNTRY_NAMES, suffix)) parts[parts.length - 1] = casefold(COUNTRY_NAMES[suffix]);
    text = parts.join(" ");
  } else {
    text = parts.join(" ");
  }
  return text;
}

function fmStatus(attack) {
  if (attack.confirmed) return "confirmed";
  const blob = `${attack.caveat || ""} ${attack.summary || ""}`;
  if (CLAIM_RE.test(blob)) return "claimed";
  return "reported";
}

function preferSources(sources) {
  const order = { official: 0, news: 1, database: 2, tracker: 3, claim: 9 };
  const unique = [];
  const seen = new Set();
  for (const source of sources) {
    if (seen.has(source.url)) continue;
    seen.add(source.url);
    unique.push(source);
  }
  unique.sort((a, b) => {
    const rank = (order[a.kind || "news"] ?? 5) - (order[b.kind || "news"] ?? 5);
    if (rank) return rank;
    const left = a.label.toLowerCase();
    const right = b.label.toLowerCase();
    if (left < right) return -1;
    if (left > right) return 1;
    return 0;
  });
  return unique.slice(0, 8);
}

function copyRecord(record) {
  return {
    ...record,
    countries: [...record.countries],
    sources: record.sources.map((source) => ({ ...source })),
    feeds: [...record.feeds],
  };
}

function mergeInto(rows, key, incoming) {
  if (!key) return;
  const current = rows.get(key);
  if (!current) {
    rows.set(key, copyRecord(incoming));
    return;
  }
  if (STATUS_RANK[incoming.status] > STATUS_RANK[current.status]) {
    current.status = incoming.status;
    if (incoming.caveat) current.caveat = incoming.caveat;
  } else if (incoming.status === current.status && incoming.caveat && !current.caveat) {
    current.caveat = incoming.caveat;
  }
  if (incoming.date < current.date) {
    current.date = incoming.date;
    current.dateFrom = incoming.dateFrom;
    current.dateRule = incoming.dateRule;
  }
  for (const code of incoming.countries) {
    if (!current.countries.includes(code)) current.countries.push(code);
  }
  current.sources = preferSources([...current.sources, ...incoming.sources]);
  current.feeds = [...new Set([...current.feeds, ...incoming.feeds])].sort();
  current.hibp = Boolean(current.hibp || incoming.hibp);
  if (incoming.people && !current.people) {
    current.people = incoming.people;
    current.peopleUnit = incoming.peopleUnit;
  }
  if (incoming.attackType && !current.attackType) current.attackType = incoming.attackType;
  const currentShort = abbreviatedCountryName(current.org);
  const incomingShort = abbreviatedCountryName(incoming.org);
  if (currentShort && !incomingShort && incoming.org.length > current.org.length) {
    current.org = incoming.org;
  } else if (incoming.nameFrom === "privacy-unpacked" && !(incomingShort && !currentShort)) {
    current.org = incoming.org;
    current.nameFrom = "privacy-unpacked";
  }
}

function validDate(value) {
  if (!DATE_RE.test(value || "")) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function asPeople(value) {
  if (typeof value === "boolean" || value == null) return null;
  if (typeof value === "number" && value > 0) return Math.trunc(value);
  return null;
}

function daysBetween(start, end) {
  const a = Date.parse(`${start}T00:00:00Z`);
  const b = Date.parse(`${end}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

function countDrop(dropped, key) {
  dropped[key] = (dropped[key] || 0) + 1;
}

function puRecords(payload) {
  const dropped = {};
  const kept = [];
  for (const breach of payload.breaches || []) {
    const reported = breach.reported || "";
    if (!validDate(reported)) {
      countDrop(dropped, "bad_date");
      continue;
    }
    const org = displayOrg(breach.org || "");
    if (!org) {
      countDrop(dropped, "missing_org");
      continue;
    }
    const country = breach.country;
    if (!country) {
      countDrop(dropped, "missing_country");
      continue;
    }
    const method = breach.origin?.method?.value;
    if (method === "lost or stolen device") {
      countDrop(dropped, "not_cyber");
      continue;
    }
    const sources = [];
    let hibp = false;
    for (const source of breach.sources || []) {
      const url = source.url;
      if ((url || "").includes("haveibeenpwned.com")) hibp = true;
      if (!allowedUrl(url)) continue;
      sources.push({ label: source.name || "Source", url, kind: source.kind || "news" });
    }
    if (breach.page && allowedUrl(breach.page)) {
      sources.push({ label: "Privacy Unpacked", url: breach.page, kind: "tracker" });
    }
    const preferred = preferSources(sources);
    if (!preferred.length) {
      countDrop(dropped, "missing_source");
      continue;
    }
    const status = breach.status;
    if (!Object.hasOwn(STATUS_RANK, status)) {
      countDrop(dropped, "bad_status");
      continue;
    }
    const people = asPeople(breach.people);
    kept.push({
      org,
      status,
      date: reported,
      dateFrom: "privacy-unpacked",
      dateRule: "reported",
      countries: [country],
      sources: preferred,
      feeds: ["privacy-unpacked"],
      hibp,
      people,
      peopleUnit: people ? breach.unit : null,
      attackType: method,
      caveat: null,
      nameFrom: "privacy-unpacked",
    });
  }
  return { kept, dropped };
}

function fmRecords(payload) {
  const dropped = {};
  const kept = [];
  for (const attack of payload.attacks || []) {
    const date = attack.date || "";
    if (!validDate(date)) {
      countDrop(dropped, "bad_date");
      continue;
    }
    const org = displayOrg(attack.title || "");
    if (!org) {
      countDrop(dropped, "missing_org");
      continue;
    }
    const countries = (attack.countries || []).filter(Boolean);
    if (!countries.length) {
      countDrop(dropped, "missing_country");
      continue;
    }
    if (attack.attackType === "privacy-incident") {
      countDrop(dropped, "not_cyber");
      continue;
    }
    const sources = [];
    for (const source of attack.sources || []) {
      if (!allowedUrl(source.url)) continue;
      sources.push({ label: source.publisher || "Source", url: source.url, kind: "news" });
    }
    if (allowedUrl(attack.url)) {
      sources.push({ label: "FM CyberSecurity", url: attack.url, kind: "tracker" });
    }
    const preferred = preferSources(sources);
    if (!preferred.length) {
      countDrop(dropped, "missing_source");
      continue;
    }
    kept.push({
      org,
      status: fmStatus(attack),
      date,
      dateFrom: "fm",
      dateRule: "happened-or-public",
      countries,
      sources: preferred,
      feeds: ["fm"],
      hibp: false,
      people: null,
      peopleUnit: null,
      attackType: attack.attackTypeLabel || attack.attackType,
      caveat: attack.caveat,
      nameFrom: "fm",
    });
  }
  return { kept, dropped };
}

function clusterRows(records) {
  const grouped = new Map();
  for (const record of records) {
    const key = normOrg(record.org);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(record);
  }
  const rows = new Map();
  for (const [key, group] of grouped) {
    group.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const clusters = [];
    for (const record of group) {
      if (clusters.length && daysBetween(clusters.at(-1)[0].date, record.date) <= MERGE_WINDOW_DAYS) {
        clusters.at(-1).push(record);
      } else {
        clusters.push([record]);
      }
    }
    clusters.forEach((cluster, index) => {
      let rowKey = clusters.length === 1 ? key : `${key} ${cluster[0].date}`;
      if (index) rowKey = `${rowKey} ${index}`;
      for (const record of cluster) mergeInto(rows, rowKey, record);
    });
  }
  return rows;
}

function monthSpan(start, end) {
  const months = [];
  let cursor = new Date(Date.UTC(Number(start.slice(0, 4)), Number(start.slice(5, 7)) - 1, 1));
  const last = Date.UTC(Number(end.slice(0, 4)), Number(end.slice(5, 7)) - 1, 1);
  while (cursor.getTime() <= last) {
    const month = String(cursor.getUTCMonth() + 1).padStart(2, "0");
    months.push(`${cursor.getUTCFullYear()}-${month}`);
    cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 1));
  }
  return months;
}

export function buildSnapshot(pu, fm, generatedAt = new Date()) {
  const puResult = puRecords(pu);
  const fmResult = fmRecords(fm);
  const rows = clusterRows([...puResult.kept, ...fmResult.kept]);
  const incidents = [];
  for (const [key, row] of rows) {
    incidents.push({
      id: key.replaceAll(" ", "-"),
      org: row.org,
      status: row.status,
      date: row.date,
      year: Number(row.date.slice(0, 4)),
      month: row.date.slice(0, 7),
      day: Number(row.date.slice(8, 10)),
      dateFrom: row.dateFrom,
      dateRule: row.dateRule,
      countries: row.countries,
      countryNames: row.countries.map(countryName),
      sources: row.sources,
      feeds: row.feeds,
      hibp: Boolean(row.hibp),
      people: row.people ?? null,
      peopleUnit: row.peopleUnit ?? null,
      attackType: row.attackType ?? null,
      caveat: row.status === "confirmed" ? null : row.caveat ?? null,
    });
  }
  incidents.sort((a, b) => {
    if (a.date < b.date) return -1;
    if (a.date > b.date) return 1;
    const left = casefold(a.org);
    const right = casefold(b.org);
    if (left < right) return -1;
    if (left > right) return 1;
    return 0;
  });
  const defaults = incidents.filter((item) => item.status === "confirmed" || item.status === "reported");
  const claims = incidents.filter((item) => item.status === "claimed");
  const countries = [...new Set(incidents.flatMap((item) => item.countries))].sort((a, b) => {
    const left = countryName(a);
    const right = countryName(b);
    if (left < right) return -1;
    if (left > right) return 1;
    return 0;
  });
  const leaked = incidents.flatMap((item) => item.sources.map((source) => source.url)).filter((url) => !allowedUrl(url));
  if (leaked.length) throw new Error(`blocked source leaked into snapshot: ${leaked.slice(0, 3).join(", ")}`);
  const earliest = incidents[0]?.date ?? null;
  const latest = incidents.at(-1)?.date ?? null;
  const byYear = new Map();
  for (const item of incidents) {
    if (!byYear.has(item.year)) byYear.set(item.year, []);
    byYear.get(item.year).push(item);
  }
  const years = [...byYear.keys()].sort((a, b) => a - b).map((year) => {
    const group = byYear.get(year);
    const defaultN = group.filter((item) => item.status !== "claimed").length;
    const fmN = group.filter((item) => item.feeds.includes("fm")).length;
    const puN = group.filter((item) => item.feeds.includes("privacy-unpacked")).length;
    const withPeople = group.filter((item) => item.people).length;
    let note;
    if (puN && !fmN) note = "Privacy Unpacked only. FM CyberSecurity has no named attacks this year.";
    else if (fmN < 50) note = "Thin on the FM side. FM CyberSecurity contributes only a small number of named attacks.";
    else if (puN && fmN / puN < 0.25) note = `FM CyberSecurity is sparse in ${year}. Privacy Unpacked supplies most rows.`;
    else note = "Both feeds contribute named attacks.";
    return {
      year,
      default: defaultN,
      claimed: group.filter((item) => item.status === "claimed").length,
      withPeople,
      missingPeople: group.length - withPeople,
      privacyUnpacked: puN,
      fm: fmN,
      note,
    };
  });
  const sized = incidents.filter((item) => item.people);
  const units = {};
  for (const item of sized) {
    const unit = item.peopleUnit || "unspecified";
    units[unit] = (units[unit] || 0) + 1;
  }
  const generated = new Date(generatedAt);
  generated.setUTCMilliseconds(0);
  return {
    title: "World Breach Calendar",
    generatedAt: generated.toISOString().replace(".000Z", "Z"),
    filtered: true,
    dateNotes: {
      privacyUnpacked: "Privacy Unpacked dates are the first reported date.",
      fmCyberSecurity: "FM CyberSecurity dates are when the attack happened or first became public, which is not always the reported date.",
      merged: "Reports of the same organisation within 45 days collapse into one row. A later breach stays its own row. The row keeps the earliest date in that window.",
    },
    coverage: {
      requestedFrom: 2005,
      earliest,
      latest,
      months: earliest ? monthSpan(earliest, latest) : [],
      doesNotReach2005: true,
      whyNot2005: "Privacy Unpacked’s public file starts in January 2023. FM CyberSecurity’s named-attack file starts in January 2024. Neither feed includes 2005, the year the Identity Theft Resource Center and Privacy Rights Clearinghouse began public breach tracking.",
      years,
      people: {
        providedBy: ["Privacy Unpacked"],
        notProvidedBy: ["FM CyberSecurity"],
        recordsWithSize: sized.length,
        recordsMissingSize: incidents.length - sized.length,
        statedSum: sized.reduce((total, item) => total + item.people, 0),
        units: Object.fromEntries(Object.entries(units).sort((a, b) => b[1] - a[1])),
        note: "A stated size is the notice figure on a Privacy Unpacked record. Units are not all people: some are patients, accounts, or residents of one US state. The sum is the sum of those stated figures, not a count of distinct people, and records with no figure are left out.",
      },
      cost: {
        provided: false,
        recordsWithCost: 0,
        recordsMissingCost: incidents.length,
        total: null,
        note: "Neither Privacy Unpacked nor FM CyberSecurity provides a cost, loss, or fine amount. No cost total is shown.",
      },
    },
    sources: {
      privacyUnpacked: {
        name: "Privacy Unpacked data breach tracker",
        url: "https://privacyunpacked.com/breaches/",
        feed: PU_URL,
        updatedAt: pu.updatedAt,
        license: "CC BY 4.0",
      },
      fmCyberSecurity: {
        name: "FM CyberSecurity",
        url: "https://fmcybersecurity.com/en/insights/attacks/",
        feed: FM_URL,
        month: fm.month,
        license: "CC BY 4.0",
      },
      haveIBeenPwned: {
        name: "Have I Been Pwned",
        url: "https://haveibeenpwned.com/",
        license: "CC BY 4.0",
      },
    },
    counts: {
      default: defaults.length,
      confirmed: defaults.filter((item) => item.status === "confirmed").length,
      reported: defaults.filter((item) => item.status === "reported").length,
      claimed: claims.length,
      countries: countries.length,
      hibp: incidents.filter((item) => item.hibp).length,
      privacyUnpackedKept: puResult.kept.length,
      fmKept: fmResult.kept.length,
    },
    dropped: {
      privacyUnpacked: puResult.dropped,
      fmCyberSecurity: fmResult.dropped,
    },
    countries: countries.map((code) => ({ code, name: countryName(code) })),
    incidents,
  };
}
