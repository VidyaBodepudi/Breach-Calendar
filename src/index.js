import { buildSnapshot, FM_URL, PU_URL } from "./build.js";

const INSERT = `INSERT INTO incidents (
  generation, incident_id, org, status, date, year, month, day, date_rule,
  countries, country_names, sources, hibp, people, people_unit, caveat, feeds
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

const EMPTY_SNAPSHOT_MESSAGE =
  "D1 has no snapshot yet. The daily update at 8:00am Pacific has not run. A manual refresh can be run on request.";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS incidents (
    generation INTEGER NOT NULL,
    incident_id TEXT NOT NULL,
    org TEXT NOT NULL,
    status TEXT NOT NULL,
    date TEXT NOT NULL,
    year INTEGER NOT NULL,
    month TEXT NOT NULL,
    day INTEGER NOT NULL,
    date_rule TEXT NOT NULL,
    countries TEXT NOT NULL,
    country_names TEXT NOT NULL,
    sources TEXT NOT NULL,
    hibp INTEGER NOT NULL,
    people INTEGER,
    people_unit TEXT,
    caveat TEXT,
    feeds TEXT NOT NULL,
    PRIMARY KEY (generation, incident_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_incidents_gen_month ON incidents (generation, month)`,
];

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

async function ensureSchema(db) {
  await db.batch(SCHEMA.map((sql) => db.prepare(sql)));
}

async function readSnapshot(db) {
  await ensureSchema(db);
  const row = await db.prepare("SELECT value FROM meta WHERE key = 'snapshot'").first();
  if (!row?.value) return null;
  return JSON.parse(row.value);
}

export async function refreshFeeds(db) {
  await ensureSchema(db);
  const headers = { "user-agent": "Breach-Calendar/1.0" };
  const [puResponse, fmResponse] = await Promise.all([
    fetch(PU_URL, { headers }),
    fetch(FM_URL, { headers }),
  ]);
  if (!puResponse.ok || !fmResponse.ok) {
    throw new Error(`feed fetch failed: Privacy Unpacked ${puResponse.status}, FM CyberSecurity ${fmResponse.status}`);
  }
  const [pu, fm] = await Promise.all([puResponse.json(), fmResponse.json()]);
  const snapshot = buildSnapshot(pu, fm);
  const current = await db.prepare("SELECT value FROM meta WHERE key = 'generation'").first();
  const generation = Number(current?.value || 0) + 1;
  const statement = db.prepare(INSERT);
  for (let index = 0; index < snapshot.incidents.length; index += 25) {
    const batch = snapshot.incidents.slice(index, index + 25).map((item) =>
      statement.bind(
        generation,
        item.id,
        item.org,
        item.status,
        item.date,
        item.year,
        item.month,
        item.day,
        item.dateRule,
        JSON.stringify(item.countries),
        JSON.stringify(item.countryNames),
        JSON.stringify(item.sources),
        item.hibp ? 1 : 0,
        item.people,
        item.peopleUnit,
        item.caveat,
        JSON.stringify(item.feeds),
      ),
    );
    await db.batch(batch);
  }
  const { incidents, ...stored } = snapshot;
  await db.batch([
    db.prepare(
      "INSERT INTO meta (key, value) VALUES ('snapshot', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    ).bind(JSON.stringify(stored)),
    db.prepare(
      "INSERT INTO meta (key, value) VALUES ('generation', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    ).bind(String(generation)),
  ]);
  await db.prepare("DELETE FROM incidents WHERE generation != ?").bind(generation).run();
  return {
    generation,
    incidents: incidents.length,
    counts: snapshot.counts,
    earliest: snapshot.coverage.earliest,
    latest: snapshot.coverage.latest,
  };
}

function rowToIncident(row) {
  return {
    id: row.incident_id,
    org: row.org,
    status: row.status,
    date: row.date,
    year: row.year,
    month: row.month,
    day: row.day,
    dateRule: row.date_rule,
    countries: JSON.parse(row.countries),
    countryNames: JSON.parse(row.country_names),
    sources: JSON.parse(row.sources),
    hibp: Boolean(row.hibp),
    people: row.people,
    peopleUnit: row.people_unit,
    caveat: row.caveat,
    feeds: JSON.parse(row.feeds),
  };
}

async function incidents(db, url) {
  const snapshot = await readSnapshot(db);
  if (!snapshot) {
    return json({ empty: true, message: EMPTY_SNAPSHOT_MESSAGE, incidents: [] }, 503);
  }
  const month = url.searchParams.get("month") || "";
  if (!/^\d{4}-\d{2}$/.test(month) || !snapshot.coverage.months.includes(month)) {
    return json({ message: "Choose a month the feeds cover.", incidents: [] }, 400);
  }
  const country = url.searchParams.get("country") || "";
  const generation = await db.prepare("SELECT value FROM meta WHERE key = 'generation'").first();
  const result = await db.prepare(
    `SELECT incident_id, org, status, date, year, month, day, date_rule,
            countries, country_names, sources, hibp, people, people_unit, caveat, feeds
     FROM incidents
     WHERE generation = ? AND month = ?
       AND (? = '' OR EXISTS (
         SELECT 1 FROM json_each(incidents.countries) WHERE json_each.value = ?
       ))
     ORDER BY day, org`,
  ).bind(Number(generation.value), month, country, country).all();
  return json({
    month,
    country,
    incidents: result.results.map(rowToIncident),
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/api/bootstrap") {
        const snapshot = await readSnapshot(env.DB);
        if (!snapshot) {
          return json({
            empty: true,
            message: EMPTY_SNAPSHOT_MESSAGE,
          }, 503);
        }
        return json(snapshot);
      }
      if (url.pathname === "/api/incidents") return await incidents(env.DB, url);
    } catch (error) {
      return json({ empty: true, message: error.message, incidents: [] }, 500);
    }
    return env.ASSETS.fetch(request);
  },

  async scheduled(_event, env, ctx) {
    const work = refreshFeeds(env.DB);
    ctx.waitUntil(work);
    await work;
  },
};
