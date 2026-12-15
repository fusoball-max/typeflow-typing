# TypeFlow · 字流中英文打字練習平臺（第一階段完整核心）

融合「專業打字與輸入法引擎」與「學生友善教學設計」的免編譯靜態打字平臺。可直接本機雙擊開啟使用，也能零設定部署至 **GitHub Pages**，並已預留 **Supabase（第二階段雲端資料庫）** 完整接軌介面。

## 第一階段已實作核心功能

- **開考前輸入法暖身檢測（可開關）**：開始前先試打驗證詞（`學習` / `学习` / `hello`），確認作業系統輸入法已切對才進入正式練習。
- **漏字自動對齊引擎（Diff Alignment）**：刻意跳過字元時只將漏字標為橘色，後續打對的字會自動重新對齊變綠，徹底解決「漏一字、整篇連鎖變紅」的挫折感。
- **防作弊機制**：攔截剪貼簿貼上、拖曳灌入與疑似語音批量灌入（自動撤回並警告），並於資料庫與本機層同時設定合理速度上限。
- **中文輸入法友善 ＋ 拼音指法引導**：
  - 正確隔離 IME 組字過程（`compositionstart`/`compositionend`）不誤判閃紅。
  - 內建離線拼音字典，支援一鍵開關 **拼音提示**，即時顯示帶聲調 Ruby 上標、按鍵順序、五指手指分工與多鍵高亮虛擬鍵盤。
- **分級中英文題庫與英文防斷字排版**：
  - **繁體中文**：24 首精選古詩詞（附詩名、拼音、作者、字數選篇面板，可自由點選指定詩作）、小學詞彙（防重複抽題）、成語佳句、澳門生活短文。
  - **English**：`中排 ASDF`、`上排 QWERTY`、`下排 ZXCV`、`混合三區`、`Common Words`、`Articles`、`Code`，並以單字群組包覆避免行尾腰斬英文單字。
  - **自訂文章**：支援手動貼上或直接匯入 `.txt` 純文字檔。
- **正向激勵、分析與成績單圖片匯出**：
  - 即時連擊（`🔥 連擊`）、按鍵與完成音效、`A− / A+` 字體縮放、深淺雙主題。
  - 結算提供 **S / A / B / C / 待加強** 等第評定、SVG 速度曲線圖、本次常錯／漏字弱鍵分析、防作弊檢核結果，並支援一鍵**下載高解析度驗證成績單 PNG 圖片**。
- **三維度排行榜**：支援 **⚡ 速度榜（準確率 ≥ 80% 才入榜）**、**🎯 正確率榜**、**🔥 勤奮榜（累積練習次數）**。

## 專案結構

```text
typeflow-typing-platform/
├── index.html          # 主介面（直接雙擊即可在瀏覽器試用）
├── css/
│   └── style.css       # 深淺雙主題、Ruby 上標、單字防斷行與響應式樣式
├── js/
│   ├── config.js       # Supabase 金鑰設定檔（第二階段填寫）
│   ├── ime-data.js     # 離線漢語拼音字典與五指指法對照表
│   ├── texts.js        # 英文鍵盤分區、古詩詞、詞彙與分級題庫
│   ├── engine.js       # 漏字自動對齊、防作弊偵測、等第評定與 Canvas 成績單
│   ├── storage.js      # LocalStorage + Supabase 雙模式與三維排行榜
│   ├── keyboard.js     # 五指虛擬鍵盤（多鍵高亮）與 Web Audio 音效
│   └── app.js          # 主控制器與中文 IME 事件引擎
└── supabase/
    └── schema.sql      # 第二階段 Supabase PostgreSQL 建表與 RLS 權限腳本
```

## 快速試用與部署至 GitHub Pages

1. **本機試用**：直接雙擊 `index.html` 即可開始體驗所有第一階段功能。
2. **免費部署至 GitHub Pages**：將此資料夾內檔案推送到公開 GitHub Repository 的 `main` 分支，於 **Settings → Pages** 選擇 `Deploy from a branch` (`main` / `/ (root)`) 即可公開訪問。
3. **升級第二階段（Supabase 雲端化）**：在 Supabase SQL Editor 執行 `supabase/schema.sql`，將 `Project URL` 與 `anon key` 填入 `js/config.js`，並取消 `index.html` 底部 Supabase SDK 註解即可啟用雲端登入與即時排行榜。
