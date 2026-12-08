// 人蔘產生器的雲端圖庫。
// 資料夾不要開成「知道連結的使用者可以編輯」。只留你自己能改、能刪。
// 別人從網頁送圖，只會進到「待審」裡面的「待審-頭飾」「待審-服飾」或「待審-裝飾」。
// 這三個名字和正式的頭飾、服飾、裝飾不一樣，搬檔時才分得出來。
// 看過之後，把圖從「待審 / 待審-頭飾」拖進「頭飾」。不能覆蓋同名檔，也不能刪你已經放好的裝備。
// 花冠.png、花冠.front.png、花冠.back.png 算同一個名字。正式圖庫或待審裡已經有一張，另外兩張都不能再從網頁送。
// 要一組正面加背面時，請自己把兩張放進正式的頭飾、服飾或裝飾。
//
// 1. 在 Google 雲端硬碟建一個資料夾，名稱就叫「人蔘圖庫」。
// 2. 裡面再建三個資料夾：頭飾、服飾、裝飾。待審資料夾不用先建，程式會自己建。
// 3. 共用維持「限制」，不要給別人編輯權限。
// 4. 打開 https://script.google.com ，新增專案，把這整份貼上，取代原本的程式。
// 5. 部署 → 新增部署 → 類型選「網頁應用程式」。
//    執行身分選「我」，存取權選「所有人」。
//    如果已經部署過舊版，要再部署一次新版本，網頁才會換成這份。
// 6. 第一次執行會要求允許讀取雲端硬碟，按允許。
// 7. 把部署後的網址貼回人蔘產生器的「雲端圖庫」。
//
// 資料夾如果不是叫「人蔘圖庫」，到專案設定 → 指令碼屬性，
// 新增 FOLDER_ID，值是資料夾網址裡 /folders/ 後面那一串。

var SLOT_NAMES = ["頭飾", "服飾", "裝飾"];

function doGet(e) {
  var params = (e && e.parameter) || {};
  var callback = String(params.callback || "callback").replace(/[^\w$]/g, "");
  if (!callback) callback = "callback";
  var payload;
  try {
    if (params.action === "upload") throw new Error("送圖請用網頁上的按鈕");
    payload = params.action === "file" ? readFile(params.id) : listLibrary();
  } catch (err) {
    payload = { ok: false, error: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(callback + "(" + JSON.stringify(payload) + ");").setMimeType(
    ContentService.MimeType.JAVASCRIPT
  );
}

function doPost(e) {
  var params = (e && e.parameter) || {};
  var payload;
  try {
    payload = receiveUpload(params);
  } catch (err) {
    payload = { ok: false, error: String((err && err.message) || err) };
  }
  payload.source = "ginseng-drive";
  var json = JSON.stringify(payload).replace(/</g, "\\u003c");
  var html =
    '<!doctype html><meta charset="utf-8"><script>' +
    "var message=" + json + ";" +
    "function send(win){try{if(win&&win.postMessage)win.postMessage(message,\"*\");}catch(err){}}" +
    "send(window.top);" +
    "try{send(window.parent&&window.parent.parent);}catch(err){}" +
    "send(window.parent);" +
    "</script>";
  return HtmlService.createHtmlOutput(html).setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function libraryFolder() {
  var id = PropertiesService.getScriptProperties().getProperty("FOLDER_ID");
  if (id && String(id).trim()) return DriveApp.getFolderById(String(id).trim());
  var found = DriveApp.getFoldersByName("人蔘圖庫");
  if (!found.hasNext()) {
    throw new Error("找不到「人蔘圖庫」。請建這個資料夾，或在指令碼屬性設定 FOLDER_ID。");
  }
  return found.next();
}

function slotFolder(root, name) {
  var folders = root.getFoldersByName(name);
  return folders.hasNext() ? folders.next() : null;
}

function listLibrary() {
  var root = libraryFolder();
  var slots = {};
  SLOT_NAMES.forEach(function (name) {
    slots[name] = [];
    var folder = slotFolder(root, name);
    if (!folder) return;
    var files = folder.getFiles();
    while (files.hasNext()) {
      var file = files.next();
      if (!isPicture(file.getName())) continue;
      slots[name].push({ id: file.getId(), name: file.getName() });
    }
  });
  return { ok: true, folderId: root.getId(), slots: slots };
}

function readFile(id) {
  if (!id) throw new Error("沒有檔案");
  var file = DriveApp.getFileById(id);
  if (!fileInLibrary(file)) throw new Error("這個檔不在圖庫裡");
  var blob = file.getBlob();
  return {
    ok: true,
    id: file.getId(),
    name: file.getName(),
    mime: mimeFor(file.getName(), blob),
    base64: Utilities.base64Encode(blob.getBytes()),
  };
}

function fileInLibrary(file) {
  var rootId = libraryFolder().getId();
  var parents = file.getParents();
  while (parents.hasNext()) {
    var parent = parents.next();
    if (SLOT_NAMES.indexOf(parent.getName()) === -1) continue;
    var grandparents = parent.getParents();
    while (grandparents.hasNext()) {
      if (grandparents.next().getId() === rootId) return true;
    }
  }
  return false;
}

function isPicture(name) {
  return /\.(svg|png|jpe?g)$/i.test(name);
}

function mimeFor(name, blob) {
  var type = blob.getContentType() || "";
  if (type.indexOf("image/") === 0) return type;
  return mimeForName(name) || type || "application/octet-stream";
}

function mimeForName(name) {
  if (/\.svg$/i.test(name)) return "image/svg+xml";
  if (/\.png$/i.test(name)) return "image/png";
  if (/\.jpe?g$/i.test(name)) return "image/jpeg";
  return "";
}

function cleanName(value) {
  var name = String(value || "").replace(/\\/g, "/").split("/").pop().replace(/^\s+|\s+$/g, "");
  name = name.replace(/\s+/g, " ");
  if (name.normalize) name = name.normalize("NFC");
  if (!name || name.length > 80 || name.indexOf("..") !== -1) return "";
  if (/[\\\/:*?"<>|]/.test(name)) return "";
  if (!isPicture(name)) return "";
  return name;
}

function nameParts(name) {
  var folded = String(name || "");
  if (folded.normalize) folded = folded.normalize("NFC");
  var layered = folded.match(/^(.*)\.(back|front)\.(svg|png|jpe?g)$/i);
  if (layered) return { stem: layered[1], layer: layered[2].toLowerCase(), ext: layered[3].toLowerCase() };
  var plain = folded.match(/^(.*)\.(svg|png|jpe?g)$/i);
  if (!plain) return null;
  return { stem: plain[1], layer: "front", ext: plain[2].toLowerCase() };
}

function pieceKey(parts) {
  var ext = parts.ext.toLowerCase() === "jpeg" ? "jpg" : parts.ext.toLowerCase();
  var key = parts.stem + "." + ext;
  return (key.normalize ? key.normalize("NFC") : key).toLowerCase();
}

function layerWord(layer) {
  return layer === "back" ? "背面" : "正面";
}

function fileNames(folder) {
  var names = [];
  if (!folder) return names;
  var files = folder.getFiles();
  while (files.hasNext()) names.push(files.next().getName());
  return names;
}

function pieceConflict(existingName, incoming) {
  var existing = nameParts(existingName);
  var next = nameParts(incoming);
  if (!existing || !next || pieceKey(existing) !== pieceKey(next)) return "";
  return "已經有「" + existingName + "」的" + layerWord(existing.layer) + "。同名的" + layerWord(next.layer) + "不能再送。";
}

function ensureFolder(parent, name) {
  var folders = parent.getFoldersByName(name);
  return folders.hasNext() ? folders.next() : parent.createFolder(name);
}

function receiveUpload(params) {
  var cache = CacheService.getScriptCache();
  var count = Number(cache.get("ginseng_uploads") || "0") + 1;
  if (count > 30) throw new Error("送太多次了，請稍後再試");
  cache.put("ginseng_uploads", String(count), 600);

  var slot = String((params && params.slot) || "");
  if (SLOT_NAMES.indexOf(slot) === -1) throw new Error("請選擇頭飾、服飾或裝飾");
  var name = cleanName(params && params.name);
  if (!name) throw new Error("檔名只能是圖片，例如 花冠.png 或 披風.back.png");
  var bytes;
  try {
    bytes = Utilities.base64Decode(String((params && params.data) || ""));
  } catch (err) {
    throw new Error("檔案讀不到");
  }
  if (!bytes || !bytes.length) throw new Error("檔案是空的");
  if (bytes.length > 2 * 1024 * 1024) throw new Error("檔案請小於 2MB");

  var root = libraryFolder();
  var live = slotFolder(root, slot);
  var reviewName = "待審-" + slot;
  var reviewParent = slotFolder(root, "待審");
  var review = reviewParent ? slotFolder(reviewParent, reviewName) : null;
  var piles = [
    { where: "圖庫裡", names: fileNames(live) },
    { where: "待審裡", names: fileNames(review).concat(fileNames(legacyReviewFolder(root, slot))) },
  ];
  for (var p = 0; p < piles.length; p++) {
    var names = piles[p].names;
    for (var i = 0; i < names.length; i++) {
      var conflict = pieceConflict(names[i], name);
      if (conflict) throw new Error(piles[p].where + conflict);
    }
  }
  review = ensureFolder(ensureFolder(root, "待審"), reviewName);
  review.createFile(Utilities.newBlob(bytes, mimeForName(name), name));
  return { ok: true, message: "已送到「待審 / " + reviewName + "」。把它搬進「" + slot + "」之後，大家才看得到。" };
}

function legacyReviewFolder(root, slot) {
  var parent = slotFolder(root, "待審");
  return parent ? slotFolder(parent, slot) : null;
}
