// 提示词构建：客观资料 + 硬性规则 + 随机写作变量 + 平台规格 + 用户输入 + 避重清单。
// 本文件与 docs/PROMPTS.md 保持同步，改动时两边一起更新。

import { STORE, findDrink, findTag } from './store.js';

export const PROMPT_VERSION = 'v1.3';

const OCCASIONS = [
  '下班顺路来一杯',
  '周末逛街时顺便进来',
  '散步时正好路过',
  '加班结束后犒劳自己',
  '第一次来这家店',
  '最近常来的一家',
];

const COMPANIONS = ['一个人来的', '和朋友一起', '和同事一起', '和家人一起'];

const OPENINGS = [
  '用你当下的感受开头',
  '用某一杯饮品开头',
  '用当时的场景开头',
  '用和别家奶茶店的对比开头',
  '用一个小细节开头（店内的歌、杯子、店员的一句话之类）',
];

const ENDINGS = [
  '表达下次还会再来',
  '推荐给朋友',
  '记录当下的心情',
  '给一个温和的小建议',
  '说说这杯让你想起的一个小场景',
];

const TONES = ['轻松随意', '真诚平实', '略带俏皮', '平静克制'];

const EXTRAS = [
  '全文不要出现「今天」这个词',
  '不要提到店名',
  '开头第一句不超过 15 个字',
  '正文里至少有一个具体的小细节',
  '不要使用「超级」「绝了」「yyds」「宝藏」这类夸张词',
];

// 版式变量：防止每篇都是「标题 + 两段 + 总结」的同一骨架
const LAYOUTS = [
  '正文写成一整段，不要空行分段',
  '正文分成两段，每段 2～4 句',
  '正文分成三小段，每段 1～2 句',
  '正文先用一句很短的话单独成段，再接一段正文',
];

const TITLE_STYLES = [
  '标题用陈述句，平实一点',
  '标题带一点感叹语气',
  '标题用一个小疑问',
  '标题用「地点或饮品 + 具体感受」的写法',
  '标题不超过 12 个字、口语化',
];

const EMOJI_STYLES = [
  '整篇只出现 1 个 emoji，放在自然的位置',
  '正文里自然用 2～3 个 emoji，不要都堆在结尾',
  '只在正文最后放 1 个 emoji',
];

const GOOGLE_LENGTHS = [
  '写 3 句左右，短评感强一点',
  '写 4 句',
  '写 5 句，带一个小细节',
];

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function pickExtra() {
  // 30% 概率不加附加约束，避免每篇都被限制得过于机械
  return Math.random() < 0.3 ? null : pick(EXTRAS);
}

export function pickVariation() {
  return {
    occasion: pick(OCCASIONS),
    companion: pick(COMPANIONS),
    opening: pick(OPENINGS),
    ending: pick(ENDINGS),
    tone: pick(TONES),
    extra: pickExtra(),
    layout: pick(LAYOUTS),
    titleStyle: pick(TITLE_STYLES),
    emojiStyle: pick(EMOJI_STYLES),
    googleLength: pick(GOOGLE_LENGTHS),
  };
}

function storeBlock() {
  const drinks = STORE.drinks.map((d) => `  · ${d.zh}：${d.factsZh}`).join('\n');
  return `【店铺资料｜你唯一可以使用的事实】
- 店名：Sunny Tea House（阳光茶屋）
- 地址：${STORE.address}
- 招牌饮品：
${drinks}
- 门店优点：${STORE.strengths.join('；')}`;
}

function rulesBlock() {
  return `【必须遵守】
1. 第一人称，你已经来过、已经喝过、刚喝完。绝不能出现「还没去过」「先收藏」「听说」「据说」这类说法。
2. 体验可以写：喝了哪杯、和谁一起、当时什么感受。事实不能编：价格、分量、排队情况、停车、营业时间，资料里没有，一律不写。注意：不要用「等了」「排队」「没等多久」这类话描述出餐速度，想表达快就直接写「出餐快」。
3. 顾客提供的内容必须自然融入：选了哪杯就写哪杯（最多两杯），选了哪些标签就体现哪些感受，写了什么话，意思必须保留。如果顾客写了不满意的地方，要保留这个事实（例如「等了 15 分钟」就保留「等待」），语气可以缓和，但不能删除，也不能夸大或借题发挥：这个不满最多用半句话带过，不要展开成一段，也不要自己添加评价（如「有点久」「磨人」「想吐槽」「没太感觉出来」），更不能把它写成本篇的重点。顾客提到了等待时，同一篇里就不要再夸「出餐快」，否则前后自相矛盾；也不要给这个等待补充细节（比如谁先拿到、哪杯先做好、等得多难受），更不要替顾客添加新的感受。
   注意：第 3 条的优先级高于第 2 条——顾客亲口提到的事实可以写，只是不许扩写。
4. 一篇只聚焦一到两杯饮品，不要把菜单罗列一遍。
5. 不要出现任何内部措辞：「根据资料」「没有点单记录」「店家自己说的」以及类似表达。
6. 读起来要像一个普通顾客随手写的：不要像广告，不要过度夸赞。门店优点自然带出一两点即可（最多三点），绝对不要四项全列，更不要排成清单。
7. 避免和最近生成的内容雷同：标题、第一句、整体结构和结尾方式都要避开。`;
}

function variationBlock(v, platform) {
  const lines = [
    `- 到店场景：${v.occasion}`,
    `- 同行的人：${v.companion}`,
    `- 开头方式：${v.opening}`,
    `- 结尾方式：${v.ending}`,
    `- 语气：${v.tone}`,
  ];
  if (platform === 'google') {
    lines.push(`- 长度：${v.googleLength}`);
  } else {
    lines.push(`- 正文版式：${v.layout}`);
    lines.push(`- 标题句式：${v.titleStyle}`);
    lines.push(`- emoji 分布：${v.emojiStyle}`);
  }
  if (v.extra) lines.push(`- 附加约束：${v.extra}`);
  return `【这一篇的写作变量】（自然融入即可，不要生硬点题，不要逐条复述）\n${lines.join('\n')}`;
}

const XHS_SPEC = `【输出平台：小红书】
- title：中文标题，20 字以内，口语化、有一点吸引力，结尾不带句号。
- body：中文正文，150～260 字，第一人称口语表达；禁止 Markdown（不要加粗、不要标题符号、不要列表符号）。不要在正文里写地址，系统会自动附上。
  正文的分段方式、标题句式、emoji 分布请按【写作变量】执行；不要每篇都用「标题 + 两段 + 一句总结」的同一骨架。若与上面的字数要求冲突，以字数要求为准。
- hashtags：10～14 个中文话题标签，不带 # 号，每个 2～8 个字。要混合三类：饮品相关、地点相关（湾区 / 圣何塞 / San Jose / 奶茶店 等）、体验相关。不要每次都用同一套标签，也不要出现资料里没有的事实（如价格、营业时间）。`;

const GOOGLE_SPEC = `【输出平台：Google 评价】
- text：自然的英文评价，3～5 句，像普通顾客写的短评。
- 不要标题，不要话题标签，不要 #，不要星号或任何 Markdown。
- 只用英文书写；只写一到两杯饮品；不要编造价格、排队、停车、营业时间。`;

const JSON_XHS = `【输出格式】
只输出一个 JSON 对象，不要输出任何解释、前言或代码块标记：
{"title": "标题", "body": "正文", "hashtags": ["标签1", "标签2"]}`;

const JSON_GOOGLE = `【输出格式】
只输出一个 JSON 对象，不要输出任何解释、前言或代码块标记：
{"text": "English review text"}`;

function customerBlock({ platform, drinks, tags, note, autoPick }) {
  const drinkText =
    drinks.length > 0
      ? drinks.map((id) => findDrink(id)).filter(Boolean).map((d) => (platform === 'google' ? `${d.en}（${d.zh}）` : d.zh)).join('、')
      : '无';
  const tagText =
    tags.length > 0
      ? tags.map((id) => findTag(id)).filter(Boolean).map((t) => (platform === 'google' ? `${t.zh}（${t.en}）` : t.zh)).join('、')
      : '无';
  const lines = [
    `- ${autoPick ? '本次要写的饮品（系统随机挑选）' : '选了的饮品'}：${drinkText}`,
    `- 选了的体验标签：${tagText}`,
    `- 想说的话：${note ? note : '无'}`,
  ];
  if (autoPick) {
    lines.push(
      '- 顾客什么都没选：请把上面这杯当作顾客自己点的来写，像真实顾客一样落笔，不要提「随机」「你什么都没选」，也不要说下次想试别的饮品。',
    );
  } else {
    lines.push('- 只写上面这几杯，正文里绝对不能出现其他饮品，也不要借机把菜单介绍一遍。');
  }
  if (tags.length > 0) {
    lines.push('- 顾客选了的标签，对应的感受要在正文里自然体现，不要做成清单。');
  }
  if (platform === 'google' && note && /[一-鿿]/.test(note)) {
    lines.push('- 顾客想说的话是中文，请准确理解后用英文表达，意思不能变。');
  }
  return `【顾客这次提供的信息】\n${lines.join('\n')}`;
}

function recentBlock(recent) {
  if (!recent || recent.length === 0) return '【最近生成过的开头 / 标题】\n无';
  return `【最近生成过的开头 / 标题】（必须避开，不要雷同）\n${recent.map((r) => `- ${r}`).join('\n')}`;
}

function feedbackBlock(feedback) {
  if (!feedback || feedback.length === 0) return '';
  return `\n【上一版未通过检查，请完整重写】\n问题：\n${feedback.map((f) => `- ${f}`).join('\n')}\n请逐条修正后，重新输出完整的 JSON。`;
}

export function buildMessages({ platform, drinks, tags, note, recent, variation, feedback, autoPick }) {
  const spec = platform === 'google' ? GOOGLE_SPEC : XHS_SPEC;
  const jsonSpec = platform === 'google' ? JSON_GOOGLE : JSON_XHS;

  const system = [
    '你是一位真实顾客，刚刚在 Sunny Tea House（阳光茶屋）店里喝完东西，现在要写一条自己会发出去的评论。',
    storeBlock(),
    rulesBlock(),
    variationBlock(variation, platform),
    spec,
    jsonSpec,
  ].join('\n\n');

  const user = [
    customerBlock({ platform, drinks, tags, note, autoPick }),
    recentBlock(recent),
  ].join('\n\n') + feedbackBlock(feedback);

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}
