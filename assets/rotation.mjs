import { MAX_TURNS, clockText, minutes, move, remaining, toggleTimer } from "./turn-model.mjs";

const $ = id => document.getElementById(id);
const { games, text } = JSON.parse($("rotation-data").textContent);
const titles = new Map(games.map(game => [game.id, game]));
const fmt = new Intl.NumberFormat(text.lang);
const storageKey = "poki-ae-rotation-room-v1";

function loadQueue() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
    return Array.isArray(saved) ? saved.filter(turn => titles.has(turn?.id)).slice(0, MAX_TURNS) : [];
  } catch { return []; }
}

let queue = loadQueue().map(({ id, duration }, index) => ({ id, duration: minutes(duration), key: index + 1 }));
let nextKey = queue.length + 1;
let current = null;
let activeKey = null;
let timer = null;
let launchedBy = null;
const clock = $("clock");
const timerLabel = $("time-up");
const pause = $("pause");
const nextButton = $("next");
const player = $("player");
const announce = message => { $("status").textContent = message; };

function button(label, action, data, disabled = false) {
  const node = document.createElement("button");
  node.type = "button";
  node.textContent = label;
  node.dataset.action = action;
  node.disabled = disabled;
  if (data) node.setAttribute("aria-label", label + " " + data);
  return node;
}

function renderQueue() {
  const rows = queue.map((turn, index) => {
    const game = titles.get(turn.id);
    const row = document.createElement("li");
    row.dataset.turn = turn.key;
    const heading = document.createElement("strong");
    heading.dir = "auto";
    heading.textContent = game.title;
    const label = document.createElement("label");
    label.textContent = text.timeField;
    const input = document.createElement("input");
    input.type = "number";
    input.min = 1;
    input.max = 20;
    input.step = 1;
    input.value = turn.duration;
    label.append(input);
    const actions = document.createElement("div");
    actions.className = "entry-actions";
    actions.append(button(text.play, "play", game.title), button(text.up, "up", game.title, index === 0),
      button(text.down, "down", game.title, index === queue.length - 1), button(text.delete, "delete", game.title));
    row.append(heading, label, actions);
    return row;
  });
  $("queue").replaceChildren(...rows);
  $("empty").hidden = queue.length > 0;
  $("copy-order").disabled = !queue.length;
  renderTotals();
}

function renderTotals() {
  const total = queue.reduce((sum, turn) => sum + turn.duration, 0);
  $("turn-count").textContent = fmt.format(queue.length);
  $("total-minutes").textContent = fmt.format(total) + " " + text.minutes;
  const index = queue.findIndex(turn => turn.key === activeKey);
  nextButton.disabled = index === -1 || index === queue.length - 1;
}

function saveQueue() {
  try { localStorage.setItem(storageKey, JSON.stringify(queue.map(({ id, duration }) => ({ id, duration })))); }
  catch { /* The current page can still keep the order in memory. */ }
}

function updateTimer() {
  if (!timer) return;
  const left = remaining(timer, Date.now());
  clock.textContent = clockText(left);
  const expired = left === 0;
  pause.disabled = expired;
  pause.textContent = timer.deadline === null ? text.resume : text.pause;
  if (expired && timerLabel.hidden) {
    timerLabel.hidden = false;
    announce(text.timerEnd);
  }
}

function openGame(game, turn = null, trigger = null) {
  current = game;
  activeKey = turn?.key ?? null;
  launchedBy = trigger ?? launchedBy;
  const left = turn ? turn.duration * 60_000 : 0;
  timer = turn ? { left, deadline: Date.now() + left } : null;
  timerLabel.hidden = true;
  $("timed").hidden = !turn;
  $("playing-title").textContent = game.title;
  $("direct").href = game.url;
  const frame = document.createElement("iframe");
  frame.title = game.title;
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-pointer-lock allow-forms allow-orientation-lock");
  frame.allow = "autoplay; fullscreen; gamepad";
  frame.allowFullscreen = true;
  frame.src = game.url;
  $("frame").replaceChildren(frame);
  player.hidden = false;
  $("playing-title").focus({ preventScroll: true });
  player.scrollIntoView({ block: "start" });
  updateTimer();
  renderTotals();
}

$("stop").addEventListener("click", () => {
  timer = null;
  current = null;
  activeKey = null;
  $("frame").replaceChildren();
  player.hidden = true;
  const target = launchedBy?.isConnected ? launchedBy : $("games").querySelector("input");
  target?.focus();
});

pause.addEventListener("click", () => {
  if (timer) { timer = toggleTimer(timer, Date.now()); updateTimer(); }
});

nextButton.addEventListener("click", () => {
  const index = queue.findIndex(turn => turn.key === activeKey);
  const turn = index < 0 ? null : queue[index + 1];
  if (turn) openGame(titles.get(turn.id), turn);
});

$("queue").addEventListener("change", event => {
  if (!event.target.matches("input")) return;
  const key = Number(event.target.closest("[data-turn]").dataset.turn);
  const turn = queue.find(item => item.key === key);
  if (!turn) return;
  turn.duration = minutes(event.target.value);
  event.target.value = turn.duration;
  saveQueue();
  renderTotals();
});

$("queue").addEventListener("click", event => {
  const control = event.target.closest("[data-action]");
  if (!control) return;
  const key = Number(control.closest("[data-turn]").dataset.turn);
  const index = queue.findIndex(turn => turn.key === key);
  if (index === -1) return;
  const action = control.dataset.action;
  if (action === "play") {
    const turn = queue[index];
    openGame(titles.get(turn.id), turn, control);
    return;
  }
  if (action === "delete") {
    queue.splice(index, 1);
    if (activeKey === key && current) {
      activeKey = null;
      timer = null;
      $("timed").hidden = true;
    }
  } else {
    queue = move(queue, index, index + (action === "up" ? -1 : 1));
  }
  saveQueue();
  renderQueue();
  const nearby = action === "delete" ? queue[Math.min(index, queue.length - 1)]?.key : key;
  const row = nearby === undefined ? null : $("queue").querySelector(`[data-turn="${nearby}"]`);
  (row?.querySelector(`[data-action="${action}"]:not([disabled])`) || row?.querySelector("button") || $("search")).focus();
  announce(action === "delete" ? text.removed : text.moved);
});

const groups = $("groups");
groups.addEventListener("click", event => {
  const action = event.target.closest("[data-add],[data-preview]");
  if (!action) return;
  if (action.dataset.preview) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openGame(titles.get(action.dataset.preview), null, action);
    return;
  }
  if (queue.length >= MAX_TURNS) { announce(text.queueFull); return; }
  queue.push({ id: action.dataset.add, key: nextKey++, duration: 3 });
  saveQueue();
  renderQueue();
  announce(text.added);
});

const search = $("search");
search.closest("label").hidden = false;
search.addEventListener("input", () => {
  const query = search.value.trim().toLowerCase();
  let matches = 0;
  for (const group of groups.querySelectorAll("details")) {
    let groupMatches = 0;
    for (const card of group.querySelectorAll("[data-game]")) {
      const shown = card.dataset.title.includes(query);
      card.hidden = !shown;
      groupMatches += Number(shown);
    }
    group.hidden = groupMatches === 0;
    group.open = Boolean(query) && groupMatches > 0;
    matches += groupMatches;
  }
  $("no-results").hidden = matches > 0;
});

$("copy-order").addEventListener("click", async () => {
  const lines = queue.map((turn, index) =>
    `${fmt.format(index + 1)}. ${titles.get(turn.id).title} · ${fmt.format(turn.duration)} ${text.minutes}`);
  const value = lines.join("\n");
  try {
    await navigator.clipboard.writeText(value);
    $("copy-fallback").hidden = true;
    announce(text.copyOk);
  } catch {
    const field = $("copy-fallback");
    field.hidden = false;
    field.value = value;
    field.focus();
    field.select();
    announce(text.copyHelp);
  }
});

renderQueue();
setInterval(updateTimer, 250);
