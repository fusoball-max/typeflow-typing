# TypeFlow · 字流中英文打字練習平臺（第一＋第二階段）

融合「專業打字與防作弊引擎」與「校內課堂教學流程」的公網打字平臺。預設免伺服器即可本機試用與部署至 **GitHub Pages**，填入 **Supabase** 金鑰後即刻升級為完整全端雲端教學平臺！

## 已完成核心功能

### 第一階段：打字核心與自學體驗
- **開考前輸入法暖身檢測（可開關）**：開始前試打驗證詞（`學習` / `学习` / `hello`），確保系統輸入法已切對。
- **漏字自動對齊（Diff Alignment）**：跳過字元標示橘色漏字，後續字元自動對齊變綠，不再整段連鎖變紅。
- **防作弊引擎**：攔截剪貼簿貼上、拖曳灌入與疑似語音批量輸入，並於前端與資料庫層雙重限制合理速度上限。
- **中文拼音輔助 ＋ 五指虛擬鍵盤**：支援一鍵開關帶聲調 Ruby 拼音標註、指法步驟與多鍵高亮虛擬鍵盤；支援按鍵音效與 `A− / A+` 字體縮放。
- **分級題庫**：繁體中文 24 首古詩選篇面板（附詩名、拼音、作者、字數）、小學詞彙、成語佳句、生活短文；English 中／上／下／混合分區、Common Words、Articles（單字防行尾斷裂）、Code；自訂文章支援貼上與匯入 `.txt`。
- **結算分析與成績單圖片**：提供 `S / A / B / C / 待加強` 等第、SVG 速度曲線圖、弱鍵／常錯字分析與高解析度驗證成績單 PNG 下載。

### 第二階段：教師出題、6 位數課堂代碼與 Supabase 雲端後端
- **學生免註冊 6 位數課堂代碼（`課堂代碼` 分頁）**：
  - 學生輸入老師發佈的 6 位數代碼＋姓名即可領題作答，亦支援**直達連結**（`?code=123456`）一點即開。
  - 完成後自動交卷並顯示已提交次數（多次嘗試取最高分），本機預覽模式內建示範代碼 **`123456`** 可直接體驗。
- **教師出題與成績管理後台（`教師後台` 分頁）**：
  - 快速套用內建 24 首古詩／英文分區或自訂文本出題，設定限時／整篇、最大作答次數、評分等第預設（初學友善／標準／進階挑戰）與有效期。
  - 查看全班繳交明細、單筆刪除讓學生重測、一鍵複製代碼或學生直達連結、**匯出 Excel 相容 CSV（UTF-8 BOM 不亂碼）**。
  - **請假補測名單**：將請假學生加入補測名單，即使任務過期仍允許該生補交。
- **公網隱私與防作弊安全架構（Supabase RLS + RPC）**：
  - `assignment_submissions` 與 `assignment_leaves` 對匿名訪客完全不可 `SELECT`，公網無法窺視任何學生姓名與成績。
  - 學生領題與交卷透過 Postgres `SECURITY DEFINER` RPC（`get_assignment_by_code`、`submit_assignment_attempt`），在資料庫伺服器端直接驗證過期、請假補測、作答次數上限、速度上限並重算等第。

---

## 5 分鐘啟用 Supabase 雲端模式

本專案已設定好**自動偵測與動態載入 Supabase SDK**，啟用雲端只需要 4 步：

1. 前往 https://supabase.com 使用 GitHub 帳號免費登入並建立新專案（Region 建議選 **Singapore / Tokyo** 連線最快）。
2. 在 Supabase 左側選單進入 **SQL Editor → New query**，完整貼上本專案 [supabase/schema.sql](supabase/schema.sql) 並點擊 **Run** 執行。
3. 進入 **Project Settings → API Keys**（或 **Data API / API**）複製：
   - **Project URL**（`https://xxxx.supabase.co`）
   - **Publishable key**（`sb_publishable_...`）或 legacy **anon public key**
   填入本專案的 `js/config.js` 對應欄位。
4. 進入 **Authentication → URL Configuration**，將你的 GitHub Pages 網址填入 **Site URL** 與 **Redirect URLs**（例如 `https://你的帳號.github.io/專案名/`）。
5. 將更新後的檔案推送／上傳回 GitHub Pages，點擊網站右上角註冊教師帳號並登入，即可開始公網發佈 6 位數課堂代碼與即時收卷！
