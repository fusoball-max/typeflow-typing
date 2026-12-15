/**
 * TypeFlow 虛擬鍵盤與 Web Audio 機械音效模組（支援多鍵同時高亮）
 */
(function () {
  const KEYBOARD_ROWS = [
    [
      { code: 'Backquote', label: '`', finger: 'pinky' },
      { code: 'Digit1', label: '1', finger: 'pinky' },
      { code: 'Digit2', label: '2', finger: 'ring' },
      { code: 'Digit3', label: '3', finger: 'middle' },
      { code: 'Digit4', label: '4', finger: 'index-l' },
      { code: 'Digit5', label: '5', finger: 'index-l' },
      { code: 'Digit6', label: '6', finger: 'index-r' },
      { code: 'Digit7', label: '7', finger: 'index-r' },
      { code: 'Digit8', label: '8', finger: 'middle' },
      { code: 'Digit9', label: '9', finger: 'ring' },
      { code: 'Digit0', label: '0', finger: 'pinky' },
      { code: 'Minus', label: '-', finger: 'pinky' },
      { code: 'Equal', label: '=', finger: 'pinky' },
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
      { code: 'BracketLeft', label: '[', finger: 'pinky' },
      { code: 'BracketRight', label: ']', finger: 'pinky' },
      { code: 'Backslash', label: '\\', width: 'w-15', finger: 'pinky' },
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
      { code: 'Semicolon', label: ';', finger: 'pinky' },
      { code: 'Quote', label: "'", finger: 'pinky' },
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
      { code: 'Comma', label: ',', finger: 'middle' },
      { code: 'Period', label: '.', finger: 'ring' },
      { code: 'Slash', label: '/', finger: 'pinky' },
      { code: 'ShiftRight', label: 'Shift', width: 'w-22' },
    ],
    [
      { code: 'Space', label: 'Space', width: 'w-space' },
    ],
  ];

  const CHAR_TO_CODE = {
    ' ': 'Space',
    SPACE: 'Space',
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

  function render(container) {
    if (container) containerEl = container;
    if (!containerEl) return;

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

        const mainSpan = document.createElement('span');
        mainSpan.textContent = k.label;
        keyEl.appendChild(mainSpan);

        rowEl.appendChild(keyEl);
        keyElements[k.code] = keyEl;
      });

      containerEl.appendChild(rowEl);
    });
  }

  function tokenToCode(tok) {
    if (!tok) return null;
    if (CHAR_TO_CODE[tok]) return CHAR_TO_CODE[tok];
    if (/^[a-zA-Z]$/.test(tok)) return 'Key' + tok.toUpperCase();
    if (/^[0-9]$/.test(tok)) return 'Digit' + tok;
    return null;
  }

  function highlightKeys(tokens) {
    Object.values(keyElements).forEach((el) => el.classList.remove('target'));
    if (!Array.isArray(tokens)) return;
    tokens.forEach((t) => {
      const code = tokenToCode(t);
      if (code && keyElements[code]) {
        keyElements[code].classList.add('target');
      }
    });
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
