/**
 * TypeFlow 資料存取層（LocalStorage + Supabase 雙模式適配器）
 * 支援：速度合理上限檢核、準確率門檻、三維排行榜（速度榜 / 正確率榜 / 勤奮榜）
 */
(function () {
  const LS_KEYS = {
    HISTORY: 'typeflow_history_v2',
    NICKNAME: 'typeflow_nickname_v1',
    CUSTOM_TEXTS: 'typeflow_custom_texts_v1',
    PREFS: 'typeflow_prefs_v2',
  };

  // 離線示範排行榜資料（含練習次數供勤奮榜使用）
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
      // 忽略配額或隱私模式限制
    }
  }

  async function init() {
    const cfg = window.TYPEFLOW_CONFIG && window.TYPEFLOW_CONFIG.supabase;
    if (cfg && cfg.url && cfg.anonKey && window.supabase && typeof window.supabase.createClient === 'function') {
      supabaseClient = window.supabase.createClient(cfg.url, cfg.anonKey);
      const { data } = await supabaseClient.auth.getUser();
      if (data && data.user) {
        currentUser = {
          id: data.user.id,
          email: data.user.email,
          displayName:
            (data.user.user_metadata && data.user.user_metadata.display_name) ||
            (data.user.email ? data.user.email.split('@')[0] : '會員'),
          isCloud: true,
        };
      }
    }
    return getUser();
  }

  function isCloudEnabled() {
    return Boolean(supabaseClient);
  }

  function getLocalNickname() {
    return localStorage.getItem(LS_KEYS.NICKNAME) || '訪客（本機）';
  }

  function setLocalNickname(name) {
    const trimmed = (name || '').trim().slice(0, 24);
    if (trimmed) {
      localStorage.setItem(LS_KEYS.NICKNAME, trimmed);
    }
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

  async function saveRecord(record) {
    // 雙層合理上限防呆（對應 schema.sql CHECK 約束）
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
      if (error) {
        console.warn('[TypeFlow] Supabase 寫入失敗，已保留於本機：', error.message);
      }
    }

    return entry;
  }

  async function getHistory(langFilter) {
    let rows = [];
    if (supabaseClient && currentUser) {
      let query = supabaseClient
        .from('typing_records')
        .select('*')
        .eq('user_id', currentUser.id)
        .order('created_at', { ascending: false })
        .limit(100);

      if (langFilter && langFilter !== 'all') {
        query = query.eq('language', langFilter);
      }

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

    rows = readJson(LS_KEYS.HISTORY, []);
    if (langFilter && langFilter !== 'all') {
      rows = rows.filter((r) => r.language === langFilter);
    }
    return rows;
  }

  function clearLocalHistory() {
    localStorage.removeItem(LS_KEYS.HISTORY);
  }

  /**
   * 三維排行榜：boardType = 'speed' | 'accuracy' | 'diligence'
   */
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

    // 離線本機模式：合併示範排行與使用者本機紀錄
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

    if (board === 'speed') {
      list.sort((a, b) => b[speedKey] - a[speedKey] || b.accuracy - a.accuracy);
    } else if (board === 'accuracy') {
      list.sort((a, b) => b.accuracy - a.accuracy || b[speedKey] - a[speedKey]);
    } else {
      list.sort((a, b) => b.sessions - a.sessions || b[speedKey] - a[speedKey]);
    }
    return list;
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
        theme: 'dark',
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
    getUser,
    setLocalNickname,
    signIn,
    signUp,
    signOut,
    saveRecord,
    getHistory,
    clearLocalHistory,
    getLeaderboard,
    saveCustomText,
    getCustomTexts,
    getPrefs,
    savePrefs,
  };
})();
