/**
 * TypeFlow 第二階段資料存取層（LocalStorage + Supabase 雙模式適配器）
 * - 填入 js/config.js 金鑰後會自動動態載入官方 @supabase/supabase-js@2 SDK
 * - 支援：會員驗證、自由練習紀錄、三維排行榜、教師出題管理、6 位數課堂代碼 RPC、請假補測與 Excel CSV 匯出
 */
(function () {
  const LS_KEYS = {
    HISTORY: 'typeflow_history_v2',
    NICKNAME: 'typeflow_nickname_v1',
    CUSTOM_TEXTS: 'typeflow_custom_texts_v1',
    PREFS: 'typeflow_prefs_v3',
    ASSIGNMENTS: 'typeflow_assignments_v1',
    SUBMISSIONS: 'typeflow_submissions_v1',
    LEAVES: 'typeflow_leaves_v1',
  };

  const DEMO_LEADERBOARD = {
    'zh-TW': [
      { displayName: '晨風鍵客 (示範)', wpm: 72, cpm: 72, accuracy: 98.6, grade: 'S', gradeTone: 'gold', sessions: 18, createdAt: '2026-12-10T09:15:00Z' },
      { displayName: '墨韻小書生 (示範)', wpm: 56, cpm: 56, accuracy: 97.4, grade: 'S', gradeTone: 'gold', sessions: 26, createdAt: '2026-12-11T14:20:00Z' },
      { displayName: '古詩快手 (示範)', wpm: 42, cpm: 42, accuracy: 96.2, grade: 'A', gradeTone: 'green', sessions: 14, createdAt: '2026-12-12T20:05:00Z' },
      { displayName: '穩紮穩打 (示範)', wpm: 28, cpm: 28, accuracy: 99.2, grade: 'A', gradeTone: 'green', sessions: 31, createdAt: '2026-12-13T11:40:00Z' },
    ],
    'zh-CN': [
      { displayName: '双拼达人 (示范)', wpm: 78, cpm: 78, accuracy: 98.8, grade: 'S', gradeTone: 'gold', sessions: 22, createdAt: '2026-12-10T10:00:00Z' },
      { displayName: '青云键盘 (示范)', wpm: 61, cpm: 61, accuracy: 97.1, grade: 'S', gradeTone: 'gold', sessions: 15, createdAt: '2026-12-12T16:30:00Z' },
      { displayName: '指尖流光 (示范)', wpm: 39, cpm: 39, accuracy: 98.5, grade: 'A', gradeTone: 'green', sessions: 29, createdAt: '2026-12-14T08:50:00Z' },
    ],
    en: [
      { displayName: 'SwiftKeys (Demo)', wpm: 86, cpm: 430, accuracy: 99.1, grade: 'S', gradeTone: 'gold', sessions: 21, createdAt: '2026-12-10T07:30:00Z' },
      { displayName: 'Aria.dev (Demo)', wpm: 68, cpm: 340, accuracy: 98.2, grade: 'S', gradeTone: 'gold', sessions: 17, createdAt: '2026-12-11T19:15:00Z' },
      { displayName: 'HomeRowHero (Demo)', wpm: 46, cpm: 230, accuracy: 97.8, grade: 'A', gradeTone: 'green', sessions: 34, createdAt: '2026-12-13T12:00:00Z' },
      { displayName: 'SteadyPace (Demo)', wpm: 32, cpm: 160, accuracy: 99.5, grade: 'B', gradeTone: 'blue', sessions: 12, createdAt: '2026-12-14T15:25:00Z' },
    ],
  };

  let supabaseClient = null;
  let currentUser = null;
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

  function seedDemoAssignmentIfEmpty() {
    const existing = readJson(LS_KEYS.ASSIGNMENTS, null);
    if (existing !== null) return;
    const demoId = 'local-asgn-1';
    const expires = new Date(Date.now() + 7 * 86400000).toISOString();
    writeJson(LS_KEYS.ASSIGNMENTS, [
      {
        id: demoId,
        code: '123456',
        title: '範例任務：唐詩《靜夜思》隨堂測評',
        class_name: 'P3A 示範班',
        language: 'zh-TW',
        mode: 'passage',
        duration_seconds: 0,
        max_attempts: 3,
        content: '床前明月光，疑是地上霜。舉頭望明月，低頭思故鄉。',
        grade_preset: 'friendly',
        is_active: true,
        starts_at: new Date(Date.now() - 3600000).toISOString(),
        expires_at: expires,
        created_at: new Date().toISOString(),
      },
    ]);
    writeJson(LS_KEYS.SUBMISSIONS, [
      {
        id: 'local-sub-1',
        assignment_id: demoId,
        student_name: '陳大文 (範例)',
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

  async function init() {
    seedDemoAssignmentIfEmpty();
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
            currentUser = {
              id: data.user.id,
              email: data.user.email,
              displayName:
                (data.user.user_metadata && data.user.user_metadata.display_name) ||
                (data.user.email ? data.user.email.split('@')[0] : '教師'),
              isCloud: true,
            };
          }
        }
      } catch (err) {
        cloudInitError = err.message || 'Supabase 初始化失敗';
        console.warn('[TypeFlow] Supabase 載入失敗，暫以本機模式運行：', cloudInitError);
      }
    }
    return getUser();
  }

  function isCloudEnabled() {
    return Boolean(supabaseClient);
  }

  function getCloudInitError() {
    return cloudInitError;
  }

  function getLocalNickname() {
    return localStorage.getItem(LS_KEYS.NICKNAME) || '訪客（本機）';
  }

  function setLocalNickname(name) {
    const trimmed = (name || '').trim().slice(0, 24);
    if (trimmed) localStorage.setItem(LS_KEYS.NICKNAME, trimmed);
    return getUser();
  }

  function getUser() {
    if (currentUser) return currentUser;
    return {
      id: 'local-guest',
      email: '',
      displayName: getLocalNickname(),
      isCloud: false,
    };
  }

  async function signIn(email, password) {
    if (!supabaseClient) throw new Error('尚未連結 Supabase');
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error) throw error;
    currentUser = {
      id: data.user.id,
      email: data.user.email,
      displayName:
        (data.user.user_metadata && data.user.user_metadata.display_name) ||
        email.split('@')[0],
      isCloud: true,
    };
    return currentUser;
  }

  async function signUp(email, password, displayName) {
    if (!supabaseClient) throw new Error('尚未連結 Supabase');
    const { data, error } = await supabaseClient.auth.signUp({
      email,
      password,
      options: {
        data: { display_name: (displayName || email.split('@')[0]).trim() },
      },
    });
    if (error) throw error;
    return data;
  }

  async function signOut() {
    if (supabaseClient) await supabaseClient.auth.signOut();
    currentUser = null;
    return getUser();
  }

  // ======================== 自由練習紀錄與三維排行榜 ========================
  async function saveRecord(record) {
    const safeWpm = Math.max(0, Math.min(350, Math.round(record.wpm || 0)));
    const safeCpm = Math.max(0, Math.min(1800, Math.round(record.cpm || 0)));
    const safeAcc = Math.max(0, Math.min(100, Number((record.accuracy || 0).toFixed(1))));

    const entry = {
      id: 'rec-' + Date.now(),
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
      displayName: getUser().displayName,
    };

    const history = readJson(LS_KEYS.HISTORY, []);
    history.unshift(entry);
    writeJson(LS_KEYS.HISTORY, history.slice(0, 200));

    if (supabaseClient && currentUser) {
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
    if (supabaseClient && currentUser) {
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

    if (supabaseClient) {
      const { data, error } = await supabaseClient
        .from('typing_records')
        .select('wpm, cpm, accuracy, mode, duration_seconds, created_at, user_id, profiles(display_name)')
        .eq('language', language)
        .limit(200);

      if (!error && data) {
        const byUser = new Map();
        data.forEach((r) => {
          const uid = r.user_id;
          const name = (r.profiles && r.profiles.display_name) || '匿名選手';
          const cur = byUser.get(uid) || {
            displayName: name,
            wpm: 0,
            cpm: 0,
            accuracy: 0,
            sessions: 0,
            createdAt: r.created_at,
            isYou: currentUser ? uid === currentUser.id : false,
          };
          cur.sessions += 1;
          const acc = Number(r.accuracy);
          if (acc >= 80 && r[speedKey] > cur[speedKey]) {
            cur.wpm = r.wpm;
            cur.cpm = r.cpm;
            cur.accuracy = acc;
            cur.createdAt = r.created_at;
          } else if (cur[speedKey] === 0 && acc > cur.accuracy) {
            cur.wpm = r.wpm;
            cur.cpm = r.cpm;
            cur.accuracy = acc;
          }
          byUser.set(uid, cur);
        });

        let list = Array.from(byUser.values()).map((item) => {
          const g = window.TypeFlowEngine.calculateGrade(language, item[speedKey], item.accuracy);
          return Object.assign(item, { grade: g.grade, gradeTone: g.tone });
        });

        if (board === 'speed') {
          list = list.filter((x) => x.accuracy >= 80 && x[speedKey] > 0);
          list.sort((a, b) => b[speedKey] - a[speedKey] || b.accuracy - a.accuracy);
        } else if (board === 'accuracy') {
          list.sort((a, b) => b.accuracy - a.accuracy || b[speedKey] - a[speedKey]);
        } else {
          list.sort((a, b) => b.sessions - a.sessions || b[speedKey] - a[speedKey]);
        }
        return list.slice(0, 20);
      }
    }

    const list = (DEMO_LEADERBOARD[language] || []).map((x) => Object.assign({}, x, { isYou: false }));
    const localRows = readJson(LS_KEYS.HISTORY, []).filter((r) => r.language === language);

    if (localRows.length > 0) {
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
          displayName: getLocalNickname(),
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

  // ======================== 第二階段：教師出題與 6 位數課堂代碼 ========================
  function generateSixDigitCode() {
    return String(Math.floor(100000 + Math.random() * 900000));
  }

  async function createAssignment(payload) {
    const code = generateSixDigitCode();
    const expiresAt = payload.validDays > 0
      ? new Date(Date.now() + payload.validDays * 86400000).toISOString()
      : null;

    if (supabaseClient) {
      if (!currentUser) throw new Error('請先登入教師帳號才能發佈雲端測評任務');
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
          is_active: true,
          expires_at: expiresAt,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    }

    // 本機離線預覽模式
    const list = readJson(LS_KEYS.ASSIGNMENTS, []);
    const row = {
      id: 'local-asgn-' + Date.now(),
      code,
      title: payload.title.trim(),
      class_name: (payload.className || '一般班級').trim(),
      language: payload.language,
      mode: payload.mode,
      duration_seconds: payload.mode === 'time' ? Number(payload.durationSeconds || 60) : 0,
      max_attempts: Number(payload.maxAttempts || 3),
      content: payload.content.trim().replace(/\r?\n+/g, ' ').replace(/\s{2,}/g, ' '),
      grade_preset: payload.gradePreset || 'standard',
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
    if (supabaseClient) {
      if (!currentUser) return [];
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
    const isEn = a.language === 'en';
    const speedKey = isEn ? 'wpm' : 'cpm';

    // 依學生取最高成績（與校內平臺「多次嘗試取最高分」一致）
    const bestByStudent = new Map();
    subs.forEach((s) => {
      const key = s.student_name.toLowerCase();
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
    if (supabaseClient) {
      const { error } = await supabaseClient
        .from('assignments')
        .update({ is_active: isActive })
        .eq('id', id);
      if (error) throw error;
      return;
    }
    const list = readJson(LS_KEYS.ASSIGNMENTS, []);
    list.forEach((a) => {
      if (String(a.id) === String(id)) a.is_active = isActive;
    });
    writeJson(LS_KEYS.ASSIGNMENTS, list);
  }

  async function deleteAssignment(id) {
    if (supabaseClient) {
      const { error } = await supabaseClient.from('assignments').delete().eq('id', id);
      if (error) throw error;
      return;
    }
    writeJson(LS_KEYS.ASSIGNMENTS, readJson(LS_KEYS.ASSIGNMENTS, []).filter((a) => String(a.id) !== String(id)));
    writeJson(LS_KEYS.SUBMISSIONS, readJson(LS_KEYS.SUBMISSIONS, []).filter((s) => String(s.assignment_id) !== String(id)));
    writeJson(LS_KEYS.LEAVES, readJson(LS_KEYS.LEAVES, []).filter((l) => String(l.assignment_id) !== String(id)));
  }

  async function deleteSubmission(submissionId) {
    if (supabaseClient) {
      const { error } = await supabaseClient.from('assignment_submissions').delete().eq('id', submissionId);
      if (error) throw error;
      return;
    }
    writeJson(LS_KEYS.SUBMISSIONS, readJson(LS_KEYS.SUBMISSIONS, []).filter((s) => String(s.id) !== String(submissionId)));
  }

  async function addLeaveStudent(assignmentId, studentName, reason) {
    const cleanName = (studentName || '').trim();
    if (!cleanName) throw new Error('請輸入請假學生姓名');

    if (supabaseClient) {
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
    if (supabaseClient) {
      const { error } = await supabaseClient.from('assignment_leaves').delete().eq('id', leaveId);
      if (error) throw error;
      return;
    }
    writeJson(LS_KEYS.LEAVES, readJson(LS_KEYS.LEAVES, []).filter((l) => String(l.id) !== String(leaveId)));
  }

  /**
   * 學生以 6 位數代碼領取測評任務（雲端走安全 RPC，本機走 localStorage 模擬）
   */
  async function lookupAssignmentByCode(code, studentName) {
    const cleanCode = String(code || '').trim();
    const cleanName = String(studentName || '').trim();
    if (!/^[0-9]{6}$/.test(cleanCode)) {
      return { ok: false, error: '請輸入 6 位數字課堂代碼' };
    }

    if (supabaseClient) {
      const { data, error } = await supabaseClient.rpc('get_assignment_by_code', {
        p_code: cleanCode,
        p_student_name: cleanName || null,
      });
      if (error) return { ok: false, error: error.message || '查詢課堂代碼失敗' };
      return data;
    }

    const assignments = readJson(LS_KEYS.ASSIGNMENTS, []);
    const found = assignments.find((a) => a.code === cleanCode);
    if (!found || !found.is_active) {
      return { ok: false, error: '找不到此課堂代碼或任務已關閉（本機可試用示範代碼 123456）' };
    }

    const leaves = readJson(LS_KEYS.LEAVES, []);
    const makeupAllowed = cleanName
      ? leaves.some((l) => String(l.assignment_id) === String(found.id) && l.student_name.toLowerCase() === cleanName.toLowerCase())
      : false;

    const expired = found.expires_at && Date.now() > new Date(found.expires_at).getTime();
    if (expired && !makeupAllowed) {
      return { ok: false, error: '此測評任務已過期（若為請假學生請聯繫老師登記補測）' };
    }

    const subs = readJson(LS_KEYS.SUBMISSIONS, []);
    const attemptsUsed = cleanName
      ? subs.filter((s) => String(s.assignment_id) === String(found.id) && s.student_name.toLowerCase() === cleanName.toLowerCase()).length
      : 0;

    return {
      ok: true,
      assignment: found,
      attempts_used: attemptsUsed,
      makeup_allowed: makeupAllowed,
    };
  }

  async function submitAssignmentAttempt(payload) {
    if (supabaseClient) {
      const { data, error } = await supabaseClient.rpc('submit_assignment_attempt', {
        p_code: payload.code,
        p_student_name: payload.studentName,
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
      });
      if (error) return { ok: false, error: error.message || '提交失敗' };
      return data;
    }

    const lookup = await lookupAssignmentByCode(payload.code, payload.studentName);
    if (!lookup.ok) return lookup;
    const asgn = lookup.assignment;
    if (lookup.attempts_used >= asgn.max_attempts) {
      return { ok: false, error: '已達本次測評最大作答次數上限' };
    }

    const mainSpeed = asgn.language === 'en' ? payload.wpm : payload.cpm;
    const g = window.TypeFlowEngine.calculateGrade(asgn.language, mainSpeed, payload.accuracy, asgn.grade_preset);
    const subs = readJson(LS_KEYS.SUBMISSIONS, []);
    const row = {
      id: 'local-sub-' + Date.now(),
      assignment_id: asgn.id,
      student_name: payload.studentName.trim(),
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
    return { ok: true, submission_id: row.id, attempt_number: row.attempt_number, grade: g.grade };
  }

  /**
   * 匯出 Excel 相容 CSV（內含 UTF-8 BOM \uFEFF，Windows Excel 開啟不亂碼）
   */
  function exportSubmissionsCsv(assignment) {
    const subs = assignment.submissions || [];
    const isEn = assignment.language === 'en';
    const headers = ['班級', '任務名稱', '課堂代碼', '座號/學號', '學生姓名', '第幾次', '等第', isEn ? '速度(WPM)' : '速度(字/分)', '準確率(%)', '正確字數', '錯字數', '漏字數', '耗時(秒)', '輸入檢核', '驗證編號', '提交時間'];

    const csvEscape = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const rows = [headers.map(csvEscape).join(',')];

    subs.forEach((s) => {
      rows.push([
        assignment.class_name,
        assignment.title,
        assignment.code,
        s.student_no || '',
        s.student_name,
        s.attempt_number,
        s.grade,
        isEn ? s.wpm : s.cpm,
        s.accuracy,
        s.correct_chars,
        s.error_chars,
        s.missing_chars || 0,
        s.duration_seconds,
        s.anti_cheat_passed ? '通過' : '曾觸發防作弊攔截',
        s.verify_code || '',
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

  // ======================== 自訂文章與偏好 ========================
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
    getUser,
    setLocalNickname,
    signIn,
    signUp,
    signOut,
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
    saveCustomText,
    getCustomTexts,
    getPrefs,
    savePrefs,
  };
})();
