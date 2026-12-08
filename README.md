# 人蔘產生器

一張人蔘。黃黃的根，綠葉子，眼睛閉著。

人生苦短 成爲人蔘吧～

## 打開

線上直接開：[人蔘產生器](https://cccsdxtw.github.io/Ginseng_Generator/)

第一次要先在倉庫的 Settings → Pages 打開：Source 選 Deploy from a branch，Branch 選 `main`，資料夾選 `/ (root)`。存檔後等一分鐘，上面的網址就能開。

本機的話，用靜態伺服器開這個資料夾，再進 `index.html`。

```bash
python3 -m http.server
```

直接點開檔案的話，瀏覽器讀不到資料夾，裝備會是空的。

也可以從 [Releases](https://github.com/cccsdxtw/Ginseng_Generator/releases) 下載 `Ginseng_Generator-v2.6.0.zip`，解壓後用同樣的方式打開。

## 怎麼配

三欄：頭飾、服飾、裝飾。每一欄都有「無」。

- 自己點
- 「隨機這項」只換那一欄
- 「隨機一套」三欄一起換
- 「全部拿掉」回到只有人蔘

背景可選白、黑、綠、透明。透明是真的透明。預覽後面的灰白格子只是讓你看見哪裡空著，不會被畫進下載的圖。

下載的檔名會帶上這次選了什麼，例如 `人蔘-斗笠-紅披風-念珠-白.png`。

網址後面的 `#` 會記住目前的選擇。把連結傳給別人，對方會看到同一套。

## 加新的

裝備從雲端圖庫來。頁面下方可以送新圖，圖會進到「待審」裡面的「待審-頭飾」「待審-服飾」或「待審-裝飾」。看過之後，把圖搬進正式的「頭飾」「服飾」或「裝飾」，重新整理就會出現。不用改程式，按鈕上的字就是檔名。

```
assets/base.png     人蔘本體，不要蓋掉它
```

SVG、PNG、JPG 都可以。圖要畫在 549×549 的正方形裡，人蔘的位置跟 `assets/base.png` 對齊，程式會整張鋪上去。

- `斗笠.svg` 畫在人蔘前面
- `名稱.back.svg` 畫在人蔘後面，葉子可以蓋住它。頭飾、服飾、裝飾都一樣
- `名稱.front.svg` 畫在人蔘前面
- 同一個名稱的 back 和 front 會合成一個按鈕。紅披風就是這樣，後面一塊布，前面一個領結
- `花冠.png`、`花冠.front.png`、`花冠.back.png` 算同一個名字，`花冠.jpg` 和 `花冠.jpeg` 也算同一個。正式圖庫或待審裡已經有一張，網頁就不能再送另外兩張
- 要一組正面加背面時，作者自己把兩張放進正式的頭飾、服飾或裝飾。網頁送圖不會幫已經存在的裝備補上另一面

JPG 沒有透明，整張會蓋住人蔘。想留出人蔘，用 SVG 或 PNG。

## 雲端圖庫

頁面上的頭飾、服飾、裝飾只從 Google 雲端硬碟讀。人蔘本體仍是 `assets/base.png`。

別人只能從網頁送新圖，而且只會進到 `待審/待審-頭飾`、`待審/待審-服飾`、`待審/待審-裝飾`。裡面的名字和正式資料夾不一樣，搬的時候分得開。他們不能刪你的圖，也不能用同名檔蓋掉。你把圖拖進正式的 `頭飾`、`服飾` 或 `裝飾`，重新整理之後才會出現。資料夾共用請維持「限制」，不要開成可以編輯。

1. 雲端硬碟建一個資料夾，名稱就叫「人蔘圖庫」，裡面再建 `頭飾`、`服飾`、`裝飾`。
2. 把 `google-drive/Code.gs` 整份貼到 [Apps Script](https://script.google.com/home/projects/create)，部署成網頁應用程式。執行身分選「我」，存取權選「所有人」。已經部署過舊版的話，要再部署一次新版本。
3. 把部署網址和資料夾連結寫進 `drive.json` 再推上 `main`。頁面上不顯示這兩個網址。

```json
{
  "scriptUrl": "https://script.google.com/macros/s/…/exec",
  "folderUrl": "https://drive.google.com/drive/folders/…"
}
```

檔名規則一樣。`斗笠.svg` 在前面，`名稱.back.png` 在人蔘後面。資料夾如果不是叫「人蔘圖庫」，在 Apps Script 的指令碼屬性加 `FOLDER_ID`，值是資料夾網址 `/folders/` 後面那一串。

## 頁面上另外那些

- 右上角可以切換黑夜模式，這台電腦會記住
- 製作名單 / 感恩專區
- 歷史版本在 GitHub Releases。點目前這一版會留在這裡；點舊版會打開那一版的發行頁，可以看說明和下載。倉庫裡只留現在這一份程式
- 最下面可以對 GitHub Releases 檢查更新。這一版是 v2.6.0

## 版號

見 [GitHub Releases](https://github.com/cccsdxtw/Ginseng_Generator/releases)。

下一版的做法：把 `app.js` 裡的 `APP_VERSION` 改成新版號，再在 `.github/release-requests/` 放一份同名的 json，推上 `main`。Actions 會打 tag、寫說明，並附上 `Ginseng_Generator-vX.Y.Z.zip`。
