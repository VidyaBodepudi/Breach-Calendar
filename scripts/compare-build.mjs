import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { buildSnapshot } from "../src/build.js";

const puPath = process.argv[2] || "/tmp/breach-feeds/pu-breaches.json";
const fmPath = process.argv[3] || "/tmp/breach-feeds/fm-all-en.json";
const pu = JSON.parse(readFileSync(puPath, "utf8"));
const fm = JSON.parse(readFileSync(fmPath, "utf8"));
const js = buildSnapshot(pu, fm, "2026-01-01T00:00:00Z");

const py = spawnSync(
  "python3",
  ["scripts/build_calendar.py", "--pu-file", puPath, "--fm-file", fmPath, "--out", "/tmp/calendar-python.json"],
  { encoding: "utf8" },
);
if (py.status !== 0) {
  console.error(py.stderr || py.stdout);
  process.exit(1);
}
const python = JSON.parse(readFileSync("/tmp/calendar-python.json", "utf8"));

function sig(item) {
  return [
    item.date,
    item.org,
    item.status,
    item.countries.join(","),
    item.people ?? "",
    item.peopleUnit ?? "",
    item.dateRule,
    item.hibp ? "1" : "0",
    item.caveat ?? "",
    item.sources.map((source) => source.url).join("|"),
    item.feeds.join(","),
  ].join("\t");
}

const jsSet = new Map(js.incidents.map((item) => [sig(item), item]));
const pySet = new Map(python.incidents.map((item) => [sig(item), item]));
const missing = [...pySet.keys()].filter((key) => !jsSet.has(key));
const extra = [...jsSet.keys()].filter((key) => !pySet.has(key));
console.log("js", js.counts);
console.log("py", python.counts);
console.log("missing", missing.length, "extra", extra.length);
for (const key of missing.slice(0, 8)) console.log("PY", key);
for (const key of extra.slice(0, 8)) console.log("JS", key);
if (missing.length || extra.length || js.counts.default !== python.counts.default) process.exit(1);
console.log("inclusion rules match the Python builder");
