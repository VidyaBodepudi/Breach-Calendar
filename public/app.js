const STATUS_ORDER = ["confirmed", "reported", "claimed"];
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const OBSERVANCES_2026_12 = [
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
  incidents: [],
  country: "",
  month: "2026-12",
  today: utcDay(),
};

function utcDay(date = new Date()) {
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
}

function monthLabel(ym) {
  const [year, month] = ym.split("-").map(Number);
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

function daysInMonth(ym) {
  const [year, month] = ym.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function observancesOn(day) {
  if (state.month !== "2026-12") return [];
  return OBSERVANCES_2026_12.filter((item) => day >= item.start && day <= item.end);
}

function countryMatch(incident) {
  return !state.country || incident.countries.includes(state.country);
}

function monthIncidents() {
  return state.incidents.filter(countryMatch);
}

function dayBuckets(incidents) {
  const count = daysInMonth(state.month);
  const days = {};
  for (let day = 1; day <= count; day += 1) {
    days[day] = { confirmed: [], reported: [], claimed: [] };
  }
  for (const incident of incidents) {
    if (days[incident.day]) days[incident.day][incident.status].push(incident);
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
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  }).format(new Date(iso));
}

function formatNumber(value) {
  return Number(value).toLocaleString("en");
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
  return ` · ~${formatNumber(incident.people)} ${unit.trim()}`;
}

function weekdayName(day) {
  const [year, month] = state.month.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return WEEKDAYS[(date.getUTCDay() + 6) % 7];
}

function isToday(day) {
  const [year, month] = state.month.split("-").map(Number);
  return state.today.year === year && state.today.month === month && state.today.day === day;
}

function sizeSummary(incidents) {
  const known = incidents.filter((item) => item.people);
  const units = {};
  for (const item of known) {
    const unit = item.peopleUnit || "unspecified";
    units[unit] = (units[unit] || 0) + 1;
  }
  return {
    known: known.length,
    missing: incidents.length - known.length,
    sum: known.reduce((total, item) => total + item.people, 0),
    units,
  };
}

function renderCoverage() {
  const coverage = state.data.coverage;
  const years = coverage.years
    .map((year) => `${year.year}: ${formatNumber(year.default)} default (${year.note})`)
    .join(" ");
  document.getElementById("coverage").textContent =
    `Coverage in these feeds starts on ${coverage.earliest}. It does not reach 2005. ${coverage.whyNot2005} ${years}`;
}

function renderStats(incidents) {
  const defaults = incidents.filter((item) => item.status !== "claimed");
  const size = sizeSummary(incidents);
  document.getElementById("stats").innerHTML = `
    <div class="stat"><b>${formatNumber(defaults.length)}</b><span>default list this month</span></div>
    <div class="stat"><b>${formatNumber(defaults.filter((item) => item.status === "confirmed").length)}</b><span>confirmed</span></div>
    <div class="stat"><b>${formatNumber(defaults.filter((item) => item.status === "reported").length)}</b><span>reported</span></div>
    <div class="stat"><b>${formatNumber(incidents.filter((item) => item.status === "claimed").length)}</b><span>unconfirmed claims</span></div>
  `;
  const unitText = Object.entries(size.units)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([unit, count]) => `${formatNumber(count)} ${unit}`)
    .join(", ");
  document.getElementById("size-stats").innerHTML = `
    <div class="stat">
      <b>${size.known ? formatNumber(size.sum) : "None"}</b>
      <span>stated notice sizes this month</span>
      <p>${formatNumber(size.known)} records state a size${unitText ? ` (${unitText})` : ""}. ${formatNumber(size.missing)} records have no size. The sum adds those stated figures. It is not a count of distinct people. FM CyberSecurity does not provide a size.</p>
    </div>
    <div class="stat">
      <b>Not in the feeds</b>
      <span>total cost</span>
      <p>${escapeHtml(state.data.coverage.cost.note)}</p>
    </div>
  `;
}

function countLine(count, status, word) {
  return `<span class="count-line ${status}"><b>${count}</b><span class="count-word"> ${word}</span></span>`;
}

function countMarkup(bucket) {
  const parts = [];
  if (bucket.confirmed.length) parts.push(countLine(bucket.confirmed.length, "confirmed", "confirmed"));
  if (bucket.reported.length) parts.push(countLine(bucket.reported.length, "reported", "reported"));
  if (bucket.claimed.length) parts.push(countLine(bucket.claimed.length, "claimed", bucket.claimed.length === 1 ? "claim" : "claims"));
  if (!parts.length) return `<span class="day-counts">No records</span>`;
  return `<span class="day-counts">${parts.join("")}</span>`;
}

function observanceMarkup(day) {
  const items = observancesOn(day);
  if (!items.length) return "";
  if (items.length === 1) return `<span class="observance-label">${escapeHtml(items[0].name)}</span>`;
  return `<span class="observance-label">${items.length} observances</span>`;
}

function renderMonth(days) {
  const [year, month] = state.month.split("-").map(Number);
  const first = new Date(Date.UTC(year, month - 1, 1));
  const leading = (first.getUTCDay() + 6) % 7;
  const cells = [];
  for (let i = 0; i < leading; i += 1) cells.push(`<div class="day-blank"></div>`);
  for (let day = 1; day <= daysInMonth(state.month); day += 1) {
    const bucket = days[day];
    const observances = observancesOn(day);
    const today = isToday(day) ? " today" : "";
    const marked = observances.length ? " has-observance" : "";
    const label = [
      `${weekdayName(day)} ${day} ${monthLabel(state.month)}`,
      `${defaultCount(bucket)} on the default list`,
      `${bucket.claimed.length} unconfirmed claims`,
      observances.map((item) => item.name).join(", "),
    ].filter(Boolean).join(". ");
    cells.push(`
      <button type="button" class="day${today}${marked}" data-day="${day}" aria-label="${escapeHtml(label)}">
        <span class="day-num">${day}${isToday(day) ? " · today" : ""}</span>
        ${countMarkup(bucket)}
        ${observanceMarkup(day)}
      </button>
    `);
  }
  const root = document.getElementById("month");
  root.setAttribute("aria-label", monthLabel(state.month));
  root.innerHTML = cells.join("");
  root.querySelectorAll(".day").forEach((button) => {
    button.addEventListener("click", () => openDay(Number(button.dataset.day), days));
  });
  document.getElementById("calendar-heading").textContent = monthLabel(state.month);
  const months = state.data.coverage.months;
  document.getElementById("prev-month").disabled = state.month === months[0];
  document.getElementById("next-month").disabled = state.month === months[months.length - 1];
  document.getElementById("month-select").value = state.month;
  const yearInfo = state.data.coverage.years.find((item) => String(item.year) === state.month.slice(0, 4));
  document.getElementById("year-note").textContent = yearInfo
    ? `${yearInfo.year}: ${formatNumber(yearInfo.default)} on the default list, ${formatNumber(yearInfo.claimed)} claims. ${yearInfo.note}`
    : "";
}

function renderRows(list, query) {
  const needle = query.trim().toLowerCase();
  const filtered = list.filter((incident) => {
    if (!needle) return true;
    return `${incident.org} ${incident.countryNames.join(" ")} ${incident.status}`.toLowerCase().includes(needle);
  });
  if (!filtered.length) return `<p>Nothing in this group matches that search.</p>`;
  return filtered.map((incident) => {
    const source = incident.sources[0];
    const hibp = incident.hibp ? " · includes Have I Been Pwned" : "";
    const caveat = incident.caveat ? ` · ${incident.caveat}` : "";
    const dateNote = incident.dateRule === "happened-or-public"
      ? " · FM happened-or-public date"
      : " · first reported date";
    const size = incident.people ? peopleLabel(incident) : " · no notice size";
    return `<a class="row" href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer">
      <strong>${escapeHtml(incident.org)}</strong>
      <span class="pill ${incident.status}">${incident.status}</span>
      <small>${escapeHtml(incident.countryNames.join(", "))}${escapeHtml(size)}${escapeHtml(dateNote)}${escapeHtml(hibp)}${escapeHtml(caveat)}<br>Source: ${escapeHtml(source.label)}</small>
    </a>`;
  }).join("");
}

function openDay(day, days) {
  const bucket = days[day];
  const dialog = document.getElementById("day-dialog");
  document.getElementById("day-title").textContent =
    `${weekdayName(day)} ${day} ${monthLabel(state.month)} — ${defaultCount(bucket)} on the default list`;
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
  search.value = "";
  const paint = () => {
    const defaults = [...bucket.confirmed, ...bucket.reported];
    let html = `<h3 class="group-title">Default list · confirmed and reported</h3>`;
    html += defaults.length ? renderRows(defaults, search.value) : `<p>No confirmed or reported incidents on this day.</p>`;
    html += `<div class="claims-group"><h3 class="group-title">Unconfirmed claims · kept separate</h3>`;
    html += bucket.claimed.length ? renderRows(bucket.claimed, search.value) : `<p>No unconfirmed claims on this day.</p>`;
    html += `</div>`;
    document.getElementById("day-body").innerHTML = html;
  };
  search.oninput = paint;
  paint();
  if (!dialog.open) dialog.showModal();
}

function setMonth(ym) {
  const months = state.data.coverage.months;
  if (!months.includes(ym) || ym === state.month) return;
  state.month = ym;
  loadIncidents().catch((error) => {
    document.getElementById("asof").textContent = `Could not load ${monthLabel(ym)}: ${error.message}`;
  });
}

function render() {
  const incidents = monthIncidents();
  const days = dayBuckets(incidents);
  renderStats(incidents);
  renderMonth(days);
}

function fillCountries() {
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
    loadIncidents().catch((error) => {
      document.getElementById("asof").textContent = `Could not apply that country filter: ${error.message}`;
    });
  });
}

function fillMonths() {
  const select = document.getElementById("month-select");
  for (const month of state.data.coverage.months) {
    const option = document.createElement("option");
    option.value = month;
    option.textContent = monthLabel(month);
    select.appendChild(option);
  }
  select.addEventListener("change", () => setMonth(select.value));
  document.getElementById("prev-month").addEventListener("click", () => {
    const months = state.data.coverage.months;
    setMonth(months[Math.max(0, months.indexOf(state.month) - 1)]);
  });
  document.getElementById("next-month").addEventListener("click", () => {
    const months = state.data.coverage.months;
    setMonth(months[Math.min(months.length - 1, months.indexOf(state.month) + 1)]);
  });
  document.getElementById("day-dialog").addEventListener("click", (event) => {
    if (event.target.id === "day-dialog") event.target.close();
  });
}

async function loadIncidents() {
  const params = new URLSearchParams({ month: state.month });
  if (state.country) params.set("country", state.country);
  const response = await fetch(`/api/incidents?${params}`, { cache: "no-store" });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.message || `incident request failed (${response.status})`);
  state.incidents = payload.incidents;
  render();
}

async function boot() {
  const response = await fetch("/api/bootstrap", { cache: "no-store" });
  const payload = await response.json();
  if (!response.ok || payload.empty) {
    document.getElementById("asof").textContent = payload.message || "D1 has no snapshot yet. The daily update at 8:00am Pacific has not run. A manual refresh can be run on request.";
    return;
  }
  state.data = payload;
  const coverage = state.data.coverage;
  if (!coverage.months.includes(state.month)) state.month = coverage.months.at(-1);
  document.getElementById("asof").textContent =
    `Data as at ${formatAsOf(state.data.generatedAt)} · read from D1 · filtered from Privacy Unpacked and FM CyberSecurity · ${state.data.counts.countries} countries · ${coverage.earliest} to ${coverage.latest}`;
  document.getElementById("hibp-credit").hidden = !state.data.counts.hibp;
  renderCoverage();
  fillCountries();
  fillMonths();
  await loadIncidents();
}

boot().catch((error) => {
  document.getElementById("asof").textContent = `Could not load the calendar snapshot: ${error.message}`;
});
