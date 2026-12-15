/**
 * TypeFlow 設定檔（支援 Supabase 雲端模式與本機離線預覽雙模式）
 *
 * 【啟用第二階段 Supabase 雲端模式步驟】
 *   1. 到 https://supabase.com 建立免費專案
 *   2. 在 Supabase Dashboard -> SQL Editor 貼上並執行 supabase/schema.sql
 *   3. 到 Project Settings -> API Keys（或 Data API / API）複製：
 *      - Project URL（例如 https://xxxxxxxxxxxx.supabase.co）
 *      - Publishable key（sb_publishable_...）或 Legacy anon public key（eyJ...）
 *   4. 填入下方 url 與 anonKey，網站就會自動啟用真實雲端登入、教師出題、6 位數課堂代碼與即時排行榜！
 */
window.TYPEFLOW_CONFIG = {
  supabase: {
    url: 'https://frjazienumnciosgiuwh.supabase.co',
    anonKey: 'sb_publishable_j1a-ya64r2Jx6Ej3M_x9pQ_Fs1nR_9A',
  },
};
