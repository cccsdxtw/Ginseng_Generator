// 人蔘產生器的雲端圖庫。
// 1. 在 Google 雲端硬碟建一個資料夾，名稱就叫「人蔘圖庫」。
// 2. 裡面再建三個資料夾：頭飾、服飾、裝飾。
// 3. 共用「人蔘圖庫」：知道連結的使用者可以編輯。這樣大家才能把圖放進去。
// 4. 打開 https://script.google.com ，新增專案，把這整份貼上，取代原本的程式。
// 5. 部署 → 新增部署 → 類型選「網頁應用程式」。
//    執行身分選「我」，存取權選「所有人」。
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
    payload = params.action === "file" ? readFile(params.id) : listLibrary();
  } catch (err) {
    payload = { ok: false, error: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(callback + "(" + JSON.stringify(payload) + ");").setMimeType(
    ContentService.MimeType.JAVASCRIPT
  );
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
  if (/\.svg$/i.test(name)) return "image/svg+xml";
  if (/\.png$/i.test(name)) return "image/png";
  if (/\.jpe?g$/i.test(name)) return "image/jpeg";
  return type || "application/octet-stream";
}
