const STATUS_ORDER = ["confirmed", "reported", "claimed"];
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const OBSERVANCES = [
  { start: 4, end: 12, name: "Hanukkah", tradition: "Judaism" },
  { start: 8, end: 8, name: "Bodhi Day", tradition: "Buddhism" },
  { start: 8, end: 8, name: "Immaculate Conception", tradition: "Catholic Christianity" },
  { start: 12, end: 12, name: "Our Lady of Guadalupe", tradition: "Catholic Christianity" },
  { start: 14, end: 14, name: "Martyrdom of Guru Tegh Bahadur", tradition: "Sikhism" },
  { start: 20, end: 20, name: "Asara B’Tevet", tradition: "Judaism" },
  { start: 20, end: 20, name: "Gita Jayanti", tradition: "Hinduism" },
  { start: 21, end: 21, name: "Yule", tradition: "Wicca" },
  { start: 24, end: 24, name: "Christmas Eve", tradition: "Western Christianity" },
  { start: 25, end: 25, name: "Christmas", tradition: "Western Christianity" },
  { start: 26, end: 26, name: "Zarathosht Diso", tradition: "Zoroastrianism (Fasli)" },
];

const state = {
  data: null,
  country: "",
  today: utcDecemberDay(),
  selected: null,
};

function utcDecemberDay(date = new Date()) {
  if (date.getUTCFullYear() === 2026 && date.getUTCMonth() === 11) return date.getUTCDate();
  return null;
}

function observancesOn(day) {
  return OBSERVANCES.filter((item) => day >= item.start && day <= item.end);
}

function countryMatch(incident) {
  return !state.country || incident.countries.includes(state.country);
}

function visibleIncidents() {
  return state.data.incidents.filter(countryMatch);
}

function dayBuckets(incidents) {
  const days = {};
  for (let day = 1; day <= 31; day += 1) {
    days[day] = { confirmed: [], reported: [], claimed: [] };
  }
  for (const incident of incidents) {
    if (incident.day >= 1 && incident.day <= 31) days[incident.day][incident.status].push(incident);
  }
  for (const bucket of Object.values(days)) {
    for (const status of STATUS_ORDER) {
      bucket[status].sort((a, b) => a.org.localeCompare(b.org, "en"));
    }
  }
  return days;
}

function defaultCount(bucket) {
  return bucket.confirmed.length + bucket.reported.length;
}

function formatAsOf(iso) {
  const date = new Date(iso);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  }).format(date);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function peopleLabel(incident) {
  if (!incident.people) return "";
  const unit = incident.peopleUnit ? ` ${incident.peopleUnit}` : " people";
  return ` · ~${Number(incident.people).toLocaleString("en")} ${unit.trim()}`;
}

function weekdayName(day) {
  const date = new Date(Date.UTC(2026, 11, day));
  return WEEKDAYS[(date.getUTCDay() + 6) % 7];
}

function renderStats(incidents) {
  const defaults = incidents.filter((item) => item.status !== "claimed");
  document.getElementById("stats").innerHTML = `
    <div class="stat"><b>${defaults.length}</b><span>December default list</span></div>
    <div class="stat"><b>${defaults.filter((item) => item.status === "confirmed").length}</b><span>confirmed</span></div>
    <div class="stat"><b>${defaults.filter((item) => item.status === "reported").length}</b><span>reported</span></div>
    <div class="stat"><b>${incidents.filter((item) => item.status === "claimed").length}</b><span>unconfirmed claims</span></div>
  `;
}

function observanceMarkup(day) {
  const items = observancesOn(day);
  if (!items.length) return "";
  if (items.length === 1) return `<span class="observance-label">${escapeHtml(items[0].name)}</span>`;
  return `<span class="observance-label">${items.length} observances</span>`;
}

function countLine(count, status, word) {
  return `<span class="count-line ${status}"><b>${count}</b><span class="count-word"> ${word}</span></span>`;
}

function countMarkup(bucket) {
  const parts = [];
  if (bucket.confirmed.length) parts.push(countLine(bucket.confirmed.length, "confirmed", "confirmed"));
  if (bucket.reported.length) parts.push(countLine(bucket.reported.length, "reported", "reported"));
  if (bucket.claimed.length) {
    const word = bucket.claimed.length === 1 ? "claim" : "claims";
    parts.push(countLine(bucket.claimed.length, "claimed", word));
  }
  if (!parts.length) return `<span class="day-counts">No records</span>`;
  return `<span class="day-counts">${parts.join("")}</span>`;
}

function renderMonth(days) {
  const root = document.getElementById("month");
  const first = new Date(Date.UTC(2026, 11, 1));
  const leading = (first.getUTCDay() + 6) % 7;
  const cells = [];
  for (let i = 0; i < leading; i += 1) cells.push(`<div class="day-blank"></div>`);
  for (let day = 1; day <= 31; day += 1) {
    const bucket = days[day];
    const observances = observancesOn(day);
    const selected = state.selected === day ? " selected" : "";
    const today = state.today === day ? " today" : "";
    const marked = observances.length ? " has-observance" : "";
    const label = [
      `${weekdayName(day)} ${day} December`,
      `${defaultCount(bucket)} on the default list`,
      `${bucket.claimed.length} unconfirmed claims`,
      observances.map((item) => item.name).join(", "),
    ].filter(Boolean).join(". ");
    cells.push(`
      <button type="button" class="day${selected}${today}${marked}" data-day="${day}" aria-pressed="${state.selected === day}" aria-label="${escapeHtml(label)}">
        <span class="day-num">${day}${state.today === day ? " · today" : ""}</span>
        ${countMarkup(bucket)}
        ${observanceMarkup(day)}
      </button>
    `);
  }
  root.innerHTML = cells.join("");
  root.querySelectorAll(".day").forEach((button) => {
    button.addEventListener("click", () => selectDay(Number(button.dataset.day), days));
  });
}

function sourceLink(incident) {
  return incident.sources[0];
}

function renderRows(list, query) {
  const needle = query.trim().toLowerCase();
  const filtered = list.filter((incident) => {
    if (!needle) return true;
    const hay = `${incident.org} ${incident.countryNames.join(" ")} ${incident.status}`.toLowerCase();
    return hay.includes(needle);
  });
  if (!filtered.length) return `<p>Nothing in this group matches that search.</p>`;
  return filtered.map((incident) => {
    const source = sourceLink(incident);
    const hibp = incident.hibp ? " · includes Have I Been Pwned" : "";
    const caveat = incident.caveat ? ` · ${incident.caveat}` : "";
    const dateNote = incident.dateRule === "happened-or-public"
      ? " · FM happened-or-public date"
      : " · first reported date";
    return `<a class="row" href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer">
      <strong>${escapeHtml(incident.org)}</strong>
      <span class="pill ${incident.status}">${incident.status}</span>
      <small>${escapeHtml(incident.countryNames.join(", "))}${escapeHtml(peopleLabel(incident))}${escapeHtml(dateNote)}${escapeHtml(hibp)}${escapeHtml(caveat)}<br>Source: ${escapeHtml(source.label)}</small>
    </a>`;
  }).join("");
}

function renderDay(day, bucket) {
  const panel = document.getElementById("day-panel");
  panel.hidden = false;
  const total = defaultCount(bucket);
  document.getElementById("day-title").textContent =
    `${weekdayName(day)} ${day} December 2026 — ${total} on the default list`;
  const observances = observancesOn(day);
  document.getElementById("day-observances").textContent = observances.length
    ? observances.map((item) => `${item.name} · ${item.tradition}`).join("  ·  ")
    : "";
  document.getElementById("day-badges").innerHTML = `
    <span class="badge confirmed">${bucket.confirmed.length} confirmed</span>
    <span class="badge reported">${bucket.reported.length} reported</span>
    <span class="badge claimed">${bucket.claimed.length} unconfirmed claims</span>
  `;
  const search = document.getElementById("day-search");
  const paint = () => {
    const defaults = [...bucket.confirmed, ...bucket.reported];
    let html = `<h3 class="group-title">Default list · confirmed and reported</h3>`;
    html += defaults.length
      ? renderRows(defaults, search.value)
      : `<p>No confirmed or reported incidents on this day.</p>`;
    html += `<div class="claims-group"><h3 class="group-title">Unconfirmed claims · kept separate</h3>`;
    html += bucket.claimed.length
      ? renderRows(bucket.claimed, search.value)
      : `<p>No unconfirmed claims on this day.</p>`;
    html += `</div>`;
    document.getElementById("day-body").innerHTML = html;
  };
  search.oninput = paint;
  paint();
}

function selectDay(day, days) {
  state.selected = day;
  renderMonth(days);
  renderDay(day, days[day]);
  const panel = document.getElementById("day-panel");
  if (window.matchMedia("(max-width: 800px)").matches) {
    panel.scrollIntoView({ block: "nearest" });
  }
  const search = document.getElementById("day-search");
  search.value = "";
  search.dispatchEvent(new Event("input"));
}

function fillCountries(days) {
  const select = document.getElementById("country-filter");
  for (const country of state.data.countries) {
    const option = document.createElement("option");
    option.value = country.code;
    option.textContent = country.name;
    select.appendChild(option);
  }
  select.addEventListener("change", () => {
    state.country = select.value;
    document.getElementById("filter-note").textContent = state.country
      ? `Showing ${select.options[select.selectedIndex].text} only.`
      : "Showing every country in the filtered snapshot.";
    const search = document.getElementById("day-search");
    const previous = search.value;
    render();
    if (previous) {
      search.value = previous;
      search.dispatchEvent(new Event("input"));
    }
  });
  return days;
}

function render() {
  const incidents = visibleIncidents();
  const days = dayBuckets(incidents);
  renderStats(incidents);
  renderMonth(days);
  if (state.selected) renderDay(state.selected, days[state.selected]);
}

async function boot() {
  const response = await fetch("data/calendar.json");
  state.data = await response.json();
  document.getElementById("asof").textContent =
    `Data as at ${formatAsOf(state.data.generatedAt)} · filtered from Privacy Unpacked and FM CyberSecurity · ${state.data.counts.countries} countries`;
  document.getElementById("hibp-credit").hidden = !state.data.counts.hibp;
  state.selected = state.today || 1;
  fillCountries();
  render();
}

boot().catch((error) => {
  document.getElementById("asof").textContent = `Could not load the calendar snapshot: ${error.message}`;
});
