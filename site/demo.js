// A small stand-in for the app's main window, using sample accounts.
const HOUR = 3600;

const NAMES = { claude: "Claude", chatgpt: "ChatGPT", gemini: "Gemini" };
const COOLDOWN = { claude: 5 * HOUR, chatgpt: 3 * HOUR, gemini: 6 * HOUR };

const account = (name, where, left = 0, total = 5 * HOUR) => ({ name, where, left, total, usedAt: 0 });

function sample() {
  return {
    claude: {
      current: 1,
      accounts: [
        account("Coursework", "Brave, Profile 2"),
        account("Daily chat", "Brave, Profile 3", 2.25 * HOUR),
        account("Side projects", "Edge, ai-work"),
        account("Exam prep", "Edge, Profile 1", 41 * 60),
      ],
    },
    chatgpt: {
      current: 0,
      accounts: [
        account("Study", "Brave, Profile 2"),
        account("Personal", "Brave, Profile 3"),
        account("Work", "Chrome, Work", 4.1 * HOUR),
        account("Spare", "Firefox, spare"),
      ],
    },
    gemini: {
      current: 0,
      accounts: [
        account("Study", "Edge, Profile 1"),
        account("Personal", "Brave, Profile 3", 1.3 * HOUR, 6 * HOUR),
        account("Research", "Chrome, Research"),
        account("Lab", "Firefox, lab", 3.5 * HOUR, 6 * HOUR),
      ],
    },
  };
}

const $ = (id) => document.getElementById(id);
const demo = $("demo");
const track = $("track");
const list = $("stones");
const svg = track.querySelector("svg");
const dot = $("dot");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

let data = sample();
let provider = "claude";
let flight = null;
let touched = false;

const state = () => data[provider];

function duration(seconds) {
  const minutes = Math.ceil(seconds / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
}

function clock(seconds) {
  return new Date(Date.now() + seconds * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

/** The ready account used longest ago, other than the one in use. */
function nextUp() {
  const { accounts, current } = state();
  const ready = accounts
    .map((a, i) => ({ a, i }))
    .filter(({ a, i }) => i !== current && a.left <= 0)
    .sort((x, y) => x.a.usedAt - y.a.usedAt || ((x.i - current + 4) % 4) - ((y.i - current + 4) % 4));
  return ready.length ? ready[0].i : null;
}

const CHECK = `<svg class="check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>`;

function stoneMarkup(a) {
  if (a.left <= 0) return `${CHECK}<strong>Ready</strong>`;
  return `<span class="face"><strong>${duration(a.left)}</strong><small>back ${clock(a.left)}</small></span>`;
}

function buildStones() {
  list.replaceChildren(
    ...state().accounts.map((a, i) => {
      const item = document.createElement("li");
      item.innerHTML = `
        <button type="button" class="stone" data-index="${i}"></button>
        <span class="stone-name">${a.name}</span>
        <span class="stone-where">${a.where}</span>`;
      return item;
    }),
  );
  render();
  drawPath();
}

function render() {
  const { accounts, current } = state();
  const next = nextUp();

  list.querySelectorAll(".stone").forEach((stone, i) => {
    const a = accounts[i];
    const ready = a.left <= 0;
    const badge =
      i === current ? `<span class="badge">In use</span>` : i === next ? `<span class="badge next">Next up</span>` : "";
    stone.className = `stone ${ready ? "ready" : "resting"}`;
    stone.style.setProperty("--progress", `${(1 - a.left / a.total) * 360}deg`);
    stone.innerHTML = badge + stoneMarkup(a);
    stone.setAttribute("aria-label", `${a.name}: ${ready ? "ready" : `resting, ${duration(a.left)} left`}`);
  });

  const readyCount = accounts.filter((a) => a.left <= 0).length;
  $("demo-count").textContent = `${readyCount} of ${accounts.length} ${NAMES[provider]} accounts ready`;
  renderDock(next);
}

function renderDock(next) {
  const { accounts, current } = state();
  const active = accounts[current];
  let title;
  let detail;

  if (active.left > 0) {
    title = `${active.name} hit its limit`;
    detail = `Back at ${clock(active.left)}.`;
  } else {
    title = `You're on ${active.name}`;
    detail = "Press Limit hit when the provider tells you to stop.";
  }
  if (next === null && active.left > 0) {
    const soonest = Math.min(...accounts.map((a) => a.left));
    detail = `Everything is resting. The first one is back in ${duration(soonest)}.`;
  }

  // Only rewrite on change, so screen readers aren't told the same thing every second.
  if ($("dock-title").textContent !== title) $("dock-title").textContent = title;
  if ($("dock-detail").textContent !== detail) $("dock-detail").textContent = detail;

  const hop = $("hop");
  hop.disabled = next === null || flight !== null;
  hop.textContent = next === null ? "Nothing to hop to" : `Hop to ${accounts[next].name}`;
  $("limit").disabled = active.left > 0 || flight !== null;
}

function centers() {
  const origin = track.getBoundingClientRect();
  // Measure the list items, which don't move on hover.
  return [...list.children].map((item) => {
    const box = item.getBoundingClientRect();
    const stone = item.firstElementChild;
    return {
      x: box.left - origin.left + box.width / 2,
      y: box.top - origin.top + stone.offsetHeight / 2,
      r: stone.offsetWidth / 2,
    };
  });
}

function drawPath() {
  const points = centers();
  svg.innerHTML = points
    .slice(1)
    .map((b, i) => {
      const a = points[i];
      const x1 = a.x + a.r + 16;
      const x2 = b.x - b.r - 16;
      const mid = (x2 - x1) / 2;
      return `<path d="M${x1} ${a.y} C ${x1 + mid} ${a.y}, ${x2 - mid} ${b.y}, ${x2} ${b.y}"/>`;
    })
    .join("");
}

function arrive(index) {
  state().current = index;
  state().accounts[index].usedAt = Date.now();
  flight = null;
  dot.classList.remove("flying");
  render();
}

/** The logo's arc: the dot leaves one stone and lands on the next. */
function hopTo(index) {
  const from = centers()[state().current];
  const to = centers()[index];
  if (reducedMotion.matches) return arrive(index);

  const start = performance.now();
  const length = 620;
  const lift = Math.min(from.y, to.y) - from.r - 70;
  dot.classList.add("flying");

  const step = (time) => {
    const t = Math.min((time - start) / length, 1);
    const e = t * t * (3 - 2 * t);
    const x = from.x + (to.x - from.x) * e;
    const top = (v) => v - from.r;
    const y = (1 - e) ** 2 * top(from.y) + 2 * (1 - e) * e * lift + e ** 2 * (to.y - to.r);
    dot.style.transform = `translate(${x}px, ${y}px)`;
    if (t < 1) flight = requestAnimationFrame(step);
    else arrive(index);
  };
  flight = requestAnimationFrame(step);
  render();
}

function cancelFlight() {
  if (flight !== null) cancelAnimationFrame(flight);
  flight = null;
  dot.classList.remove("flying");
}

list.addEventListener("click", (event) => {
  const stone = event.target.closest(".stone");
  if (!stone || flight !== null) return;
  touched = true;
  const index = Number(stone.dataset.index);
  const a = state().accounts[index];
  if (a.left > 0) {
    $("dock-title").textContent = `${a.name} is still resting`;
    $("dock-detail").textContent = `Back at ${clock(a.left)}.`;
  } else if (index !== state().current) {
    hopTo(index);
  }
});

$("hop").addEventListener("click", () => {
  touched = true;
  const next = nextUp();
  if (next !== null) hopTo(next);
});

$("limit").addEventListener("click", () => {
  touched = true;
  const active = state().accounts[state().current];
  active.total = COOLDOWN[provider];
  active.left = active.total;
  render();
});

$("reset").addEventListener("click", () => {
  touched = true;
  cancelFlight();
  data = sample();
  buildStones();
});

document.querySelector(".providers").addEventListener("click", (event) => {
  const button = event.target.closest("[data-pick]");
  if (!button) return;
  touched = true;
  cancelFlight();
  provider = button.dataset.pick;
  demo.dataset.provider = provider;
  document.querySelectorAll("[data-pick]").forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
  buildStones();
});

$("copy-sha").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  try {
    await navigator.clipboard.writeText($("sha").textContent);
    button.textContent = "Checksum copied";
  } catch {
    getSelection().selectAllChildren($("sha"));
    button.textContent = "Selected, press Ctrl + C";
  }
  setTimeout(() => (button.textContent = "Copy checksum"), 2500);
});

setInterval(() => {
  for (const group of Object.values(data)) {
    for (const a of group.accounts) if (a.left > 0) a.left -= 1;
  }
  // Rebuilding stone contents only when the text changes keeps focus and hover steady.
  const shown = [...list.querySelectorAll(".stone")];
  const changed = state().accounts.some((a, i) => {
    const label = shown[i].querySelector(".face strong");
    return label ? a.left <= 0 || label.textContent !== duration(a.left) : a.left > 0;
  });
  if (changed) render();
}, 1000);

new ResizeObserver(drawPath).observe(track);
buildStones();
document.fonts.ready.then(drawPath);

// One hop on arrival shows the idea, unless the visitor got there first.
setTimeout(() => {
  if (!touched && !reducedMotion.matches) hopTo(2);
}, 1400);
