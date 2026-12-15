/**
 * TypeFlow 設定檔
 *
 * 【離線 / 純前端模式】
 *   保持 url 與 anonKey 為空字串，網站會自動使用瀏覽器 localStorage 儲存紀錄，
 *   不需要後端即可直接開啟使用或部署到 GitHub Pages。
 *
 * 【Supabase 雲端模式（方案 1）】
 *   1. 在 Supabase 建立專案並執行 supabase/schema.sql
 *   2. 將 Project Settings -> API 中的 Project URL 與 anon public key 填入下方
 *   3. 取消 index.html 中 Supabase CDN script 的註解（或自動載入）
 */
window.TYPEFLOW_CONFIG = {
  supabase: {
    url: '',      // 例如: 'https://xxxxxxxxxxxx.supabase.co'
    anonKey: '',  // 例如: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...'
  },
};
