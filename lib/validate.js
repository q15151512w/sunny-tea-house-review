// 程序化校验：格式 / 事实边界 / 顾客保真 / 避重。
// 返回的问题会原样回灌给模型，用于针对性重写。

import { STORE, findDrink } from './store.js';

const ZH_BANNED = ['根据资料', '没有点单记录', '店家自己说的', '还没去过', '没去过', '先收藏', '听说', '据说', '网上说'];
const EN_BANNED = /(haven'?t (been|tried)|heard about|heard of|i'?ve heard|bookmarked|according to the (information|data)|based on the (information|data)|no record of (my|the) order|as an ai)/i;
const INTERNAL_ZH = /(根据资料|没有点单记录|店家自己说的|资料里|提供的信息|以上信息)/;

// ---- 事实边界 -------------------------------------------------------------
// 每个主题：输出中出现该主题（且顾客没提到）→ 视为编造事实。
const FACT_TOPICS = [
  {
    id: 'price',
    label: '价格',
    out: [/(价格|价钱|售价|多少钱)/, /\d+\s*(元|块)/, /(美元|美金)/, /(\$\s?\d|\d+\s?dollars?\b|prices?\b|costs?\b|expensive|cheap|affordable)/i],
    user: /(价格|价钱|售价|多少钱|\d+\s*(元|块)|美元|美金|\$\s?\d|dollars?\b|price|cost)/i,
  },
  {
    id: 'queue',
    label: '排队 / 等待',
    out: [
      /(排队|队伍|等位|排了|等了|等过|队很长|没等|不用等|干等|白等|没站|不用站|站着等|站着干等|站了.{0,3}(一?小?会|一会儿|半天)|干坐着|等一会|等了几)/,
      /(wait(e|ed|ing)?\s+(for\s+)?\d|line\s+was|queue|didn'?t (have to )?wait)/i,
    ],
    user: /(排队|队伍|等位|排了|等了|等过|没等|wait|queue|line)/i,
  },
  {
    id: 'parking',
    label: '停车',
    out: [/(停车|车位)/, /(parking|park(ed)? (right )?outside)/i],
    user: /(停车|车位|parking)/i,
  },
  {
    id: 'hours',
    label: '营业时间',
    out: [/(营业时间|几点开门|几点关门|打烊|开到几点)/, /(opening hours|open(s|ed)? until|clos(e|es|ed|ing) at|business hours)/i],
    user: /(营业时间|几点|打烊|开门|关门|hours|open|close)/i,
  },
  {
    id: 'portion',
    label: '分量 / 杯型',
    out: [
      /(分量|超大杯|大杯|小杯)/,
      /(杯子|杯型|珍珠|果肉)[^，。！？]{0,6}(大|小|多|少)(一?点|一些)/,
      /(portion|large cup|small cup|cup size)/i,
    ],
    user: /(分量|超大杯|大杯|小杯|portion|large cup)/i,
  },
];

// 饮品识别关键词（比全名匹配宽容，避免「boba milk」被判为未提及）
const DRINK_KEYS = {
  brown_sugar: { zh: /(黑糖|珍珠鲜奶|珍珠奶茶)/, en: /(brown sugar|boba milk|pearl milk)/i },
  jasmine_latte: { zh: /(茉莉|绿茶拿铁)/, en: /(jasmine|green tea latte)/i },
  mango_smoothie: { zh: /(芒果)/, en: /(mango)/i },
};

// 门店优点的四类表达：规则 6 要求每篇最多自然带出两点（顾客自己选了对应标签的不算）。
const STRENGTH_KEYS = [
  { tag: 'clean', zh: /(干净明亮|干净亮堂|干净敞亮|干干净净|店面?干净|收拾得干净)/, en: /(clean and bright|bright and clean|clean and tidy|bright and tidy)/i },
  { tag: 'fast_serving', zh: /出餐.{0,4}快/, en: /(came out (fast|quickly)|drinks? came out fast|served quickly)/i },
  {
    tag: null,
    zh: /(自选甜度|甜度冰量|甜度.{0,8}(自己选|自选|可选|能选|自己调)|冰量.{0,8}(自己选|自选|可选|能选|自己调)|(自己选|自选|能选|可选|自己调).{0,8}(甜度|冰量))/,
    en: /(pick|choose) (my|your) own (sweetness|ice)|sweetness and ice/i,
  },
  { tag: null, zh: /(店员.{0,10}(推荐|建议|问)|主动推荐|会推荐口味)/, en: /staff.{0,20}(recommend|suggest|help)/i },
];

function strengthIssue(plain, tags) {
  const selected = new Set(tags || []);
  const used = new Set();
  for (const key of STRENGTH_KEYS) {
    if (key.tag && selected.has(key.tag)) continue; // 顾客选了对应标签，必须体现
    if (key.zh.test(plain) || key.en.test(plain)) used.add(key.tag || key.zh.source);
  }
  if (used.size >= 4) {
    return '门店优点四项全列了（干净明亮 / 出餐快 / 自选甜度冰量 / 店员推荐），像在念清单，挑一两项自然带出即可';
  }
  return null;
}

const EMOJI = /\p{Extended_Pictographic}/u;
const CJK = /\p{Script=Han}/u;
const MARKDOWN = /\*\*|(^|\n)\s*#{1,6}\s|(^|\n)\s*[-*•]\s/;

function norm(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]/gu, '');
}

function bigrams(s) {
  const t = norm(s);
  const set = new Set();
  for (let i = 0; i < t.length - 1; i++) set.add(t.slice(i, i + 2));
  return set;
}

function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

const CN_DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
function toChineseNumber(n) {
  n = Number(n);
  if (!Number.isFinite(n) || n < 0 || n > 99) return null;
  if (n < 10) return CN_DIGITS[n];
  if (n === 10) return '十';
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  return (tens === 1 ? '' : CN_DIGITS[tens]) + '十' + (ones ? CN_DIGITS[ones] : '');
}

function mentionsDrink(text, id) {
  const key = DRINK_KEYS[id];
  return !!key && (key.zh.test(text) || key.en.test(text));
}

// ---- 规范化解码 -----------------------------------------------------------
function pickFallbackEmoji(text) {
  if (/芒果/.test(text)) return '🥭';
  if (/(茉莉|绿茶|茶味)/.test(text)) return '🍵';
  if (/(黑糖|珍珠|boba|pearls)/i.test(text)) return '🧋';
  return '✨';
}

export function normalizeDraft(platform, raw) {
  if (platform === 'google') {
    return { text: String(raw.text || raw.body || '').trim().replace(/^#+\s*/, '') };
  }
  const title = String(raw.title || '')
    .trim()
    .replace(/^#+\s*/, '')
    .replace(/^[「"“']|[」"”']$/g, '');
  let body = String(raw.body || '').trim().replace(/^#+\s*/, '');
  // 格式兜底：小红书要求带 emoji；模型偶尔漏掉，补一个不影响语义
  if (!EMOJI.test(title + body)) {
    body += ` ${pickFallbackEmoji(title + body)}`;
  }
  let hashtags = raw.hashtags;
  if (typeof hashtags === 'string') hashtags = hashtags.split(/[\s,，、#]+/);
  if (!Array.isArray(hashtags)) hashtags = [];
  hashtags = hashtags
    .map((t) => String(t).trim().replace(/^#+/, '').replace(/\s+/g, ''))
    .filter(Boolean);
  const seen = new Set();
  hashtags = hashtags.filter((t) => {
    const k = t.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return { title, body, hashtags };
}

export function composeDraft(platform, draft) {
  if (platform === 'google') return { fullText: draft.text, structured: draft };
  const tagLine = draft.hashtags.map((t) => `#${t}`).join(' ');
  const fullText = `${draft.title}\n\n${draft.body}\n\n📍${STORE.address}\n\n${tagLine}`;
  return { fullText, structured: draft };
}

export function signatureOf(platform, draft) {
  if (platform === 'google') {
    const m = draft.text.match(/^[^.!?]{0,80}/);
    return (m ? m[0] : draft.text).trim();
  }
  return draft.title;
}

// ---- 校验器 ---------------------------------------------------------------
export function validateDraft(platform, draft, ctx) {
  const issues = [];
  const recent = Array.isArray(ctx.recent) ? ctx.recent.filter(Boolean) : [];
  const plain = platform === 'google' ? draft.text : `${draft.title}\n${draft.body}`;

  // 内部措辞 / 禁用说法
  for (const w of ZH_BANNED) if (plain.includes(w)) issues.push(`出现了不允许的说法「${w}」`);
  if (INTERNAL_ZH.test(plain)) issues.push('正文里出现了内部措辞（如「根据资料」「提供的信息」）');
  if (platform === 'google' && EN_BANNED.test(draft.text)) issues.push('出现了类似“haven\'t been”“heard about”的说法');

  // 事实边界
  for (const topic of FACT_TOPICS) {
    const hit = topic.out.some((re) => re.test(plain));
    if (hit && !topic.user.test(String(ctx.note || ''))) {
      issues.push(`写到了资料里没有的事实：${topic.label}（顾客没有提到，不要写）`);
    }
  }

  // 顾客提到的不满只能保留、不能放大
  const queueTopic = FACT_TOPICS.find((x) => x.id === 'queue');
  if (queueTopic.out.some((re) => re.test(plain))) {
    const amp = plain.match(/(挺久|有点久|很久|等了好久|等得不耐烦|磨人|吐槽|没太感觉|没感觉出来)/);
    if (amp) issues.push(`放大了顾客的不满（「${amp[1]}」），顾客没说这么重，只能保留事实、缓和语气`);
    const queueHits = (plain.match(/(排队|队伍|等位|等了|等过|等得|等待)/g) || []).length;
    if (queueHits > 2) issues.push('对「等待」着墨过多，顾客只提了一句，正文不要展开成排队体验');
  }

  // 顾客提了等待，就不能同时又夸「出餐快」，否则自相矛盾
  if (queueTopic.user.test(String(ctx.note || '')) && /(出餐(也|挺|很|倒是)?快|上得很快)/.test(plain)) {
    issues.push('同一篇里既写了「出餐快」又保留了等待，前后矛盾：顾客提到等待时不要再夸出餐快');
  }

  // 规则 6：门店优点不要每篇都按同一套列出来
  const strengthMsg = strengthIssue(plain, ctx.tags);
  if (strengthMsg) issues.push(strengthMsg);

  // 饮品数量与必含项
  const mentioned = STORE.drinks.filter((d) => mentionsDrink(plain, d.id)).map((d) => d.id);
  if (mentioned.length === 0) issues.push('没有写到任何一杯饮品');
  if (mentioned.length > 2) issues.push(`提到了 ${mentioned.length} 款饮品，一篇最多写两杯`);
  for (const id of ctx.drinks || []) {
    if (!mentioned.includes(id)) {
      const d = findDrink(id);
      issues.push(`顾客选了「${d ? d.zh : id}」，正文必须写到它`);
    }
  }

  // 顾客保真：自由文字覆盖度 + 数字保留
  const note = String(ctx.note || '').trim();
  if (note) {
    const noteIsCjk = CJK.test(note);
    const checkBigrams = platform === 'xhs' || !noteIsCjk;
    if (checkBigrams && note.length >= 4) {
      const nb = bigrams(note);
      const ob = bigrams(plain);
      let inter = 0;
      for (const x of nb) if (ob.has(x)) inter++;
      const cov = nb.size ? inter / nb.size : 1;
      if (cov < 0.4) issues.push(`顾客写的「${note}」没有被保留足够（覆盖度 ${(cov * 100).toFixed(0)}%），意思不能改`);
    }
    for (const m of note.match(/\d+/g) || []) {
      const cn = toChineseNumber(m);
      if (!plain.includes(m) && !(cn && plain.includes(cn))) {
        issues.push(`顾客提到的数字「${m}」必须在正文里保留`);
      }
    }
    if (/(等|慢|贵|一般|普通|就是|可惜|失望|缺点)/.test(note)) {
      const softened = /(等|排队|稍微|一点|不过|就是|稍微|wait|a bit|slightly|however|but|busy)/i.test(plain);
      if (!softened) issues.push('顾客提到的不满没有被保留（可以缓和语气，但不能删掉）');
    }
  }

  if (platform === 'xhs') issues.push(...validateXhs(draft));

  if (platform === 'google') issues.push(...validateGoogle(draft));

  // 避重
  const sig = bigrams(signatureOf(platform, draft));
  for (const r of recent) {
    if (jaccard(sig, bigrams(r)) > 0.75) {
      issues.push(`开头/标题和最近一条太像（「${String(r).slice(0, 20)}」），必须换一种写法`);
      break;
    }
  }

  return [...new Set(issues)];
}

function validateXhs(draft) {
  const issues = [];
  if (!draft.title) issues.push('缺少 title');
  else {
    if ([...draft.title].length > 24) issues.push('标题超过 24 个字');
    if (/[。.]$/.test(draft.title)) issues.push('标题结尾不要带句号');
    if (CJK.test(draft.title) === false) issues.push('标题必须是中文');
  }
  const bodyLen = [...draft.body].length;
  if (bodyLen < 120) issues.push(`正文太短（${bodyLen} 字），需要 150～260 字`);
  if (bodyLen > 340) issues.push(`正文太长（${bodyLen} 字），需要 150～260 字`);
  if (MARKDOWN.test(draft.body)) issues.push('正文里不要用 Markdown（加粗、# 标题、列表符号）');
  if (draft.body.includes('#')) issues.push('正文里不要出现话题标签，标签单独放在 hashtags 里');
  if (!EMOJI.test(draft.title + draft.body)) issues.push('需要至少一个 emoji');
  if (!Array.isArray(draft.hashtags) || draft.hashtags.length < 10) {
    issues.push(`话题标签不足 10 个（当前 ${draft.hashtags ? draft.hashtags.length : 0} 个）`);
  }
  if (draft.hashtags.length > 16) issues.push('话题标签不要超过 16 个');
  const bad = draft.hashtags.filter((t) => [...t].length < 2 || [...t].length > 16 || /[\s#'"·]/.test(t));
  if (bad.length) issues.push(`有标签格式不对：${bad.slice(0, 3).join('、')}`);
  return issues;
}

function validateGoogle(draft) {
  const issues = [];
  const text = draft.text || '';
  if (!text) return ['缺少 text'];
  if (CJK.test(text)) issues.push('Google 评论必须全部是英文');
  if (text.includes('#')) issues.push('Google 评论里不要出现 # 或话题标签');
  if (MARKDOWN.test(text)) issues.push('Google 评论里不要使用 Markdown');
  const sentences = (text.match(/[.!?]+(?=\s|$)/g) || []).length;
  if (sentences < 3 || sentences > 5) issues.push(`需要 3～5 句话（当前 ${sentences} 句）`);
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (words < 25 || words > 130) issues.push(`长度需要 25～130 个英文单词（当前 ${words} 个）`);
  return issues;
}
