// Items are drawn in the same 549×549 space as assets/base.png.
// "back" paints behind the ginseng. "front" paints on top.
// To add a look: put an SVG in assets/items and add one entry here.

const SLOTS = ["head", "clothes", "decor"];
const SLOT_NAME = { head: "頭飾", clothes: "服飾", decor: "裝飾" };
const BASE = "assets/base.png";

const CATALOG = {
  head: [
    { id: "none", name: "無" },
    { id: "flowers", name: "花冠", front: "assets/items/flowers.svg" },
    { id: "ribbon", name: "紅絲帶", front: "assets/items/ribbon.svg" },
    { id: "hat", name: "斗笠", back: "assets/items/hat.svg" },
    { id: "crown", name: "小皇冠", front: "assets/items/crown.svg" },
    { id: "star", name: "星星髮夾", front: "assets/items/star.svg" },
  ],
  clothes: [
    { id: "none", name: "無" },
    { id: "cape", name: "紅披風", back: "assets/items/cape-back.svg", front: "assets/items/cape-front.svg" },
    { id: "scarf", name: "圍巾", front: "assets/items/scarf.svg" },
    { id: "vest", name: "短背心", front: "assets/items/vest.svg" },
    { id: "robe", name: "藍法袍", front: "assets/items/robe.svg" },
    { id: "kerchief", name: "黃領巾", front: "assets/items/kerchief.svg" },
  ],
  decor: [
    { id: "none", name: "無" },
    { id: "beads", name: "念珠", front: "assets/items/beads.svg" },
    { id: "necklace", name: "項鍊", front: "assets/items/necklace.svg" },
    { id: "bell", name: "金鈴", front: "assets/items/bell.svg" },
    { id: "blush", name: "腮紅", front: "assets/items/blush.svg" },
    { id: "brooch", name: "胸花", front: "assets/items/brooch.svg" },
  ],
};

const BG_COLOR = {
  white: "#ffffff",
  black: "#000000",
  green: "#2f9e44",
  clear: null,
};
const BG_NAME = { white: "白", black: "黑", green: "綠", clear: "透明" };

const state = { head: "none", clothes: "none", decor: "none", bg: "white" };
const images = new Map();

const preview = document.querySelector("#preview");
const combo = document.querySelector("#combo");
const pickers = document.querySelector("#pickers");
const randomAllButton = document.querySelector("#random-all");
const clearButton = document.querySelector("#clear");
const downloadButton = document.querySelector("#download");

function findItem(slot, id) {
  return CATALOG[slot].find((entry) => entry.id === id);
}

function current(slot) {
  return findItem(slot, state[slot]);
}

function assetUrls() {
  const urls = [BASE];
  for (const slot of SLOTS) {
    for (const entry of CATALOG[slot]) {
      if (entry.back) urls.push(entry.back);
      if (entry.front) urls.push(entry.front);
    }
  }
  return urls;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(src));
    image.src = src;
  });
}

function draw(ctx, selection) {
  const size = ctx.canvas.width;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.clearRect(0, 0, size, size);
  const background = BG_COLOR[state.bg];
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, size, size);
  }

  const order = [
    ["clothes", "back"],
    ["head", "back"],
    ["base", "base"],
    ["clothes", "front"],
    ["head", "front"],
    ["decor", "front"],
  ];

  for (const [slot, layer] of order) {
    const src = slot === "base" ? BASE : findItem(slot, selection[slot])[layer];
    if (!src) continue;
    ctx.drawImage(images.get(src), 0, 0, size, size);
  }
}

function selectionLabel(selection) {
  const names = SLOTS.map((slot) => findItem(slot, selection[slot]).name);
  if (names.every((name) => name === "無")) return "只有人蔘";
  return names.join(" · ");
}

function paintPreview() {
  draw(preview.getContext("2d"), state);
  combo.textContent = selectionLabel(state);
  for (const slot of SLOTS) {
    for (const button of pickers.querySelectorAll(`[data-slot="${slot}"]`)) {
      button.setAttribute("aria-pressed", String(button.dataset.id === state[slot]));
    }
  }
  for (const button of document.querySelectorAll(".bg-option")) {
    button.setAttribute("aria-pressed", String(button.dataset.bg === state.bg));
  }
  const params = new URLSearchParams();
  for (const slot of SLOTS) params.set(slot, state[slot]);
  params.set("bg", state.bg);
  history.replaceState(null, "", `#${params.toString()}`);
}

function readHash() {
  const params = new URLSearchParams(location.hash.replace(/^#/, ""));
  for (const slot of SLOTS) {
    const id = params.get(slot);
    if (id && findItem(slot, id)) state[slot] = id;
  }
  if (BG_COLOR[params.get("bg")] !== undefined) state.bg = params.get("bg");
}

function pickRandom(slot, allowNone) {
  const list = CATALOG[slot].filter((entry) => allowNone || entry.id !== "none");
  let next = state[slot];
  for (let attempt = 0; attempt < 6 && next === state[slot]; attempt += 1) {
    next = list[Math.floor(Math.random() * list.length)].id;
  }
  state[slot] = next;
}

function randomOutfit() {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    for (const slot of SLOTS) pickRandom(slot, true);
    const empty = SLOTS.filter((slot) => state[slot] === "none").length;
    if (empty < 2) break;
  }
  paintPreview();
}

function buildPickers() {
  for (const slot of SLOTS) {
    const group = document.createElement("div");
    group.className = "group";

    const bar = document.createElement("div");
    bar.className = "group-bar";
    const title = document.createElement("h2");
    title.textContent = SLOT_NAME[slot];
    const dice = document.createElement("button");
    dice.type = "button";
    dice.className = "text-btn";
    dice.textContent = "隨機這項";
    dice.disabled = true;
    dice.addEventListener("click", () => {
      pickRandom(slot, true);
      paintPreview();
    });
    bar.append(title, dice);

    const options = document.createElement("div");
    options.className = "options";
    for (const entry of CATALOG[slot]) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "option";
      button.dataset.slot = slot;
      button.dataset.id = entry.id;
      button.disabled = true;
      button.setAttribute("aria-pressed", "false");
      const thumb = document.createElement("canvas");
      thumb.width = 160;
      thumb.height = 160;
      thumb.setAttribute("aria-hidden", "true");
      const label = document.createElement("span");
      label.textContent = entry.name;
      button.append(thumb, label);
      button.addEventListener("click", () => {
        state[slot] = entry.id;
        paintPreview();
      });
      options.append(button);
    }

    group.append(bar, options);
    pickers.append(group);
  }
}

function paintThumbs() {
  for (const button of pickers.querySelectorAll(".option")) {
    const selection = { head: "none", clothes: "none", decor: "none" };
    selection[button.dataset.slot] = button.dataset.id;
    draw(button.querySelector("canvas").getContext("2d"), selection);
  }
}

function download() {
  const out = document.createElement("canvas");
  out.width = 400;
  out.height = 400;
  draw(out.getContext("2d"), state);
  const link = document.createElement("a");
  const names = SLOTS.map((slot) => current(slot).name);
  link.download = `人蔘-${names.join("-")}-${BG_NAME[state.bg]}.png`;
  link.href = out.toDataURL("image/png");
  link.click();
}

function enableControls() {
  for (const button of document.querySelectorAll("button")) button.disabled = false;
}

buildPickers();
readHash();

randomAllButton.addEventListener("click", randomOutfit);
clearButton.addEventListener("click", () => {
  for (const slot of SLOTS) state[slot] = "none";
  paintPreview();
});
downloadButton.addEventListener("click", download);

for (const button of document.querySelectorAll(".bg-option")) {
  button.addEventListener("click", () => {
    state.bg = button.dataset.bg;
    paintThumbs();
    paintPreview();
  });
}

Promise.all(assetUrls().map(async (src) => images.set(src, await loadImage(src))))
  .then(() => {
    paintThumbs();
    paintPreview();
    enableControls();
  })
  .catch(() => {
    combo.textContent = "圖沒有載入，重新整理再試一次。";
  });

const themeKey = "ginseng_theme";
const themeToggle = document.querySelector("#themeToggle");

function applyTheme(theme) {
  const next = theme === "dark" ? "dark" : "light";
  if (next === "dark") document.documentElement.setAttribute("data-theme", "dark");
  else document.documentElement.removeAttribute("data-theme");
  try {
    localStorage.setItem(themeKey, next);
  } catch (e) {}
  const isDark = next === "dark";
  themeToggle.textContent = isDark ? "白天模式" : "黑夜模式";
  themeToggle.setAttribute("aria-pressed", String(isDark));
}

applyTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light");
themeToggle.addEventListener("click", () => {
  const cur = document.documentElement.getAttribute("data-theme");
  applyTheme(cur === "dark" ? "light" : "dark");
});

function bindCollapse(section) {
  const head = section.querySelector(".credits-head");
  const button = section.querySelector(".credits-toggle");
  head.addEventListener("click", (event) => {
    if (event.target.closest("a")) return;
    const collapsed = !section.classList.contains("is-collapsed");
    section.classList.toggle("is-collapsed", collapsed);
    button.textContent = collapsed ? "展開" : "收合";
    button.setAttribute("aria-expanded", String(!collapsed));
  });
}

for (const section of document.querySelectorAll(".credits")) bindCollapse(section);

const HISTORY = [
  { tag: "目前", note: "黑夜模式，以及製作名單、歷史版本" },
  { tag: "產生器", note: "這張人蔘當底。頭飾、服飾、裝飾可選或隨機，下載 400×400" },
];
const pinKey = "ginseng_pinned_version";
const historyList = document.querySelector("#historyVersionList");
const historyStatus = document.querySelector("#historyStatus");
let pinned = "";
try {
  pinned = localStorage.getItem(pinKey) || "";
} catch (e) {}

function renderHistory() {
  historyList.replaceChildren();
  for (const item of HISTORY) {
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    const tag = document.createElement("span");
    tag.className = "history-tag";
    tag.textContent = item.tag;
    const note = document.createElement("span");
    note.className = "history-note";
    note.textContent = item.note;
    button.append(tag, note);
    if (item.tag === pinned) button.classList.add("is-selected");
    button.addEventListener("click", () => {
      pinned = item.tag;
      try {
        localStorage.setItem(pinKey, item.tag);
      } catch (e) {}
      renderHistory();
      historyStatus.textContent = `已選擇 ${item.tag}，自動更新已關。`;
      setAutoUpdate(false);
    });
    li.append(button);
    historyList.append(li);
  }
}

renderHistory();

const APP_VERSION = "v1.0.0";
const autoUpdateKey = "ginseng_auto_update";
const RELEASES_API = "https://api.github.com/repos/cccsdxtw/Ginseng_Generator/releases?per_page=20";
const autoUpdateCheck = document.querySelector("#autoUpdateCheck");
const checkUpdateBtn = document.querySelector("#checkUpdateBtn");
const versionStatus = document.querySelector("#versionStatus");
const applyBtn = document.querySelector("#applyBtn");
let applyTimer = 0;
let checking = false;

function parseVer(tag) {
  const match = String(tag || "").trim().replace(/^v/i, "").match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function cmpVer(a, b) {
  for (let i = 0; i < 3; i += 1) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

function renderVersionStatus(text, kind) {
  versionStatus.textContent = text;
  versionStatus.classList.toggle("is-ok", kind === "ok");
  versionStatus.classList.toggle("is-warn", kind === "warn");
}

function autoUpdateSavedOn() {
  let saved = "1";
  try {
    saved = localStorage.getItem(autoUpdateKey) ?? "1";
  } catch (e) {}
  return saved !== "0" && saved !== "off";
}

function setAutoUpdate(on) {
  autoUpdateCheck.checked = on;
  try {
    localStorage.setItem(autoUpdateKey, on ? "1" : "0");
  } catch (e) {}
  if (!on) renderVersionStatus(`本機 ${APP_VERSION} · 自動更新已關，仍可按「檢查更新」`);
}

async function checkLatestVersion() {
  if (checking) return;
  checking = true;
  checkUpdateBtn.disabled = true;
  renderVersionStatus("檢查中…");
  try {
    const response = await fetch(RELEASES_API, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!response.ok) throw new Error(String(response.status));
    const data = await response.json();
    const local = parseVer(APP_VERSION);
    const newer = (Array.isArray(data) ? data : []).find((release) => {
      if (!release || release.draft || release.prerelease) return false;
      const remote = parseVer(release.tag_name);
      return remote && local && cmpVer(remote, local) > 0;
    });
    if (newer) renderVersionStatus(`有新版本 ${newer.tag_name}`, "warn");
    else renderVersionStatus(`已跟上最新 ${APP_VERSION}`, "ok");
  } catch (e) {
    renderVersionStatus(`本機 ${APP_VERSION} · 檢查失敗（可稍後再試）`, "warn");
  } finally {
    checking = false;
    checkUpdateBtn.disabled = false;
  }
}

setAutoUpdate(autoUpdateSavedOn());
if (autoUpdateCheck.checked) checkLatestVersion();
autoUpdateCheck.addEventListener("change", () => {
  setAutoUpdate(autoUpdateCheck.checked);
  if (autoUpdateCheck.checked) checkLatestVersion();
});
checkUpdateBtn.addEventListener("click", () => checkLatestVersion());
applyBtn.addEventListener("click", () => {
  clearTimeout(applyTimer);
  applyBtn.textContent = "已確認";
  applyTimer = setTimeout(() => {
    applyBtn.textContent = "確定";
  }, 1200);
});
