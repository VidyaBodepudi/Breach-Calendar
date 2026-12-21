const COLOURS = ["red", "green", "gold", "purple", "teal"];
const STATUS_ORDER = ["confirmed", "reported", "claimed"];

const state = {
  data: null,
  country: "",
  today: utcDay(),
  openDays: new Set(),
};

function utcDay(date = new Date()) {
  return date.getUTCMonth() === 11 && date.getUTCFullYear() === 2026
    ? date.getUTCDate()
    : date.getUTCFullYear() > 2026 || (date.getUTCFullYear() === 2026 && date.getUTCMonth() > 11)
      ? 31
      : 0;
}

function unlocked(day) {
  return state.today >= day;
}

function countryMatch(incident) {
  return !state.country || incident.countries.includes(state.country);
}

function visibleIncidents() {
  return state.data.incidents.filter(countryMatch);
}

function dayBuckets(incidents) {
  const days = {};
  for (let day = 1; day <= 25; day += 1) {
    days[day] = { confirmed: [], reported: [], claimed: [] };
  }
  for (const incident of incidents) {
    if (incident.day >= 1 && incident.day <= 25) {
      days[incident.day][incident.status].push(incident);
    }
  }
  for (const day of Object.values(days)) {
    for (const status of STATUS_ORDER) {
      day[status].sort((a, b) => a.org.localeCompare(b.org, "en"));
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

function peopleLabel(incident) {
  if (!incident.people) return "";
  const unit = incident.peopleUnit ? ` ${incident.peopleUnit}` : " people";
  return ` · ~${Number(incident.people).toLocaleString("en")} ${unit.trim()}`;
}

function countryLabel(incident) {
  return incident.countryNames.join(", ");
}

function jokeFor(day, bucket) {
  const total = defaultCount(bucket);
  const claims = bucket.claimed.length;
  if (total === 0 && claims === 0) {
    return "Nothing recorded — a silent night. The Grinch checked the hook twice.";
  }
  if (total === 0) {
    return `No confirmed or reported rows today, but ${claims} unconfirmed claim${claims === 1 ? "" : "s"} stayed in the side pocket.`;
  }
  if (total === 1) {
    return "One lonely incident. Even the Grinch took the day to warm up.";
  }
  if (total >= 80) {
    return `${total} default-list incidents on ${day} December. The Grinch needed a second sleigh and a spreadsheet.`;
  }
  return `${total} confirmed or reported incidents on ${day} December, with claims kept on their own shelf.`;
}

function renderLights() {
  const lights = document.getElementById("lights");
  const palette = ["#f0c14b", "#ff6b5a", "#7ddea0", "#7db7ff"];
  lights.innerHTML = Array.from({ length: 24 }, (_, i) => {
    const colour = palette[i % palette.length];
    return `<span style="background:${colour}; animation-delay:${(i % 6) * 0.15}s"></span>`;
  }).join("");
}

function renderStats(incidents, days) {
  const defaults = incidents.filter((item) => item.status !== "claimed");
  const todayBucket = days[Math.min(Math.max(state.today, 1), 25)] || {
    confirmed: [],
    reported: [],
    claimed: [],
  };
  const todayOpen = state.today >= 1 && state.today <= 25;
  const todayDefault = todayOpen ? defaultCount(todayBucket) : 0;
  document.getElementById("stats").innerHTML = `
    <div class="stat"><b>🎁 ${defaults.length}</b><span>December default list so far</span></div>
    <div class="stat"><b>✅ ${defaults.filter((i) => i.status === "confirmed").length}</b><span>confirmed</span></div>
    <div class="stat"><b>📰 ${defaults.filter((i) => i.status === "reported").length}</b><span>reported</span></div>
    <div class="stat"><b>❓ ${incidents.filter((i) => i.status === "claimed").length}</b><span>unconfirmed claims</span></div>
    <div class="stat"><b>🎄 ${todayOpen ? `${state.today} Dec` : "UTC"}</b><span>${
      todayOpen
        ? `door ${Math.min(state.today, 25)} today · ${todayDefault} on the default list`
        : "doors open from 1 December UTC"
    }</span></div>
  `;
}

function renderChart(days) {
  const max = Math.max(
    1,
    ...Object.values(days).map((bucket) => defaultCount(bucket) + bucket.claimed.length),
  );
  document.getElementById("chart").innerHTML = Array.from({ length: 25 }, (_, i) => {
    const day = i + 1;
    const bucket = days[day];
    if (!unlocked(day)) {
      return `<div class="bar" title="${day} Dec: door not open yet"><span class="count"></span><div class="stack locked"></div><span class="day">${day}</span></div>`;
    }
    const total = defaultCount(bucket) + bucket.claimed.length;
    const height = Math.max(6, Math.round((total / max) * 110));
    const parts = STATUS_ORDER.map((status) => {
      const n = bucket[status].length;
      if (!n) return "";
      const h = Math.max(3, Math.round((n / Math.max(total, 1)) * height));
      return `<i class="${status}" style="height:${h}px"></i>`;
    }).join("");
    return `<div class="bar" title="${day} Dec: ${defaultCount(bucket)} default, ${bucket.claimed.length} claims"><span class="count">${total || ""}</span><div class="stack" style="height:${height}px">${parts}</div><span class="day">${day}</span></div>`;
  }).join("");
}

function doorLabel(day, bucket) {
  if (!unlocked(day)) return `🔒 ${day} Dec`;
  if (state.openDays.has(day)) {
    const n = defaultCount(bucket);
    return `${n} incident${n === 1 ? "" : "s"}`;
  }
  return day === 25 ? "The Grinch is guarding Christmas Day…" : "tap to open 🎁";
}

function renderDoors(days) {
  const root = document.getElementById("doors");
  root.innerHTML = "";
  for (let day = 1; day <= 24; day += 1) {
    const button = document.createElement("button");
    const bucket = days[day];
    button.className = `door ${COLOURS[(day - 1) % COLOURS.length]}`;
    if (state.today === day) button.classList.add("today");
    if (!unlocked(day)) button.classList.add("locked");
    if (state.openDays.has(day)) button.classList.add("open");
    button.type = "button";
    button.dataset.day = String(day);
    button.innerHTML = `<span class="door-num">${day}</span><span class="door-tag">${doorLabel(day, bucket)}</span>`;
    button.addEventListener("click", () => onDoor(day, button, bucket));
    root.appendChild(button);
  }

  const grinch = document.createElement("button");
  grinch.type = "button";
  grinch.className = "door grinch";
  grinch.dataset.day = "25";
  if (state.today === 25) grinch.classList.add("today");
  if (!unlocked(25)) grinch.classList.add("locked");
  if (state.openDays.has(25)) grinch.classList.add("open");
  grinch.innerHTML = `
    <svg class="grinch-art" viewBox="0 0 120 120" aria-hidden="true">
      <ellipse cx="60" cy="78" rx="34" ry="28" fill="#6fbf4a"/>
      <circle cx="60" cy="48" r="26" fill="#7dcc55"/>
      <polygon points="60,8 72,34 48,34" fill="#d64545"/>
      <circle cx="60" cy="8" r="6" fill="#f6efe2"/>
      <circle cx="50" cy="46" r="4" fill="#1d2a24"/>
      <circle cx="70" cy="46" r="4" fill="#1d2a24"/>
      <path d="M48 60 Q60 70 74 58" stroke="#1d2a24" stroke-width="3" fill="none"/>
      <circle cx="92" cy="58" r="10" fill="#f0c14b"/>
      <text x="92" y="62" text-anchor="middle" font-size="12" font-family="Fredoka, sans-serif">?</text>
    </svg>
    <span class="grinch-copy">
      <strong>25</strong>
      Who's been naughty? 🤔
      <span class="door-tag">${doorLabel(25, days[25])}</span>
    </span>
  `;
  grinch.addEventListener("click", () => onDoor(25, grinch, days[25]));
  root.appendChild(grinch);
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.hidden = false;
  toast.textContent = message;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => {
    toast.hidden = true;
  }, 2600);
}

function onDoor(day, button, bucket) {
  if (!unlocked(day)) {
    button.classList.remove("shake");
    void button.offsetWidth;
    button.classList.add("shake");
    showToast(
      day === 25
        ? "🎄 Who's been naughty? The Grinch door opens on Christmas Day."
        : `🔒 No peeking! Door ${day} opens on ${day} December.`,
    );
    return;
  }
  state.openDays.add(day);
  button.classList.add("open");
  button.querySelector(".door-tag").textContent = doorLabel(day, bucket);
  openDialog(day, bucket);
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
  if (!filtered.length) {
    return `<p>Nothing in this group matches that search.</p>`;
  }
  return filtered
    .map((incident) => {
      const source = sourceLink(incident);
      const hibp = incident.hibp ? " · includes Have I Been Pwned" : "";
      const caveat = incident.caveat ? ` · ${incident.caveat}` : "";
      const dateNote =
        incident.dateRule === "happened-or-public"
          ? " · FM happened-or-public date"
          : " · first reported date";
      return `<a class="row" href="${source.url}" target="_blank" rel="noopener noreferrer">
        <strong>${incident.org}</strong>
        <span class="pill ${incident.status}">${incident.status}</span>
        <small>${countryLabel(incident)}${peopleLabel(incident)}${dateNote}${hibp}${caveat}<br />Source: ${source.label}</small>
      </a>`;
    })
    .join("");
}

function openDialog(day, bucket) {
  const dialog = document.getElementById("door-dialog");
  const total = defaultCount(bucket);
  document.getElementById("dialog-title").textContent =
    `${day} December — ${total} on the default list`;
  document.getElementById("dialog-joke").textContent = jokeFor(day, bucket);
  document.getElementById("dialog-badges").innerHTML = `
    <span class="badge confirmed">✅ ${bucket.confirmed.length} confirmed</span>
    <span class="badge reported">📰 ${bucket.reported.length} reported</span>
    <span class="badge claimed">❓ ${bucket.claimed.length} unconfirmed claims</span>
  `;
  const search = document.getElementById("dialog-search");
  search.value = "";
  const paint = () => {
    const query = search.value;
    const defaults = [...bucket.confirmed, ...bucket.reported];
    let html = "";
    if (!defaults.length && !bucket.claimed.length) {
      html = `<p>Nothing recorded — a silent night. 🌙</p>`;
    } else {
      html += `<h3 class="group-title">Default list · confirmed and reported</h3>`;
      html += defaults.length
        ? renderRows(defaults, query)
        : `<p>No confirmed or reported incidents on this door.</p>`;
      html += `<h3 class="group-title">Unconfirmed claims · kept separate</h3>`;
      html += bucket.claimed.length
        ? renderRows(bucket.claimed, query)
        : `<p>No unconfirmed claims on this door.</p>`;
    }
    document.getElementById("dialog-body").innerHTML = html;
  };
  search.oninput = paint;
  paint();
  dialog.showModal();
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
    const note = document.getElementById("filter-note");
    note.textContent = state.country
      ? `Showing ${select.options[select.selectedIndex].text} only.`
      : "Showing every country in the filtered snapshot.";
    render();
  });
}

function render() {
  const incidents = visibleIncidents();
  const days = dayBuckets(incidents);
  renderStats(incidents, days);
  renderChart(days);
  renderDoors(days);
}

async function boot() {
  renderLights();
  const response = await fetch("data/calendar.json");
  state.data = await response.json();
  document.getElementById("asof").textContent =
    `Data as at ${formatAsOf(state.data.generatedAt)} · filtered from Privacy Unpacked and FM CyberSecurity · ${state.data.counts.countries} countries`;
  document.getElementById("hibp-credit").hidden = !state.data.counts.hibp;
  fillCountries();
  render();
}

boot().catch((error) => {
  document.getElementById("asof").textContent = `Could not load the calendar snapshot: ${error.message}`;
});
