// Layers use the same 549×549 frame as assets/base.png.
// Headwear, clothes, and decorations come from the shared Google Drive library.
// The button label is the filename. 名稱.back.png is painted behind the ginseng;
// 名稱.front.png is painted on top. A file without .back/.front is painted on top.

const SLOTS = ["head", "clothes", "decor"];
const SLOT_NAME = { head: "頭飾", clothes: "服飾", decor: "裝飾" };
const BASE = "assets/base.png";
const CATALOG = { head: [], clothes: [], decor: [] };
const LAYER_RE = /^(.*)\.(back|front)\.(svg|png|jpe?g)$/i;
const PLAIN_RE = /^(.*)\.(svg|png|jpe?g)$/i;

function parseFile(file) {
  const name = String(file || "").normalize("NFC");
  const layered = name.match(LAYER_RE);
  if (layered) {
    return { stem: layered[1], layer: layered[2].toLowerCase(), ext: layered[3].toLowerCase() };
  }
  const plain = name.match(PLAIN_RE);
  if (!plain) return null;
  return { stem: plain[1], layer: "front", ext: plain[2].toLowerCase() };
}

function normalizedExt(ext) {
  const lower = String(ext || "").toLowerCase();
  return lower === "jpeg" ? "jpg" : lower;
}

function pieceKey(parsed) {
  return `${parsed.stem}.${normalizedExt(parsed.ext)}`.normalize("NFC").toLowerCase();
}

function layerWord(layer) {
  return layer === "back" ? "背面" : "正面";
}

const BG_COLOR = {
  white: "#ffffff",
  black: "#000000",
  green: "#2f9e44",
  clear: null,
};
const BG_NAME = { white: "白", black: "黑", green: "綠", clear: "透明" };

const state = {
  head: "none",
  clothes: "none",
  decor: "none",
  bg: "white",
  offset: {
    head: { x: 0, y: 0 },
    clothes: { x: 0, y: 0 },
    decor: { x: 0, y: 0 },
  },
  scale: {
    head: { x: 1, y: 1 },
    clothes: { x: 1, y: 1 },
    decor: { x: 1, y: 1 },
  },
  rotation: { head: 0, clothes: 0, decor: 0 },
};
const images = new Map();

const preview = document.querySelector("#preview");
const combo = document.querySelector("#combo");
const pickers = document.querySelector("#pickers");
const randomAllButton = document.querySelector("#random-all");
const clearButton = document.querySelector("#clear");
const downloadButton = document.querySelector("#download");

function collectItems(entries) {
  const groups = new Map();
  const items = [];
  for (const entry of entries) {
    const parsed = parseFile(entry.name);
    if (!parsed) continue;
    const key = pieceKey(parsed);
    const group = groups.get(key);
    if (group && group[parsed.layer]) {
      const solo = { id: entry.name, name: entry.name, back: null, front: null, files: [entry.name] };
      solo[parsed.layer] = entry.url;
      items.push(solo);
      continue;
    }
    if (!group) {
      const name = `${parsed.stem}.${parsed.ext}`;
      groups.set(key, { id: name, name, back: null, front: null, files: [] });
      items.push(groups.get(key));
    }
    const item = groups.get(key);
    item[parsed.layer] = entry.url;
    item.files.push(entry.name);
  }
  return items;
}

function uploadNameBlock(items, fileName) {
  const parsed = parseFile(fileName);
  if (!parsed) return "";
  const key = pieceKey(parsed);
  for (const item of items || []) {
    if (!item || item.id === "none") continue;
    for (const existing of item.files || [item.name]) {
      const other = parseFile(existing);
      if (!other || pieceKey(other) !== key) continue;
      return `圖庫裡已經有「${existing}」的${layerWord(other.layer)}。同名的${layerWord(parsed.layer)}不能再送。`;
    }
  }
  return "";
}

function catalogItems(driveFiles) {
  const items = collectItems(
    (driveFiles || [])
      .filter((file) => file && parseFile(file.name))
      .map((file) => ({ name: file.name, url: `drive:${file.id}` })),
  ).sort((a, b) => a.name.localeCompare(b.name, "zh-Hant"));
  return [{ id: "none", name: "無" }, ...items];
}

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

async function readDriveConfig() {
  let file = {};
  try {
    const response = await fetch("drive.json");
    if (response.ok) {
      const text = await response.text();
      if (text.trim().startsWith("{")) file = JSON.parse(text);
    }
  } catch (e) {}
  return {
    scriptUrl: String(file.scriptUrl || "").trim(),
    folderUrl: String(file.folderUrl || "").trim(),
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
  if (!section) return;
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
  summary.textContent = `已連動，雲端 ${total} 張。新圖會進到「待審」裡的「待審-頭飾」，和正式圖庫分得開。`;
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
  if (!drive.configured || drive.error) throw new Error(drive.error || "雲端圖庫還沒接上");
  for (const slot of SLOTS) CATALOG[slot] = catalogItems(drive.slots[slot]);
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

function draw(ctx, selection, offsets, scales, rotations) {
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
    ["decor", "back"],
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
    const offset = offsets && offsets[slot];
    const scale = scales && scales[slot];
    const dx = offset ? offset.x * size : 0;
    const dy = offset ? offset.y * size : 0;
    const sx = scale ? scale.x : 1;
    const sy = scale ? scale.y : 1;
    const dw = size * sx;
    const dh = size * sy;
    const angle = rotations && rotations[slot] ? rotations[slot] : 0;
    if (!angle || slot === "base") {
      ctx.drawImage(image, dx, dy, dw, dh);
      continue;
    }
    const bounds = slotBounds(slot);
    if (!bounds) {
      ctx.drawImage(image, dx, dy, dw, dh);
      continue;
    }
    const cx = dx + ((bounds.u0 + bounds.u1) / 2) * dw;
    const cy = dy + ((bounds.v0 + bounds.v1) / 2) * dh;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.translate(-cx, -cy);
    ctx.drawImage(image, dx, dy, dw, dh);
    ctx.restore();
  }
}

function resetOffset(slot) {
  state.offset[slot] = { x: 0, y: 0 };
  state.scale[slot] = { x: 1, y: 1 };
  state.rotation[slot] = 0;
}

function clampOffset(value) {
  if (!Number.isFinite(value)) return 0;
  return value;
}

function clampScale(value) {
  if (!Number.isFinite(value) || value <= 0) return 1;
  return value;
}

const boundsCache = new WeakMap();

function opaqueBounds(image) {
  const cached = boundsCache.get(image);
  if (cached) return cached;
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const data = ctx.getImageData(0, 0, width, height).data;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] <= 24) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  const box = maxX < 0
    ? { u0: 0, v0: 0, u1: 1, v1: 1 }
    : { u0: minX / width, v0: minY / height, u1: (maxX + 1) / width, v1: (maxY + 1) / height };
  boundsCache.set(image, box);
  return box;
}

function slotBounds(slot) {
  const item = findItem(slot, state[slot]);
  const boxes = ["back", "front"]
    .map((layer) => item && item[layer] && images.get(item[layer]))
    .filter(Boolean)
    .map(opaqueBounds);
  if (!boxes.length) return null;
  return {
    u0: Math.min(...boxes.map((box) => box.u0)),
    v0: Math.min(...boxes.map((box) => box.v0)),
    u1: Math.max(...boxes.map((box) => box.u1)),
    v1: Math.max(...boxes.map((box) => box.v1)),
  };
}

function contentRect(slot, canvasSize) {
  const bounds = slotBounds(slot);
  if (!bounds) return null;
  const dw = canvasSize * state.scale[slot].x;
  const dh = canvasSize * state.scale[slot].y;
  const dx = state.offset[slot].x * canvasSize;
  const dy = state.offset[slot].y * canvasSize;
  return {
    left: dx + bounds.u0 * dw,
    top: dy + bounds.v0 * dh,
    right: dx + bounds.u1 * dw,
    bottom: dy + bounds.v1 * dh,
    bounds,
  };
}

function applyCenteredBox(slot, canvasSize, cx, cy, width, height, bounds) {
  const spanU = Math.max(0.001, bounds.u1 - bounds.u0);
  const spanV = Math.max(0.001, bounds.v1 - bounds.v0);
  const sx = clampScale(width / (spanU * canvasSize));
  const sy = clampScale(height / (spanV * canvasSize));
  const dw = sx * canvasSize;
  const dh = sy * canvasSize;
  state.scale[slot] = { x: sx, y: sy };
  state.offset[slot] = {
    x: clampOffset((cx - ((bounds.u0 + bounds.u1) / 2) * dw) / canvasSize),
    y: clampOffset((cy - ((bounds.v0 + bounds.v1) / 2) * dh) / canvasSize),
  };
}

function layoutResizeBox() {
  const box = document.querySelector("#resizeBox");
  const rect = movingSlot && contentRect(movingSlot, preview.width);
  const size = preview.width;
  const onCanvas = rect
    && rect.right - rect.left >= 2
    && rect.bottom - rect.top >= 2
    && rect.right > 0
    && rect.bottom > 0
    && rect.left < size
    && rect.top < size;
  if (!onCanvas) {
    box.hidden = true;
    return;
  }
  const view = preview.clientWidth / preview.width;
  box.hidden = false;
  box.style.left = `${rect.left * view}px`;
  box.style.top = `${rect.top * view}px`;
  box.style.width = `${(rect.right - rect.left) * view}px`;
  box.style.height = `${(rect.bottom - rect.top) * view}px`;
  box.style.transform = `rotate(${state.rotation[movingSlot]}rad)`;
}

let movingSlot = "";
let comboKey = "";

function equippedSlots() {
  return SLOTS.filter((slot) => state[slot] !== "none");
}

function ensureMovingSlot() {
  const equipped = equippedSlots();
  if (!equipped.includes(movingSlot)) movingSlot = equipped[0] || "";
}

function renderCombo() {
  ensureMovingSlot();
  const key = `${equippedSlots().map((slot) => state[slot]).join("|")}:${movingSlot}`;
  if (key === comboKey) return;
  comboKey = key;
  combo.replaceChildren();
  const equipped = equippedSlots();
  if (!equipped.length) {
    combo.textContent = "只有人蔘";
    return;
  }
  equipped.forEach((slot, index) => {
    if (index) {
      const sep = document.createElement("span");
      sep.className = "combo-sep";
      sep.textContent = "·";
      combo.append(sep);
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = "combo-pick";
    button.textContent = findItem(slot, state[slot]).name;
    button.setAttribute("aria-pressed", String(slot === movingSlot));
    button.addEventListener("click", () => {
      movingSlot = slot;
      comboKey = "";
      renderCombo();
      updateMoveControls();
    });
    combo.append(button);
  });
}

function updateMoveControls() {
  ensureMovingSlot();
  const offset = movingSlot ? state.offset[movingSlot] : { x: 0, y: 0 };
  const scale = movingSlot ? state.scale[movingSlot] : { x: 1, y: 1 };
  const angle = movingSlot ? state.rotation[movingSlot] : 0;
  const moved = Math.abs(offset.x) >= 0.001 || Math.abs(offset.y) >= 0.001
    || Math.abs(scale.x - 1) >= 0.001 || Math.abs(scale.y - 1) >= 0.001
    || Math.abs(angle) >= 0.001;
  document.querySelector("#reset-place").disabled = !movingSlot || !moved;
  preview.classList.toggle("is-draggable", Boolean(movingSlot) && !drag);
  layoutResizeBox();
}

function previewPoint(event) {
  const rect = preview.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * preview.width,
    y: ((event.clientY - rect.top) / rect.height) * preview.height,
  };
}

let drag = null;

function resizeTo(point) {
  const start = drag.rect;
  const handle = drag.handle;
  const angle = drag.angle;
  const cx = (start.left + start.right) / 2;
  const cy = (start.top + start.bottom) / 2;
  const startW = Math.max(1, start.right - start.left);
  const startH = Math.max(1, start.bottom - start.top);
  const dx = point.x - cx;
  const dy = point.y - cy;
  const lx = dx * Math.cos(-angle) - dy * Math.sin(-angle);
  const ly = dx * Math.sin(-angle) + dy * Math.cos(-angle);
  const corner = handle.length === 2;
  let left = -startW / 2;
  let top = -startH / 2;
  let right = startW / 2;
  let bottom = startH / 2;
  if (corner) {
    const anchorX = handle.includes("w") ? startW / 2 : -startW / 2;
    const anchorY = handle.includes("n") ? startH / 2 : -startH / 2;
    const factor = (Math.abs(lx - anchorX) / startW + Math.abs(ly - anchorY) / startH) / 2;
    const width = Math.max(1, startW * factor);
    const height = Math.max(1, startH * factor);
    left = handle.includes("w") ? anchorX - width : anchorX;
    right = handle.includes("w") ? anchorX : anchorX + width;
    top = handle.includes("n") ? anchorY - height : anchorY;
    bottom = handle.includes("n") ? anchorY : anchorY + height;
  } else {
    if (handle === "e") right = Math.max(left + 1, lx);
    if (handle === "w") left = Math.min(right - 1, lx);
    if (handle === "s") bottom = Math.max(top + 1, ly);
    if (handle === "n") top = Math.min(bottom - 1, ly);
  }
  const localCx = (left + right) / 2;
  const localCy = (top + bottom) / 2;
  const newCx = cx + localCx * Math.cos(angle) - localCy * Math.sin(angle);
  const newCy = cy + localCx * Math.sin(angle) + localCy * Math.cos(angle);
  applyCenteredBox(drag.slot, preview.width, newCx, newCy, right - left, bottom - top, drag.bounds);
}

function moveDrag(event) {
  if (!drag || event.pointerId !== drag.pointerId) return;
  const point = previewPoint(event);
  if (drag.kind === "rotate") {
    const pointerAngle = Math.atan2(point.y - drag.center.y, point.x - drag.center.x);
    state.rotation[drag.slot] = drag.startAngle + (pointerAngle - drag.startPointer);
  } else if (drag.kind === "resize") resizeTo(point);
  else {
    state.offset[drag.slot] = {
      x: clampOffset(drag.originX + (point.x - drag.startX) / preview.width),
      y: clampOffset(drag.originY + (point.y - drag.startY) / preview.height),
    };
  }
  paintPreview();
}

function paintPreview() {
  draw(preview.getContext("2d"), state, state.offset, state.scale, state.rotation);
  renderCombo();
  updateMoveControls();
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
  for (const slot of SLOTS) {
    params.set(slot, state[slot]);
    const offset = state.offset[slot];
    const scale = state.scale[slot];
    if (Math.abs(offset.x) >= 0.001) params.set(`${slot}x`, offset.x.toFixed(3));
    if (Math.abs(offset.y) >= 0.001) params.set(`${slot}y`, offset.y.toFixed(3));
    if (Math.abs(scale.x - 1) >= 0.001) params.set(`${slot}w`, scale.x.toFixed(3));
    if (Math.abs(scale.y - 1) >= 0.001) params.set(`${slot}h`, scale.y.toFixed(3));
    const degrees = state.rotation[slot] * 180 / Math.PI;
    if (Math.abs(degrees) >= 0.1) params.set(`${slot}r`, degrees.toFixed(1));
  }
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
  for (const slot of SLOTS) {
    state.offset[slot] = {
      x: clampOffset(Number(params.get(`${slot}x`))),
      y: clampOffset(Number(params.get(`${slot}y`))),
    };
    const width = params.get(`${slot}w`);
    const height = params.get(`${slot}h`);
    state.scale[slot] = {
      x: width == null || width === "" ? 1 : clampScale(Number(width)),
      y: height == null || height === "" ? 1 : clampScale(Number(height)),
    };
    const degrees = Number(params.get(`${slot}r`));
    state.rotation[slot] = Number.isFinite(degrees) ? degrees * Math.PI / 180 : 0;
  }
}

function pickRandom(slot, allowNone) {
  const list = CATALOG[slot].filter((entry) => allowNone || entry.id !== "none");
  let next = state[slot];
  for (let attempt = 0; attempt < 6 && next === state[slot]; attempt += 1) {
    next = list[Math.floor(Math.random() * list.length)].id;
  }
  state[slot] = next;
  resetOffset(slot);
  if (next !== "none") movingSlot = slot;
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
        resetOffset(slot);
        if (entry.id !== "none") movingSlot = slot;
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
  draw(out.getContext("2d"), state, state.offset, state.scale, state.rotation);
  const link = document.createElement("a");
  const names = SLOTS.map((slot) => current(slot).name.replace(/\.(svg|png|jpe?g)$/i, ""));
  link.download = `人蔘-${names.join("-")}-${BG_NAME[state.bg]}.png`;
  link.href = out.toDataURL("image/png");
  link.click();
}

function enableControls() {
  for (const button of document.querySelectorAll("button")) {
    if (button.id === "reset-place") continue;
    button.disabled = false;
  }
  updateMoveControls();
}

randomAllButton.addEventListener("click", randomOutfit);
clearButton.addEventListener("click", () => {
  for (const slot of SLOTS) {
    state[slot] = "none";
    resetOffset(slot);
  }
  paintPreview();
});
document.querySelector("#reset-place").addEventListener("click", () => {
  if (!movingSlot) return;
  resetOffset(movingSlot);
  paintPreview();
});

document.querySelector("#resizeBox").addEventListener("pointerdown", (event) => {
  const handle = event.target.dataset.handle;
  const rect = handle && movingSlot && contentRect(movingSlot, preview.width);
  if (!rect) return;
  event.preventDefault();
  event.stopPropagation();
  event.target.setPointerCapture(event.pointerId);
  const center = { x: (rect.left + rect.right) / 2, y: (rect.top + rect.bottom) / 2 };
  const point = previewPoint(event);
  drag = handle === "rotate"
    ? {
      kind: "rotate",
      slot: movingSlot,
      pointerId: event.pointerId,
      center,
      startAngle: state.rotation[movingSlot],
      startPointer: Math.atan2(point.y - center.y, point.x - center.x),
    }
    : {
      kind: "resize",
      handle,
      slot: movingSlot,
      pointerId: event.pointerId,
      rect,
      bounds: rect.bounds,
      angle: state.rotation[movingSlot],
    };
});
preview.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || !movingSlot) return;
  const point = previewPoint(event);
  event.preventDefault();
  preview.setPointerCapture(event.pointerId);
  drag = {
    kind: "move",
    slot: movingSlot,
    pointerId: event.pointerId,
    startX: point.x,
    startY: point.y,
    originX: state.offset[movingSlot].x,
    originY: state.offset[movingSlot].y,
  };
  preview.classList.add("is-dragging");
  preview.classList.remove("is-draggable");
});
window.addEventListener("resize", layoutResizeBox);
preview.addEventListener("pointermove", (event) => {
  if (drag) moveDrag(event);
});
function endDrag(event) {
  if (!drag || event.pointerId !== drag.pointerId) return;
  drag = null;
  preview.classList.remove("is-dragging");
  updateMoveControls();
}
preview.addEventListener("pointerup", endDrag);
preview.addEventListener("pointercancel", endDrag);
const resizeBox = document.querySelector("#resizeBox");
resizeBox.addEventListener("pointermove", (event) => {
  if (drag) moveDrag(event);
});
resizeBox.addEventListener("pointerup", endDrag);
resizeBox.addEventListener("pointercancel", endDrag);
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
    combo.textContent = "雲端圖庫沒有載入。請稍後重新整理。";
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
  const name = String(value || "").replace(/\\/g, "/").split("/").pop().trim().replace(/\s+/g, " ");
  if (!name || name.length > 80 || name.includes("..") || /[\\/:*?"<>|]/.test(name)) return "";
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
  const slotId = SLOTS.find((slot) => SLOT_NAME[slot] === document.querySelector("#driveSlot").value);
  const blocked = uploadNameBlock(slotId ? CATALOG[slotId] : [], name);
  if (blocked) {
    status.textContent = blocked;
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

const LIVE_PAGE = "https://cccsdxtw.github.io/Ginseng_Generator/";
const RELEASE_PAGE = "https://github.com/cccsdxtw/Ginseng_Generator/releases/tag/";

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
  historyStatus.textContent = `已打開 ${tag} 的發行頁`;
  window.open(`${RELEASE_PAGE}${encodeURIComponent(tag)}`, "_blank", "noopener");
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

const APP_VERSION = "v2.8.0";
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
        location.replace(`${LIVE_PAGE}?updated=${encodeURIComponent(newer.tag_name)}`);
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
