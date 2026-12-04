# 人蔘產生器

一張自己畫的人蔘。黃黃的根，綠葉子，眼睛閉著，吐出一截紅舌頭，嘴邊還掛著一顆音符。

這頁不是把圖畫完就結束。頭飾、服飾、裝飾可以自己配，也可以叫它隨機一套。出來的圖是 400×400，沒有字，也沒有外框。拿去當頭像，或是之後人蔘集會的介紹圖，都可以。

## 打開

線上直接開：[人蔘產生器](https://cccsdxtw.github.io/Ginseng_Generator/)

第一次要先在倉庫的 Settings → Pages 打開：Source 選 Deploy from a branch，Branch 選 `main`，資料夾選 `/ (root)`。存檔後等一分鐘，上面的網址就能開。

本機的話，用靜態伺服器開這個資料夾，再進 `index.html`。

```bash
python3 -m http.server
```

直接點開檔案的話，瀏覽器讀不到資料夾，裝備會是空的。

也可以從 [Releases](https://github.com/cccsdxtw/Ginseng_Generator/releases) 下載 `Ginseng_Generator-v1.0.0.zip`，解壓後用同樣的方式打開。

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

把圖放進對的資料夾，重新整理。不用改程式，按鈕上的字就是檔名。

```
assets/base.png     人蔘本體，不要蓋掉它
assets/頭飾/        帽子、花、髮夾
assets/服飾/        披風、圍巾、背心
assets/裝飾/        項鍊、鈴鐺、腮紅、胸花
```

SVG、PNG、JPG 都可以。圖要畫在 549×549 的正方形裡，人蔘的位置跟 `assets/base.png` 對齊，程式會整張鋪上去。

- `斗笠.svg` 畫在人蔘前面
- `名稱.back.svg` 畫在人蔘後面，葉子可以蓋住它
- `名稱.front.svg` 畫在人蔘前面
- 同一個名稱的 back 和 front 會合成一個按鈕。紅披風就是這樣，後面一塊布，前面一個領結

JPG 沒有透明，整張會蓋住人蔘。想留出人蔘，用 SVG 或 PNG。

## 頁面上另外那些

- 右上角可以切換黑夜模式，這台電腦會記住
- 製作名單 / 感恩專區
- 歷史版本：點一版會把自動更新關掉。這一頁沒有安裝包，不會自己覆蓋檔案
- 最下面可以對 GitHub Releases 檢查更新。這一版是 v1.0.0

## 版號

見 [GitHub Releases](https://github.com/cccsdxtw/Ginseng_Generator/releases)。

下一版的做法：把 `app.js` 裡的 `APP_VERSION` 改成新版號，再在 `.github/release-requests/` 放一份同名的 json，推上 `main`。Actions 會打 tag、寫說明，並附上 `Ginseng_Generator-vX.Y.Z.zip`。
