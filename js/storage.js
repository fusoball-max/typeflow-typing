/**
 * TypeFlow 三角色權限資料存取層（管理員 / 老師 / 學生）
 * - 支援 Supabase Auth + PostgreSQL（嚴格依 profiles.role 區分權限）
 * - 支援本機離線三角色快速體驗模式（管理員 / 老師 / 學生）
 */
(function () {
  const LS_KEYS = {
    HISTORY: 'typeflow_history_v2',
    CUSTOM_TEXTS: 'typeflow_custom_texts_v1',
    PREFS: 'typeflow_prefs_v3',
    ASSIGNMENTS: 'typeflow_assignments_v1',
    SUBMISSIONS: 'typeflow_submissions_v1',
    LEAVES: 'typeflow_leaves_v1',
    LOCAL_SESSION: 'typeflow_local_session_v1',
    LOCAL_USERS: 'typeflow_local_users_v1',
    MINDMAP_DRAFT: 'typeflow_mindmap_draft_v1',
    MINDMAP_TASKS: 'typeflow_mindmap_tasks_v1',
    MINDMAP_SUBS: 'typeflow_mindmap_subs_v1',
  };

  const ROLE_LABELS = {
    admin: '管理員',
    teacher: '老師',
    student: '學生',
    guest: '訪客',
  };

  const INTERNAL_ACCOUNT_DOMAIN = '@typeflow.local';

  function accountToAuthEmail(rawAccount) {
    const cleaned = String(rawAccount || '').trim().toLowerCase();
    if (!cleaned) return '';
    return cleaned.includes('@') ? cleaned : cleaned + INTERNAL_ACCOUNT_DOMAIN;
  }

  function formatAccountDisplay(rawEmail) {
    const str = String(rawEmail || '').trim();
    if (str.toLowerCase().endsWith(INTERNAL_ACCOUNT_DOMAIN)) {
      return str.slice(0, -INTERNAL_ACCOUNT_DOMAIN.length);
    }
    return str;
  }

  function parseClassList(raw) {
    const parts = String(raw || '')
      .split(/[,，、/\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return Array.from(new Set(parts)).slice(0, 20);
  }

  const DEMO_LEADERBOARD = {
    'zh-TW': [
      { displayName: '晨風鍵客 (示範)', wpm: 72, cpm: 72, accuracy: 98.6, grade: 'S', gradeTone: 'gold', sessions: 18, createdAt: '2026-12-10T09:15:00Z' },
      { displayName: '墨韻小書生 (示範)', wpm: 56, cpm: 56, accuracy: 97.4, grade: 'S', gradeTone: 'gold', sessions: 26, createdAt: '2026-12-11T14:20:00Z' },
      { displayName: '古詩快手 (示範)', wpm: 42, cpm: 42, accuracy: 96.2, grade: 'A', gradeTone: 'green', sessions: 14, createdAt: '2026-12-12T20:05:00Z' },
    ],
    'zh-CN': [
      { displayName: '双拼达人 (示范)', wpm: 78, cpm: 78, accuracy: 98.8, grade: 'S', gradeTone: 'gold', sessions: 22, createdAt: '2026-12-10T10:00:00Z' },
      { displayName: '青云键盘 (示范)', wpm: 61, cpm: 61, accuracy: 97.1, grade: 'S', gradeTone: 'gold', sessions: 15, createdAt: '2026-12-12T16:30:00Z' },
    ],
    en: [
      { displayName: 'SwiftKeys (Demo)', wpm: 86, cpm: 430, accuracy: 99.1, grade: 'S', gradeTone: 'gold', sessions: 21, createdAt: '2026-12-10T07:30:00Z' },
      { displayName: 'Aria.dev (Demo)', wpm: 68, cpm: 340, accuracy: 98.2, grade: 'S', gradeTone: 'gold', sessions: 17, createdAt: '2026-12-11T19:15:00Z' },
    ],
  };

  let supabaseClient = null;
  let currentUser = null; // null = 未登入
  let cloudInitError = '';

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // 忽略配額限制
    }
  }

  function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
      if (window.supabase && typeof window.supabase.createClient === 'function') {
        resolve();
        return;
      }
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) {
        existing.addEventListener('load', resolve);
        existing.addEventListener('error', reject);
        return;
      }
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('無法載入 Supabase SDK'));
      document.head.appendChild(s);
    });
  }

  function normalizeSupabaseUrl(raw) {
    return String(raw || '')
      .trim()
      .replace(/\/rest\/v1\/?$/i, '')
      .replace(/\/+$/, '');
  }

  async function loadSupabaseSdkWithFallback() {
    const urls = [
      'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
      'https://unpkg.com/@supabase/supabase-js@2/dist/umd/supabase.js',
    ];
    let lastErr = null;
    for (let i = 0; i < urls.length; i++) {
      try {
        await loadScriptOnce(urls[i]);
        if (window.supabase && typeof window.supabase.createClient === 'function') {
          return;
        }
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('無法載入 Supabase SDK（請檢查網路連線或瀏覽器是否封鎖 CDN）');
  }

  function seedLocalDemoData() {
    if (readJson(LS_KEYS.LOCAL_USERS, null) === null) {
      writeJson(LS_KEYS.LOCAL_USERS, [
        { id: 'demo-admin', email: 'admin', display_name: '林主任（示範管理員）', role: 'admin', class_name: '資訊組', managed_classes: [], student_no: '', is_active: true, created_at: new Date().toISOString() },
        { id: 'demo-teacher', email: 'teacher01', display_name: '黃老師（示範老師）', role: 'teacher', class_name: 'P3A, P3B', managed_classes: ['P3A', 'P3B'], student_no: '', is_active: true, created_at: new Date().toISOString() },
        { id: 'demo-student', email: 'p3a01', display_name: '陳大文（示範學生）', role: 'student', class_name: 'P3A', managed_classes: [], student_no: '01', is_active: true, created_at: new Date().toISOString() },
      ]);
    }
    if (readJson(LS_KEYS.ASSIGNMENTS, null) === null) {
      const demoId = 'local-asgn-1';
      writeJson(LS_KEYS.ASSIGNMENTS, [
        {
          id: demoId,
          teacher_id: 'demo-teacher',
          code: '123456',
          title: '範例任務：唐詩《靜夜思》隨堂測評',
          class_name: 'P3A',
          language: 'zh-TW',
          mode: 'passage',
          duration_seconds: 0,
          max_attempts: 3,
          content: '床前明月光，疑是地上霜。舉頭望明月，低頭思故鄉。',
          grade_preset: 'friendly',
          is_active: true,
          starts_at: new Date(Date.now() - 3600000).toISOString(),
          expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
          created_at: new Date().toISOString(),
        },
      ]);
      writeJson(LS_KEYS.SUBMISSIONS, [
        {
          id: 'local-sub-1',
          assignment_id: demoId,
          student_user_id: 'demo-student',
          student_name: '陳大文（示範學生）',
          student_no: '01',
          attempt_number: 1,
          wpm: 28,
          cpm: 28,
          accuracy: 95.8,
          correct_chars: 23,
          error_chars: 1,
          missing_chars: 0,
          duration_seconds: 49,
          grade: 'A',
          anti_cheat_passed: true,
          verify_code: 'TF-DEMO-0001',
          created_at: new Date(Date.now() - 1800000).toISOString(),
        },
      ]);
      writeJson(LS_KEYS.LEAVES, []);
    }
  }

  async function hydrateCloudProfile(authUser) {
    if (!supabaseClient || !authUser) {
      currentUser = null;
      return null;
    }

    const { data: profile, error } = await supabaseClient
      .from('profiles')
      .select('id, email, display_name, role, class_name, managed_classes, student_no, is_active')
      .eq('id', authUser.id)
      .maybeSingle();

    if (error) {
      console.error('[TypeFlow] 讀取 profiles 失敗：', error.message, error);
      throw new Error('讀取帳號角色失敗：' + error.message);
    }

    if (profile && profile.is_active === false) {
      await supabaseClient.auth.signOut();
      currentUser = null;
      throw new Error('此帳號已被管理員停用，請聯繫管理員');
    }

    const resolvedRole = (profile && profile.role) || 'student';
    const managedArr =
      profile && Array.isArray(profile.managed_classes) && profile.managed_classes.length > 0
        ? profile.managed_classes
        : (resolvedRole === 'teacher' ? parseClassList(profile && profile.class_name) : []);

    currentUser = {
      id: authUser.id,
      email: formatAccountDisplay((profile && profile.email) || authUser.email || ''),
      displayName:
        (profile && profile.display_name) ||
        (authUser.user_metadata && authUser.user_metadata.display_name) ||
        formatAccountDisplay(authUser.email || '使用者').split('@')[0],
      role: resolvedRole,
      className: (profile && profile.class_name) || '',
      managedClasses: managedArr,
      studentNo: (profile && profile.student_no) || '',
      isActive: true,
      isCloud: true,
    };
    return currentUser;
  }

  async function touchLastLogin(force) {
    if (!supabaseClient || !currentUser || !currentUser.isCloud) return;
    const sessionKey = 'typeflow_login_recorded_' + currentUser.id;
    if (!force && sessionStorage.getItem(sessionKey) === '1') return;
    try {
      await supabaseClient.rpc('record_user_login');
      sessionStorage.setItem(sessionKey, '1');
    } catch {
      // 若資料庫尚未新增 last_login_at，不影響正常登入流程
    }
  }

  async function init() {
    seedLocalDemoData();
    const cfg = window.TYPEFLOW_CONFIG && window.TYPEFLOW_CONFIG.supabase;
    const cleanUrl = normalizeSupabaseUrl(cfg && cfg.url);
    const cleanKey = String((cfg && cfg.anonKey) || '').trim();

    if (cleanUrl && cleanKey) {
      try {
        await loadSupabaseSdkWithFallback();
        if (window.supabase && typeof window.supabase.createClient === 'function') {
          supabaseClient = window.supabase.createClient(cleanUrl, cleanKey);
          const { data } = await supabaseClient.auth.getUser();
          if (data && data.user) {
            await hydrateCloudProfile(data.user);
            touchLastLogin(false);
          } else if (sessionStorage.getItem('typeflow_guest_mode') === '1') {
            enterGuestMode();
          }
        }
      } catch (err) {
        cloudInitError = err.message || 'Supabase 初始化失敗';
        console.warn('[TypeFlow] Supabase 載入失敗：', cloudInitError);
      }
    } else {
      // 本機離線模式恢復先前登入的示範角色
      const savedLocalId = localStorage.getItem(LS_KEYS.LOCAL_SESSION);
      if (savedLocalId) {
        const users = readJson(LS_KEYS.LOCAL_USERS, []);
        const found = users.find((u) => u.id === savedLocalId && u.is_active !== false);
        if (found) {
          currentUser = {
            id: found.id,
            email: formatAccountDisplay(found.email),
            displayName: found.display_name,
            role: found.role,
            className: found.class_name || '',
            managedClasses: Array.isArray(found.managed_classes) && found.managed_classes.length
              ? found.managed_classes
              : (found.role === 'teacher' ? parseClassList(found.class_name) : []),
            studentNo: found.student_no || '',
            isActive: true,
            isCloud: false,
          };
        }
      }
    }
    return currentUser;
  }

  function isCloudEnabled() {
    return Boolean(supabaseClient);
  }

  function getCloudInitError() {
    return cloudInitError;
  }

  function isLoggedIn() {
    return Boolean(currentUser);
  }

  function isGuest() {
    return Boolean(currentUser && currentUser.role === 'guest');
  }

  function getUser() {
    return currentUser;
  }

  function getRoleLabel(role) {
    return ROLE_LABELS[role] || '學生';
  }

  function enterGuestMode() {
    sessionStorage.setItem('typeflow_guest_mode', '1');
    currentUser = {
      id: 'guest',
      email: '',
      displayName: '訪客同學',
      role: 'guest',
      className: '',
      managedClasses: [],
      studentNo: '',
      isActive: true,
      isCloud: false,
    };
    return currentUser;
  }

  function demoLogin(role) {
    const users = readJson(LS_KEYS.LOCAL_USERS, []);
    const found = users.find((u) => u.role === role) || users[0];
    if (!found) throw new Error('找不到示範帳號');
    if (found.is_active === false) throw new Error('此示範帳號已停用');
    found.last_login_at = new Date().toISOString();
    writeJson(LS_KEYS.LOCAL_USERS, users);
    localStorage.setItem(LS_KEYS.LOCAL_SESSION, found.id);
    currentUser = {
      id: found.id,
      email: formatAccountDisplay(found.email),
      displayName: found.display_name,
      role: found.role,
      className: found.class_name || '',
      managedClasses: Array.isArray(found.managed_classes) && found.managed_classes.length
        ? found.managed_classes
        : (found.role === 'teacher' ? parseClassList(found.class_name) : []),
      studentNo: found.student_no || '',
      isActive: true,
      isCloud: false,
    };
    return currentUser;
  }

  async function signIn(account, password) {
    if (!supabaseClient) throw new Error('尚未連線至伺服器');
    const authEmail = accountToAuthEmail(account);
    if (!authEmail) throw new Error('請輸入帳號');
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email: authEmail, password });
    if (error) throw error;
    const profile = await hydrateCloudProfile(data.user);
    await touchLastLogin(true);
    return profile;
  }

  async function signUp(email, password, displayName, className, studentNo) {
    if (!supabaseClient) throw new Error('尚未連結 Supabase 雲端資料庫');
    const { data, error } = await supabaseClient.auth.signUp({
      email,
      password,
      options: {
        data: {
          display_name: (displayName || email.split('@')[0]).trim(),
          class_name: (className || '').trim(),
          student_no: (studentNo || '').trim(),
        },
      },
    });
    if (error) throw error;
    // 若 Supabase 關閉信箱驗證，註冊完會直接帶回 session，立即登入
    if (data && data.session && data.user) {
      const profile = await hydrateCloudProfile(data.user);
      return { signedIn: true, user: profile };
    }
    return { signedIn: false, user: null };
  }

  async function signOut() {
    if (supabaseClient) {
      await supabaseClient.auth.signOut();
    }
    sessionStorage.removeItem('typeflow_guest_mode');
    localStorage.removeItem(LS_KEYS.LOCAL_SESSION);
    currentUser = null;
  }

  async function updateOwnProfile(fields) {
    if (!currentUser) throw new Error('尚未登入');
    const displayName = (fields.displayName || '').trim().slice(0, 32);
    const className = (fields.className || '').trim().slice(0, 32);
    const studentNo = (fields.studentNo || '').trim().slice(0, 16);
    if (!displayName) throw new Error('姓名／暱稱不可為空');

    if (supabaseClient && currentUser.isCloud) {
      const { error } = await supabaseClient
        .from('profiles')
        .update({
          display_name: displayName,
          class_name: className,
          student_no: studentNo,
          updated_at: new Date().toISOString(),
        })
        .eq('id', currentUser.id);
      if (error) throw error;
    } else {
      const users = readJson(LS_KEYS.LOCAL_USERS, []);
      users.forEach((u) => {
        if (u.id === currentUser.id) {
          u.display_name = displayName;
          u.class_name = className;
          u.student_no = studentNo;
        }
      });
      writeJson(LS_KEYS.LOCAL_USERS, users);
    }

    currentUser.displayName = displayName;
    currentUser.className = className;
    currentUser.studentNo = studentNo;
    return currentUser;
  }

  async function changeOwnPassword(newPassword) {
    if (!currentUser || currentUser.role === 'guest') {
      throw new Error('請先登入帳號後再修改密碼');
    }
    const pwd = String(newPassword || '').trim();
    if (pwd.length < 6) {
      throw new Error('新密碼至少需要 6 碼');
    }

    if (supabaseClient && currentUser.isCloud) {
      const { error } = await supabaseClient.auth.updateUser({ password: pwd });
      if (error) throw error;
    }
    return { ok: true };
  }

  async function adminResetPassword(userId, newPassword) {
    if (!currentUser || currentUser.role !== 'admin') {
      throw new Error('僅管理員可重設他人密碼');
    }
    const pwd = String(newPassword || '').trim();
    if (pwd.length < 6) {
      throw new Error('新密碼至少需要 6 碼');
    }

    if (supabaseClient && currentUser.isCloud) {
      const { data: sessionData } = await supabaseClient.auth.getSession();
      const accessToken = sessionData && sessionData.session && sessionData.session.access_token;
      if (!accessToken) {
        throw new Error('登入憑證已過期，請重新登入管理員帳號');
      }

      const cfg = window.TYPEFLOW_CONFIG && window.TYPEFLOW_CONFIG.supabase;
      const baseUrl = normalizeSupabaseUrl(cfg && cfg.url);
      const publishableKey = String((cfg && cfg.anonKey) || '').trim();

      let resp;
      try {
        resp = await fetch(`${baseUrl}/functions/v1/admin-create-users`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: publishableKey,
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            action: 'reset_password',
            userId,
            newPassword: pwd,
          }),
        });
      } catch {
        throw new Error('無法連線至管理服務，請確認已部署最新版雲端函式');
      }

      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data || !data.ok) {
        throw new Error((data && (data.error || data.message)) || `重設失敗（HTTP ${resp.status}）`);
      }
      return data;
    }

    return { ok: true, message: '單機模式已更新密碼' };
  }

  async function callAdminEdgeFunction(bodyObj) {
    const { data: sessionData } = await supabaseClient.auth.getSession();
    const accessToken = sessionData && sessionData.session && sessionData.session.access_token;
    if (!accessToken) throw new Error('登入憑證已過期，請重新登入管理員帳號');

    const cfg = window.TYPEFLOW_CONFIG && window.TYPEFLOW_CONFIG.supabase;
    const baseUrl = normalizeSupabaseUrl(cfg && cfg.url);
    const publishableKey = String((cfg && cfg.anonKey) || '').trim();

    let resp;
    try {
      resp = await fetch(`${baseUrl}/functions/v1/admin-create-users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: publishableKey,
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(bodyObj),
      });
    } catch {
      throw new Error('無法連線至雲端管理服務，請確認管理服務已更新至最新版本');
    }

    const data = await resp.json().catch(() => null);
    if (!resp.ok || !data || !data.ok) {
      throw new Error((data && (data.error || data.message)) || `操作失敗（HTTP ${resp.status}）`);
    }
    return data;
  }

  async function adminDeleteUsers(userIds) {
    if (!currentUser || currentUser.role !== 'admin') {
      throw new Error('僅管理員可刪除帳號');
    }
    const safeIds = (userIds || []).filter((id) => String(id) !== String(currentUser.id));
    if (safeIds.length === 0) {
      throw new Error('沒有可刪除的帳號（不可刪除管理員本人）');
    }

    if (supabaseClient && currentUser.isCloud) {
      let deletedCount = 0;
      const failed = [];
      const chunkSize = 80;
      for (let i = 0; i < safeIds.length; i += chunkSize) {
        const chunk = safeIds.slice(i, i + chunkSize);
        const res = await callAdminEdgeFunction({ action: 'delete_users', userIds: chunk });
        deletedCount += Number(res.deletedCount || 0);
        if (Array.isArray(res.failed)) failed.push(...res.failed);
      }
      return { ok: true, deletedCount, failedCount: failed.length, failed };
    }

    const idSet = new Set(safeIds.map(String));
    const users = readJson(LS_KEYS.LOCAL_USERS, []);
    const remaining = users.filter((u) => !idSet.has(String(u.id)));
    const deletedCount = users.length - remaining.length;
    writeJson(LS_KEYS.LOCAL_USERS, remaining);
    return { ok: true, deletedCount, failedCount: 0, failed: [] };
  }

  async function adminBulkResetPassword(userIds, newPassword) {
    if (!currentUser || currentUser.role !== 'admin') {
      throw new Error('僅管理員可批量重設密碼');
    }
    const pwd = String(newPassword || '').trim();
    if (pwd.length < 6) throw new Error('新密碼至少需要 6 碼');
    if (!userIds || userIds.length === 0) throw new Error('請至少勾選一個帳號');

    if (supabaseClient && currentUser.isCloud) {
      let updatedCount = 0;
      const failed = [];
      const chunkSize = 80;
      for (let i = 0; i < userIds.length; i += chunkSize) {
        const chunk = userIds.slice(i, i + chunkSize);
        const res = await callAdminEdgeFunction({ action: 'bulk_reset_password', userIds: chunk, newPassword: pwd });
        updatedCount += Number(res.updatedCount || 0);
        if (Array.isArray(res.failed)) failed.push(...res.failed);
      }
      return { ok: true, updatedCount, failedCount: failed.length, failed };
    }
    return { ok: true, updatedCount: userIds.length, failedCount: 0, failed: [] };
  }

  async function adminBulkUpdateUsers(userIds, patch) {
    if (!currentUser || currentUser.role !== 'admin') {
      throw new Error('僅管理員可批量更新帳號');
    }
    const safeIds = (userIds || []).filter((id) => !(patch.isActive === false && String(id) === String(currentUser.id)));
    if (safeIds.length === 0) throw new Error('沒有可更新的帳號');

    const updateFields = { updated_at: new Date().toISOString() };
    if (typeof patch.isActive === 'boolean') updateFields.is_active = patch.isActive;
    if (typeof patch.className === 'string') updateFields.class_name = patch.className.trim().slice(0, 32);

    if (supabaseClient && currentUser.isCloud) {
      const { error } = await supabaseClient
        .from('profiles')
        .update(updateFields)
        .in('id', safeIds);
      if (error) throw error;
      return { ok: true, updatedCount: safeIds.length };
    }

    const idSet = new Set(safeIds.map(String));
    const users = readJson(LS_KEYS.LOCAL_USERS, []);
    users.forEach((u) => {
      if (idSet.has(String(u.id))) Object.assign(u, updateFields);
    });
    writeJson(LS_KEYS.LOCAL_USERS, users);
    return { ok: true, updatedCount: safeIds.length };
  }

  function exportUsersCsv(usersList, filenameTag) {
    const headers = ['帳號', '姓名', '角色', '班級/任教班級', '座號', '帳號狀態', '上次登入時間', '建立時間'];
    const csvEscape = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const rows = [headers.map(csvEscape).join(',')];

    (usersList || []).forEach((u) => {
      const cls = Array.isArray(u.managed_classes) && u.managed_classes.length
        ? u.managed_classes.join(', ')
        : (u.class_name || '');
      rows.push([
        formatAccountDisplay(u.email || ''),
        u.display_name || '',
        getRoleLabel(u.role),
        cls,
        u.student_no || '',
        u.is_active === false ? '已停用' : '啟用中',
        u.last_login_at ? new Date(u.last_login_at).toLocaleString('zh-Hant') : '尚未登入',
        u.created_at ? new Date(u.created_at).toLocaleString('zh-Hant') : '',
      ].map(csvEscape).join(','));
    });

    const blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `TypeFlow_帳號名單_${filenameTag || '全部'}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  // ======================== 管理員專屬：帳號與角色管理 ========================
  async function listAllProfiles() {
    if (!currentUser || currentUser.role !== 'admin') {
      throw new Error('需要管理員權限');
    }

    if (supabaseClient && currentUser.isCloud) {
      let { data, error } = await supabaseClient
        .from('profiles')
        .select('id, email, display_name, role, class_name, managed_classes, student_no, is_active, created_at, last_login_at')
        .order('created_at', { ascending: false });
      // 若尚未執行 last-login-migration.sql，自動降級查詢避免管理後台報錯
      if (error && String(error.message || '').includes('last_login_at')) {
        const fallback = await supabaseClient
          .from('profiles')
          .select('id, email, display_name, role, class_name, managed_classes, student_no, is_active, created_at')
          .order('created_at', { ascending: false });
        data = fallback.data;
        error = fallback.error;
      }
      if (error) throw error;
      return (data || []).map((u) => Object.assign({}, u, { email: formatAccountDisplay(u.email) }));
    }

    return readJson(LS_KEYS.LOCAL_USERS, []);
  }

  async function adminUpdateUser(userId, patch) {
    if (!currentUser || currentUser.role !== 'admin') {
      throw new Error('需要管理員權限');
    }
    if (String(userId) === String(currentUser.id) && (patch.role !== 'admin' || patch.isActive === false)) {
      throw new Error('不可停用或取消自己的管理員權限');
    }

    const managedList = patch.role === 'teacher' ? parseClassList(patch.className) : [];
    const normalizedClass = patch.role === 'teacher'
      ? managedList.join(', ')
      : (patch.className || '').trim().slice(0, 32);

    const updateObj = {
      role: patch.role,
      class_name: normalizedClass,
      managed_classes: managedList,
      student_no: (patch.studentNo || '').trim().slice(0, 16),
      is_active: patch.isActive !== false,
      updated_at: new Date().toISOString(),
    };

    if (supabaseClient && currentUser.isCloud) {
      const { error } = await supabaseClient
        .from('profiles')
        .update(updateObj)
        .eq('id', userId);
      if (error) throw error;
      return;
    }

    const users = readJson(LS_KEYS.LOCAL_USERS, []);
    users.forEach((u) => {
      if (String(u.id) === String(userId)) {
        Object.assign(u, updateObj);
      }
    });
    writeJson(LS_KEYS.LOCAL_USERS, users);
  }

  /**
   * 管理員專屬：單筆或批量建立老師／學生／管理員帳號
   * 雲端模式透過 Edge Function (admin-create-users) 安全執行，不會影響目前管理員登入狀態
   */
  async function adminCreateUsers(usersList) {
    if (!currentUser || currentUser.role !== 'admin') {
      throw new Error('僅管理員可建立帳號');
    }
    if (!Array.isArray(usersList) || usersList.length === 0) {
      throw new Error('請至少填寫一筆帳號資料');
    }

    if (supabaseClient && currentUser.isCloud) {
      const { data: sessionData } = await supabaseClient.auth.getSession();
      const accessToken = sessionData && sessionData.session && sessionData.session.access_token;
      if (!accessToken) {
        throw new Error('登入憑證已過期，請重新登入管理員帳號');
      }

      const cfg = window.TYPEFLOW_CONFIG && window.TYPEFLOW_CONFIG.supabase;
      const baseUrl = normalizeSupabaseUrl(cfg && cfg.url);
      const publishableKey = String((cfg && cfg.anonKey) || '').trim();

      let resp;
      try {
        resp = await fetch(`${baseUrl}/functions/v1/admin-create-users`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: publishableKey,
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ users: usersList }),
        });
      } catch {
        throw new Error('無法連線至管理員建帳服務，請確認已部署 Edge Function (admin-create-users)');
      }

      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data || !data.ok) {
        if (resp.status === 404) {
          throw new Error('尚未部署雲端建帳函式（請先於後台建立 Edge Function：admin-create-users）');
        }
        throw new Error((data && (data.error || data.message)) || `建立失敗（HTTP ${resp.status}）`);
      }
      return data;
    }

    // 單機模式模擬建立
    const existing = readJson(LS_KEYS.LOCAL_USERS, []);
    const created = [];
    const failed = [];
    const validRoles = ['admin', 'teacher', 'student'];

    usersList.forEach((item) => {
      const rawAccount = String(item.email || '').trim().toLowerCase();
      const account = formatAccountDisplay(rawAccount);
      const password = String(item.password || '').trim();
      const displayName = String(item.displayName || '').trim() || account.split('@')[0];
      const role = validRoles.includes(item.role) ? item.role : 'student';
      const className = String(item.className || '').trim();
      const studentNo = String(item.studentNo || '').trim();

      if (!account || (!account.includes('@') && !/^[a-z0-9._-]{2,32}$/.test(account))) {
        failed.push({ email: account || '(空白)', displayName, error: '帳號僅限 2~32 碼英數字或標準信箱' });
        return;
      }
      if (password.length < 6) {
        failed.push({ email: account, displayName, error: '密碼至少需要 6 碼' });
        return;
      }
      if (existing.some((u) => formatAccountDisplay(u.email || '').toLowerCase() === account)) {
        failed.push({ email: account, displayName, error: '此帳號已存在' });
        return;
      }

      const row = {
        id: 'local-u-' + Date.now() + '-' + Math.random().toString(16).slice(2, 6),
        email: account,
        display_name: displayName,
        role,
        class_name: className,
        student_no: studentNo,
        is_active: true,
        created_at: new Date().toISOString(),
      };
      existing.unshift(row);
      created.push({ id: row.id, email: account, displayName, role, className, studentNo });
    });

    writeJson(LS_KEYS.LOCAL_USERS, existing);
    return { ok: true, createdCount: created.length, failedCount: failed.length, created, failed };
  }

  function downloadUserImportTemplateCsv() {
    const rows = [
      ['帳號', '姓名', '角色(學生/老師/管理員)', '班級', '座號', '初始密碼(選填)'],
      ['p3a01', '王小明', '學生', 'P3A', '01', '123456'],
      ['p3a02', '李美美', '學生', 'P3A', '02', '123456'],
      ['teacher01', '張老師', '老師', 'P3A', '', 'teacher123'],
    ];
    const csv = rows.map((r) => r.map((v) => `"${v}"`).join(',')).join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'TypeFlow_批量建立帳號範本.csv';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  // ======================== 自由練習紀錄與三維排行榜 ========================
  async function saveRecord(record) {
    if (!currentUser) return null;
    const safeWpm = Math.max(0, Math.min(350, Math.round(record.wpm || 0)));
    const safeCpm = Math.max(0, Math.min(1800, Math.round(record.cpm || 0)));
    const safeAcc = Math.max(0, Math.min(100, Number((record.accuracy || 0).toFixed(1))));

    const entry = {
      id: 'rec-' + Date.now(),
      userId: currentUser.id,
      language: record.language,
      category: record.category,
      mode: record.mode,
      durationSeconds: Math.max(1, Math.round(record.durationSeconds || 1)),
      wpm: safeWpm,
      cpm: safeCpm,
      accuracy: safeAcc,
      correctChars: record.correctChars || 0,
      errorChars: record.errorChars || 0,
      missingChars: record.missingChars || 0,
      maxCombo: record.maxCombo || 0,
      grade: record.grade || 'C',
      gradeTone: record.gradeTone || 'muted',
      antiCheatPassed: record.antiCheatPassed !== false,
      verifyCode: record.verifyCode || '',
      createdAt: new Date().toISOString(),
      displayName: currentUser.displayName,
    };

    const history = readJson(LS_KEYS.HISTORY, []);
    history.unshift(entry);
    writeJson(LS_KEYS.HISTORY, history.slice(0, 200));

    if (supabaseClient && currentUser.isCloud) {
      const { error } = await supabaseClient.from('typing_records').insert({
        user_id: currentUser.id,
        language: entry.language,
        category: entry.category,
        mode: entry.mode,
        duration_seconds: entry.durationSeconds,
        wpm: entry.wpm,
        cpm: entry.cpm,
        accuracy: entry.accuracy,
        correct_chars: entry.correctChars,
        error_chars: entry.errorChars + entry.missingChars,
      });
      if (error) console.warn('[TypeFlow] Supabase 寫入失敗：', error.message);
    }

    return entry;
  }

  async function getHistory(langFilter) {
    if (!currentUser) return [];
    if (supabaseClient && currentUser.isCloud) {
      let query = supabaseClient
        .from('typing_records')
        .select('*')
        .eq('user_id', currentUser.id)
        .order('created_at', { ascending: false })
        .limit(100);

      if (langFilter && langFilter !== 'all') query = query.eq('language', langFilter);

      const { data, error } = await query;
      if (!error && data) {
        return data.map((r) => {
          const isZh = r.language === 'zh-TW' || r.language === 'zh-CN';
          const mainSpeed = isZh ? r.cpm : r.wpm;
          const gradeObj = window.TypeFlowEngine
            ? window.TypeFlowEngine.calculateGrade(r.language, mainSpeed, Number(r.accuracy))
            : { grade: '-', tone: 'muted' };
          return {
            id: r.id,
            language: r.language,
            category: r.category,
            mode: r.mode,
            durationSeconds: r.duration_seconds,
            wpm: r.wpm,
            cpm: r.cpm,
            accuracy: Number(r.accuracy),
            correctChars: r.correct_chars,
            errorChars: r.error_chars,
            missingChars: 0,
            grade: gradeObj.grade,
            gradeTone: gradeObj.tone,
            createdAt: r.created_at,
          };
        });
      }
    }

    let rows = readJson(LS_KEYS.HISTORY, []);
    if (langFilter && langFilter !== 'all') rows = rows.filter((r) => r.language === langFilter);
    return rows;
  }

  function clearLocalHistory() {
    localStorage.removeItem(LS_KEYS.HISTORY);
  }

  async function getLeaderboard(language, boardType) {
    const board = boardType || 'speed';
    const isEn = language === 'en';
    const speedKey = isEn ? 'wpm' : 'cpm';

    if (supabaseClient && currentUser && currentUser.isCloud) {
      const { data, error } = await supabaseClient.rpc('get_leaderboard', {
        p_language: language,
        p_board: board,
      });

      if (!error && Array.isArray(data)) {
        return data.map((item) => {
          const speedVal = isEn ? item.wpm : item.cpm;
          const accVal = Number(item.accuracy || 0);
          const g = window.TypeFlowEngine.calculateGrade(language, speedVal, accVal);
          return {
            displayName: item.display_name || '匿名同學',
            wpm: item.wpm || 0,
            cpm: item.cpm || 0,
            accuracy: accVal,
            sessions: item.sessions || 1,
            createdAt: item.created_at,
            isYou: Boolean(item.is_you),
            grade: g.grade,
            gradeTone: g.tone,
          };
        });
      }
    }

    const list = (DEMO_LEADERBOARD[language] || []).map((x) => Object.assign({}, x, { isYou: false }));
    const localRows = readJson(LS_KEYS.HISTORY, []).filter((r) => r.language === language);

    if (localRows.length > 0 && currentUser) {
      const qualified = localRows.filter((r) => r.accuracy >= 80 && r.antiCheatPassed !== false);
      let picked = null;
      if (board === 'speed' && qualified.length > 0) {
        picked = qualified.reduce((a, b) => (b[speedKey] > a[speedKey] ? b : a), qualified[0]);
      } else if (board === 'accuracy') {
        picked = localRows.reduce((a, b) => (b.accuracy > a.accuracy ? b : a), localRows[0]);
      } else if (board === 'diligence') {
        picked = qualified[0] || localRows[0];
      }

      if (picked) {
        list.push({
          displayName: currentUser.displayName,
          wpm: picked.wpm,
          cpm: picked.cpm,
          accuracy: picked.accuracy,
          grade: picked.grade || 'C',
          gradeTone: picked.gradeTone || 'muted',
          sessions: localRows.length,
          createdAt: picked.createdAt,
          isYou: true,
        });
      }
    }

    if (board === 'speed') list.sort((a, b) => b[speedKey] - a[speedKey] || b.accuracy - a.accuracy);
    else if (board === 'accuracy') list.sort((a, b) => b.accuracy - a.accuracy || b[speedKey] - a[speedKey]);
    else list.sort((a, b) => b.sessions - a.sessions || b[speedKey] - a[speedKey]);
    return list;
  }

  // ======================== 教師／管理員出題與課堂代碼 ========================
  function generateSixDigitCode() {
    return String(Math.floor(100000 + Math.random() * 900000));
  }

  async function createAssignment(payload) {
    if (!currentUser || (currentUser.role !== 'teacher' && currentUser.role !== 'admin')) {
      throw new Error('僅老師或管理員可建立測評任務');
    }

    const targetClass = (payload.className || '').trim();
    if (!targetClass) {
      throw new Error('請選擇要發佈測評的班級');
    }
    if (currentUser.role === 'teacher') {
      const allowed = currentUser.managedClasses || [];
      if (allowed.length === 0) {
        throw new Error('尚未指派任教班級，請聯繫管理員於「管理後台」設定您的任教班級');
      }
      if (!allowed.includes(targetClass)) {
        throw new Error(`您僅能為自己負責的班級（${allowed.join('、')}）發佈任務`);
      }
    }

    const code = generateSixDigitCode();
    const expiresAt = payload.validDays > 0
      ? new Date(Date.now() + payload.validDays * 86400000).toISOString()
      : null;

    if (supabaseClient && currentUser.isCloud) {
      const { data, error } = await supabaseClient
        .from('assignments')
        .insert({
          teacher_id: currentUser.id,
          code,
          title: payload.title.trim(),
          class_name: (payload.className || '一般班級').trim(),
          language: payload.language,
          mode: payload.mode,
          duration_seconds: payload.mode === 'time' ? Number(payload.durationSeconds || 60) : 0,
          max_attempts: Number(payload.maxAttempts || 3),
          content: payload.content.trim().replace(/\r?\n+/g, ' ').replace(/\s{2,}/g, ' '),
          grade_preset: payload.gradePreset || 'standard',
          allow_pinyin: payload.allowPinyin !== false,
          is_active: true,
          expires_at: expiresAt,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    }

    const list = readJson(LS_KEYS.ASSIGNMENTS, []);
    const row = {
      id: 'local-asgn-' + Date.now(),
      teacher_id: currentUser.id,
      code,
      title: payload.title.trim(),
      class_name: (payload.className || '一般班級').trim(),
      language: payload.language,
      mode: payload.mode,
      duration_seconds: payload.mode === 'time' ? Number(payload.durationSeconds || 60) : 0,
      max_attempts: Number(payload.maxAttempts || 3),
      content: payload.content.trim().replace(/\r?\n+/g, ' ').replace(/\s{2,}/g, ' '),
      grade_preset: payload.gradePreset || 'standard',
      allow_pinyin: payload.allowPinyin !== false,
      is_active: true,
      starts_at: new Date().toISOString(),
      expires_at: expiresAt,
      created_at: new Date().toISOString(),
    };
    list.unshift(row);
    writeJson(LS_KEYS.ASSIGNMENTS, list);
    return row;
  }

  async function listTeacherAssignments() {
    if (!currentUser || (currentUser.role !== 'teacher' && currentUser.role !== 'admin')) {
      return [];
    }

    if (supabaseClient && currentUser.isCloud) {
      const { data: assignments, error } = await supabaseClient
        .from('assignments')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;

      const ids = (assignments || []).map((a) => a.id);
      let subs = [];
      let leaves = [];
      if (ids.length > 0) {
        const [subRes, leaveRes] = await Promise.all([
          supabaseClient.from('assignment_submissions').select('*').in('assignment_id', ids).order('created_at', { ascending: false }),
          supabaseClient.from('assignment_leaves').select('*').in('assignment_id', ids).order('created_at', { ascending: false }),
        ]);
        subs = (subRes && subRes.data) || [];
        leaves = (leaveRes && leaveRes.data) || [];
      }
      return (assignments || []).map((a) => enrichAssignmentStats(a, subs, leaves));
    }

    const assignments = readJson(LS_KEYS.ASSIGNMENTS, []);
    const subs = readJson(LS_KEYS.SUBMISSIONS, []);
    const leaves = readJson(LS_KEYS.LEAVES, []);
    return assignments.map((a) => enrichAssignmentStats(a, subs, leaves));
  }

  function enrichAssignmentStats(a, allSubs, allLeaves) {
    const subs = allSubs.filter((s) => String(s.assignment_id) === String(a.id));
    const leaves = allLeaves.filter((l) => String(l.assignment_id) === String(a.id));
    const speedKey = a.language === 'en' ? 'wpm' : 'cpm';

    const bestByStudent = new Map();
    subs.forEach((s) => {
      const key = (s.student_user_id || s.student_name || '').toLowerCase();
      const prev = bestByStudent.get(key);
      if (!prev || s[speedKey] > prev[speedKey] || (s[speedKey] === prev[speedKey] && Number(s.accuracy) > Number(prev.accuracy))) {
        bestByStudent.set(key, s);
      }
    });

    const uniqueBest = Array.from(bestByStudent.values());
    const avgSpeed = uniqueBest.length > 0
      ? Math.round(uniqueBest.reduce((acc, r) => acc + r[speedKey], 0) / uniqueBest.length)
      : 0;
    const avgAcc = uniqueBest.length > 0
      ? Number((uniqueBest.reduce((acc, r) => acc + Number(r.accuracy), 0) / uniqueBest.length).toFixed(1))
      : 0;

    return Object.assign({}, a, {
      submissions: subs,
      uniqueStudents: uniqueBest.length,
      avgSpeed,
      avgAcc,
      leaves,
    });
  }

  async function toggleAssignmentActive(id, isActive) {
    if (supabaseClient && currentUser && currentUser.isCloud) {
      const { error } = await supabaseClient.from('assignments').update({ is_active: isActive }).eq('id', id);
      if (error) throw error;
      return;
    }
    const list = readJson(LS_KEYS.ASSIGNMENTS, []);
    list.forEach((a) => { if (String(a.id) === String(id)) a.is_active = isActive; });
    writeJson(LS_KEYS.ASSIGNMENTS, list);
  }

  async function deleteAssignment(id) {
    if (supabaseClient && currentUser && currentUser.isCloud) {
      const { error } = await supabaseClient.from('assignments').delete().eq('id', id);
      if (error) throw error;
      return;
    }
    writeJson(LS_KEYS.ASSIGNMENTS, readJson(LS_KEYS.ASSIGNMENTS, []).filter((a) => String(a.id) !== String(id)));
    writeJson(LS_KEYS.SUBMISSIONS, readJson(LS_KEYS.SUBMISSIONS, []).filter((s) => String(s.assignment_id) !== String(id)));
    writeJson(LS_KEYS.LEAVES, readJson(LS_KEYS.LEAVES, []).filter((l) => String(l.assignment_id) !== String(id)));
  }

  async function deleteSubmission(submissionId) {
    if (supabaseClient && currentUser && currentUser.isCloud) {
      const { error } = await supabaseClient.from('assignment_submissions').delete().eq('id', submissionId);
      if (error) throw error;
      return;
    }
    writeJson(LS_KEYS.SUBMISSIONS, readJson(LS_KEYS.SUBMISSIONS, []).filter((s) => String(s.id) !== String(submissionId)));
  }

  async function addLeaveStudent(assignmentId, studentName, reason) {
    const cleanName = (studentName || '').trim();
    if (!cleanName) throw new Error('請輸入請假學生姓名');

    if (supabaseClient && currentUser && currentUser.isCloud) {
      const { error } = await supabaseClient.from('assignment_leaves').insert({
        assignment_id: assignmentId,
        student_name: cleanName,
        reason: (reason || '').trim(),
      });
      if (error) throw error;
      return;
    }

    const leaves = readJson(LS_KEYS.LEAVES, []);
    const dup = leaves.some((l) => String(l.assignment_id) === String(assignmentId) && l.student_name.toLowerCase() === cleanName.toLowerCase());
    if (dup) throw new Error('該學生已在請假補測名單中');
    leaves.unshift({
      id: 'local-leave-' + Date.now(),
      assignment_id: assignmentId,
      student_name: cleanName,
      reason: (reason || '').trim(),
      created_at: new Date().toISOString(),
    });
    writeJson(LS_KEYS.LEAVES, leaves);
  }

  async function removeLeaveStudent(leaveId) {
    if (supabaseClient && currentUser && currentUser.isCloud) {
      const { error } = await supabaseClient.from('assignment_leaves').delete().eq('id', leaveId);
      if (error) throw error;
      return;
    }
    writeJson(LS_KEYS.LEAVES, readJson(LS_KEYS.LEAVES, []).filter((l) => String(l.id) !== String(leaveId)));
  }

  async function lookupAssignmentByCode(code, studentName, className, studentNo) {
    const cleanCode = String(code || '').trim();
    const cleanClass = String(className || (currentUser && currentUser.className) || '').trim().toUpperCase();
    const cleanNo = String(studentNo || (currentUser && currentUser.studentNo) || '').trim();
    const cleanName = String(studentName || (currentUser && currentUser.role !== 'guest' ? currentUser.displayName : '') || '').trim();

    if (!/^[0-9]{6}$/.test(cleanCode)) {
      return { ok: false, error: '請輸入 6 位數字課堂代碼' };
    }

    // 無論是否登入，皆可透過安全 RPC 驗證代碼＋班級＋學號
    if (supabaseClient) {
      const { data, error } = await supabaseClient.rpc('get_assignment_by_code', {
        p_code: cleanCode,
        p_student_name: cleanName || null,
        p_class_name: cleanClass || null,
        p_student_no: cleanNo || null,
      });
      if (error) return { ok: false, error: error.message || '查詢課堂代碼失敗' };
      return data;
    }

    const assignments = readJson(LS_KEYS.ASSIGNMENTS, []);
    const found = assignments.find((a) => a.code === cleanCode);
    if (!found || !found.is_active) {
      return { ok: false, error: '找不到此課堂代碼或任務已關閉' };
    }
    if (cleanClass && String(found.class_name || '').toUpperCase() !== cleanClass) {
      return { ok: false, error: `此代碼為「${found.class_name}」專屬任務，請確認班級是否正確` };
    }

    const resolvedName = cleanName || (cleanNo ? `${found.class_name} ${cleanNo}號` : '訪客同學');
    const leaves = readJson(LS_KEYS.LEAVES, []);
    const makeupAllowed = leaves.some(
      (l) => String(l.assignment_id) === String(found.id) &&
        (l.student_name.toLowerCase() === resolvedName.toLowerCase() || (cleanNo && l.student_name.toLowerCase() === cleanNo.toLowerCase()))
    );
    const expired = found.expires_at && Date.now() > new Date(found.expires_at).getTime();
    if (expired && !makeupAllowed) {
      return { ok: false, error: '此測評任務已過期（若為請假學生請聯繫老師登記補測）' };
    }

    const subs = readJson(LS_KEYS.SUBMISSIONS, []);
    const attemptsUsed = subs.filter(
      (s) => String(s.assignment_id) === String(found.id) &&
        ((currentUser && currentUser.role !== 'guest' && s.student_user_id === currentUser.id) ||
          (cleanNo && s.student_no === cleanNo) ||
          s.student_name.toLowerCase() === resolvedName.toLowerCase())
    ).length;

    return { ok: true, assignment: found, resolved_name: resolvedName, attempts_used: attemptsUsed, makeup_allowed: makeupAllowed };
  }

  async function submitAssignmentAttempt(payload) {
    if (supabaseClient) {
      const { data, error } = await supabaseClient.rpc('submit_assignment_attempt', {
        p_code: payload.code,
        p_student_name: payload.studentName || '',
        p_student_no: payload.studentNo || '',
        p_wpm: payload.wpm,
        p_cpm: payload.cpm,
        p_accuracy: payload.accuracy,
        p_correct_chars: payload.correctChars,
        p_error_chars: payload.errorChars,
        p_missing_chars: payload.missingChars,
        p_duration_seconds: payload.durationSeconds,
        p_anti_cheat_passed: payload.antiCheatPassed,
        p_verify_code: payload.verifyCode,
        p_class_name: payload.className || null,
      });
      if (error) return { ok: false, error: error.message || '提交失敗' };
      return data;
    }

    const lookup = await lookupAssignmentByCode(payload.code, payload.studentName, payload.className, payload.studentNo);
    if (!lookup.ok) return lookup;
    const asgn = lookup.assignment;
    if (lookup.attempts_used >= asgn.max_attempts) {
      return { ok: false, error: '已達本次測評最大作答次數上限' };
    }

    const mainSpeed = asgn.language === 'en' ? payload.wpm : payload.cpm;
    const g = window.TypeFlowEngine.calculateGrade(asgn.language, mainSpeed, payload.accuracy, asgn.grade_preset);
    const subs = readJson(LS_KEYS.SUBMISSIONS, []);
    const finalName = (payload.studentName || lookup.resolved_name || '訪客同學').trim();
    const row = {
      id: 'local-sub-' + Date.now(),
      assignment_id: asgn.id,
      student_user_id: currentUser && currentUser.role !== 'guest' ? currentUser.id : null,
      student_name: finalName,
      student_no: (payload.studentNo || '').trim(),
      attempt_number: lookup.attempts_used + 1,
      wpm: payload.wpm,
      cpm: payload.cpm,
      accuracy: Number(payload.accuracy.toFixed(1)),
      correct_chars: payload.correctChars,
      error_chars: payload.errorChars,
      missing_chars: payload.missingChars,
      duration_seconds: payload.durationSeconds,
      grade: g.grade,
      anti_cheat_passed: payload.antiCheatPassed,
      verify_code: payload.verifyCode,
      created_at: new Date().toISOString(),
    };
    subs.unshift(row);
    writeJson(LS_KEYS.SUBMISSIONS, subs);
    return { ok: true, submission_id: row.id, attempt_number: row.attempt_number, grade: g.grade, resolved_name: finalName };
  }

  /**
   * 取得老師任教班級（或管理員全校）的學生名單與自由練習摘要
   */
  async function listClassStudents(classNames) {
    if (!currentUser || (currentUser.role !== 'teacher' && currentUser.role !== 'admin')) {
      return [];
    }

    const classes = Array.isArray(classNames) ? classNames.filter(Boolean) : [];
    if (currentUser.role === 'teacher' && classes.length === 0) {
      return [];
    }

    if (supabaseClient && currentUser.isCloud) {
      let q = supabaseClient
        .from('profiles')
        .select('id, email, display_name, class_name, student_no, is_active')
        .eq('role', 'student')
        .eq('is_active', true)
        .order('class_name', { ascending: true })
        .order('student_no', { ascending: true });

      if (classes.length > 0) {
        q = q.in('class_name', classes);
      }

      const { data: students, error } = await q;
      if (error) throw error;
      const list = students || [];
      const ids = list.map((s) => s.id);
      let recs = [];
      if (ids.length > 0) {
        const { data: recData } = await supabaseClient
          .from('typing_records')
          .select('user_id, language, wpm, cpm, accuracy, created_at')
          .in('user_id', ids)
          .limit(1000);
        recs = recData || [];
      }

      return list.map((s) => {
        const myRecs = recs.filter((r) => r.user_id === s.id);
        const speeds = myRecs.map((r) => (r.language === 'en' ? r.wpm : r.cpm));
        const bestSpeed = speeds.length > 0 ? Math.max(...speeds) : 0;
        const avgAcc = myRecs.length > 0
          ? Number((myRecs.reduce((acc, r) => acc + Number(r.accuracy), 0) / myRecs.length).toFixed(1))
          : 0;
        return {
          id: s.id,
          account: formatAccountDisplay(s.email),
          displayName: s.display_name,
          className: s.class_name || '未分班',
          studentNo: s.student_no || '',
          sessions: myRecs.length,
          bestSpeed,
          avgAcc,
        };
      });
    }

    // 單機模式
    const users = readJson(LS_KEYS.LOCAL_USERS, []).filter(
      (u) => u.role === 'student' && u.is_active !== false && (classes.length === 0 || classes.includes(u.class_name))
    );
    const allRecs = readJson(LS_KEYS.HISTORY, []);
    return users.map((u) => {
      const myRecs = allRecs.filter((r) => r.userId === u.id);
      const speeds = myRecs.map((r) => (r.language === 'en' ? r.wpm : r.cpm));
      return {
        id: u.id,
        account: formatAccountDisplay(u.email),
        displayName: u.display_name,
        className: u.class_name || '未分班',
        studentNo: u.student_no || '',
        sessions: myRecs.length,
        bestSpeed: speeds.length > 0 ? Math.max(...speeds) : 0,
        avgAcc: myRecs.length > 0 ? Number((myRecs.reduce((a, r) => a + Number(r.accuracy), 0) / myRecs.length).toFixed(1)) : 0,
      };
    });
  }

  function exportSubmissionsCsv(assignment) {
    const subs = assignment.submissions || [];
    const isEn = assignment.language === 'en';
    const headers = ['班級', '任務名稱', '課堂代碼', '座號/學號', '學生姓名', '第幾次', '等第', isEn ? '速度(WPM)' : '速度(字/分)', '準確率(%)', '正確字數', '錯字數', '漏字數', '耗時(秒)', '輸入檢核', '驗證編號', '提交時間'];
    const csvEscape = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const rows = [headers.map(csvEscape).join(',')];

    subs.forEach((s) => {
      rows.push([
        assignment.class_name, assignment.title, assignment.code, s.student_no || '',
        s.student_name, s.attempt_number, s.grade, isEn ? s.wpm : s.cpm, s.accuracy,
        s.correct_chars, s.error_chars, s.missing_chars || 0, s.duration_seconds,
        s.anti_cheat_passed ? '通過' : '曾觸發防作弊攔截', s.verify_code || '',
        new Date(s.created_at).toLocaleString('zh-Hant'),
      ].map(csvEscape).join(','));
    });

    const blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `TypeFlow_成績_${assignment.class_name}_${assignment.code}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  // ======================== 腦圖任務：本機草稿、派發、交卷、批改與匯出 ========================
  function saveMindmapDraft(tree) {
    writeJson(LS_KEYS.MINDMAP_DRAFT, tree);
  }

  function loadMindmapDraft() {
    return readJson(LS_KEYS.MINDMAP_DRAFT, null);
  }

  async function createMindmapTask(payload) {
    if (!currentUser || (currentUser.role !== 'teacher' && currentUser.role !== 'admin')) {
      throw new Error('僅老師與管理員帳號可建立腦圖任務');
    }

    const chosenClass = (payload.className || '').trim().toUpperCase().slice(0, 32);
    if (!chosenClass) throw new Error('請選擇指定班級');

    if (currentUser.role === 'teacher') {
      const allowed = currentUser.managedClasses || [];
      if (allowed.length === 0) throw new Error('您尚未被指派任教班級，請聯絡管理員設定。');
      if (!allowed.includes(chosenClass)) throw new Error(`您目前僅可針對任教班級（${allowed.join('、')}）出題。`);
    }

    const expiresAt = payload.validDays > 0
      ? new Date(Date.now() + payload.validDays * 86400000).toISOString()
      : null;

    const templateData = payload.templateData || {
      id: 'root',
      text: (payload.title || '我的主題').trim().slice(0, 50),
      color: '#ff7a29',
      children: [],
    };

    const row = {
      teacher_id: currentUser.id,
      code: generateSixDigitCode(),
      title: (payload.title || '腦圖任務').trim().slice(0, 60),
      description: (payload.description || '').trim().slice(0, 300),
      class_name: chosenClass,
      template_data: templateData,
      is_active: true,
      expires_at: expiresAt,
    };

    if (supabaseClient && currentUser.isCloud) {
      let lastErr = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        const { data, error } = await supabaseClient
          .from('mindmap_tasks')
          .insert(row)
          .select('*')
          .single();
        if (!error && data) return data;
        lastErr = error;
        if (error && error.code === '23505') {
          row.code = generateSixDigitCode();
          continue;
        }
        break;
      }
      throw lastErr || new Error('建立腦圖任務失敗');
    }

    const localRow = Object.assign({ id: 'mm-' + Date.now(), created_at: new Date().toISOString() }, row);
    const list = readJson(LS_KEYS.MINDMAP_TASKS, []);
    list.unshift(localRow);
    writeJson(LS_KEYS.MINDMAP_TASKS, list);
    return localRow;
  }

  async function listTeacherMindmapTasks() {
    if (!currentUser || (currentUser.role !== 'teacher' && currentUser.role !== 'admin')) return [];

    if (supabaseClient && currentUser.isCloud) {
      let query = supabaseClient
        .from('mindmap_tasks')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(60);

      if (currentUser.role === 'teacher') {
        query = query.eq('teacher_id', currentUser.id);
      }

      const { data: tasks, error } = await query;
      if (error || !tasks) return [];

      const ids = tasks.map((t) => t.id);
      let subs = [];
      if (ids.length > 0) {
        const subRes = await supabaseClient
          .from('mindmap_submissions')
          .select('*')
          .in('task_id', ids)
          .order('updated_at', { ascending: false });
        subs = (subRes && subRes.data) || [];
      }

      return tasks.map((t) => {
        const taskSubs = subs.filter((s) => s.task_id === t.id);
        const gradedCount = taskSubs.filter((s) => Boolean(s.teacher_grade)).length;
        return Object.assign({}, t, {
          submissions: taskSubs,
          submittedCount: taskSubs.length,
          gradedCount,
        });
      });
    }

    const tasks = readJson(LS_KEYS.MINDMAP_TASKS, []);
    const subs = readJson(LS_KEYS.MINDMAP_SUBS, []);
    return tasks.map((t) => {
      const taskSubs = subs.filter((s) => s.task_id === t.id);
      return Object.assign({}, t, {
        submissions: taskSubs,
        submittedCount: taskSubs.length,
        gradedCount: taskSubs.filter((s) => Boolean(s.teacher_grade)).length,
      });
    });
  }

  async function listStudentClassMindmapTasks() {
    if (!currentUser || currentUser.role !== 'student') return [];

    if (supabaseClient && currentUser.isCloud) {
      const { data: tasks, error } = await supabaseClient
        .from('mindmap_tasks')
        .select('id, code, title, description, class_name, template_data, expires_at, created_at')
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(20);
      if (error || !tasks || tasks.length === 0) return [];

      const taskIds = tasks.map((t) => t.id);
      const { data: mySubs } = await supabaseClient
        .from('mindmap_submissions')
        .select('id, task_id, node_count, teacher_grade, teacher_comment, updated_at')
        .in('task_id', taskIds);

      const subMap = new Map();
      (mySubs || []).forEach((s) => subMap.set(s.task_id, s));

      return tasks.map((t) => Object.assign({}, t, { mySubmission: subMap.get(t.id) || null }));
    }

    const cls = (currentUser.className || '').toUpperCase();
    const tasks = readJson(LS_KEYS.MINDMAP_TASKS, []).filter(
      (t) => t.is_active && (!cls || t.class_name.toUpperCase() === cls)
    );
    const subs = readJson(LS_KEYS.MINDMAP_SUBS, []);
    return tasks.map((t) => {
      const mine = subs.find((s) => s.task_id === t.id && s.student_id === currentUser.id) || null;
      return Object.assign({}, t, { mySubmission: mine });
    });
  }

  async function toggleMindmapTaskActive(taskId, isActive) {
    if (supabaseClient && currentUser && currentUser.isCloud) {
      const { error } = await supabaseClient
        .from('mindmap_tasks')
        .update({ is_active: isActive })
        .eq('id', taskId);
      if (error) throw error;
      return;
    }
    const list = readJson(LS_KEYS.MINDMAP_TASKS, []);
    list.forEach((t) => { if (t.id === taskId) t.is_active = isActive; });
    writeJson(LS_KEYS.MINDMAP_TASKS, list);
  }

  async function deleteMindmapTask(taskId) {
    if (supabaseClient && currentUser && currentUser.isCloud) {
      const { error } = await supabaseClient
        .from('mindmap_tasks')
        .delete()
        .eq('id', taskId);
      if (error) throw error;
      return;
    }
    writeJson(LS_KEYS.MINDMAP_TASKS, readJson(LS_KEYS.MINDMAP_TASKS, []).filter((t) => t.id !== taskId));
    writeJson(LS_KEYS.MINDMAP_SUBS, readJson(LS_KEYS.MINDMAP_SUBS, []).filter((s) => s.task_id !== taskId));
  }

  async function lookupMindmapTaskByCode(code, studentName, className, studentNo) {
    const cleanCode = String(code || '').trim();
    if (!/^[0-9]{6}$/.test(cleanCode)) {
      return { ok: false, error: '請輸入正確的 6 位數腦圖代碼' };
    }

    if (supabaseClient) {
      const { data, error } = await supabaseClient.rpc('get_mindmap_task_by_code', {
        p_code: cleanCode,
        p_class_name: (className || '').trim(),
        p_student_no: (studentNo || '').trim(),
        p_student_name: (studentName || '').trim(),
      });
      if (error) {
        return { ok: false, error: error.message || '查詢腦圖任務失敗（請確認已執行腦圖資料表 SQL）' };
      }
      return data;
    }

    const tasks = readJson(LS_KEYS.MINDMAP_TASKS, []);
    const found = tasks.find((t) => t.code === cleanCode);
    if (!found) return { ok: false, error: '找不到此 6 位數腦圖代碼' };
    if (!found.is_active) return { ok: false, error: '此腦圖任務目前已暫停開放' };
    if (found.expires_at && Date.now() > new Date(found.expires_at).getTime()) {
      return { ok: false, error: '此腦圖任務已超過繳交期限' };
    }

    const subs = readJson(LS_KEYS.MINDMAP_SUBS, []);
    const existing = subs.find(
      (s) => s.task_id === found.id &&
        ((studentNo && s.student_no === studentNo && s.class_name === (className || '').toUpperCase()) ||
          (studentName && s.student_name === studentName))
    ) || null;

    return {
      ok: true,
      task: found,
      resolved_name: studentName || (currentUser && currentUser.displayName) || '',
      resolved_class: (className || found.class_name || '').toUpperCase(),
      resolved_no: studentNo || '',
      existing_submission: existing,
    };
  }

  async function submitMindmapWork(payload) {
    if (supabaseClient) {
      const { data, error } = await supabaseClient.rpc('submit_mindmap_work', {
        p_code: payload.code,
        p_student_name: payload.studentName || '',
        p_student_no: payload.studentNo || '',
        p_class_name: payload.className || '',
        p_map_data: payload.mapData,
        p_node_count: payload.nodeCount || 1,
      });
      if (error) {
        return { ok: false, error: error.message || '提交腦圖失敗' };
      }
      return data;
    }

    const tasks = readJson(LS_KEYS.MINDMAP_TASKS, []);
    const task = tasks.find((t) => t.code === payload.code);
    if (!task) return { ok: false, error: '找不到此腦圖任務' };

    const subs = readJson(LS_KEYS.MINDMAP_SUBS, []);
    const cls = (payload.className || task.class_name || '').toUpperCase();
    const no = (payload.studentNo || '').trim();
    const name = (payload.studentName || `${cls} ${no}號`).trim();

    let existing = subs.find(
      (s) => s.task_id === task.id && ((no && s.student_no === no && s.class_name === cls) || s.student_name === name)
    );
    const nowIso = new Date().toISOString();
    if (existing) {
      existing.map_data = payload.mapData;
      existing.node_count = payload.nodeCount || 1;
      existing.student_name = name;
      existing.updated_at = nowIso;
    } else {
      existing = {
        id: 'mmsub-' + Date.now(),
        task_id: task.id,
        student_id: currentUser ? currentUser.id : null,
        student_name: name,
        student_no: no,
        class_name: cls,
        map_data: payload.mapData,
        node_count: payload.nodeCount || 1,
        teacher_grade: '',
        teacher_comment: '',
        graded_at: null,
        submitted_at: nowIso,
        updated_at: nowIso,
      };
      subs.unshift(existing);
    }
    writeJson(LS_KEYS.MINDMAP_SUBS, subs);
    return { ok: true, submission_id: existing.id, student_name: name, updated_at: nowIso };
  }

  async function gradeMindmapSubmission(submissionId, grade, comment) {
    const cleanGrade = String(grade || '').trim();
    const cleanComment = String(comment || '').trim().slice(0, 300);
    const nowIso = new Date().toISOString();

    if (supabaseClient && currentUser && currentUser.isCloud) {
      const { error } = await supabaseClient
        .from('mindmap_submissions')
        .update({
          teacher_grade: cleanGrade,
          teacher_comment: cleanComment,
          graded_at: cleanGrade || cleanComment ? nowIso : null,
        })
        .eq('id', submissionId);
      if (error) throw error;
      return;
    }

    const subs = readJson(LS_KEYS.MINDMAP_SUBS, []);
    subs.forEach((s) => {
      if (s.id === submissionId) {
        s.teacher_grade = cleanGrade;
        s.teacher_comment = cleanComment;
        s.graded_at = cleanGrade || cleanComment ? nowIso : null;
      }
    });
    writeJson(LS_KEYS.MINDMAP_SUBS, subs);
  }

  async function deleteMindmapSubmission(submissionId) {
    if (supabaseClient && currentUser && currentUser.isCloud) {
      const { error } = await supabaseClient
        .from('mindmap_submissions')
        .delete()
        .eq('id', submissionId);
      if (error) throw error;
      return;
    }
    writeJson(LS_KEYS.MINDMAP_SUBS, readJson(LS_KEYS.MINDMAP_SUBS, []).filter((s) => s.id !== submissionId));
  }

  function exportMindmapSubmissionsCsv(task) {
    const subs = task.submissions || [];
    const headers = ['班級', '腦圖任務名稱', '6位數代碼', '座號/學號', '學生姓名', '節點數量', '老師等第', '老師評語', '最後提交時間'];
    const csvEscape = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const rows = [headers.map(csvEscape).join(',')];

    subs.forEach((s) => {
      rows.push([
        s.class_name || task.class_name,
        task.title,
        task.code,
        s.student_no || '',
        s.student_name,
        s.node_count || 1,
        s.teacher_grade || '未批改',
        s.teacher_comment || '',
        new Date(s.updated_at || s.submitted_at).toLocaleString('zh-Hant'),
      ].map(csvEscape).join(','));
    });

    const blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `TypeFlow_腦圖成績_${task.class_name}_${task.code}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function saveCustomText(item) {
    const list = readJson(LS_KEYS.CUSTOM_TEXTS, []);
    const saved = {
      id: 'custom-' + Date.now(),
      title: item.title.trim(),
      content: item.content.trim().replace(/\r?\n+/g, ' ').replace(/\s{2,}/g, ' '),
      language: item.language,
      createdAt: new Date().toISOString(),
    };
    list.unshift(saved);
    writeJson(LS_KEYS.CUSTOM_TEXTS, list.slice(0, 30));
    return saved;
  }

  function getCustomTexts() {
    return readJson(LS_KEYS.CUSTOM_TEXTS, []);
  }

  function getPrefs() {
    return Object.assign(
      {
        theme: 'light',
        sound: true,
        showKeyboard: true,
        warmupEnabled: true,
        assistMode: 'pinyin',
        fontScale: 1,
      },
      readJson(LS_KEYS.PREFS, {})
    );
  }

  function savePrefs(partial) {
    const next = Object.assign(getPrefs(), partial);
    writeJson(LS_KEYS.PREFS, next);
    return next;
  }

  window.TypeFlowStorage = {
    init,
    isCloudEnabled,
    getCloudInitError,
    isLoggedIn,
    isGuest,
    getUser,
    getRoleLabel,
    enterGuestMode,
    demoLogin,
    signIn,
    signUp,
    signOut,
    updateOwnProfile,
    changeOwnPassword,
    listAllProfiles,
    adminUpdateUser,
    adminCreateUsers,
    adminResetPassword,
    adminDeleteUsers,
    adminBulkResetPassword,
    adminBulkUpdateUsers,
    exportUsersCsv,
    downloadUserImportTemplateCsv,
    parseClassList,
    listClassStudents,
    saveRecord,
    getHistory,
    clearLocalHistory,
    getLeaderboard,
    createAssignment,
    listTeacherAssignments,
    toggleAssignmentActive,
    deleteAssignment,
    deleteSubmission,
    addLeaveStudent,
    removeLeaveStudent,
    lookupAssignmentByCode,
    submitAssignmentAttempt,
    exportSubmissionsCsv,
    saveMindmapDraft,
    loadMindmapDraft,
    createMindmapTask,
    listTeacherMindmapTasks,
    listStudentClassMindmapTasks,
    toggleMindmapTaskActive,
    deleteMindmapTask,
    lookupMindmapTaskByCode,
    submitMindmapWork,
    gradeMindmapSubmission,
    deleteMindmapSubmission,
    exportMindmapSubmissionsCsv,
    saveCustomText,
    getCustomTexts,
    getPrefs,
    savePrefs,
  };
})();
