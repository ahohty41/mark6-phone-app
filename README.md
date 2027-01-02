# 香港六合彩網站與免費對獎工具

本網站由 GitHub Pages 提供，靜態內容由 GitHub Actions 建置。無需安裝 npm 套件。以下指令在本網站倉庫根目錄使用 Node.js 22 執行。

## 本機試用

```sh
node --test "tests/*.test.mjs"
node scripts/build.mjs --preview
node scripts/preview.mjs
```

開啟 [本機預覽](http://127.0.0.1:4176/mark6-phone-app/) 或直接開啟 `_site/index.html`。預覽只讀 `data/draws.json`。所有預覽 HTML 均標記 `noindex,nofollow`。本機伺服器只監聽 127.0.0.1。關閉終端的預覽程序可停止服務。

`index.html`、`sitemap.xml` 是原有 App 教學及固定網址的來源。新首頁、逐期頁面和完整 Sitemap 會寫至 `_site/`。只發佈建置輸出，保留公開網址前綴 `/mark6-phone-app/`。`node scripts/build.mjs` 使用本機資料建立可索引版本，不會連線或發佈。

- 首頁呈現攪珠日期、期數、六個正選號碼及特別號碼。「查看派彩」顯示中獎注數和每注金額。「歷史紀錄」可按期數或日期篩選，從當期詳情直接開啟同一期的核對工具。
- 單式選 6 個，複式最少 7 個。膽拖先選 1 至 5 個膽碼，再選拖碼，兩者共最少 7 個。切換選號類別後點原有號碼可改為另一類，再點同類號碼可取消。
- 批量輸入每行一組，最多 100 組或 24,000 字元。例子 `01 03 05 07 09 11`、`01 03 + 05 07 09 11 13`。同組重複號碼會報錯，整批暫不計算。重複組合只計一次。未有派彩仍核對獎級，以每注 HK$10 試算頭獎至七獎，未有可靠金額時不會顯示為零。額外獎項以公布為準。
- 對獎在瀏覽器記憶體完成。網站程式不寫入持久儲存、不把用戶號碼放進網址、不發送分析事件，也不會讀寫手機收藏。切換期數會保留輸入並清除舊結果。靜態頁面載入後不會自動輪詢，請重新整理並核對期數。

## 自動更新與費用邊界

1. 手機原有的開獎或歷史請求取回有效結果後，後端會在背景把最近最多 30 期公開欄位合併到同一個 Redis 服務中的網站快照。沿用手機原有更新時機。網站建立或讀取失敗都不會另行查詢馬會。
2. 網站更新工作只容許 `SITE_CACHE_ORIGIN` 指定的 HTTPS Vercel 原點。每次更新只向 `GET /api/site-snapshot` 讀取一次。無 Cookie、密鑰或重新導向，限時 15 秒，最多 512 KiB。嚴禁改用在快取缺失時會補抓資料的開獎 API。訪客只會讀取靜態內容。
3. `scripts/snapshot.mjs` 檢查日期、期數次序、七個不同的號碼及派彩資料。既有期數按期合併，空白及不完整派彩不會清走完整表格。已存在的同一期日期或號碼衝突會停止建置。後端只補缺漏獎級，已公布派彩如有更正須先核對來源。若後續快照已涵蓋舊表全部獎級，網站會接受該快照的修訂。
4. `scripts/build.mjs` 每次由存檔重建靜態首頁、`results/index.html`、`results/YY-NNN.html` 和 `sitemap.xml`。詳情頁有期數、日期、號碼、派彩表、前後期連結、canonical、分享摘要及麵包屑結構化資料。新期及派彩變動分別記錄實際新增及修改時間，供 Sitemap 填寫 `lastmod`。首次匯入、不知原始發佈時間的舊頁留空。相同快照不會刷新日期。
5. 晚到的派彩要等原有查詢取得，再由下一次排程補上。無人使用 App、快取過舊或原有查詢失敗時，網站可能只顯示上次的有效期數。快照為空、無效或逾時時，排程失敗並保留已上線網站。網站快照最多 30 期，若整段時期沒有任何有效快照或長期停用，較早缺期須另行核實並補回，不會自動向馬會追查。網站會額外使用少量 Vercel、Redis、GitHub Actions 與 Pages 資源。

## 發佈及維護

- 首次發佈若 Redis 尚未收到正常流量，可在手動執行時勾選 `archive_only`，只用已核對的存檔建站。之後定時工作仍只讀取網站快照。現有網站如有更新資料，先核對存檔以免回退。
- 如已用 Google Search Console 的 HTML 檔案方式驗證，保留 `GOOGLE_SITE_FILE` 倉庫變數，僅填 Google 指定的公開檔名。建置會在網站的網址前綴提供對應檔案，不把檔案加入 Sitemap。這個設定不得用來存放帳戶憑證。

- 核實資料轉載權、署名、公開圖像、公開網址及現有私隱政策。先更新後端，等原有手機流量寫入快照，確認唯讀入口可回傳 200。若是 503，保留現有網站，勿為建立快照而呼叫手機 API。
- 先確認 GitHub Pages 來源選用 GitHub Actions，並核對 `github-pages` 環境、分支及工作流程權限。網站使用 `main`。設定倉庫變數 `SITE_CACHE_ORIGIN` 為正式 Vercel HTTPS 原點，不含路徑、憑證或查詢參數。最後才把 `SITE_AUTO_UPDATE` 設成 `true`。未設齊兩項時不執行。發佈工作只接受排程或手動觸發。
- 首次或只修改模板時手動執行 `Publish Mark Six results`。香港時間排程為 21:43、21:55、22:07、22:20、22:35、23:11、01:11、05:11、08:11、12:11、16:11，可能延遲。每次先跑離線測試，然後 `node scripts/build.mjs --refresh`。只有資料改變或手動觸發才發佈。Pages 成功後，若有資料改變，工作流程才會單獨提交 `data/draws.json`。若分支保護或同時修改導致儲存失敗，檢查已發佈內容及存檔差異後重跑，勿強推。
- 檢查網站首頁、任一舊期、新一期、稍後派彩及原有私隱政策連結。在 Search Console 核對 `https://ahohty41.github.io/mark6-phone-app/sitemap.xml`、索引狀態及搜尋成效。Google Play 安裝及排名分開評估。需要暫停時將 `SITE_AUTO_UPDATE` 關閉並確認現有工作已結束。
- 參考 [GitHub Pages 工作流程](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)、[排程觸發](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)及 [Google Sitemap 指引](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)。

## 搜尋引擎擷取與索引

- 正式站以 [XML Sitemap](https://ahohty41.github.io/mark6-phone-app/sitemap.xml) 提供網址、語言和更新日期，同步產生 [純文字 Sitemap](https://ahohty41.github.io/mark6-phone-app/sitemap.txt)，每行一個完整網址。兩份清單隨同一次建站更新，不另行查詢伺服器。若有重複、遺漏或非本站內容網址，建置會停止。驗證檔不列入清單。
- 正式頁以目錄網址連回首頁和歷史紀錄，與標準網址一致。本機預覽保留 index.html 方便直接開啟。測試時由歷史詳情按「核對」確認仍會選中該期。
- 如 Search Console 顯示「無法擷取」，先核對網址前綴、實際 HTTP 回應、人工判決處罰及「測試線上網址」內的檢索和擷取狀態。可用純文字清單獨立檢查。即時測試、Sitemap 探索數及已編入索引數應分開核對。毋須逐期重交或為 XML 本身要求建立索引。

## 資料來源

首次匯入的 25/072 至 26/137 期號碼節選自[彩友圈](https://cyq369.top/)的[歷史資料集](https://github.com/marksixdata/marksix-draws-dataset)，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 標註。限香港資料，套用統一日期、期數、兩位數號碼及排序。第 27/001 期結果、該期及第 26/136 期派彩按 App 既有公開結果畫面整理。其餘歷史派彩沒有預填。以上資料未向馬會重新查詢，僅供參考。
