/**
 * TypeFlow 核心打字演算法模組
 * 1. alignTexts()：漏字自動對齊（Bounded DP），避免漏打一個字就整段連鎖變紅
 * 2. createAntiCheatMonitor()：防貼上與疑似語音批量灌入偵測
 * 3. calculateGrade()：中／英文等第評分（S / A / B / C / 待加強）
 * 4. downloadCertificate()：Canvas 產生可下載驗證成績單圖片
 */
(function () {
  const COST_SUB = 1.0;    // 錯字（替換）
  const COST_OMIT = 1.15;  // 漏字（跳過目標字元）
  const COST_EXTRA = 1.3;  // 多字（額外多打字元）
  const MAX_BAND = 16;     // 對角線容許偏移頻寬

  /**
   * 序列對齊：將使用者已確認輸入 typed 對齊至目標文本 target 的最佳前綴
   */
  function alignTexts(target, typed) {
    const n = target.length;
    const m = typed.length;
    const states = new Array(n).fill('pending');

    if (m === 0 || n === 0) {
      return {
        states,
        cursorIndex: 0,
        correctCount: 0,
        wrongCount: 0,
        missingCount: 0,
        extraCount: 0,
        currentCombo: 0,
        wrongCharsMap: {},
      };
    }

    const maxK = Math.min(n, m + MAX_BAND);
    const cols = maxK + 1;
    const INF = 1e9;

    // 使用扁平化 TypedArray 加速計算並降低記憶體配置
    const dp = new Float32Array((m + 1) * cols);
    const op = new Uint8Array((m + 1) * cols); // 1=diag(match/sub), 2=omit(target), 3=extra(typed)
    dp.fill(INF);

    dp[0] = 0;
    for (let j = 1; j <= Math.min(maxK, MAX_BAND); j++) {
      dp[j] = j * COST_OMIT;
      op[j] = 2;
    }

    for (let i = 1; i <= m; i++) {
      const rowOffset = i * cols;
      const prevRowOffset = (i - 1) * cols;
      const jMin = Math.max(0, i - MAX_BAND);
      const jMax = Math.min(maxK, i + MAX_BAND);

      for (let j = jMin; j <= jMax; j++) {
        let bestCost = INF;
        let bestOp = 0;

        // 對角線：比對 typed[i-1] 與 target[j-1]
        if (j > 0 && dp[prevRowOffset + (j - 1)] < INF) {
          const isMatch = typed[i - 1] === target[j - 1];
          const c = dp[prevRowOffset + (j - 1)] + (isMatch ? 0 : COST_SUB);
          if (c < bestCost) {
            bestCost = c;
            bestOp = 1;
          }
        }

        // 左方：跳過目標字元（漏字）
        if (j > 0 && dp[rowOffset + (j - 1)] < INF) {
          const c = dp[rowOffset + (j - 1)] + COST_OMIT;
          if (c < bestCost) {
            bestCost = c;
            bestOp = 2;
          }
        }

        // 上方：多打字元
        if (dp[prevRowOffset + j] < INF) {
          const c = dp[prevRowOffset + j] + COST_EXTRA;
          if (c < bestCost) {
            bestCost = c;
            bestOp = 3;
          }
        }

        dp[rowOffset + j] = bestCost;
        op[rowOffset + j] = bestOp;
      }
    }

    // 找最佳對齊終點 k（同分時優先較小 k，避免游標提前跳過字元）
    const lastRow = m * cols;
    let bestK = Math.min(m, maxK);
    let minFinalCost = INF;
    const kStart = Math.max(0, m - MAX_BAND);
    for (let k = kStart; k <= maxK; k++) {
      const cost = dp[lastRow + k];
      if (cost < minFinalCost - 1e-6) {
        minFinalCost = cost;
        bestK = k;
      }
    }

    // 回溯標記每個目標字元狀態
    let i = m;
    let j = bestK;
    let correctCount = 0;
    let wrongCount = 0;
    let missingCount = 0;
    let extraCount = 0;
    const wrongCharsMap = {};
    const tailMatches = [];

    while (i > 0 || j > 0) {
      const action = op[i * cols + j];
      if (action === 1 && i > 0 && j > 0) {
        const isMatch = typed[i - 1] === target[j - 1];
        if (isMatch) {
          states[j - 1] = 'correct';
          correctCount++;
          tailMatches.push(true);
        } else {
          states[j - 1] = 'wrong';
          wrongCount++;
          const expected = target[j - 1];
          wrongCharsMap[expected] = (wrongCharsMap[expected] || 0) + 1;
          tailMatches.push(false);
        }
        i--;
        j--;
      } else if (action === 2 && j > 0) {
        states[j - 1] = 'missing';
        missingCount++;
        const expected = target[j - 1];
        wrongCharsMap[expected] = (wrongCharsMap[expected] || 0) + 1;
        tailMatches.push(false);
        j--;
      } else if (i > 0) {
        extraCount++;
        tailMatches.push(false);
        i--;
      } else {
        break;
      }
    }

    // 計算目前連擊數（由最新輸入往回數連續正確數）
    let currentCombo = 0;
    for (let idx = 0; idx < tailMatches.length; idx++) {
      if (tailMatches[idx]) currentCombo++;
      else break;
    }

    return {
      states,
      cursorIndex: bestK,
      correctCount,
      wrongCount,
      missingCount,
      extraCount,
      currentCombo,
      wrongCharsMap,
    };
  }

  /**
   * 防作弊監測器：攔截貼上與異常批量灌入（疑似語音輸入）
   */
  function createAntiCheatMonitor() {
    let pasteAttempts = 0;
    let voiceWarnings = 0;
    let recentBursts = []; // [{ time, len }]

    function reset() {
      pasteAttempts = 0;
      voiceWarnings = 0;
      recentBursts = [];
    }

    function recordPasteAttempt() {
      pasteAttempts++;
    }

    function inspectChunk(text, isFromIme) {
      const len = text ? text.length : 0;
      const now = Date.now();

      // 單次灌入過長（非 IME >= 6 字，或 IME 一次 >= 10 字）
      const singleLimit = isFromIme ? 10 : 6;
      if (len >= singleLimit) {
        pasteAttempts++;
        return {
          allowed: false,
          reason: 'bulk',
          message: '不可以一次輸入大段文字（剪貼簿貼上或異常灌入），已自動撤回，請逐字輸入。',
        };
      }

      // 連續快速多字灌入偵測（疑似語音輸入）
      if (len >= 4) {
        recentBursts = recentBursts.filter((b) => now - b.time <= 2500);
        recentBursts.push({ time: now, len });
        if (recentBursts.length >= 3) {
          voiceWarnings++;
          recentBursts = [];
          return {
            allowed: false,
            reason: 'voice',
            message: '偵測到連續批量灌入（疑似語音輸入），已自動撤回此段文字，請用鍵盤逐字敲擊。',
          };
        }
      }

      return { allowed: true };
    }

    function getReport() {
      const passed = pasteAttempts === 0 && voiceWarnings === 0;
      let summary = '通過（未偵測到貼上或異常灌入）';
      if (!passed) {
        summary = `曾觸發防護攔截（貼上/批量 ${pasteAttempts} 次、疑似語音 ${voiceWarnings} 次，均已撤回）`;
      }
      return {
        passed,
        pasteAttempts,
        voiceWarnings,
        summary,
      };
    }

    return { reset, recordPasteAttempt, inspectChunk, getReport };
  }

  /**
   * 等第評分標準（S / A / B / C / 待加強）
   */
  function calculateGrade(lang, mainSpeed, accuracy) {
    if (accuracy < 60) {
      return { grade: '待加強', tone: 'danger', note: '準確率低於 60%，建議放慢節奏優先追求正確率' };
    }
    const isZh = lang === 'zh-TW' || lang === 'zh-CN';
    if (isZh) {
      if (mainSpeed >= 50 && accuracy >= 96) return { grade: 'S', tone: 'gold', note: '表現卓越！兼顧極高速度與精準度' };
      if (mainSpeed >= 25 && accuracy >= 90) return { grade: 'A', tone: 'green', note: '優秀表現！節奏穩定流暢' };
      if (mainSpeed >= 15 && accuracy >= 80) return { grade: 'B', tone: 'blue', note: '良好達標，繼續練習即可突破 A 級' };
      return { grade: 'C', tone: 'muted', note: '基礎完成，多練習常用詞與指法能明顯提速' };
    }
    if (mainSpeed >= 60 && accuracy >= 96) return { grade: 'S', tone: 'gold', note: 'Outstanding speed and accuracy!' };
    if (mainSpeed >= 35 && accuracy >= 92) return { grade: 'A', tone: 'green', note: 'Great touch-typing rhythm!' };
    if (mainSpeed >= 20 && accuracy >= 85) return { grade: 'B', tone: 'blue', note: 'Solid progress — keep aiming for 92%+ accuracy.' };
    return { grade: 'C', tone: 'muted', note: 'Completed! Focus on home-row accuracy first.' };
  }

  /**
   * 產生短驗證碼（便於成績單圖片核對）
   */
  function generateVerifyCode(payload) {
    const raw = [
      payload.displayName,
      payload.language,
      payload.mainSpeed,
      payload.accuracy,
      payload.durationSeconds,
      payload.createdAt,
    ].join('|');
    let hash = 2166136261;
    for (let i = 0; i < raw.length; i++) {
      hash ^= raw.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const hex = (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
    return `TF-${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
  }

  /**
   * 使用 Canvas 繪製並下載高解析度成績單圖片 (PNG)
   */
  function downloadCertificate(data) {
    const canvas = document.createElement('canvas');
    const w = 1200;
    const h = 680;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // 背景漸層
    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, '#131720');
    bgGrad.addColorStop(1, '#1e2536');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 外框與光暈裝飾
    ctx.strokeStyle = 'rgba(245, 176, 65, 0.45)';
    ctx.lineWidth = 3;
    roundRect(ctx, 28, 28, w - 56, h - 56, 24);
    ctx.stroke();

    // 頂部標題
    ctx.fillStyle = '#f5b041';
    ctx.font = 'bold 28px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
    ctx.fillText('⌘ TypeFlow · 字流中英文打字練習成績單', 72, 96);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '20px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
    ctx.fillText(`驗證編號：${data.verifyCode}    日期：${data.dateLabel}`, 72, 134);

    // 右上角等第徽章
    const badgeColor =
      data.gradeTone === 'gold' ? '#f5b041' :
      data.gradeTone === 'green' ? '#4ade80' :
      data.gradeTone === 'blue' ? '#60a5fa' :
      data.gradeTone === 'danger' ? '#f87171' : '#94a3b8';

    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    roundRect(ctx, w - 230, 62, 158, 128, 18);
    ctx.fill();
    ctx.strokeStyle = badgeColor;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '18px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('評定等第', w - 151, 98);
    ctx.fillStyle = badgeColor;
    ctx.font = 'bold 54px "Noto Sans TC", sans-serif';
    ctx.fillText(data.grade, w - 151, 162);
    ctx.textAlign = 'left';

    // 練習者與題目資訊
    ctx.fillStyle = '#f1f5f9';
    ctx.font = 'bold 34px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
    ctx.fillText(`練習者：${data.displayName}`, 72, 214);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '22px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
    ctx.fillText(`題目：${data.passageTitle}（${data.langLabel} · ${data.modeLabel}）`, 72, 254);

    // 4 張核心成績卡
    const cards = [
      { label: data.speedUnit, value: String(data.mainSpeed), sub: data.secondarySpeed, color: '#f5b041' },
      { label: '準確率', value: `${data.accuracy}%`, sub: `正確 ${data.correctCount} 字`, color: '#4ade80' },
      { label: '錯字 / 漏字', value: `${data.wrongCount} / ${data.missingCount}`, sub: `最高連擊 ${data.maxCombo}`, color: '#f87171' },
      { label: '測驗耗時', value: `${data.durationSeconds}s`, sub: data.modeLabel, color: '#60a5fa' },
    ];

    const cardW = 248;
    const cardH = 170;
    const startX = 72;
    const cardY = 296;
    const gap = 21;

    cards.forEach((c, idx) => {
      const x = startX + idx * (cardW + gap);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      roundRect(ctx, x, cardY, cardW, cardH, 16);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#94a3b8';
      ctx.font = '20px "Noto Sans TC", sans-serif';
      ctx.fillText(c.label, x + 22, cardY + 40);

      ctx.fillStyle = c.color;
      ctx.font = 'bold 48px Consolas, "JetBrains Mono", monospace';
      ctx.fillText(c.value, x + 22, cardY + 108);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '18px "Noto Sans TC", sans-serif';
      ctx.fillText(c.sub, x + 22, cardY + 146);
    });

    // 底部防作弊檢核條
    ctx.fillStyle = data.antiCheatPassed ? 'rgba(74, 222, 128, 0.12)' : 'rgba(248, 113, 113, 0.14)';
    roundRect(ctx, 72, 502, w - 144, 66, 14);
    ctx.fill();
    ctx.strokeStyle = data.antiCheatPassed ? 'rgba(74, 222, 128, 0.45)' : 'rgba(248, 113, 113, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = data.antiCheatPassed ? '#4ade80' : '#f87171';
    ctx.font = 'bold 21px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
    ctx.fillText(`輸入檢核：${data.antiCheatSummary}`, 96, 543);

    // 頁尾註記
    ctx.fillStyle = '#64748b';
    ctx.font = '17px "Noto Sans TC", sans-serif';
    ctx.fillText('TypeFlow 字流中英文打字練習平臺 · 本圖片由瀏覽器即時核發（本機離線模式之姓名為使用者自行填寫）', 72, 616);

    const link = document.createElement('a');
    link.download = `TypeFlow_成績單_${data.verifyCode}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  function roundRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + width, y, x + width, y + height, radius);
    ctx.arcTo(x + width, y + height, x, y + height, radius);
    ctx.arcTo(x, y + height, x, y, radius);
    ctx.arcTo(x, y, x + width, y, radius);
    ctx.closePath();
  }

  window.TypeFlowEngine = {
    alignTexts,
    createAntiCheatMonitor,
    calculateGrade,
    generateVerifyCode,
    downloadCertificate,
  };
})();
