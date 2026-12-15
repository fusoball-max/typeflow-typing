/**
 * TypeFlow 內建分級題庫模組（融合英文鍵盤分區、古詩詞、詞彙與生活短文）
 * 支援繁體中文 (zh-TW)、简体中文 (zh-CN)、English (en)
 */
(function () {
  const EN_COMMON_WORDS = [
    'the', 'be', 'to', 'of', 'and', 'a', 'in', 'that', 'have', 'it',
    'for', 'not', 'on', 'with', 'as', 'you', 'do', 'at', 'this', 'but',
    'from', 'they', 'we', 'say', 'her', 'she', 'or', 'an', 'will', 'my',
    'one', 'all', 'would', 'there', 'their', 'what', 'so', 'up', 'out', 'if',
    'about', 'who', 'get', 'which', 'go', 'me', 'when', 'make', 'can', 'like',
    'time', 'just', 'know', 'take', 'people', 'into', 'year', 'your', 'good', 'some',
    'could', 'them', 'see', 'other', 'than', 'then', 'now', 'look', 'only', 'come',
    'its', 'over', 'think', 'also', 'back', 'after', 'use', 'two', 'how', 'our',
    'work', 'first', 'well', 'way', 'even', 'new', 'want', 'because', 'any', 'these',
    'give', 'day', 'most', 'us', 'keyboard', 'focus', 'rhythm', 'speed', 'practice', 'flow',
    'design', 'simple', 'clear', 'create', 'build', 'system', 'cloud', 'future', 'learn', 'write',
    'school', 'friend', 'morning', 'bright', 'steady', 'smooth', 'pencil', 'planet', 'garden', 'bridge'
  ];

  // 英文鍵盤分區單字庫（借鏡 EduMate / Mocode 循序盲打設計）
  const EN_ZONE_WORDS = {
    home: ['as', 'sad', 'dad', 'lad', 'all', 'fall', 'hall', 'ask', 'flask', 'glad', 'dash', 'flash', 'glass', 'salad', 'shall', 'half', 'flag', 'add', 'had', 'jag', 'lag', 'ash', 'lass', 'gala', 'alaska'],
    top: ['we', 'wet', 'pet', 'pot', 'top', 'pop', 'try', 'toy', 'you', 'your', 'true', 'tree', 'type', 'write', 'power', 'quiet', 'route', 'tower', 'quote', 'party', 'pretty', 'report', 'poetry', 'writer', 'pretty'],
    bottom: ['can', 'cab', 'van', 'man', 'ban', 'max', 'box', 'mix', 'zen', 'zinc', 'comb', 'zoom', 'exam', 'calm', 'beam', 'name', 'mine', 'moon', 'move', 'cave', 'wave', 'zero', 'zone', 'maze', 'bacon'],
    mixed: ['apple', 'desk', 'clock', 'green', 'smile', 'river', 'train', 'music', 'light', 'story', 'chair', 'water', 'table', 'plant', 'cloud', 'happy', 'study', 'quick', 'brown', 'jumps', 'world', 'magic', 'dream', 'paper', 'spark'],
  };

  const ZH_TW_VOCAB_WORDS = [
    '學習', '練習', '專注', '進步', '快樂', '朋友', '老師', '同學',
    '學校', '書包', '電腦', '鍵盤', '速度', '準確', '早安', '晚上',
    '陽光', '春風', '花草', '白雲', '星空', '大海', '小鳥', '白兔',
    '澳門', '蛋撻', '輕軌', '巴士', '美麗', '乾淨', '希望', '夢想',
    '感謝', '珍惜', '愛護', '智慧', '知識', '努力', '成功', '笑容'
  ];

  const TEXT_LIBRARY = {
    'zh-TW': {
      label: '繁體中文',
      categories: [
        { id: 'poems', label: '古詩詞' },
        { id: 'vocab', label: '小學詞彙' },
        { id: 'idioms', label: '成語佳句' },
        { id: 'essay', label: '生活短文' },
      ],
      items: {
        poems: [
          {
            id: 'tw-poem-1',
            title: '詠鵝',
            pinyin: 'yǒng é',
            author: '駱賓王',
            content: '鵝鵝鵝，曲項向天歌。白毛浮綠水，紅掌撥清波。'
          },
          {
            id: 'tw-poem-2',
            title: '靜夜思',
            pinyin: 'jìng yè sī',
            author: '李白',
            content: '床前明月光，疑是地上霜。舉頭望明月，低頭思故鄉。'
          },
          {
            id: 'tw-poem-3',
            title: '春曉',
            pinyin: 'chūn xiǎo',
            author: '孟浩然',
            content: '春眠不覺曉，處處聞啼鳥。夜來風雨聲，花落知多少。'
          },
          {
            id: 'tw-poem-4',
            title: '登鸛雀樓',
            pinyin: 'dēng guàn què lóu',
            author: '王之渙',
            content: '白日依山盡，黃河入海流。欲窮千里目，更上一層樓。'
          },
          {
            id: 'tw-poem-5',
            title: '尋隱者不遇',
            pinyin: 'xún yǐn zhě bù yù',
            author: '賈島',
            content: '松下問童子，言師採藥去。只在此山中，雲深不知處。'
          },
          {
            id: 'tw-poem-6',
            title: '清明',
            pinyin: 'qīng míng',
            author: '杜牧',
            content: '清明時節雨紛紛，路上行人欲斷魂。借問酒家何處有，牧童遙指杏花村。'
          },
          {
            id: 'tw-poem-7',
            title: '遊子吟',
            pinyin: 'yóu zǐ yín',
            author: '孟郊',
            content: '慈母手中線，遊子身上衣。臨行密密縫，意恐遲遲歸。誰言寸草心，報得三春暉。'
          },
          {
            id: 'tw-poem-8',
            title: '憫農',
            pinyin: 'mǐn nóng',
            author: '李紳',
            content: '鋤禾日當午，汗滴禾下土。誰知盤中餐，粒粒皆辛苦。'
          },
          {
            id: 'tw-poem-9',
            title: '江雪',
            pinyin: 'jiāng xuě',
            author: '柳宗元',
            content: '千山鳥飛絕，萬徑人蹤滅。孤舟蓑笠翁，獨釣寒江雪。'
          },
          {
            id: 'tw-poem-10',
            title: '望廬山瀑布',
            pinyin: 'wàng lú shān pù bù',
            author: '李白',
            content: '日照香爐生紫煙，遙看瀑布掛前川。飛流直下三千尺，疑是銀河落九天。'
          },
          {
            id: 'tw-poem-11',
            title: '絕句',
            pinyin: 'jué jù',
            author: '杜甫',
            content: '兩個黃鸝鳴翠柳，一行白鷺上青天。窗含西嶺千秋雪，門泊東吳萬里船。'
          },
          {
            id: 'tw-poem-12',
            title: '村居',
            pinyin: 'cūn jū',
            author: '高鼎',
            content: '草長鶯飛二月天，拂堤楊柳醉春煙。兒童散學歸來早，忙趁東風放紙鳶。'
          },
          {
            id: 'tw-poem-13',
            title: '詠柳',
            pinyin: 'yǒng liǔ',
            author: '賀知章',
            content: '碧玉妝成一樹高，萬條垂下綠絲絛。不知細葉誰裁出，二月春風似剪刀。'
          },
          {
            id: 'tw-poem-14',
            title: '早發白帝城',
            pinyin: 'zǎo fā bái dì chéng',
            author: '李白',
            content: '朝辭白帝彩雲間，千里江陵一日還。兩岸猿聲啼不住，輕舟已過萬重山。'
          },
          {
            id: 'tw-poem-15',
            title: '楓橋夜泊',
            pinyin: 'fēng qiáo yè bó',
            author: '張繼',
            content: '月落烏啼霜滿天，江楓漁火對愁眠。姑蘇城外寒山寺，夜半鐘聲到客船。'
          },
          {
            id: 'tw-poem-16',
            title: '鹿柴',
            pinyin: 'lù zhài',
            author: '王維',
            content: '空山不見人，但聞人語響。返景入深林，復照青苔上。'
          },
          {
            id: 'tw-poem-17',
            title: '相思',
            pinyin: 'xiāng sī',
            author: '王維',
            content: '紅豆生南國，春來發幾枝。願君多採擷，此物最相思。'
          },
          {
            id: 'tw-poem-18',
            title: '回鄉偶書',
            pinyin: 'huí xiāng ǒu shū',
            author: '賀知章',
            content: '少小離家老大回，鄉音無改鬢毛衰。兒童相見不相識，笑問客從何處來。'
          },
          {
            id: 'tw-poem-19',
            title: '贈汪倫',
            pinyin: 'zèng wāng lún',
            author: '李白',
            content: '李白乘舟將欲行，忽聞岸上踏歌聲。桃花潭水深千尺，不及汪倫送我情。'
          },
          {
            id: 'tw-poem-20',
            title: '黃鶴樓送孟浩然之廣陵',
            pinyin: 'sòng mèng hào rán',
            author: '李白',
            content: '故人西辭黃鶴樓，煙花三月下揚州。孤帆遠影碧空盡，唯見長江天際流。'
          },
          {
            id: 'tw-poem-21',
            title: '送元二使安西',
            pinyin: 'sòng yuán èr shǐ ān xī',
            author: '王維',
            content: '渭城朝雨浥輕塵，客舍青青柳色新。勸君更盡一杯酒，西出陽關無故人。'
          },
          {
            id: 'tw-poem-22',
            title: '涼州詞',
            pinyin: 'liáng zhōu cí',
            author: '王翰',
            content: '葡萄美酒夜光杯，欲飲琵琶馬上催。醉臥沙場君莫笑，古來征戰幾人回。'
          },
          {
            id: 'tw-poem-23',
            title: '出塞',
            pinyin: 'chū sài',
            author: '王昌齡',
            content: '秦時明月漢時關，萬里長征人未還。但使龍城飛將在，不教胡馬度陰山。'
          },
          {
            id: 'tw-poem-24',
            title: '題西林壁',
            pinyin: 'tí xī lín bì',
            author: '蘇軾',
            content: '橫看成嶺側成峰，遠近高低各不同。不識廬山真面目，只緣身在此山中。'
          }
        ],
        vocab: [], // 動態無重複抽取
        idioms: [
          {
            id: 'tw-idiom-1',
            title: '勵志成語精選',
            content: '水滴石穿，非一日之功；千里之行，始於足下。循序漸進，持之以恆，腳踏實地，厚積薄發，終能脫穎而出。'
          },
          {
            id: 'tw-idiom-2',
            title: '讀書與治學名句',
            content: '學而不思則罔，思而不學則殆。博覽群書、觸類旁通，溫故知新，精益求精，學以致用。'
          }
        ],
        essay: [
          {
            id: 'tw-essay-1',
            title: '打字的節奏感',
            content: '熟練的盲打並不是一味追求手指狂奔，而是在呼吸之間找到穩定的節奏。當雙手自然落在基準鍵位上，目光只需要專注於眼前的文字，每天抽出十分鐘保持高準確率地練習，速度自然會水到渠成。'
          },
          {
            id: 'tw-essay-2',
            title: '澳門的早晨與校園',
            content: '清晨的陽光灑在安靜的街道上，同學們背著書包坐輕軌或巴士去學校。路過麵包店時傳來新鮮出爐的蛋撻香氣，走進課室和老師與好朋友說一聲早安，充滿希望的新一天就此展開。'
          },
          {
            id: 'tw-essay-3',
            title: '數位時代的專注力',
            content: '好的學習工具應該簡潔順手，沒有多餘的干擾，讓思考順著指尖自然流淌。只要保持耐心與好習慣，珍惜每一段練習時間，就能把知識真正轉化為自己的能力。'
          }
        ]
      }
    },
    'zh-CN': {
      label: '简体中文',
      categories: [
        { id: 'essay', label: '精选短文' },
        { id: 'idioms', label: '成语名言' },
      ],
      items: {
        essay: [
          {
            id: 'cn-essay-1',
            title: '键盘上的专注力',
            content: '高效输入的核心并不在于盲目追求极速，而在于建立稳定且准确的肌肉记忆。每天坚持十分钟刻意练习，错误率自然下降，流畅度也会随之大幅提升。'
          },
          {
            id: 'cn-essay-2',
            title: '秋日漫步',
            content: '深秋的傍晚微风轻拂，街道两旁的银杏树换上了金黄色的外衣。放慢脚步观察日常里的细微变化，往往能重新找回内心久违的平静。'
          }
        ],
        idioms: [
          {
            id: 'cn-idiom-1',
            title: '治学与坚持',
            content: '不积跬步，无以至千里；不积小流，无以成江海。保持耐心、脚踏实地、精益求精，时间终会给每一位认真耕耘的人留下丰厚的回响。'
          }
        ]
      }
    },
    en: {
      label: 'English',
      categories: [
        { id: 'zone-home', label: '中排 ASDF' },
        { id: 'zone-top', label: '上排 QWERTY' },
        { id: 'zone-bottom', label: '下排 ZXCV' },
        { id: 'zone-mixed', label: '混合三區' },
        { id: 'words', label: 'Common Words' },
        { id: 'quotes', label: 'Articles' },
        { id: 'code', label: 'Code' },
      ],
      items: {
        'zone-home': [],
        'zone-top': [],
        'zone-bottom': [],
        'zone-mixed': [],
        words: [],
        quotes: [
          {
            id: 'en-quote-1',
            title: 'My School Day',
            content: 'I get up at seven every morning and walk to school with my friends. After morning reading, we practice typing in the computer room. Keeping a steady rhythm helps us type faster with fewer mistakes.'
          },
          {
            id: 'en-quote-2',
            title: 'The Rhythm of Touch Typing',
            content: 'Great typing is less about rushing through every sentence and more about keeping a steady, relaxed rhythm. When your fingers rest comfortably on the home row, accuracy improves naturally and speed follows without fatigue.'
          },
          {
            id: 'en-quote-3',
            title: 'Fresh Egg Tarts in Macau',
            content: 'Warm golden egg tarts are one of the most famous treats in Macau. Every afternoon, sweet aroma fills the small bakery near the old square, bringing smiles to students and travelers alike.'
          }
        ],
        code: [
          {
            id: 'en-code-1',
            title: 'JavaScript Array Pipeline',
            content: 'const scores = records.filter((item) => item.accuracy >= 90).map((item) => item.wpm).sort((a, b) => b - a);'
          },
          {
            id: 'en-code-2',
            title: 'Python Typing Metrics',
            content: 'def calc_wpm(chars: int, seconds: float) -> int: minutes = max(seconds / 60.0, 0.01); return round((chars / 5) / minutes)'
          }
        ]
      }
    }
  };

  // Fisher-Yates 洗牌，避免同一輪中詞彙重複（修正 EduMate 重複抽詞問題）
  function pickUniqueRandom(pool, count) {
    const copy = pool.slice();
    const out = [];
    while (out.length < count) {
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
      }
      for (let i = 0; i < copy.length && out.length < count; i++) {
        // 避免相鄰重複
        if (out.length === 0 || out[out.length - 1] !== copy[i]) {
          out.push(copy[i]);
        }
      }
    }
    return out;
  }

  function generateZoneDrill(zoneKey, title, count) {
    const words = pickUniqueRandom(EN_ZONE_WORDS[zoneKey], count);
    return {
      id: 'en-' + zoneKey + '-' + Date.now(),
      title: `${title}（${count} 詞）`,
      content: words.join(' '),
    };
  }

  function generateEnglishWords(count) {
    const words = pickUniqueRandom(EN_COMMON_WORDS, count);
    return {
      id: 'en-words-' + Date.now(),
      title: `常用英文單字流（${count} words）`,
      content: words.join(' '),
    };
  }

  function generateZhTwVocab(count) {
    const picked = pickUniqueRandom(ZH_TW_VOCAB_WORDS, count);
    let result = '';
    picked.forEach((word, idx) => {
      result += word;
      if ((idx + 1) % 6 === 0) {
        result += '。';
      } else if ((idx + 1) % 2 === 0) {
        result += '，';
      }
    });
    if (!result.endsWith('。')) result += '。';
    return {
      id: 'tw-vocab-' + Date.now(),
      title: `小學常用詞彙（${count} 詞）`,
      content: result,
    };
  }

  function getLanguageLabel(lang) {
    return (TEXT_LIBRARY[lang] && TEXT_LIBRARY[lang].label) || lang;
  }

  function getCategories(lang) {
    const base = (TEXT_LIBRARY[lang] && TEXT_LIBRARY[lang].categories) || [];
    return base.slice();
  }

  function getCategoryLabel(lang, categoryId) {
    if (categoryId === 'custom') return '自訂文章';
    const cats = getCategories(lang);
    const found = cats.find((c) => c.id === categoryId);
    return found ? found.label : categoryId;
  }

  function getPassage(lang, categoryId, currentId) {
    if (lang === 'en') {
      if (categoryId === 'zone-home') return generateZoneDrill('home', '中排基準鍵練習', 22);
      if (categoryId === 'zone-top') return generateZoneDrill('top', '上排鍵位練習', 22);
      if (categoryId === 'zone-bottom') return generateZoneDrill('bottom', '下排鍵位練習', 22);
      if (categoryId === 'zone-mixed') return generateZoneDrill('mixed', '混合三區練習', 26);
      if (categoryId === 'words') return generateEnglishWords(40);
    }
    if (lang === 'zh-TW' && categoryId === 'vocab') {
      return generateZhTwVocab(18);
    }

    const list = (TEXT_LIBRARY[lang] && TEXT_LIBRARY[lang].items[categoryId]) || [];
    if (!list.length) {
      return {
        id: 'fallback',
        title: '預設練習文章',
        content: '歡迎使用 TypeFlow 字流中英文打字練習平臺。',
      };
    }

    if (list.length === 1) return list[0];
    const currentIndex = list.findIndex((item) => item.id === currentId);
    const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % list.length : 0;
    return list[nextIndex];
  }

  function getPassagesByCategory(lang, categoryId) {
    return ((TEXT_LIBRARY[lang] && TEXT_LIBRARY[lang].items[categoryId]) || []).slice();
  }

  function getPassageById(lang, categoryId, id) {
    const list = getPassagesByCategory(lang, categoryId);
    return list.find((item) => item.id === id) || null;
  }

  window.TypeFlowTexts = {
    getLanguageLabel,
    getCategories,
    getCategoryLabel,
    getPassage,
    getPassagesByCategory,
    getPassageById,
  };
})();
