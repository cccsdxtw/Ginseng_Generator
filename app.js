// Layers use the same 549×549 frame as assets/base.png.
// Drop SVG, PNG, or JPG into assets/頭飾, assets/服飾, or assets/裝飾.
// The same folders inside the shared Google Drive library are listed too.
// The button label is the filename. 名稱.back.png is painted behind the ginseng;
// 名稱.front.png is painted on top. A file without .back/.front is painted on top.

const SLOTS = ["head", "clothes", "decor"];
const SLOT_NAME = { head: "頭飾", clothes: "服飾", decor: "裝飾" };
const SLOT_DIR = { head: "assets/頭飾", clothes: "assets/服飾", decor: "assets/裝飾" };
const BASE = "assets/base.png";
const CATALOG = { head: [], clothes: [], decor: [] };
const LAYER_RE = /^(.*)\.(back|front)\.(svg|png|jpe?g)$/i;
const PLAIN_RE = /^(.*)\.(svg|png|jpe?g)$/i;

function parseFile(file) {
  const layered = file.match(LAYER_RE);
  if (layered) {
    return { stem: layered[1], layer: layered[2].toLowerCase(), ext: layered[3].toLowerCase() };
  }
  const plain = file.match(PLAIN_RE);
  if (!plain) return null;
  return { stem: plain[1], layer: "front", ext: plain[2].toLowerCase() };
}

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

function fileUrl(folder, filename) {
  return `${folder}/${encodeURIComponent(filename)}`;
}

function filesFromListing(html) {
  const found = new Set();
  for (const match of html.matchAll(/href="([^"]+)"/gi)) {
    let href = match[1].split("?")[0].split("#")[0];
    try {
      href = decodeURIComponent(href);
    } catch (e) {}
    const name = href.split("/").filter(Boolean).pop();
    if (!name || name === ".." || href.endsWith("/")) continue;
    if (parseFile(name)) found.add(name);
  }
  return [...found];
}

async function listFilesFromGitHub(folder) {
  const path = folder.split("/").map((part) => encodeURIComponent(part)).join("/");
  const response = await fetch(`https://api.github.com/repos/cccsdxtw/Ginseng_Generator/contents/${path}?ref=main`);
  if (!response.ok) throw new Error(folder);
  const entries = await response.json();
  if (!Array.isArray(entries)) throw new Error(folder);
  return entries.filter((entry) => entry.type === "file" && parseFile(entry.name)).map((entry) => entry.name);
}

async function listFiles(folder) {
  try {
    const response = await fetch(`${folder}/`);
    if (response.ok) {
      const html = await response.text();
      if (/Directory listing|Index of/i.test(html)) return filesFromListing(html);
    }
  } catch (e) {}
  return listFilesFromGitHub(folder);
}

function collectItems(entries) {
  const groups = new Map();
  for (const entry of entries) {
    const parsed = parseFile(entry.name);
    if (!parsed) continue;
    const name = `${parsed.stem}.${parsed.ext}`;
    if (!groups.has(name)) groups.set(name, { id: name, name, back: null, front: null });
    groups.get(name)[parsed.layer] = entry.url;
  }
  return [...groups.values()];
}

function catalogItems(localFiles, folder, driveFiles) {
  const local = collectItems(localFiles.map((name) => ({ name, url: fileUrl(folder, name) })));
  const seen = new Set(local.map((item) => item.id));
  const remote = collectItems(
    driveFiles
      .filter((file) => file && parseFile(file.name) && !seen.has(`${parseFile(file.name).stem}.${parseFile(file.name).ext}`))
      .map((file) => ({ name: file.name, url: `drive:${file.id}` })),
  );
  const items = [...local, ...remote].sort((a, b) => a.name.localeCompare(b.name, "zh-Hant"));
  return [{ id: "none", name: "無" }, ...items];
}

const DRIVE_KEY = "ginseng_drive";
let driveConfig = { scriptUrl: "", folderUrl: "" };
const driveFileUrls = new Map();

function allowedScriptUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && url.hostname === "script.google.com") return true;
    return url.hostname === "127.0.0.1" || url.hostname === "localhost";
  } catch (e) {
    return false;
  }
}

function allowedFolderUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && /(^|\.)google\.com$/.test(url.hostname);
  } catch (e) {
    return false;
  }
}

function savedDriveConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(DRIVE_KEY) || "{}");
    if (saved && typeof saved === "object") return saved;
  } catch (e) {}
  return {};
}

async function readDriveConfig() {
  let file = {};
  try {
    const response = await fetch("drive.json");
    if (response.ok) {
      const text = await response.text();
      if (text.trim().startsWith("{")) file = JSON.parse(text);
    }
  } catch (e) {}
  const saved = savedDriveConfig();
  return {
    scriptUrl: String(saved.scriptUrl || file.scriptUrl || "").trim(),
    folderUrl: String(saved.folderUrl || file.folderUrl || "").trim(),
  };
}

function driveJsonp(params) {
  const url = new URL(driveConfig.scriptUrl);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const callback = `ginsengDrive_${Math.random().toString(36).slice(2)}`;
  url.searchParams.set("callback", callback);
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const timer = window.setTimeout(() => fail(new Error("雲端圖庫沒有回應")), 25000);
    function finish() {
      window.clearTimeout(timer);
      script.remove();
      try {
        delete window[callback];
      } catch (e) {}
    }
    function fail(error) {
      finish();
      reject(error);
    }
    window[callback] = (data) => {
      finish();
      resolve(data);
    };
    script.onerror = () => fail(new Error("雲端圖庫連不上"));
    script.src = url.toString();
    document.head.appendChild(script);
  });
}

async function loadDriveLibrary() {
  driveConfig = await readDriveConfig();
  const slots = { head: [], clothes: [], decor: [] };
  if (!driveConfig.scriptUrl) return { configured: false, slots, error: "" };
  if (!allowedScriptUrl(driveConfig.scriptUrl)) {
    return { configured: true, slots, error: "網址要是 script.google.com 的網頁應用程式" };
  }
  try {
    const data = await driveJsonp({ action: "list" });
    if (!data || !data.ok) throw new Error((data && data.error) || "讀不到雲端圖庫");
    for (const slot of SLOTS) {
      const files = data.slots && data.slots[SLOT_NAME[slot]];
      slots[slot] = Array.isArray(files) ? files : [];
    }
    if (!allowedFolderUrl(driveConfig.folderUrl) && data.folderId) {
      driveConfig.folderUrl = `https://drive.google.com/drive/folders/${data.folderId}`;
    }
    return { configured: true, slots, error: "" };
  } catch (error) {
    return { configured: true, slots, error: error.message || "讀不到雲端圖庫" };
  }
}

function setCollapsed(section, collapsed) {
  section.classList.toggle("is-collapsed", collapsed);
  const button = section.querySelector(".credits-toggle");
  if (!button) return;
  button.textContent = collapsed ? "展開" : "收合";
  button.setAttribute("aria-expanded", String(!collapsed));
}

function renderDrive(result) {
  const section = document.querySelector("#driveLibrary");
  const summary = document.querySelector("#driveSummary");
  const status = document.querySelector("#driveStatus");
  const add = document.querySelector("#driveAdd");
  const link = document.querySelector("#driveAddLink");
  const scriptInput = document.querySelector("#driveScriptUrl");
  const folderInput = document.querySelector("#driveFolderUrl");
  if (!section) return;
  const saved = savedDriveConfig();
  scriptInput.value = saved.scriptUrl || driveConfig.scriptUrl || "";
  folderInput.value = saved.folderUrl || (allowedFolderUrl(driveConfig.folderUrl) ? driveConfig.folderUrl : "");
  add.hidden = true;
  if (!result.configured) {
    summary.textContent = "還沒連動。圖庫只有你能改，別人只能把新圖送到待審。";
    status.textContent = "還沒連動。";
    setCollapsed(section, false);
    return;
  }
  if (result.error) {
    summary.textContent = result.error;
    status.textContent = result.error;
    setCollapsed(section, false);
    return;
  }
  const total = SLOTS.reduce((sum, slot) => sum + result.slots[slot].length, 0);
  summary.textContent = `已連動，雲端 ${total} 張。展開可以把新圖送到待審，你搬進資料夾後才會出現。`;
  status.textContent = SLOTS.map((slot) => `${SLOT_NAME[slot]} ${result.slots[slot].length}`).join(" · ");
  if (allowedFolderUrl(driveConfig.folderUrl)) {
    add.hidden = false;
    link.href = driveConfig.folderUrl;
  }
  setCollapsed(section, true);
}

async function loadCatalog() {
  const drive = await loadDriveLibrary();
  renderDrive(drive);
  await Promise.all(SLOTS.map(async (slot) => {
    let files = [];
    try {
      files = await listFiles(SLOT_DIR[slot]);
    } catch (e) {
      files = [];
    }
    CATALOG[slot] = catalogItems(files, SLOT_DIR[slot], drive.slots[slot]);
  }));
}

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

function driveFileUrl(id) {
  if (!driveFileUrls.has(id)) {
    driveFileUrls.set(id, driveJsonp({ action: "file", id }).then((data) => {
      if (!data || !data.ok || !data.base64) throw new Error((data && data.error) || id);
      return `data:${data.mime || "application/octet-stream"};base64,${data.base64}`;
    }));
  }
  return driveFileUrls.get(id);
}

function loadImage(src) {
  const ready = String(src).startsWith("drive:") ? driveFileUrl(src.slice("drive:".length)) : Promise.resolve(src);
  return ready.then((url) => new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(src));
    image.src = url;
  }));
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
    const image = src && images.get(src);
    if (!image) continue;
    ctx.drawImage(image, 0, 0, size, size);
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
    const chosen = pickers.querySelector(`.group[data-slot="${slot}"] .group-current`);
    if (chosen) chosen.textContent = findItem(slot, state[slot]).name;
    for (const button of pickers.querySelectorAll(`.option[data-slot="${slot}"]`)) {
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
    const group = document.createElement("section");
    group.className = "group is-collapsed";
    group.dataset.slot = slot;

    const bar = document.createElement("div");
    bar.className = "group-bar";
    const heading = document.createElement("div");
    const title = document.createElement("h2");
    title.textContent = SLOT_NAME[slot];
    const current = document.createElement("p");
    current.className = "group-current";
    current.textContent = "無";
    heading.append(title, current);

    const actions = document.createElement("div");
    actions.className = "group-actions";
    const dice = document.createElement("button");
    dice.type = "button";
    dice.className = "text-btn";
    dice.textContent = "隨機這項";
    dice.disabled = true;
    dice.addEventListener("click", (event) => {
      event.stopPropagation();
      pickRandom(slot, true);
      paintPreview();
    });
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "group-toggle";
    toggle.textContent = "展開";
    toggle.setAttribute("aria-expanded", "false");
    actions.append(dice, toggle);
    bar.append(heading, actions);
    bar.addEventListener("click", () => {
      const collapsed = !group.classList.contains("is-collapsed");
      group.classList.toggle("is-collapsed", collapsed);
      toggle.textContent = collapsed ? "展開" : "收合";
      toggle.setAttribute("aria-expanded", String(!collapsed));
    });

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
  const names = SLOTS.map((slot) => current(slot).name.replace(/\.(svg|png|jpe?g)$/i, ""));
  link.download = `人蔘-${names.join("-")}-${BG_NAME[state.bg]}.png`;
  link.href = out.toDataURL("image/png");
  link.click();
}

function enableControls() {
  for (const button of document.querySelectorAll("button")) button.disabled = false;
}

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

loadCatalog()
  .then(() => {
    readHash();
    buildPickers();
    return Promise.all(assetUrls().map(async (src) => {
      try {
        images.set(src, await loadImage(src));
      } catch (error) {
        if (!String(src).startsWith("drive:")) throw error;
      }
    }));
  })
  .then(() => {
    paintThumbs();
    paintPreview();
    enableControls();
  })
  .catch(() => {
    combo.textContent = "圖沒有載入。請用靜態伺服器打開這個資料夾，再重新整理。";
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

const driveForm = document.querySelector("#driveForm");
driveForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const scriptUrl = document.querySelector("#driveScriptUrl").value.trim();
  const folderUrl = document.querySelector("#driveFolderUrl").value.trim();
  const status = document.querySelector("#driveStatus");
  if (scriptUrl && !allowedScriptUrl(scriptUrl)) {
    status.textContent = "網址要是 script.google.com 的網頁應用程式";
    return;
  }
  if (folderUrl && !allowedFolderUrl(folderUrl)) {
    status.textContent = "資料夾連結要是 drive.google.com 的網址";
    return;
  }
  try {
    if (!scriptUrl && !folderUrl) localStorage.removeItem(DRIVE_KEY);
    else localStorage.setItem(DRIVE_KEY, JSON.stringify({ scriptUrl, folderUrl }));
  } catch (e) {}
  location.reload();
});
document.querySelector("#driveClear").addEventListener("click", () => {
  try {
    localStorage.removeItem(DRIVE_KEY);
  } catch (e) {}
  location.reload();
});

const driveFile = document.querySelector("#driveFile");
const driveFileName = document.querySelector("#driveFileName");
driveFile.addEventListener("change", () => {
  const file = driveFile.files && driveFile.files[0];
  if (file && !driveFileName.dataset.edited) driveFileName.value = file.name;
});
driveFileName.addEventListener("input", () => {
  driveFileName.dataset.edited = driveFileName.value.trim() ? "1" : "";
});

function cleanUploadName(value) {
  const name = String(value || "").replace(/\\/g, "/").split("/").pop().trim();
  if (!name || name.length > 80 || name.includes("..")) return "";
  return parseFile(name) ? name : "";
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      const comma = text.indexOf(",");
      resolve(comma >= 0 ? text.slice(comma + 1) : text);
    };
    reader.onerror = () => reject(new Error("讀不到這個檔"));
    reader.readAsDataURL(file);
  });
}

function postDrive(fields) {
  return new Promise((resolve, reject) => {
    const iframe = document.createElement("iframe");
    iframe.name = "ginsengDriveUpload";
    iframe.setAttribute("aria-hidden", "true");
    iframe.style.cssText = "position:absolute;width:0;height:0;border:0;";
    const form = document.createElement("form");
    form.method = "POST";
    form.action = driveConfig.scriptUrl;
    form.target = iframe.name;
    form.acceptCharset = "UTF-8";
    form.style.display = "none";
    for (const [key, value] of Object.entries(fields)) {
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = key;
      input.value = value;
      form.append(input);
    }
    const timer = window.setTimeout(() => finish(new Error("雲端沒有回應")), 30000);
    let settled = false;
    function onMessage(event) {
      const data = event.data;
      if (!data || data.source !== "ginseng-drive") return;
      finish(null, data);
    }
    function finish(error, data) {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      iframe.remove();
      form.remove();
      if (error) reject(error);
      else if (!data.ok) reject(new Error(data.error || "沒有送出"));
      else resolve(data);
    }
    window.addEventListener("message", onMessage);
    document.body.append(iframe, form);
    form.submit();
  });
}

document.querySelector("#driveUploadForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = document.querySelector("#driveUploadStatus");
  const button = document.querySelector("#driveUploadBtn");
  const file = driveFile.files && driveFile.files[0];
  const name = cleanUploadName(driveFileName.value);
  if (!driveConfig.scriptUrl || !allowedScriptUrl(driveConfig.scriptUrl)) {
    status.textContent = "還沒連動雲端圖庫";
    return;
  }
  if (!file) {
    status.textContent = "先選一張圖";
    return;
  }
  if (!name) {
    status.textContent = "檔名只能是圖片，例如 花冠.png 或 披風.back.png";
    return;
  }
  if (file.size > 2 * 1024 * 1024) {
    status.textContent = "檔案請小於 2MB";
    return;
  }
  button.disabled = true;
  status.textContent = "送出中…";
  try {
    const data = await postDrive({
      action: "upload",
      slot: document.querySelector("#driveSlot").value,
      name,
      data: await fileToBase64(file),
    });
    status.textContent = data.message || "已送到待審。";
    driveFile.value = "";
    driveFileName.value = "";
    delete driveFileName.dataset.edited;
  } catch (error) {
    status.textContent = error.message || "沒有送出";
  } finally {
    button.disabled = false;
  }
});

const pinKey = "ginseng_pinned_version";
const historyList = document.querySelector("#historyVersionList");
const historyStatus = document.querySelector("#historyStatus");
let historyItems = [];
let pinned = "";
try {
  pinned = localStorage.getItem(pinKey) || "";
} catch (e) {}

function pageVersion() {
  const match = location.pathname.match(/\/(v\d+\.\d+\.\d+)(?:\/|$)/);
  return match ? match[1] : APP_VERSION;
}

function versionHref(tag) {
  const path = location.pathname;
  const project = "/Ginseng_Generator/";
  const at = path.indexOf(project);
  let root = at >= 0
    ? path.slice(0, at + project.length)
    : path.replace(/\/v\d+\.\d+\.\d+\/(?:index\.html)?$/, "/").replace(/index\.html$/, "");
  if (!root.endsWith("/")) root += "/";
  return `${root}${tag}/`;
}

function chooseVersion(tag) {
  if (tag === pageVersion()) {
    pinned = tag;
    try {
      localStorage.setItem(pinKey, tag);
    } catch (e) {}
    renderHistory();
    historyStatus.textContent = `現在就是 ${tag}`;
    setAutoUpdate(false);
    return;
  }
  historyStatus.textContent = `正在打開 ${tag}…`;
  try {
    localStorage.setItem(pinKey, tag);
    localStorage.setItem("ginseng_auto_update", "0");
  } catch (e) {}
  location.href = versionHref(tag);
}

function releaseNote(release) {
  const tag = String(release.tag_name || "");
  const title = String(release.name || "").trim();
  if (title.toLowerCase().startsWith(tag.toLowerCase())) {
    const rest = title.slice(tag.length).trim();
    if (rest) return rest;
  }
  return title;
}

function renderHistory() {
  historyList.replaceChildren();
  for (const item of historyItems) {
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
    button.addEventListener("click", () => chooseVersion(item.tag));
    li.append(button);
    historyList.append(li);
  }
}

const APP_VERSION = "v1.2.0";
const autoUpdateKey = "ginseng_auto_update";
const RELEASES_API = "https://api.github.com/repos/cccsdxtw/Ginseng_Generator/releases?per_page=20";

async function loadHistory() {
  historyStatus.textContent = "讀取版本中…";
  try {
    const response = await fetch(RELEASES_API, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!response.ok) throw new Error(String(response.status));
    const data = await response.json();
    historyItems = (Array.isArray(data) ? data : [])
      .filter((release) => release && !release.draft && release.tag_name)
      .map((release) => ({ tag: release.tag_name, note: releaseNote(release) }));
    historyStatus.textContent = historyItems.length ? "" : "目前還沒有版本。";
  } catch (e) {
    historyItems = [];
    historyStatus.textContent = "讀不到版本，稍後再試。";
  }
  renderHistory();
}

loadHistory();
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

function newestRelease(data, local) {
  let best = null;
  let bestVer = null;
  for (const release of Array.isArray(data) ? data : []) {
    if (!release || release.draft || release.prerelease) continue;
    const remote = parseVer(release.tag_name);
    if (!remote || !local || cmpVer(remote, local) <= 0) continue;
    if (!bestVer || cmpVer(remote, bestVer) > 0) {
      best = release;
      bestVer = remote;
    }
  }
  return best;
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
    const newer = newestRelease(await response.json(), parseVer(pageVersion()));
    if (newer) {
      renderVersionStatus(`有新版本 ${newer.tag_name} · 直接覆蓋並重開`, "warn");
      window.setTimeout(() => {
        location.href = versionHref(newer.tag_name);
      }, 400);
      return;
    }
    renderVersionStatus(`已跟上最新 ${pageVersion()}`, "ok");
  } catch (e) {
    renderVersionStatus(`本機 ${pageVersion()} · 檢查失敗（可稍後再試）`, "warn");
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
