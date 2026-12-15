/**
 * TypeFlow 主應用程式（第一階段升級完整版）
 * 整合：開考前輸入法檢測、漏字自動對齊、防貼上/防語音作弊、
 *       拼音指法引導、英文單字防腰斬、等第與成績單圖片匯出、三維排行榜
 */
(function () {
  const Texts = window.TypeFlowTexts;
  const ImeData = window.TypeFlowImeData;
  const Engine = window.TypeFlowEngine;
  const Storage = window.TypeFlowStorage;
  const Keyboard = window.TypeFlowKeyboard;

  const WARMUP_WORDS = {
    'zh-TW': '學習',
    'zh-CN': '学习',
    en: 'hello',
  };

  // ======================== 狀態管理 ========================
  const state = {
    view: 'practice',
    lang: 'zh-TW',
    category: 'poems',
    mode: 'time',
    duration: 60,
    passage: null,
    targetText: '',
    committedText: '',
    charSpans: [], // 每個字元的 <span> 索引，確保英文單字包覆後仍可 O(1) 存取
    isComposing: false,
    composingText: '',
    started: false,
    finished: false,
    startTime: 0,
    elapsedSeconds: 0,
    timerId: null,
    speedSamples: [],
    lastSampleSec: 0,
    maxCombo: 0,
    warmupPassed: { 'zh-TW': false, 'zh-CN': false, en: false },
    antiCheat: Engine.createAntiCheatMonitor(),
    toastTimer: null,
    lastCertPayload: null,
    leaderboardLang: 'zh-TW',
    leaderboardBoard: 'speed',
    pickerCollapsed: false,
    authMode: 'signin',
    prefs: Storage.getPrefs(),
  };

  // ======================== DOM 參照 ========================
  const dom = {
    navTabs: document.querySelectorAll('.nav-tab'),
    views: {
      practice: document.getElementById('view-practice'),
      history: document.getElementById('view-history'),
      leaderboard: document.getElementById('view-leaderboard'),
    },
    brandHome: document.getElementById('brandHome'),
    fontDownBtn: document.getElementById('fontDownBtn'),
    fontUpBtn: document.getElementById('fontUpBtn'),
    warmupToggleBtn: document.getElementById('warmupToggleBtn'),
    soundToggleBtn: document.getElementById('soundToggleBtn'),
    soundIcon: document.getElementById('soundIcon'),
    keyboardToggleBtn: document.getElementById('keyboardToggleBtn'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    themeIcon: document.getElementById('themeIcon'),
    authOpenBtn: document.getElementById('authOpenBtn'),
    backendStatusDot: document.getElementById('backendStatusDot'),
    accountLabel: document.getElementById('accountLabel'),

    langSelector: document.getElementById('langSelector'),
    categorySelector: document.getElementById('categorySelector'),
    modeSelector: document.getElementById('modeSelector'),
    assistControlGroup: document.getElementById('assistControlGroup'),
    assistSelector: document.getElementById('assistSelector'),

    passagePickerPanel: document.getElementById('passagePickerPanel'),
    pickerPanelTitle: document.getElementById('pickerPanelTitle'),
    pickerCollapseBtn: document.getElementById('pickerCollapseBtn'),
    passagePickerGrid: document.getElementById('passagePickerGrid'),

    speedUnitLabel: document.getElementById('speedUnitLabel'),
    liveSpeed: document.getElementById('liveSpeed'),
    liveSecondarySpeed: document.getElementById('liveSecondarySpeed'),
    liveAccuracy: document.getElementById('liveAccuracy'),
    liveCharsSummary: document.getElementById('liveCharsSummary'),
    timerTitle: document.getElementById('timerTitle'),
    liveTimer: document.getElementById('liveTimer'),
    liveProgressText: document.getElementById('liveProgressText'),
    liveErrors: document.getElementById('liveErrors'),
    imeStatusText: document.getElementById('imeStatusText'),

    typingCard: document.getElementById('typingCard'),
    progressBar: document.getElementById('progressBar'),
    passageBadge: document.getElementById('passageBadge'),
    passageTitle: document.getElementById('passageTitle'),
    comboPill: document.getElementById('comboPill'),
    togglePickerBtn: document.getElementById('togglePickerBtn'),
    customTextBtn: document.getElementById('customTextBtn'),
    nextPassageBtn: document.getElementById('nextPassageBtn'),
    restartBtn: document.getElementById('restartBtn'),

    antiCheatToast: document.getElementById('antiCheatToast'),
    guideBar: document.getElementById('guideBar'),
    guideCharBox: document.getElementById('guideCharBox'),
    guideChips: document.getElementById('guideChips'),
    guideInstruction: document.getElementById('guideInstruction'),

    typingStage: document.getElementById('typingStage'),
    imeInput: document.getElementById('imeInput'),
    imeBubble: document.getElementById('imeBubble'),
    textViewport: document.getElementById('textViewport'),
    textDisplay: document.getElementById('textDisplay'),
    warmupOverlay: document.getElementById('warmupOverlay'),
    warmupPrompt: document.getElementById('warmupPrompt'),
    warmupTargetWord: document.getElementById('warmupTargetWord'),
    warmupInput: document.getElementById('warmupInput'),
    skipWarmupBtn: document.getElementById('skipWarmupBtn'),
    warmupFeedback: document.getElementById('warmupFeedback'),
    focusOverlay: document.getElementById('focusOverlay'),

    keyboardPanel: document.getElementById('keyboardPanel'),
    keyboardTitle: document.getElementById('keyboardTitle'),
    virtualKeyboard: document.getElementById('virtualKeyboard'),

    // Result Modal
    resultModal: document.getElementById('resultModal'),
    resultBadge: document.getElementById('resultBadge'),
    resultGradeMedal: document.getElementById('resultGradeMedal'),
    resultGradeNote: document.getElementById('resultGradeNote'),
    resultMainLabel: document.getElementById('resultMainLabel'),
    resultMainSpeed: document.getElementById('resultMainSpeed'),
    resultSubSpeed: document.getElementById('resultSubSpeed'),
    resultAccuracy: document.getElementById('resultAccuracy'),
    resultCharBreakdown: document.getElementById('resultCharBreakdown'),
    resultTime: document.getElementById('resultTime'),
    resultModeInfo: document.getElementById('resultModeInfo'),
    resultChart: document.getElementById('resultChart'),
    weakCharsBox: document.getElementById('weakCharsBox'),
    resultAntiCheat: document.getElementById('resultAntiCheat'),
    certNameInput: document.getElementById('certNameInput'),
    downloadCertBtn: document.getElementById('downloadCertBtn'),
    closeResultModal: document.getElementById('closeResultModal'),
    resultRetryBtn: document.getElementById('resultRetryBtn'),
    resultNextBtn: document.getElementById('resultNextBtn'),

    // Custom Text Modal
    customTextModal: document.getElementById('customTextModal'),
    customTextForm: document.getElementById('customTextForm'),
    customTitleInput: document.getElementById('customTitleInput'),
    customTxtFile: document.getElementById('customTxtFile'),
    customContentInput: document.getElementById('customContentInput'),
    closeCustomModal: document.getElementById('closeCustomModal'),
    cancelCustomModal: document.getElementById('cancelCustomModal'),

    // Auth Modal
    authModal: document.getElementById('authModal'),
    closeAuthModal: document.getElementById('closeAuthModal'),
    localModeNotice: document.getElementById('localModeNotice'),
    localProfileForm: document.getElementById('localProfileForm'),
    localNicknameInput: document.getElementById('localNicknameInput'),
    supabaseAuthForm: document.getElementById('supabaseAuthForm'),
    authEmailInput: document.getElementById('authEmailInput'),
    authPasswordInput: document.getElementById('authPasswordInput'),
    authDisplayNameField: document.getElementById('authDisplayNameField'),
    authDisplayNameInput: document.getElementById('authDisplayNameInput'),
    authMessage: document.getElementById('authMessage'),
    toggleAuthModeBtn: document.getElementById('toggleAuthModeBtn'),
    authSubmitBtn: document.getElementById('authSubmitBtn'),
    supabaseLoggedInBox: document.getElementById('supabaseLoggedInBox'),
    loggedInEmail: document.getElementById('loggedInEmail'),
    logoutBtn: document.getElementById('logoutBtn'),

    // History & Leaderboard
    historyStorageHint: document.getElementById('historyStorageHint'),
    historyLangFilter: document.getElementById('historyLangFilter'),
    clearHistoryBtn: document.getElementById('clearHistoryBtn'),
    statTotalSessions: document.getElementById('statTotalSessions'),
    statBestSpeed: document.getElementById('statBestSpeed'),
    statAvgSpeed: document.getElementById('statAvgSpeed'),
    statAvgAcc: document.getElementById('statAvgAcc'),
    historyTableBody: document.getElementById('historyTableBody'),
    historyEmptyState: document.getElementById('historyEmptyState'),

    leaderboardSourceHint: document.getElementById('leaderboardSourceHint'),
    leaderboardBoardTabs: document.getElementById('leaderboardBoardTabs'),
    leaderboardLangTabs: document.getElementById('leaderboardLangTabs'),
    leaderboardTableHead: document.getElementById('leaderboardTableHead'),
    leaderboardTableBody: document.getElementById('leaderboardTableBody'),
  };

  // ======================== 工具函式 ========================
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isChineseLang(lang) {
    return lang === 'zh-TW' || lang === 'zh-CN';
  }

  function formatDateShort(iso) {
    try {
      const d = new Date(iso);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return `${y}/${m}/${day} ${hh}:${mm}`;
    } catch {
      return '-';
    }
  }

  function showAntiCheatToast(msg) {
    dom.antiCheatToast.textContent = '⚠️ ' + msg;
    dom.antiCheatToast.classList.remove('hidden');
    if (state.toastTimer) window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(() => {
      dom.antiCheatToast.classList.add('hidden');
    }, 4500);
  }

  // ======================== 偏好與鍵盤顯示 ========================
  function applyPrefs() {
    document.documentElement.dataset.theme = state.prefs.theme || 'dark';
    document.documentElement.style.setProperty('--typing-font-scale', String(state.prefs.fontScale || 1));
    dom.themeIcon.textContent = state.prefs.theme === 'light' ? '🌙' : '☀️';

    dom.warmupToggleBtn.setAttribute('aria-pressed', String(state.prefs.warmupEnabled));
    dom.soundToggleBtn.setAttribute('aria-pressed', String(state.prefs.sound));
    dom.soundIcon.textContent = state.prefs.sound ? '🔊' : '🔇';

    dom.keyboardToggleBtn.setAttribute('aria-pressed', String(state.prefs.showKeyboard));
    dom.keyboardPanel.classList.toggle('hidden', !state.prefs.showKeyboard);

    if (state.prefs.assistMode !== 'none' && state.prefs.assistMode !== 'pinyin') {
      state.prefs = Storage.savePrefs({ assistMode: 'pinyin' });
    }

    dom.assistSelector.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.assist === state.prefs.assistMode);
    });

    Keyboard.render(dom.virtualKeyboard);
  }

  function updateAccountUI() {
    const user = Storage.getUser();
    const isCloud = Storage.isCloudEnabled();
    dom.accountLabel.textContent = user.displayName;
    dom.backendStatusDot.classList.toggle('cloud', isCloud && user.isCloud);
  }

  // ======================== 開考前輸入法暖身檢測 ========================
  function needsWarmup() {
    return state.prefs.warmupEnabled && !state.warmupPassed[state.lang];
  }

  function showWarmupIfNeeded() {
    if (!needsWarmup()) {
      dom.warmupOverlay.classList.add('hidden');
      focusTypingInput();
      return;
    }

    const word = WARMUP_WORDS[state.lang] || 'hello';
    dom.warmupTargetWord.textContent = word;
    dom.warmupPrompt.innerHTML = isChineseLang(state.lang)
      ? `請先試打 <strong>${escapeHtml(word)}</strong>，確認系統已切換至中文輸入法`
      : `請先試打 <strong>${escapeHtml(word)}</strong>，確認系統已切換至英文鍵盤`;
    dom.warmupInput.value = '';
    dom.warmupFeedback.textContent = '確認無誤後將自動開始（按右上角 🛡️ 可關閉暖身檢測）';
    dom.warmupOverlay.classList.remove('hidden');
    dom.focusOverlay.classList.add('hidden');
    window.setTimeout(() => dom.warmupInput.focus(), 30);
  }

  function passWarmup() {
    state.warmupPassed[state.lang] = true;
    dom.warmupOverlay.classList.add('hidden');
    if (state.prefs.sound) Keyboard.playSound('chime');
    focusTypingInput();
  }

  // ======================== 題庫與字元 DOM 建構 ========================
  function renderCategories() {
    const cats = Texts.getCategories(state.lang);
    const customList = Storage.getCustomTexts();
    if (customList.length > 0) {
      cats.push({ id: 'custom', label: '自訂文章' });
    }

    if (!cats.some((c) => c.id === state.category)) {
      state.category = cats[0].id;
    }

    dom.assistControlGroup.classList.toggle('hidden', !isChineseLang(state.lang));

    dom.categorySelector.innerHTML = '';
    cats.forEach((cat) => {
      const btn = document.createElement('button');
      btn.className = 'seg-btn' + (cat.id === state.category ? ' active' : '');
      btn.dataset.category = cat.id;
      btn.textContent = cat.label;
      btn.addEventListener('click', () => {
        state.category = cat.id;
        state.pickerCollapsed = false;
        dom.passagePickerPanel.classList.toggle('hidden', !(state.lang === 'zh-TW' && cat.id === 'poems'));
        renderCategories();
        loadPassage(false);
      });
      dom.categorySelector.appendChild(btn);
    });
  }

  function createCharSpan(ch) {
    const span = document.createElement('span');
    span.className = 'char' + (ch === ' ' ? ' space-char' : '');

    // 中文模式下若開啟拼音提示，為中文字加上 Ruby 拼音上標
    if (isChineseLang(state.lang) && state.prefs.assistMode === 'pinyin' && /[\u4e00-\u9fff]/.test(ch)) {
      const guide = ImeData.getCharGuide(ch, state.prefs.assistMode, state.lang);
      if (guide && guide.ruby) {
        const ruby = document.createElement('ruby');
        ruby.appendChild(document.createTextNode(ch));
        const rt = document.createElement('rt');
        rt.textContent = guide.ruby;
        ruby.appendChild(rt);
        span.appendChild(ruby);
        return span;
      }
    }

    span.textContent = ch;
    return span;
  }

  /**
   * 建構題目 DOM：英文模式將單字以 .word-token 包覆，徹底避免行尾腰斬單字
   */
  function appendTextToDisplay(str) {
    const frag = document.createDocumentFragment();
    if (state.lang === 'en') {
      let currentWord = null;
      for (let i = 0; i < str.length; i++) {
        const ch = str[i];
        const span = createCharSpan(ch);
        state.charSpans.push(span);

        if (ch === ' ') {
          if (currentWord) {
            frag.appendChild(currentWord);
            currentWord = null;
          }
          frag.appendChild(span);
        } else {
          if (!currentWord) {
            currentWord = document.createElement('span');
            currentWord.className = 'word-token';
          }
          currentWord.appendChild(span);
        }
      }
      if (currentWord) frag.appendChild(currentWord);
    } else {
      for (let i = 0; i < str.length; i++) {
        const span = createCharSpan(str[i]);
        state.charSpans.push(span);
        frag.appendChild(span);
      }
    }
    dom.textDisplay.appendChild(frag);
  }

  function renderTargetSpans() {
    state.charSpans = [];
    dom.textDisplay.innerHTML = '';
    appendTextToDisplay(state.targetText);
  }

  function getSelectablePassages() {
    if (state.category === 'custom') {
      return Storage.getCustomTexts();
    }
    return Texts.getPassagesByCategory(state.lang, state.category);
  }

  function renderPassagePicker() {
    const items = getSelectablePassages();
    const hasPicker = items.length > 1;
    dom.togglePickerBtn.classList.toggle('hidden', !hasPicker);

    if (!hasPicker) {
      dom.passagePickerPanel.classList.add('hidden');
      return;
    }

    // 古詩詞分類預設顯示面板，其他多篇分類點「選篇」即可展開
    const isPoems = state.lang === 'zh-TW' && state.category === 'poems';
    if (isPoems) {
      dom.passagePickerPanel.classList.remove('hidden');
    }

    const catLabel = Texts.getCategoryLabel(state.lang, state.category);
    dom.pickerPanelTitle.textContent = isPoems
      ? `選擇古詩詞（共 ${items.length} 首，點選一首開始練習）`
      : `選擇${catLabel}（共 ${items.length} 篇）`;

    dom.passagePickerPanel.classList.toggle('collapsed', state.pickerCollapsed);
    dom.pickerCollapseBtn.textContent = state.pickerCollapsed ? '展開選單 ▼' : '收合選單 ▲';

    dom.passagePickerGrid.innerHTML = '';
    items.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isActive = state.passage && state.passage.id === item.id;
      btn.className = 'picker-card' + (isActive ? ' active' : '');

      const authorHtml = item.author
        ? `<span class="picker-card-author">${escapeHtml(item.author)}</span>`
        : '';
      const subText = item.pinyin
        ? item.pinyin
        : item.content.slice(0, 14) + (item.content.length > 14 ? '…' : '');
      const lenText = `${item.content.length} 字`;

      btn.innerHTML = `
        <div class="picker-card-top">
          <span class="picker-card-name">${escapeHtml(item.title)}</span>
          ${authorHtml}
        </div>
        <div class="picker-card-meta">
          <span class="picker-card-pinyin">${escapeHtml(subText)}</span>
          <span class="picker-card-len">${escapeHtml(lenText)}</span>
        </div>
      `;

      btn.addEventListener('click', () => {
        loadPassage(false, item, true);
      });
      dom.passagePickerGrid.appendChild(btn);
    });
  }

  function loadPassage(advance, customOverride, keepCategory) {
    stopTimer();
    let passage;
    if (customOverride) {
      passage = customOverride;
      if (!keepCategory) {
        state.category = 'custom';
        renderCategories();
      }
    } else if (state.category === 'custom') {
      const list = Storage.getCustomTexts();
      if (list.length > 0) {
        const curIdx = list.findIndex((x) => state.passage && x.id === state.passage.id);
        const nextIdx = advance && curIdx >= 0 ? (curIdx + 1) % list.length : 0;
        passage = list[nextIdx];
      } else {
        state.category = Texts.getCategories(state.lang)[0].id;
        renderCategories();
        passage = Texts.getPassage(state.lang, state.category, null);
      }
    } else {
      passage = Texts.getPassage(
        state.lang,
        state.category,
        advance && state.passage ? state.passage.id : null
      );
    }

    state.passage = passage;
    state.targetText = passage.content;
    renderPassagePicker();
    resetSessionState();
  }

  function resetSessionState() {
    stopTimer();
    state.committedText = '';
    state.isComposing = false;
    state.composingText = '';
    state.started = false;
    state.finished = false;
    state.startTime = 0;
    state.elapsedSeconds = 0;
    state.speedSamples = [];
    state.lastSampleSec = 0;
    state.maxCombo = 0;
    state.antiCheat.reset();

    dom.imeInput.value = '';
    dom.imeBubble.classList.add('hidden');
    dom.imeBubble.textContent = '';
    dom.antiCheatToast.classList.add('hidden');
    dom.comboPill.classList.add('hidden');

    dom.passageBadge.textContent = `${Texts.getLanguageLabel(state.lang)} · ${Texts.getCategoryLabel(state.lang, state.category)}`;
    dom.passageTitle.textContent = state.passage
      ? (state.passage.author ? `${state.passage.title}（${state.passage.author}）` : state.passage.title)
      : '';

    dom.textDisplay.classList.toggle('lang-en', state.lang === 'en');
    dom.textDisplay.style.transform = 'translateY(0px)';
    renderTargetSpans();

    if (isChineseLang(state.lang)) {
      dom.speedUnitLabel.textContent = '速度（字/分）';
      dom.liveSecondarySpeed.textContent = '中文 CPM 基準';
    } else {
      dom.speedUnitLabel.textContent = '速度（WPM）';
      dom.liveSecondarySpeed.textContent = '0 CPM';
    }

    dom.timerTitle.textContent = state.mode === 'time' ? '剩餘時間' : '已用時間';
    dom.liveTimer.textContent = state.mode === 'time' ? `${state.duration}s` : '0s';
    dom.liveSpeed.textContent = '0';
    dom.liveAccuracy.textContent = '100%';
    dom.liveCharsSummary.textContent = `0 / ${state.targetText.length} 字`;
    dom.liveProgressText.textContent = '進度 0%';
    dom.liveErrors.textContent = '0 / 0';
    dom.imeStatusText.textContent = '就緒 · 直接開始打字';
    dom.progressBar.style.width = '0%';

    updateTypingVisuals();
    showWarmupIfNeeded();
  }

  function appendMoreTextForTimedMode() {
    if (state.mode !== 'time' || state.category === 'custom') return;
    const extra = Texts.getPassage(state.lang, state.category, state.passage ? state.passage.id : null);
    if (!extra || !extra.content) return;
    const sep = state.lang === 'en' ? ' ' : '';
    const addition = sep + extra.content;
    state.targetText += addition;
    appendTextToDisplay(addition);
  }

  // ======================== 核心計算與畫面更新 ========================
  function computeMetrics(alignment) {
    const a = alignment || Engine.alignTexts(state.targetText, state.committedText);
    const evaluated = a.correctCount + a.wrongCount + a.missingCount;
    const elapsedMs = state.started ? Math.max(Date.now() - state.startTime, 500) : 0;
    const elapsedSec = elapsedMs / 1000;
    const minutes = elapsedSec > 0 ? elapsedSec / 60 : 0;

    // 淨有效正確字數計算速度（並設合理上限）
    const cpm = minutes > 0 ? Math.min(1800, Math.round(a.correctCount / minutes)) : 0;
    const wpm = minutes > 0
      ? (isChineseLang(state.lang) ? Math.min(350, cpm) : Math.min(350, Math.round((a.correctCount / 5) / minutes)))
      : 0;
    const accuracy = evaluated > 0 ? (a.correctCount / evaluated) * 100 : 100;

    return {
      alignment: a,
      evaluated,
      correct: a.correctCount,
      wrong: a.wrongCount,
      missing: a.missingCount,
      elapsedSec,
      cpm,
      wpm,
      accuracy,
    };
  }

  function updateGuideBar(nextChar) {
    const assist = isChineseLang(state.lang) ? state.prefs.assistMode : 'en';
    const hideGuide = isChineseLang(state.lang) && assist === 'none';
    dom.guideBar.classList.toggle('hidden', hideGuide);

    if (hideGuide || !nextChar) {
      Keyboard.highlightKeys([]);
      return;
    }

    const guide = ImeData.getCharGuide(nextChar, assist, state.lang);
    if (!guide) {
      Keyboard.highlightKeys([]);
      return;
    }

    dom.guideCharBox.textContent = nextChar === ' ' ? '␣' : nextChar;
    dom.guideChips.innerHTML = guide.chips
      .map((c) => {
        const sub = c.sub ? `<small>${escapeHtml(c.sub)}</small>` : '';
        return `<span class="guide-chip">${escapeHtml(c.key)}${sub}</span>`;
      })
      .join('');
    dom.guideInstruction.textContent = guide.instruction;
    Keyboard.highlightKeys(guide.keys);
  }

  function updateTypingVisuals() {
    const alignment = Engine.alignTexts(state.targetText, state.committedText);
    const cursorIdx = alignment.cursorIndex;

    if (alignment.currentCombo > state.maxCombo) {
      state.maxCombo = alignment.currentCombo;
    }
    if (alignment.currentCombo >= 3) {
      dom.comboPill.textContent = `🔥 ${alignment.currentCombo} 連擊`;
      dom.comboPill.classList.remove('hidden');
    } else {
      dom.comboPill.classList.add('hidden');
    }

    for (let i = 0; i < state.charSpans.length; i++) {
      const span = state.charSpans[i];
      span.classList.remove('correct', 'incorrect', 'missing', 'current', 'composing');
      const st = alignment.states[i];
      if (st === 'correct') span.classList.add('correct');
      else if (st === 'wrong') span.classList.add('incorrect');
      else if (st === 'missing') span.classList.add('missing');

      if (i === cursorIdx) {
        span.classList.add('current');
        if (state.isComposing) span.classList.add('composing');
      }
    }

    // 捲動同步與 IME 動態定位（考慮英文 word-token 包覆，計算相對於 textDisplay 的準確位移）
    const activeSpan = state.charSpans[Math.min(cursorIdx, state.charSpans.length - 1)];
    if (activeSpan) {
      const displayRect = dom.textDisplay.getBoundingClientRect();
      const spanRect = activeSpan.getBoundingClientRect();
      // 扣除目前 translateY 得到真實未偏移高度
      const currentTransform = dom.textDisplay.style.transform || '';
      const matchY = currentTransform.match(/-?\d+(\.\d+)?/);
      const prevShift = matchY ? Math.abs(parseFloat(matchY[0])) : 0;
      const realTopInDisplay = (spanRect.top - displayRect.top) + prevShift;
      const realLeftInDisplay = spanRect.left - displayRect.left;

      const scrollShift = Math.max(0, Math.round(realTopInDisplay - 68));
      dom.textDisplay.style.transform = `translateY(-${scrollShift}px)`;

      const relLeft = Math.max(20, Math.min(dom.textViewport.offsetLeft + realLeftInDisplay, dom.typingStage.clientWidth - 120));
      const relTop = Math.max(24, Math.min(dom.textViewport.offsetTop + realTopInDisplay - scrollShift, dom.typingStage.clientHeight - 30));

      dom.imeInput.style.left = relLeft + 'px';
      dom.imeInput.style.top = relTop + 'px';

      if (state.isComposing && state.composingText) {
        dom.imeBubble.textContent = state.composingText;
        dom.imeBubble.style.left = relLeft + 'px';
        dom.imeBubble.style.top = relTop + 'px';
        dom.imeBubble.classList.remove('hidden');
      } else {
        dom.imeBubble.classList.add('hidden');
      }
    }

    const nextChar = state.targetText[cursorIdx] || '';
    updateGuideBar(nextChar);

    const metrics = computeMetrics(alignment);
    const primarySpeed = isChineseLang(state.lang) ? metrics.cpm : metrics.wpm;
    dom.liveSpeed.textContent = String(primarySpeed);
    dom.liveSecondarySpeed.textContent = isChineseLang(state.lang)
      ? `總正確 ${metrics.correct} 字`
      : `${metrics.cpm} CPM`;
    dom.liveAccuracy.textContent = `${metrics.accuracy.toFixed(1)}%`;
    dom.liveCharsSummary.textContent = `${cursorIdx} / ${state.targetText.length} 字`;
    dom.liveErrors.textContent = `${metrics.wrong} / ${metrics.missing}`;

    let progressPct = 0;
    if (state.mode === 'time') {
      progressPct = state.started ? Math.min(100, (state.elapsedSeconds / state.duration) * 100) : 0;
      dom.liveProgressText.textContent = `已進度 ${cursorIdx} 字`;
    } else {
      progressPct = state.targetText.length > 0 ? Math.min(100, (cursorIdx / state.targetText.length) * 100) : 0;
      dom.liveProgressText.textContent = `進度 ${Math.round(progressPct)}%`;
    }
    dom.progressBar.style.width = `${progressPct}%`;

    return alignment;
  }

  // ======================== 計時與結算 ========================
  function startSessionIfNeeded() {
    if (state.started || state.finished) return;
    state.started = true;
    state.startTime = Date.now();
    state.elapsedSeconds = 0;
    state.speedSamples = [];
    state.lastSampleSec = 0;
    dom.imeStatusText.textContent = '測驗進行中...';

    state.timerId = window.setInterval(() => {
      if (state.finished) return;
      state.elapsedSeconds = Math.floor((Date.now() - state.startTime) / 1000);

      if (state.mode === 'time') {
        const remaining = Math.max(0, state.duration - state.elapsedSeconds);
        dom.liveTimer.textContent = `${remaining}s`;
      } else {
        dom.liveTimer.textContent = `${state.elapsedSeconds}s`;
      }

      const metrics = computeMetrics();
      const speedVal = isChineseLang(state.lang) ? metrics.cpm : metrics.wpm;

      if (state.elapsedSeconds >= 1 && state.elapsedSeconds !== state.lastSampleSec) {
        state.lastSampleSec = state.elapsedSeconds;
        state.speedSamples.push({ sec: state.elapsedSeconds, speed: speedVal });
      }

      updateTypingVisuals();

      if (state.mode === 'time' && state.elapsedSeconds >= state.duration) {
        finishSession();
      }
    }, 250);
  }

  function stopTimer() {
    if (state.timerId) {
      window.clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  async function finishSession() {
    if (state.finished) return;
    state.finished = true;
    stopTimer();
    dom.imeBubble.classList.add('hidden');
    dom.imeStatusText.textContent = '本輪已完成';
    if (state.prefs.sound) Keyboard.playSound('chime');

    const metrics = computeMetrics();
    const finalDuration = Math.max(1, Math.round(metrics.elapsedSec));
    const mainSpeed = isChineseLang(state.lang) ? metrics.cpm : metrics.wpm;
    const gradeObj = Engine.calculateGrade(state.lang, mainSpeed, metrics.accuracy);
    const antiReport = state.antiCheat.getReport();
    const user = Storage.getUser();
    const createdAt = new Date().toISOString();

    const verifyCode = Engine.generateVerifyCode({
      displayName: user.displayName,
      language: state.lang,
      mainSpeed,
      accuracy: metrics.accuracy.toFixed(1),
      durationSeconds: finalDuration,
      createdAt,
    });

    if (state.speedSamples.length === 0) {
      state.speedSamples.push({ sec: finalDuration, speed: mainSpeed });
    }

    if (metrics.evaluated >= 3) {
      await Storage.saveRecord({
        language: state.lang,
        category: state.category,
        mode: state.mode,
        durationSeconds: finalDuration,
        wpm: metrics.wpm,
        cpm: metrics.cpm,
        accuracy: metrics.accuracy,
        correctChars: metrics.correct,
        errorChars: metrics.wrong,
        missingChars: metrics.missing,
        maxCombo: state.maxCombo,
        grade: gradeObj.grade,
        gradeTone: gradeObj.tone,
        antiCheatPassed: antiReport.passed,
        verifyCode,
      });
    }

    // 填入結算彈窗
    dom.resultBadge.textContent = `${Texts.getLanguageLabel(state.lang)} · ${Texts.getCategoryLabel(state.lang, state.category)}`;
    dom.resultGradeMedal.textContent = gradeObj.grade;
    dom.resultGradeMedal.className = 'grade-medal ' + gradeObj.tone;
    dom.resultGradeNote.textContent = gradeObj.note;

    dom.resultMainLabel.textContent = isChineseLang(state.lang) ? '每分鐘字數 (CPM)' : '每分鐘單字 (WPM)';
    dom.resultMainSpeed.textContent = String(mainSpeed);
    dom.resultSubSpeed.textContent = isChineseLang(state.lang)
      ? `驗證編號：${verifyCode}`
      : `${metrics.cpm} CPM · ${verifyCode}`;
    dom.resultAccuracy.textContent = `${metrics.accuracy.toFixed(1)}%`;
    dom.resultCharBreakdown.textContent = `正確 ${metrics.correct} · 錯 ${metrics.wrong} · 漏 ${metrics.missing}`;
    dom.resultTime.textContent = `${finalDuration}s`;
    dom.resultModeInfo.textContent = `最高連擊 ${state.maxCombo} · ${state.mode === 'time' ? state.duration + '秒計時' : '整篇完成'}`;

    // 弱鍵／常錯字前 5 名
    const weakPairs = Object.entries(metrics.alignment.wrongCharsMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
    if (weakPairs.length === 0) {
      dom.weakCharsBox.textContent = '太棒了！本輪零錯漏字';
    } else {
      dom.weakCharsBox.innerHTML = weakPairs
        .map(([ch, cnt]) => `<span class="weak-chip">${escapeHtml(ch === ' ' ? '空格' : ch)} ×${cnt}</span>`)
        .join('');
    }

    // 防作弊狀態條
    dom.resultAntiCheat.textContent = `輸入檢核：${antiReport.summary}`;
    dom.resultAntiCheat.classList.toggle('warn', !antiReport.passed);

    // 成績單預填姓名
    dom.certNameInput.value = user.displayName === '訪客（本機）' ? '' : user.displayName;
    state.lastCertPayload = {
      verifyCode,
      dateLabel: formatDateShort(createdAt),
      grade: gradeObj.grade,
      gradeTone: gradeObj.tone,
      displayName: user.displayName,
      passageTitle: state.passage ? state.passage.title : '練習文章',
      langLabel: Texts.getLanguageLabel(state.lang),
      modeLabel: state.mode === 'time' ? `${state.duration}秒計時` : '整篇完成',
      speedUnit: isChineseLang(state.lang) ? '速度 (字/分)' : '速度 (WPM)',
      mainSpeed,
      secondarySpeed: isChineseLang(state.lang) ? `正確 ${metrics.correct} 字` : `${metrics.cpm} CPM`,
      accuracy: metrics.accuracy.toFixed(1),
      correctCount: metrics.correct,
      wrongCount: metrics.wrong,
      missingCount: metrics.missing,
      maxCombo: state.maxCombo,
      durationSeconds: finalDuration,
      antiCheatPassed: antiReport.passed,
      antiCheatSummary: antiReport.summary,
    };

    renderSpeedChart(state.speedSamples);
    dom.resultModal.classList.remove('hidden');
  }

  function renderSpeedChart(samples) {
    if (!samples || samples.length === 0) {
      dom.resultChart.innerHTML = '';
      return;
    }
    const pts = samples.length === 1
      ? [{ sec: 0, speed: samples[0].speed }, samples[0]]
      : samples;

    const width = 580;
    const height = 108;
    const padX = 28;
    const padY = 14;
    const maxSpeed = Math.max(30, ...pts.map((p) => p.speed));
    const maxSec = Math.max(1, pts[pts.length - 1].sec);

    const coords = pts.map((p) => {
      const x = padX + (p.sec / maxSec) * (width - padX * 2);
      const y = height - padY - (p.speed / maxSpeed) * (height - padY * 2);
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
    });

    const linePoints = coords.map((c) => `${c.x},${c.y}`).join(' ');
    const areaPoints = `${coords[0].x},${height - padY} ${linePoints} ${coords[coords.length - 1].x},${height - padY}`;

    dom.resultChart.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-label="速度變化折線圖">
        <defs>
          <linearGradient id="speedAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.32" />
            <stop offset="100%" stop-color="var(--accent)" stop-opacity="0.02" />
          </linearGradient>
        </defs>
        <line x1="${padX}" y1="${padY}" x2="${width - padX}" y2="${padY}" stroke="var(--border)" stroke-dasharray="3 4" />
        <line x1="${padX}" y1="${height - padY}" x2="${width - padX}" y2="${height - padY}" stroke="var(--border)" />
        <polygon points="${areaPoints}" fill="url(#speedAreaGrad)" />
        <polyline points="${linePoints}" fill="none" stroke="var(--accent)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
        <text x="4" y="${padY + 4}" fill="var(--text-muted)" font-size="10">${maxSpeed}</text>
        <text x="8" y="${height - padY}" fill="var(--text-muted)" font-size="10">0</text>
        <text x="${width - padX - 24}" y="${height - 1}" fill="var(--text-muted)" font-size="10">${maxSec}s</text>
      </svg>
    `;
  }

  // ======================== 鍵盤、中文 IME 與防作弊輸入處理 ========================
  function commitText(text, isFromIme) {
    if (!text || state.finished || needsWarmup()) return;

    const check = state.antiCheat.inspectChunk(text, isFromIme);
    if (!check.allowed) {
      showAntiCheatToast(check.message);
      if (state.prefs.sound) Keyboard.playSound('error');
      return;
    }

    startSessionIfNeeded();

    const prevAlignment = Engine.alignTexts(state.targetText, state.committedText);
    state.committedText += text;

    const nextAlignment = updateTypingVisuals();

    // 若新輸入導致錯字數增加則播放錯誤音效
    const hadNewError = nextAlignment.wrongCount > prevAlignment.wrongCount;
    if (state.prefs.sound) {
      Keyboard.playSound(hadNewError ? 'error' : 'key');
    }

    if (state.mode === 'time' && nextAlignment.cursorIndex >= state.targetText.length - 12) {
      appendMoreTextForTimedMode();
    }

    if (nextAlignment.cursorIndex >= state.targetText.length) {
      finishSession();
    }
  }

  function handleBackspace() {
    if (state.finished || state.committedText.length === 0 || needsWarmup()) return;
    state.committedText = state.committedText.slice(0, -1);
    if (state.prefs.sound) Keyboard.playSound('key');
    updateTypingVisuals();
  }

  function focusTypingInput() {
    if (state.view !== 'practice' || needsWarmup()) return;
    if (!dom.resultModal.classList.contains('hidden')) return;
    if (!dom.customTextModal.classList.contains('hidden')) return;
    if (!dom.authModal.classList.contains('hidden')) return;

    dom.imeInput.focus({ preventScroll: true });
    dom.typingCard.classList.add('focused');
    dom.focusOverlay.classList.add('hidden');
  }

  // 防剪貼簿貼上與拖曳灌入
  dom.imeInput.addEventListener('paste', (e) => {
    e.preventDefault();
    state.antiCheat.recordPasteAttempt();
    showAntiCheatToast('已攔截剪貼簿貼上！請使用鍵盤逐字輸入。');
    if (state.prefs.sound) Keyboard.playSound('error');
  });

  dom.imeInput.addEventListener('drop', (e) => {
    e.preventDefault();
    state.antiCheat.recordPasteAttempt();
    showAntiCheatToast('已攔截拖曳貼入文字！請使用鍵盤逐字輸入。');
  });

  // 中文 IME 組字事件
  dom.imeInput.addEventListener('compositionstart', () => {
    if (needsWarmup()) return;
    state.isComposing = true;
    state.composingText = '';
    dom.imeStatusText.textContent = '中文組字中...';
    startSessionIfNeeded();
    updateTypingVisuals();
  });

  dom.imeInput.addEventListener('compositionupdate', (e) => {
    state.isComposing = true;
    state.composingText = e.data || '';
    updateTypingVisuals();
  });

  dom.imeInput.addEventListener('compositionend', (e) => {
    state.isComposing = false;
    state.composingText = '';
    const finalStr = e.data || dom.imeInput.value;
    dom.imeInput.value = '';
    dom.imeStatusText.textContent = state.started ? '測驗進行中...' : '就緒 · 直接開始打字';
    commitText(finalStr, true);
  });

  dom.imeInput.addEventListener('input', (e) => {
    if (state.isComposing || e.isComposing) return;
    const val = dom.imeInput.value;
    if (!val) return;
    dom.imeInput.value = '';
    commitText(val, false);
  });

  dom.imeInput.addEventListener('keydown', (e) => {
    Keyboard.flashKey(e.code);

    if (e.key === 'Escape') {
      e.preventDefault();
      resetSessionState();
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      loadPassage(true);
      return;
    }

    if (state.isComposing || e.isComposing || e.keyCode === 229) return;

    if (e.key === 'Backspace' && dom.imeInput.value === '') {
      e.preventDefault();
      handleBackspace();
    }
  });

  dom.imeInput.addEventListener('blur', () => {
    dom.typingCard.classList.remove('focused');
    if (state.view === 'practice' && !state.finished && !needsWarmup()) {
      const anyModalOpen =
        !dom.resultModal.classList.contains('hidden') ||
        !dom.customTextModal.classList.contains('hidden') ||
        !dom.authModal.classList.contains('hidden');
      if (!anyModalOpen) {
        dom.focusOverlay.classList.remove('hidden');
      }
    }
  });

  dom.typingStage.addEventListener('click', (e) => {
    if (e.target.closest('.warmup-overlay')) return;
    focusTypingInput();
  });

  // 暖身檢測輸入監聽
  dom.warmupInput.addEventListener('input', () => {
    const target = WARMUP_WORDS[state.lang] || 'hello';
    const val = dom.warmupInput.value.trim();
    if (val.toLowerCase() === target.toLowerCase()) {
      passWarmup();
    } else if (val.length >= target.length) {
      dom.warmupFeedback.textContent = `目前輸入「${val}」，請確認系統輸入法是否已切換為${Texts.getLanguageLabel(state.lang)}再試一次。`;
    }
  });

  dom.skipWarmupBtn.addEventListener('click', passWarmup);

  // ======================== 歷史紀錄與三維排行榜 ========================
  async function renderHistoryView() {
    const filter = dom.historyLangFilter.value;
    const rows = await Storage.getHistory(filter);

    dom.statTotalSessions.textContent = String(rows.length);
    if (rows.length === 0) {
      dom.statBestSpeed.textContent = '0';
      dom.statAvgSpeed.textContent = '0';
      dom.statAvgAcc.textContent = '0%';
      dom.historyTableBody.innerHTML = '';
      dom.historyEmptyState.classList.remove('hidden');
      return;
    }

    dom.historyEmptyState.classList.add('hidden');
    const speeds = rows.map((r) => (isChineseLang(r.language) ? r.cpm : r.wpm));
    const qualifiedSpeeds = rows
      .filter((r) => r.accuracy >= 80)
      .map((r) => (isChineseLang(r.language) ? r.cpm : r.wpm));

    const best = qualifiedSpeeds.length > 0 ? Math.max(...qualifiedSpeeds) : 0;
    const avgSpeed = Math.round(speeds.reduce((a, b) => a + b, 0) / speeds.length);
    const avgAcc = (rows.reduce((a, b) => a + Number(b.accuracy), 0) / rows.length).toFixed(1);

    dom.statBestSpeed.textContent = best > 0 ? String(best) : '-';
    dom.statAvgSpeed.textContent = String(avgSpeed);
    dom.statAvgAcc.textContent = `${avgAcc}%`;

    dom.historyTableBody.innerHTML = rows
      .map((r) => {
        const speedText = isChineseLang(r.language) ? `${r.cpm} 字/分` : `${r.wpm} WPM`;
        const missText = r.missingChars ? ` / 漏 ${r.missingChars}` : '';
        return `
          <tr>
            <td>${escapeHtml(formatDateShort(r.createdAt))}</td>
            <td>
              <span class="pill-tag">${escapeHtml(Texts.getLanguageLabel(r.language))}</span>
              ${escapeHtml(Texts.getCategoryLabel(r.language, r.category))}
            </td>
            <td><span class="grade-chip ${escapeHtml(r.gradeTone || 'muted')}">${escapeHtml(r.grade || '-')}</span></td>
            <td class="mono">${escapeHtml(speedText)}</td>
            <td class="mono">${Number(r.accuracy).toFixed(1)}%</td>
            <td>${r.correctChars} / 錯 ${r.errorChars}${escapeHtml(missText)}</td>
          </tr>
        `;
      })
      .join('');
  }

  async function renderLeaderboardView() {
    const lang = state.leaderboardLang;
    const board = state.leaderboardBoard;
    const rows = await Storage.getLeaderboard(lang, board);

    const medals = ['🥇', '🥈', '🥉'];
    dom.leaderboardTableBody.innerHTML = rows
      .map((r, idx) => {
        const rankLabel = medals[idx] || `#${idx + 1}`;
        const speedText = isChineseLang(lang) ? `${r.cpm} 字/分` : `${r.wpm} WPM`;
        const extraCol = board === 'diligence'
          ? `<strong>${r.sessions || 1} 次</strong>`
          : `<span class="grade-chip ${escapeHtml(r.gradeTone || 'muted')}">${escapeHtml(r.grade || '-')}</span>`;
        const youBadge = r.isYou ? '<span class="pill-tag you">你</span>' : '';
        return `
          <tr class="${r.isYou ? 'highlight-row' : ''}">
            <td class="mono">${rankLabel}</td>
            <td><strong>${escapeHtml(r.displayName)}</strong>${youBadge}</td>
            <td class="mono">${escapeHtml(speedText)}</td>
            <td class="mono">${Number(r.accuracy).toFixed(1)}%</td>
            <td>${extraCol}</td>
            <td>${escapeHtml(formatDateShort(r.createdAt))}</td>
          </tr>
        `;
      })
      .join('');
  }

  function switchView(viewName) {
    state.view = viewName;
    dom.navTabs.forEach((tab) => tab.classList.toggle('active', tab.dataset.view === viewName));
    Object.keys(dom.views).forEach((key) => dom.views[key].classList.toggle('active', key === viewName));

    if (viewName === 'history') renderHistoryView();
    else if (viewName === 'leaderboard') renderLeaderboardView();
    else showWarmupIfNeeded();
  }

  // ======================== 事件綁定 ========================
  dom.navTabs.forEach((tab) => tab.addEventListener('click', () => switchView(tab.dataset.view)));
  dom.brandHome.addEventListener('click', () => switchView('practice'));

  dom.langSelector.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    state.lang = btn.dataset.lang;
    state.pickerCollapsed = false;
    dom.passagePickerPanel.classList.add('hidden');
    dom.langSelector.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    applyPrefs();
    renderCategories();
    loadPassage(false);
  });

  dom.modeSelector.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    state.mode = btn.dataset.mode;
    state.duration = Number(btn.dataset.duration) || 60;
    dom.modeSelector.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    resetSessionState();
  });

  dom.assistSelector.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    state.prefs = Storage.savePrefs({ assistMode: btn.dataset.assist });
    applyPrefs();
    renderTargetSpans();
    updateTypingVisuals();
    focusTypingInput();
  });

  dom.pickerCollapseBtn.addEventListener('click', () => {
    state.pickerCollapsed = !state.pickerCollapsed;
    renderPassagePicker();
  });

  dom.togglePickerBtn.addEventListener('click', () => {
    if (dom.passagePickerPanel.classList.contains('hidden')) {
      dom.passagePickerPanel.classList.remove('hidden');
      state.pickerCollapsed = false;
    } else if (state.pickerCollapsed) {
      state.pickerCollapsed = false;
    } else {
      dom.passagePickerPanel.classList.add('hidden');
    }
    renderPassagePicker();
  });

  dom.nextPassageBtn.addEventListener('click', () => loadPassage(true));
  dom.restartBtn.addEventListener('click', () => resetSessionState());

  // 字體大小與頂部開關
  dom.fontDownBtn.addEventListener('click', () => {
    const next = Math.max(0.8, Number(((state.prefs.fontScale || 1) - 0.1).toFixed(2)));
    state.prefs = Storage.savePrefs({ fontScale: next });
    applyPrefs();
    updateTypingVisuals();
  });

  dom.fontUpBtn.addEventListener('click', () => {
    const next = Math.min(1.4, Number(((state.prefs.fontScale || 1) + 0.1).toFixed(2)));
    state.prefs = Storage.savePrefs({ fontScale: next });
    applyPrefs();
    updateTypingVisuals();
  });

  dom.warmupToggleBtn.addEventListener('click', () => {
    state.prefs = Storage.savePrefs({ warmupEnabled: !state.prefs.warmupEnabled });
    applyPrefs();
    if (!state.prefs.warmupEnabled) {
      dom.warmupOverlay.classList.add('hidden');
      focusTypingInput();
    } else if (!state.started) {
      state.warmupPassed[state.lang] = false;
      showWarmupIfNeeded();
    }
  });

  dom.themeToggleBtn.addEventListener('click', () => {
    state.prefs = Storage.savePrefs({ theme: state.prefs.theme === 'dark' ? 'light' : 'dark' });
    applyPrefs();
  });

  dom.soundToggleBtn.addEventListener('click', () => {
    state.prefs = Storage.savePrefs({ sound: !state.prefs.sound });
    applyPrefs();
    if (state.prefs.sound) Keyboard.playSound('key');
  });

  dom.keyboardToggleBtn.addEventListener('click', () => {
    state.prefs = Storage.savePrefs({ showKeyboard: !state.prefs.showKeyboard });
    applyPrefs();
  });

  // 結算彈窗與成績單圖片下載
  function closeResultModal() {
    dom.resultModal.classList.add('hidden');
  }
  dom.closeResultModal.addEventListener('click', closeResultModal);
  dom.resultRetryBtn.addEventListener('click', () => {
    closeResultModal();
    resetSessionState();
  });
  dom.resultNextBtn.addEventListener('click', () => {
    closeResultModal();
    loadPassage(true);
  });

  dom.downloadCertBtn.addEventListener('click', () => {
    if (!state.lastCertPayload) return;
    const nameInput = dom.certNameInput.value.trim();
    if (nameInput) {
      Storage.setLocalNickname(nameInput);
      updateAccountUI();
      state.lastCertPayload.displayName = nameInput;
    }
    Engine.downloadCertificate(state.lastCertPayload);
  });

  // 自訂文章彈窗（支援 .txt 匯入）
  function closeCustomModal() {
    dom.customTextModal.classList.add('hidden');
    focusTypingInput();
  }
  dom.customTextBtn.addEventListener('click', () => {
    dom.customTitleInput.value = '';
    dom.customContentInput.value = '';
    dom.customTxtFile.value = '';
    dom.customTextModal.classList.remove('hidden');
    dom.customTitleInput.focus();
  });
  dom.closeCustomModal.addEventListener('click', closeCustomModal);
  dom.cancelCustomModal.addEventListener('click', closeCustomModal);

  dom.customTxtFile.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      dom.customContentInput.value = String(reader.result || '').trim();
      if (!dom.customTitleInput.value.trim()) {
        dom.customTitleInput.value = file.name.replace(/\.txt$/i, '');
      }
    };
    reader.readAsText(file, 'utf-8');
  });

  dom.customTextForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = dom.customTitleInput.value.trim();
    const content = dom.customContentInput.value.trim();
    if (content.length < 10) {
      alert('請至少輸入 10 個字元以上再開始練習。');
      return;
    }
    const saved = Storage.saveCustomText({
      title: title || '自訂練習文本',
      content,
      language: state.lang,
    });
    dom.customTextModal.classList.add('hidden');
    loadPassage(false, saved);
  });

  // 帳號彈窗
  function openAuthModal() {
    const isCloud = Storage.isCloudEnabled();
    const user = Storage.getUser();
    dom.localModeNotice.classList.toggle('hidden', isCloud);
    dom.localProfileForm.classList.toggle('hidden', isCloud);
    dom.supabaseAuthForm.classList.toggle('hidden', !isCloud || user.isCloud);
    dom.supabaseLoggedInBox.classList.toggle('hidden', !isCloud || !user.isCloud);
    if (!isCloud) {
      dom.localNicknameInput.value = user.displayName === '訪客（本機）' ? '' : user.displayName;
    } else if (user.isCloud) {
      dom.loggedInEmail.textContent = user.email;
    }
    dom.authMessage.classList.add('hidden');
    dom.authModal.classList.remove('hidden');
  }

  function closeAuthModal() {
    dom.authModal.classList.add('hidden');
    focusTypingInput();
  }

  dom.authOpenBtn.addEventListener('click', openAuthModal);
  dom.closeAuthModal.addEventListener('click', closeAuthModal);

  dom.localProfileForm.addEventListener('submit', (e) => {
    e.preventDefault();
    Storage.setLocalNickname(dom.localNicknameInput.value);
    updateAccountUI();
    closeAuthModal();
    if (state.view === 'leaderboard') renderLeaderboardView();
  });

  dom.toggleAuthModeBtn.addEventListener('click', () => {
    state.authMode = state.authMode === 'signin' ? 'signup' : 'signin';
    const isSignup = state.authMode === 'signup';
    dom.authDisplayNameField.classList.toggle('hidden', !isSignup);
    dom.authSubmitBtn.textContent = isSignup ? '註冊帳號' : '登入';
    dom.toggleAuthModeBtn.textContent = isSignup ? '已有帳號？改為登入' : '切換為註冊新帳號';
    dom.authMessage.classList.add('hidden');
  });

  dom.supabaseAuthForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    dom.authMessage.classList.remove('hidden');
    dom.authMessage.textContent = '處理中...';
    try {
      if (state.authMode === 'signup') {
        await Storage.signUp(
          dom.authEmailInput.value.trim(),
          dom.authPasswordInput.value,
          dom.authDisplayNameInput.value
        );
        dom.authMessage.textContent = '註冊成功！請檢查信箱完成驗證後登入。';
      } else {
        await Storage.signIn(dom.authEmailInput.value.trim(), dom.authPasswordInput.value);
        updateAccountUI();
        closeAuthModal();
      }
    } catch (err) {
      dom.authMessage.textContent = '操作失敗：' + (err.message || '請檢查帳密設定');
    }
  });

  dom.logoutBtn.addEventListener('click', async () => {
    await Storage.signOut();
    updateAccountUI();
    closeAuthModal();
  });

  // 歷史與三維排行榜控制
  dom.historyLangFilter.addEventListener('change', renderHistoryView);
  dom.clearHistoryBtn.addEventListener('click', () => {
    if (confirm('確定要清除所有本機練習紀錄嗎？此動作無法復原。')) {
      Storage.clearLocalHistory();
      renderHistoryView();
    }
  });

  dom.leaderboardBoardTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    state.leaderboardBoard = btn.dataset.board;
    dom.leaderboardBoardTabs.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    renderLeaderboardView();
  });

  dom.leaderboardLangTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    state.leaderboardLang = btn.dataset.lang;
    dom.leaderboardLangTabs.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    renderLeaderboardView();
  });

  // ======================== 啟動初始化 ========================
  async function bootstrap() {
    applyPrefs();
    await Storage.init();
    updateAccountUI();
    renderCategories();
    loadPassage(false);
  }

  bootstrap();
})();
