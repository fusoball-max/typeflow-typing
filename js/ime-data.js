/**
 * TypeFlow 離線漢語拼音與五指指法對照表
 * - 內建覆蓋古詩詞、小學詞彙與成語常用字，離線雙擊即可完整運作
 * - 若有額外載入 window.pinyinPro，對自訂文章也會自動產生即時拼音
 */
(function () {
  // 各鍵位對應手指中文說明（供指法指引列顯示）
  const KEY_FINGER_NAME = {
    Q: '左手小指', A: '左手小指', Z: '左手小指', '1': '左手小指',
    W: '左手無名指', S: '左手無名指', X: '左手無名指', '2': '左手無名指',
    E: '左手中指', D: '左手中指', C: '左手中指', '3': '左手中指',
    R: '左手食指', F: '左手食指', V: '左手食指', T: '左手食指', G: '左手食指', B: '左手食指', '4': '左手食指', '5': '左手食指',
    Y: '右手食指', H: '右手食指', N: '右手食指', U: '右手食指', J: '右手食指', M: '右手食指', '6': '右手食指', '7': '右手食指',
    I: '右手中指', K: '右手中指', ',': '右手中指', '8': '右手中指',
    O: '右手無名指', L: '右手無名指', '.': '右手無名指', '9': '右手無名指',
    P: '右手小指', ';': '右手小指', '/': '右手小指', '0': '右手小指', '-': '右手小指', '=': '右手小指',
    ' ': '拇指',
  };

  // 帶聲調拼音 -> 輸入法純英文字母鍵位
  const TONE_MAP = {
    'ā': 'a', 'á': 'a', 'ǎ': 'a', 'à': 'a',
    'ē': 'e', 'é': 'e', 'ě': 'e', 'è': 'e',
    'ī': 'i', 'í': 'i', 'ǐ': 'i', 'ì': 'i',
    'ō': 'o', 'ó': 'o', 'ǒ': 'o', 'ò': 'o',
    'ū': 'u', 'ú': 'u', 'ǔ': 'u', 'ù': 'u',
    'ǖ': 'v', 'ǘ': 'v', 'ǚ': 'v', 'ǜ': 'v', 'ü': 'v',
  };

  // 常用字帶聲調拼音字典
  const PINYIN_DICT = {
    '學': 'xué', '習': 'xí', '練': 'liàn', '打': 'dǎ', '字': 'zì', '中': 'zhōng', '文': 'wén',
    '天': 'tiān', '地': 'dì', '人': 'rén', '心': 'xīn', '手': 'shǒu', '口': 'kǒu', '日': 'rì',
    '月': 'yuè', '金': 'jīn', '木': 'mù', '水': 'shuǐ', '火': 'huǒ', '土': 'tǔ', '竹': 'zhú',
    '大': 'dà', '一': 'yī', '山': 'shān', '女': 'nǚ', '田': 'tián', '明': 'míng', '好': 'hǎo',
    '林': 'lín', '森': 'sēn', '看': 'kàn', '想': 'xiǎng', '聽': 'tīng', '說': 'shuō', '讀': 'dú',
    '寫': 'xiě', '畫': 'huà', '早': 'zǎo', '安': 'ān', '晚': 'wǎn', '上': 'shàng', '下': 'xià',
    '左': 'zuǒ', '右': 'yòu', '前': 'qián', '後': 'hòu', '高': 'gāo', '興': 'xìng', '開': 'kāi',
    '快': 'kuài', '樂': 'lè', '朋': 'péng', '友': 'yǒu', '老': 'lǎo', '師': 'shī', '同': 'tóng',
    '校': 'xiào', '書': 'shū', '包': 'bāo', '筆': 'bǐ', '桌': 'zhuō', '椅': 'yǐ', '電': 'diàn',
    '腦': 'nǎo', '鍵': 'jiàn', '盤': 'pán', '速': 'sù', '度': 'dù', '準': 'zhǔn', '確': 'què',
    '澳': 'ào', '門': 'mén', '蛋': 'dàn', '撻': 'tà', '輕': 'qīng', '軌': 'guǐ', '巴': 'bā',
    '士': 'shì', '風': 'fēng', '球': 'qiú', '雨': 'yǔ', '晴': 'qíng', '雲': 'yún', '海': 'hǎi',
    '星': 'xīng', '光': 'guāng', '春': 'chūn', '夏': 'xià', '秋': 'qiū', '冬': 'dōng', '花': 'huā',
    '草': 'cǎo', '樹': 'shù', '鳥': 'niǎo', '魚': 'yú', '貓': 'māo', '狗': 'gǒu', '兔': 'tù',
    '小': 'xiǎo', '白': 'bái', '紅': 'hóng', '藍': 'lán', '綠': 'lǜ', '黃': 'huáng', '黑': 'hēi',
    '色': 'sè', '美': 'měi', '麗': 'lì', '乾': 'gān', '淨': 'jìng', '專': 'zhuān', '注': 'zhù',
    '努': 'nǔ', '力': 'lì', '進': 'jìn', '步': 'bù', '成': 'chéng', '功': 'gōng', '知': 'zhī',
    '識': 'shí', '智': 'zhì', '慧': 'huì', '夢': 'mèng', '家': 'jiā', '園': 'yuán', '我': 'wǒ',
    '你': 'nǐ', '他': 'tā', '們': 'men', '的': 'de', '是': 'shì', '在': 'zài', '有': 'yǒu',
    '和': 'hé', '不': 'bù', '了': 'le', '也': 'yě', '很': 'hěn', '都': 'dōu', '會': 'huì',
    '能': 'néng', '要': 'yào', '去': 'qù', '來': 'lái', '到': 'dào', '裡': 'lǐ', '每': 'měi',
    '今': 'jīn', '年': 'nián', '時': 'shí', '間': 'jiān', '分': 'fēn', '鐘': 'zhōng', '真': 'zhēn',
    '正': 'zhèng', '常': 'cháng', '新': 'xīn', '鮮': 'xiān', '香': 'xiāng', '甜': 'tián',
    '暖': 'nuǎn', '陽': 'yáng', '空': 'kōng', '氣': 'qì', '笑': 'xiào', '聲': 'shēng',
    '充': 'chōng', '滿': 'mǎn', '希': 'xī', '望': 'wàng', '愛': 'ài', '護': 'hù', '珍': 'zhēn',
    '惜': 'xī', '感': 'gǎn', '謝': 'xiè', '容': 'róng',

    // 古詩詞用字
    '鵝': 'é', '曲': 'qū', '項': 'xiàng', '向': 'xiàng', '歌': 'gē', '毛': 'máo', '浮': 'fú',
    '掌': 'zhǎng', '撥': 'bō', '清': 'qīng', '波': 'bō', '床': 'chuáng', '疑': 'yí', '霜': 'shuāng',
    '舉': 'jǔ', '頭': 'tóu', '低': 'dī', '思': 'sī', '故': 'gù', '鄉': 'xiāng', '眠': 'mián',
    '覺': 'jué', '曉': 'xiǎo', '處': 'chù', '聞': 'wén', '啼': 'tí', '夜': 'yè', '落': 'luò',
    '多': 'duō', '少': 'shǎo', '依': 'yī', '盡': 'jìn', '河': 'hé', '入': 'rù', '流': 'liú',
    '欲': 'yù', '窮': 'qióng', '千': 'qiān', '目': 'mù', '更': 'gèng', '層': 'céng', '樓': 'lóu',
    '松': 'sōng', '問': 'wèn', '童': 'tóng', '子': 'zǐ', '言': 'yán', '採': 'cǎi', '藥': 'yào',
    '只': 'zhǐ', '此': 'cǐ', '深': 'shēn', '節': 'jié', '紛': 'fēn', '路': 'lù', '行': 'xíng',
    '斷': 'duàn', '魂': 'hún', '借': 'jiè', '酒': 'jiǔ', '何': 'hé', '牧': 'mù', '遙': 'yáo',
    '指': 'zhǐ', '杏': 'xìng', '村': 'cūn', '慈': 'cí', '母': 'mǔ', '線': 'xiàn', '遊': 'yóu',
    '身': 'shēn', '衣': 'yī', '臨': 'lín', '密': 'mì', '縫': 'féng', '意': 'yì', '恐': 'kǒng',
    '遲': 'chí', '歸': 'guī', '誰': 'shuí', '寸': 'cùn', '報': 'bào', '得': 'dé', '三': 'sān',
    '暉': 'huī', '鋤': 'chú', '禾': 'hé', '當': 'dāng', '午': 'wǔ', '汗': 'hàn', '滴': 'dī',
    '餐': 'cān', '粒': 'lì', '皆': 'jiē', '辛': 'xīn', '苦': 'kǔ',

    // 擴充古詩詞（第 9~24 首完整覆蓋用字）
    '江': 'jiāng', '雪': 'xuě', '飛': 'fēi', '絕': 'jué', '萬': 'wàn', '徑': 'jìng', '蹤': 'zōng',
    '滅': 'miè', '孤': 'gū', '舟': 'zhōu', '蓑': 'suō', '笠': 'lì', '翁': 'wēng', '獨': 'dú',
    '釣': 'diào', '寒': 'hán', '照': 'zhào', '爐': 'lú', '生': 'shēng', '紫': 'zǐ', '煙': 'yān',
    '瀑': 'pù', '布': 'bù', '掛': 'guà', '川': 'chuān', '直': 'zhí', '尺': 'chǐ', '銀': 'yín',
    '九': 'jiǔ', '兩': 'liǎng', '個': 'gè', '鸝': 'lí', '鳴': 'míng', '翠': 'cuì', '柳': 'liǔ',
    '鷺': 'lù', '青': 'qīng', '窗': 'chuāng', '含': 'hán', '西': 'xī', '嶺': 'lǐng', '泊': 'bó',
    '東': 'dōng', '吳': 'wú', '船': 'chuán', '長': 'zhǎng', '鶯': 'yīng', '二': 'èr', '拂': 'fú',
    '堤': 'dī', '楊': 'yáng', '醉': 'zuì', '兒': 'ér', '散': 'sàn', '忙': 'máng', '趁': 'chèn',
    '放': 'fàng', '紙': 'zhǐ', '鳶': 'yuān', '碧': 'bì', '玉': 'yù', '妝': 'zhuāng', '條': 'tiáo',
    '垂': 'chuí', '絲': 'sī', '絛': 'tāo', '細': 'xì', '葉': 'yè', '裁': 'cái', '似': 'sì',
    '剪': 'jiǎn', '刀': 'dāo', '朝': 'zhāo', '辭': 'cí', '帝': 'dì', '彩': 'cǎi', '陵': 'líng',
    '還': 'huán', '岸': 'àn', '猿': 'yuán', '住': 'zhù', '已': 'yǐ', '過': 'guò', '重': 'chóng',
    '烏': 'wū', '楓': 'fēng', '漁': 'yú', '對': 'duì', '愁': 'chóu', '姑': 'gū', '蘇': 'sū',
    '城': 'chéng', '外': 'wài', '寺': 'sì', '半': 'bàn', '客': 'kè', '見': 'jiàn', '但': 'dàn',
    '語': 'yǔ', '響': 'xiǎng', '返': 'fǎn', '景': 'jǐng', '復': 'fù', '苔': 'tái', '豆': 'dòu',
    '南': 'nán', '國': 'guó', '幾': 'jǐ', '枝': 'zhī', '願': 'yuàn', '君': 'jūn', '擷': 'xié',
    '物': 'wù', '最': 'zuì', '相': 'xiāng', '離': 'lí', '回': 'huí', '音': 'yīn', '無': 'wú',
    '改': 'gǎi', '鬢': 'bìn', '衰': 'shuāi', '從': 'cóng', '李': 'lǐ', '乘': 'chéng', '將': 'jiāng',
    '忽': 'hū', '桃': 'táo', '潭': 'tán', '及': 'jí', '汪': 'wāng', '倫': 'lún', '送': 'sòng',
    '情': 'qíng', '鶴': 'hè', '揚': 'yáng', '州': 'zhōu', '帆': 'fān', '遠': 'yuǎn', '影': 'yǐng',
    '唯': 'wéi', '際': 'jì', '渭': 'wèi', '浥': 'yì', '塵': 'chén', '舍': 'shè', '勸': 'quàn',
    '杯': 'bēi', '關': 'guān', '葡': 'pú', '萄': 'táo', '飲': 'yǐn', '琵': 'pí', '琶': 'pá',
    '馬': 'mǎ', '催': 'cuī', '臥': 'wò', '沙': 'shā', '場': 'chǎng', '莫': 'mò', '古': 'gǔ',
    '征': 'zhēng', '戰': 'zhàn', '秦': 'qín', '漢': 'hàn', '未': 'wèi', '使': 'shǐ', '龍': 'lóng',
    '教': 'jiào', '胡': 'hú', '陰': 'yīn', '橫': 'héng', '側': 'cè', '峰': 'fēng', '近': 'jìn',
    '各': 'gè', '廬': 'lú', '面': 'miàn', '緣': 'yuán',

    // 成語常用字
    '石': 'shí', '穿': 'chuān', '非': 'fēi', '之': 'zhī', '里': 'lǐ', '始': 'shǐ', '於': 'yú',
    '足': 'zú', '循': 'xún', '序': 'xù', '漸': 'jiàn', '持': 'chí', '以': 'yǐ', '恆': 'héng',
    '腳': 'jiǎo', '踏': 'tà', '實': 'shí', '厚': 'hòu', '積': 'jī', '薄': 'bó', '發': 'fā',
    '脫': 'tuō', '穎': 'yǐng', '而': 'ér', '出': 'chū', '精': 'jīng', '益': 'yì', '求': 'qiú',
    '溫': 'wēn', '則': 'zé', '罔': 'wǎng', '殆': 'dài', '博': 'bó', '覽': 'lǎn', '群': 'qún',
    '觸': 'chù', '類': 'lèi', '旁': 'páng', '通': 'tōng', '致': 'zhì', '用': 'yòng', '終': 'zhōng',

    // 簡體常用字補充
    '学': 'xué', '习': 'xí', '练': 'liàn', '书': 'shū', '门': 'mén', '风': 'fēng', '云': 'yún',
    '鸟': 'niǎo', '语': 'yǔ', '词': 'cí', '诗': 'shī', '乐': 'lè', '专': 'zhuān', '进': 'jìn',
    '时': 'shí', '间': 'jiān', '准': 'zhǔn', '确': 'què', '国': 'guó', '爱': 'ài', '电': 'diàn',
    '脑': 'nǎo', '键': 'jiàn', '盘': 'pán', '稳': 'wěn', '定': 'dìng', '记': 'jì', '忆': 'yì',
  };

  function stripTone(pinyin) {
    if (!pinyin) return '';
    return pinyin
      .split('')
      .map((ch) => TONE_MAP[ch] || ch)
      .join('')
      .replace(/[^a-zA-Z]/g, '')
      .toUpperCase();
  }

  function getPinyin(ch) {
    if (!ch || !/[\u4e00-\u9fff]/.test(ch)) return '';
    if (PINYIN_DICT[ch]) return PINYIN_DICT[ch];
    if (window.pinyinPro && typeof window.pinyinPro.pinyin === 'function') {
      try {
        return window.pinyinPro.pinyin(ch, { toneType: 'symbol' }) || '';
      } catch {
        return '';
      }
    }
    return '';
  }

  // 左手鍵位集合（決定大寫／上檔符號應提示右手 Shift 還是左手 Shift）
  const LEFT_HAND_KEYS = new Set([
    '`', '1', '2', '3', '4', '5',
    'Q', 'W', 'E', 'R', 'T',
    'A', 'S', 'D', 'F', 'G',
    'Z', 'X', 'C', 'V', 'B',
  ]);

  // 英文上檔符號對應的底層按鍵
  const SHIFTED_SYMBOL_TO_BASE = {
    '~': '`', '!': '1', '@': '2', '#': '3', '$': '4', '%': '5',
    '^': '6', '&': '7', '*': '8', '(': '9', ')': '0', '_': '-', '+': '=',
    '{': '[', '}': ']', '|': '\\', ':': ';', '"': "'", '<': ',', '>': '.', '?': '/',
  };

  // 中文全形標點在常用拼音輸入法中的對應鍵位
  const ZH_PUNCT_KEY_MAP = {
    '，': { key: ',', label: ',', shift: null },
    '。': { key: '.', label: '.', shift: null },
    '、': { key: '\\', label: '\\', shift: null },
    '；': { key: ';', label: ';', shift: null },
    '：': { key: ';', label: ';', shift: 'ShiftLeft' },
    '？': { key: '/', label: '/', shift: 'ShiftLeft' },
    '！': { key: '1', label: '1', shift: 'ShiftRight' },
    '（': { key: '9', label: '9', shift: 'ShiftLeft' },
    '）': { key: '0', label: '0', shift: 'ShiftLeft' },
    '「': { key: '[', label: '[', shift: null },
    '」': { key: ']', label: ']', shift: null },
    '【': { key: '[', label: '[', shift: null },
    '】': { key: ']', label: ']', shift: null },
    '『': { key: '[', label: '[', shift: 'ShiftLeft' },
    '』': { key: ']', label: ']', shift: 'ShiftLeft' },
    '《': { key: ',', label: ',', shift: 'ShiftLeft' },
    '》': { key: '.', label: '.', shift: 'ShiftLeft' },
    '‘': { key: "'", label: "'", shift: null },
    '’': { key: "'", label: "'", shift: null },
    '“': { key: "'", label: "'", shift: 'ShiftLeft' },
    '”': { key: "'", label: "'", shift: 'ShiftLeft' },
    '—': { key: '-', label: '-', shift: 'ShiftLeft' },
    '…': { key: '6', label: '6', shift: 'ShiftLeft' },
    '～': { key: '`', label: '`', shift: 'ShiftRight' },
  };

  function getFingerName(keyToken) {
    if (!keyToken) return '對應手指';
    const upper = String(keyToken).toUpperCase();
    if (upper === 'SPACE' || upper === ' ') return '拇指';
    if (upper === 'SHIFTLEFT') return '左手小指';
    if (upper === 'SHIFTRIGHT') return '右手小指';
    return KEY_FINGER_NAME[upper] || '對應手指';
  }

  /**
   * 取得單一字元的輸入指法提示（英文直接顯示鍵位與 Shift；中文在 assistMode === 'pinyin' 時顯示拼音步驟與標點鍵位）
   */
  function getCharGuide(ch, assistMode, lang) {
    if (!ch) return null;

    if (lang === 'en' || /^[a-zA-Z0-9\s.,;:'"?!\-_/()=+`[\]\\~@#$%^&*{}|<>]$/.test(ch)) {
      const isSpace = ch === ' ';
      const isUpper = /^[A-Z]$/.test(ch);
      const baseKey = isSpace
        ? 'SPACE'
        : (SHIFTED_SYMBOL_TO_BASE[ch] || ch.toUpperCase());
      const needShift = isUpper || Boolean(SHIFTED_SYMBOL_TO_BASE[ch]);
      const shiftKey = needShift
        ? (LEFT_HAND_KEYS.has(baseKey) ? 'ShiftRight' : 'ShiftLeft')
        : null;
      const label = isSpace ? '空格' : ch;
      const finger = getFingerName(baseKey);
      const shiftName = shiftKey === 'ShiftRight' ? '右手 Shift' : '左手 Shift';

      const chips = shiftKey
        ? [{ key: 'Shift', sub: shiftKey === 'ShiftRight' ? '右小指' : '左小指' }, { key: baseKey, sub: ch !== baseKey ? ch : '' }]
        : [{ key: label, sub: '' }];

      return {
        char: ch,
        ruby: '',
        pinyinSeq: '',
        keys: [baseKey],
        shiftKey,
        hintChar: isSpace ? '' : (ch !== baseKey ? ch : ''),
        chips,
        instruction: isSpace
          ? '用拇指輕按空格鍵。'
          : (shiftKey ? `按住 [${shiftName}] 再按 [${baseKey}]（${finger}）。` : `按 [${label}]（${finger}）。`),
      };
    }

    if (ZH_PUNCT_KEY_MAP[ch]) {
      const mapped = ZH_PUNCT_KEY_MAP[ch];
      const finger = getFingerName(mapped.key);
      const shiftText = mapped.shift === 'ShiftRight' ? '右手 Shift' : '左手 Shift';
      const chips = mapped.shift
        ? [{ key: 'Shift', sub: '' }, { key: mapped.label, sub: ch }]
        : [{ key: mapped.label, sub: ch }];
      return {
        char: ch,
        ruby: '',
        pinyinSeq: '',
        keys: [mapped.key],
        shiftKey: mapped.shift,
        hintChar: ch,
        chips,
        instruction: mapped.shift
          ? `中文標點「${ch}」：按住 [${shiftText}] 再按 [${mapped.label}]（${finger}）。`
          : `中文標點「${ch}」：按 [${mapped.label}] 鍵（${finger}）。`,
      };
    }

    if (assistMode === 'pinyin') {
      const py = getPinyin(ch);
      if (!py) {
        return {
          char: ch,
          ruby: '',
          pinyinSeq: '',
          keys: [],
          shiftKey: null,
          chips: [{ key: ch, sub: '拼音' }],
          instruction: `請使用拼音輸入法打出「${ch}」。`,
        };
      }
      const pinyinSeq = stripTone(py);
      const rawKeys = pinyinSeq.split('');
      const chips = rawKeys.map((k) => ({ key: k, sub: '' }));
      chips.push({ key: '空格', sub: '選字' });
      const steps = rawKeys.map((k) => `${k}（${KEY_FINGER_NAME[k] || '對應指'}）`).join(' → ');
      return {
        char: ch,
        ruby: py,
        pinyinSeq,
        keys: rawKeys.concat(['SPACE']),
        shiftKey: null,
        chips,
        instruction: `拼音 ${py}：依序按 ${steps}，再用拇指按空格選字。`,
      };
    }

    return null;
  }

  window.TypeFlowImeData = {
    getPinyin,
    getFingerName,
    getCharGuide,
  };
})();
