// 人蔘產生器的雲端圖庫。
// 資料夾不要開成「知道連結的使用者可以編輯」。只留你自己能改、能刪。
// 別人從網頁送圖，只會進到「待審」，不能改你已經放好的裝備。
// 你看過之後，在編輯器選函式 publishReviewed，按執行。
// 它會把待審裡還沒有同名的圖搬進頭飾、服飾、裝飾，不會覆蓋已有的檔。
//
// 1. 在 Google 雲端硬碟建一個資料夾，名稱就叫「人蔘圖庫」。
// 2. 裡面再建三個資料夾：頭飾、服飾、裝飾。不用先建「待審」，程式會自己建。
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
  if (!name || name.length > 80 || name.indexOf("..") !== -1) return "";
  if (/[\\\/:*?"<>|]/.test(name)) return "";
  if (!isPicture(name)) return "";
  return name;
}

function ensureFolder(parent, name) {
  var folders = parent.getFoldersByName(name);
  return folders.hasNext() ? folders.next() : parent.createFolder(name);
}

function folderHas(folder, name) {
  if (!folder) return false;
  var files = folder.getFiles();
  while (files.hasNext()) {
    if (files.next().getName() === name) return true;
  }
  return false;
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
  if (folderHas(live, name)) throw new Error("圖庫裡已經有這個檔名，不能覆蓋");
  var review = ensureFolder(ensureFolder(root, "待審"), slot);
  if (folderHas(review, name)) throw new Error("待審裡已經有這個檔名");
  review.createFile(Utilities.newBlob(bytes, mimeForName(name), name));
  return { ok: true, message: "已送到待審。作者把它搬進「" + slot + "」之後，大家才看得到。" };
}

function publishReviewed() {
  var root = libraryFolder();
  var reviewFolders = root.getFoldersByName("待審");
  if (!reviewFolders.hasNext()) return { ok: true, moved: [], skipped: [] };
  var reviewRoot = reviewFolders.next();
  var moved = [];
  var skipped = [];
  SLOT_NAMES.forEach(function (slotName) {
    var fromFolders = reviewRoot.getFoldersByName(slotName);
    if (!fromFolders.hasNext()) return;
    var from = fromFolders.next();
    var live = ensureFolder(root, slotName);
    var pending = [];
    var files = from.getFiles();
    while (files.hasNext()) pending.push(files.next());
    pending.forEach(function (file) {
      var name = file.getName();
      if (!isPicture(name)) return;
      if (folderHas(live, name)) {
        skipped.push(slotName + "/" + name);
        return;
      }
      file.moveTo(live);
      moved.push(slotName + "/" + name);
    });
  });
  return { ok: true, moved: moved, skipped: skipped };
}
