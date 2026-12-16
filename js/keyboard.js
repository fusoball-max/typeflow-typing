/**
 * TypeFlow 虛擬鍵盤與 Web Audio 機械音效模組（支援多鍵同時高亮）
 */
(function () {
  const KEYBOARD_ROWS = [
    [
      { code: 'Backquote', label: '`', enSub: '~', zhSub: '～', finger: 'pinky' },
      { code: 'Digit1', label: '1', enSub: '!', zhSub: '！', finger: 'pinky' },
      { code: 'Digit2', label: '2', enSub: '@', finger: 'ring' },
      { code: 'Digit3', label: '3', enSub: '#', finger: 'middle' },
      { code: 'Digit4', label: '4', enSub: '$', finger: 'index-l' },
      { code: 'Digit5', label: '5', enSub: '%', finger: 'index-l' },
      { code: 'Digit6', label: '6', enSub: '^', zhSub: '…', finger: 'index-r' },
      { code: 'Digit7', label: '7', enSub: '&', finger: 'index-r' },
      { code: 'Digit8', label: '8', enSub: '*', finger: 'middle' },
      { code: 'Digit9', label: '9', enSub: '(', zhSub: '（', finger: 'ring' },
      { code: 'Digit0', label: '0', enSub: ')', zhSub: '）', finger: 'pinky' },
      { code: 'Minus', label: '-', enSub: '_', zhSub: '—', finger: 'pinky' },
      { code: 'Equal', label: '=', enSub: '+', finger: 'pinky' },
      { code: 'Backspace', label: '⌫', width: 'w-18' },
    ],
    [
      { code: 'Tab', label: 'Tab', width: 'w-15' },
      { code: 'KeyQ', label: 'Q', finger: 'pinky' },
      { code: 'KeyW', label: 'W', finger: 'ring' },
      { code: 'KeyE', label: 'E', finger: 'middle' },
      { code: 'KeyR', label: 'R', finger: 'index-l' },
      { code: 'KeyT', label: 'T', finger: 'index-l' },
      { code: 'KeyY', label: 'Y', finger: 'index-r' },
      { code: 'KeyU', label: 'U', finger: 'index-r' },
      { code: 'KeyI', label: 'I', finger: 'middle' },
      { code: 'KeyO', label: 'O', finger: 'ring' },
      { code: 'KeyP', label: 'P', finger: 'pinky' },
      { code: 'BracketLeft', label: '[', enSub: '{', zhSub: '「', finger: 'pinky' },
      { code: 'BracketRight', label: ']', enSub: '}', zhSub: '」', finger: 'pinky' },
      { code: 'Backslash', label: '\\', enSub: '|', zhSub: '、', width: 'w-15', finger: 'pinky' },
    ],
    [
      { code: 'CapsLock', label: 'Caps', width: 'w-18' },
      { code: 'KeyA', label: 'A', finger: 'pinky' },
      { code: 'KeyS', label: 'S', finger: 'ring' },
      { code: 'KeyD', label: 'D', finger: 'middle' },
      { code: 'KeyF', label: 'F', finger: 'index-l' },
      { code: 'KeyG', label: 'G', finger: 'index-l' },
      { code: 'KeyH', label: 'H', finger: 'index-r' },
      { code: 'KeyJ', label: 'J', finger: 'index-r' },
      { code: 'KeyK', label: 'K', finger: 'middle' },
      { code: 'KeyL', label: 'L', finger: 'ring' },
      { code: 'Semicolon', label: ';', enSub: ':', zhSub: '；：', finger: 'pinky' },
      { code: 'Quote', label: "'", enSub: '"', zhSub: '‘“', finger: 'pinky' },
      { code: 'Enter', label: 'Enter', width: 'w-22' },
    ],
    [
      { code: 'ShiftLeft', label: 'Shift', width: 'w-22' },
      { code: 'KeyZ', label: 'Z', finger: 'pinky' },
      { code: 'KeyX', label: 'X', finger: 'ring' },
      { code: 'KeyC', label: 'C', finger: 'middle' },
      { code: 'KeyV', label: 'V', finger: 'index-l' },
      { code: 'KeyB', label: 'B', finger: 'index-l' },
      { code: 'KeyN', label: 'N', finger: 'index-r' },
      { code: 'KeyM', label: 'M', finger: 'index-r' },
      { code: 'Comma', label: ',', enSub: '<', zhSub: '，', finger: 'middle' },
      { code: 'Period', label: '.', enSub: '>', zhSub: '。', finger: 'ring' },
      { code: 'Slash', label: '/', enSub: '?', zhSub: '？', finger: 'pinky' },
      { code: 'ShiftRight', label: 'Shift', width: 'w-22' },
    ],
    [
      { code: 'Space', label: 'Space', width: 'w-space' },
    ],
  ];

  const CHAR_TO_CODE = {
    ' ': 'Space',
    SPACE: 'Space',
    SHIFTLEFT: 'ShiftLeft',
    SHIFTRIGHT: 'ShiftRight',
    '`': 'Backquote', '~': 'Backquote',
    '-': 'Minus', '_': 'Minus',
    '=': 'Equal', '+': 'Equal',
    '[': 'BracketLeft', '{': 'BracketLeft',
    ']': 'BracketRight', '}': 'BracketRight',
    '\\': 'Backslash', '|': 'Backslash',
    ';': 'Semicolon', ':': 'Semicolon',
    "'": 'Quote', '"': 'Quote',
    ',': 'Comma', '<': 'Comma',
    '.': 'Period', '>': 'Period',
    '/': 'Slash', '?': 'Slash',
  };

  let keyElements = {};
  let containerEl = null;
  let audioCtx = null;
  let currentLang = 'zh-TW';
  let lastHighlightArgs = { tokens: [], options: {} };

  function render(container, lang) {
    if (container) containerEl = container;
    if (lang) currentLang = lang;
    if (!containerEl) return;

    const isZh = currentLang !== 'en';
    containerEl.innerHTML = '';
    keyElements = {};

    KEYBOARD_ROWS.forEach((row) => {
      const rowEl = document.createElement('div');
      rowEl.className = 'kb-row';

      row.forEach((k) => {
        const keyEl = document.createElement('div');
        keyEl.className = 'kb-key' + (k.width ? ' ' + k.width : '');
        keyEl.dataset.code = k.code;
        if (k.finger) {
          keyEl.dataset.finger = k.finger;
        }

        const subText = isZh ? (k.zhSub || '') : (k.enSub || '');
        if (subText) {
          const subSpan = document.createElement('span');
          subSpan.className = 'kb-sub';
          subSpan.textContent = subText;
          keyEl.appendChild(subSpan);
        }

        const mainSpan = document.createElement('span');
        mainSpan.className = 'kb-main';
        mainSpan.textContent = k.label;
        keyEl.appendChild(mainSpan);

        const stepBadge = document.createElement('span');
        stepBadge.className = 'kb-step-badge';
        keyEl.appendChild(stepBadge);

        rowEl.appendChild(keyEl);
        keyElements[k.code] = keyEl;
      });

      containerEl.appendChild(rowEl);
    });

    // 重新渲染鍵盤後自動恢復目前按鍵提示高亮
    if (lastHighlightArgs && lastHighlightArgs.tokens) {
      highlightKeys(lastHighlightArgs.tokens, lastHighlightArgs.options);
    }
  }

  function tokenToCode(tok) {
    if (!tok) return null;
    const raw = String(tok);
    if (CHAR_TO_CODE[raw]) return CHAR_TO_CODE[raw];
    const upper = raw.toUpperCase();
    if (CHAR_TO_CODE[upper]) return CHAR_TO_CODE[upper];
    if (/^[A-Z]$/.test(upper)) return 'Key' + upper;
    if (/^[0-9]$/.test(upper)) return 'Digit' + upper;
    return null;
  }

  /**
   * 支援單鍵與多鍵順序高亮提示：
   * - activeIndex 指定「現在立刻要按的那一顆」（橘色發光脈動）
   * - 後續按鍵顯示淡橘邊框與步驟序號 (2, 3...)
   * - 已按過的同字前導按鍵顯示淡綠色完成狀態
   * - shiftKey 指定需搭配的 ShiftLeft / ShiftRight
   */
  function highlightKeys(tokens, options) {
    const opts = options || {};
    lastHighlightArgs = { tokens: Array.isArray(tokens) ? tokens.slice() : [], options: opts };

    Object.values(keyElements).forEach((el) => {
      el.classList.remove('target', 'target-next', 'target-seq', 'target-done', 'target-shift');
      const badge = el.querySelector('.kb-step-badge');
      if (badge) badge.textContent = '';
    });

    if (!Array.isArray(tokens) || tokens.length === 0) return;

    const activeIdx = Math.max(0, Math.min(Number(opts.activeIndex || 0), tokens.length - 1));
    const isSequence = tokens.length > 1;

    // 1. 先標記已完成與後續序列鍵
    tokens.forEach((t, idx) => {
      const code = tokenToCode(t);
      const el = code && keyElements[code];
      if (!el) return;

      if (idx < activeIdx) {
        if (!el.classList.contains('target-next')) {
          el.classList.add('target-done');
        }
      } else if (idx > activeIdx) {
        if (!el.classList.contains('target-next')) {
          el.classList.add('target', 'target-seq');
          const badge = el.querySelector('.kb-step-badge');
          if (badge && isSequence && !badge.textContent) {
            badge.textContent = String(idx + 1);
          }
        }
      }
    });

    // 2. 最後標記「當下立刻要按的主按鍵」（最高優先權，確保重複字母時仍清楚顯示）
    const activeCode = tokenToCode(tokens[activeIdx]);
    if (activeCode && keyElements[activeCode]) {
      const activeEl = keyElements[activeCode];
      activeEl.classList.remove('target-seq', 'target-done');
      activeEl.classList.add('target', 'target-next');
      const badge = activeEl.querySelector('.kb-step-badge');
      if (badge) {
        if (isSequence) {
          badge.textContent = String(activeIdx + 1);
        } else if (opts.hintChar) {
          badge.textContent = String(opts.hintChar);
        } else {
          badge.textContent = '';
        }
      }
    }

    // 3. 若需要配合 Shift（如大寫字母或上檔符號）一併亮起對應手側的 Shift 鍵
    if (opts.shiftKey) {
      const shiftCode = tokenToCode(opts.shiftKey);
      if (shiftCode && keyElements[shiftCode]) {
        keyElements[shiftCode].classList.add('target-shift');
      }
    }
  }

  function flashKey(code) {
    const el = keyElements[code];
    if (!el) return;
    el.classList.add('pressed');
    window.setTimeout(() => {
      el.classList.remove('pressed');
    }, 120);
  }

  function playSound(type) {
    try {
      const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextCtor) return;
      if (!audioCtx) audioCtx = new AudioContextCtor();
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const now = audioCtx.currentTime;

      if (type === 'chime') {
        [523.25, 659.25, 783.99].forEach((freq, idx) => {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + idx * 0.06);
          gain.gain.setValueAtTime(0.05, now + idx * 0.06);
          gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.18);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(now + idx * 0.06);
          osc.stop(now + idx * 0.06 + 0.19);
        });
        return;
      }

      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      if (type === 'error') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.exponentialRampToValueAtTime(95, now + 0.08);
        gain.gain.setValueAtTime(0.055, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.09);
      } else {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520 + Math.random() * 80, now);
        osc.frequency.exponentialRampToValueAtTime(190, now + 0.035);
        gain.gain.setValueAtTime(0.045, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.04);
      }
    } catch {
      // 略過瀏覽器音訊限制
    }
  }

  window.TypeFlowKeyboard = {
    render,
    highlightKeys,
    flashKey,
    playSound,
  };
})();
