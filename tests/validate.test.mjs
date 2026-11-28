// 校验器单元测试：node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateDraft, normalizeDraft, composeDraft } from '../lib/validate.js';
import { buildMessages, pickVariation } from '../lib/prompts.js';

const TAGS = [
  '茉莉绿茶', '茶香', '不太甜', '湾区奶茶', '圣何塞', '奶茶店',
  '下午茶', '自选甜度', '干净小店', '回头客', '下班来一杯', '好喝推荐',
];

const BODY =
  '下班顺路走进这家店，我点了茉莉绿茶拿铁。茶味清香，喝起来很舒服，也不是很甜，店里干净明亮，坐着慢慢喝完，整个人都松下来了。' +
  '店员还问了句要不要调甜度和冰量，挺自然的。喝到一半想起前几天加班到很晚，也是靠一杯奶茶撑过来的，大概就是这种小事让日子好过一点吧。' +
  '这种感觉很难得，下次还会再来喝一杯。😌';

const GOOD_XHS = { title: '下班顺路的一杯好茶', body: BODY, hashtags: TAGS };
const GOOGLE_TEXT =
  'Stopped in after work and grabbed the Jasmine Green Tea Latte. The tea flavor was clean and light, and it was not too sweet. ' +
  'The shop was bright and tidy, and the staff were friendly. I would happily come back.';

const ctx = (over = {}) => ({ drinks: ['jasmine_latte'], tags: [], note: '', recent: [], ...over });

function runXhs(draft, over) {
  return validateDraft('xhs', normalizeDraft('xhs', draft), ctx(over));
}

test('合格的小红书草稿通过校验', () => {
  assert.deepEqual(runXhs(GOOD_XHS), []);
});

test('顾客没提到的价格/排队/停车/营业时间/分量会被拦截', () => {
  const cases = [
    ['这杯才 15 元，性价比很高。', '价格'],
    ['出餐快，不用站着干等。', '排队'],
    ['门口停车很方便。', '停车'],
    ['营业时间很友好，晚上也开。', '营业时间'],
    ['珍珠给得实在，分量足。', '分量'],
    ['要是杯子能再大一点点就好了。', '杯型'],
  ];
  for (const [sentence, label] of cases) {
    const issues = runXhs({ ...GOOD_XHS, body: BODY + sentence });
    assert.ok(
      issues.some((x) => x.includes(label.split(' / ')[0].slice(0, 2))),
      `应拦截「${sentence}」，实际：${JSON.stringify(issues)}`,
    );
  }
});

test('顾客亲口提到等待时放行，但数字必须保留', () => {
  const draft = {
    ...GOOD_XHS,
    body: BODY + '唯一想说的是，这次等了 15 分钟，如果能再快一点就更好了。',
  };
  const issues = runXhs(draft, { note: '奶茶好喝，就是等了 15 分钟' });
  assert.deepEqual(issues, []);
});

test('顾客提了等待，正文却夸出餐快 → 自相矛盾被拦截', () => {
  const draft = {
    ...GOOD_XHS,
    body: BODY + '出餐也快，不过我这杯还是等了 15 分钟才拿到。',
  };
  const issues = runXhs(draft, { note: '奶茶好喝，就是等了 15 分钟' });
  assert.ok(issues.some((x) => x.includes('矛盾')));
});

test('放大顾客的不满会被拦截', () => {
  for (const word of ['有点久', '磨人', '想吐槽', '没太感觉出来']) {
    const draft = {
      ...GOOD_XHS,
      body: BODY + `就是等了 15 分钟，${word}。`,
    };
    const issues = runXhs(draft, { note: '奶茶好喝，就是等了 15 分钟' });
    assert.ok(
      issues.some((x) => x.includes('放大')),
      `「${word}」应被拦截，实际：${JSON.stringify(issues)}`,
    );
  }
});

test('顾客写的内容没被保留（覆盖度不足）会被拦截', () => {
  const issues = runXhs(GOOD_XHS, { note: '珍珠很Q，黑糖味浓' });
  assert.ok(issues.some((x) => x.includes('没有被保留')));
});

test('顾客提到的数字不见了会被拦截', () => {
  const draft = { ...GOOD_XHS, body: BODY + '稍微等了一会儿，不过值得。' };
  const issues = runXhs(draft, { note: '奶茶好喝，就是等了 15 分钟' });
  assert.ok(issues.some((x) => x.includes('数字')));
});

test('门店优点四项全列会被拦截（规则 6）', () => {
  const three = runXhs({ ...GOOD_XHS, body: BODY + '店里干净明亮，出餐也快，店员还会推荐口味。' });
  assert.ok(!three.some((x) => x.includes('门店优点')), `三处不应拦截：${JSON.stringify(three)}`);

  const four = runXhs({
    ...GOOD_XHS,
    body: BODY + '店里干净明亮，出餐也快，店员还会推荐口味，甜度和冰量也能自己选。',
  });
  assert.ok(four.some((x) => x.includes('门店优点')), `四项应拦截：${JSON.stringify(four)}`);

  // 顾客自己选了「环境干净」，这一项不计入
  const selected = runXhs(
    { ...GOOD_XHS, body: BODY + '店里干净明亮，出餐也快，店员还会推荐口味，甜度和冰量也能自己选。' },
    { tags: ['clean'] },
  );
  assert.ok(!selected.some((x) => x.includes('门店优点')), `选了的标签不计入：${JSON.stringify(selected)}`);
});

test('等待类措辞补漏：没站一会儿 / 干坐着等 / 站了一小会儿', () => {
  for (const s of ['出餐快，没站一会儿就拿到了。', '出餐也快，不用干坐着等太久。', '取餐的时候稍微站了一小会儿。']) {
    const issues = runXhs({ ...GOOD_XHS, body: BODY + s });
    assert.ok(issues.some((x) => x.includes('排队')), `「${s}」应被拦截：${JSON.stringify(issues)}`);
  }
});

test('「自己选甜度和冰量」这种前置写法也算门店优点', () => {
  const draft = {
    ...GOOD_XHS,
    body: BODY + '店里干净明亮，出餐快，店员还会推荐口味，点单时也能自己选甜度和冰量。',
  };
  const issues = runXhs(draft);
  assert.ok(issues.some((x) => x.includes('门店优点')), JSON.stringify(issues));
});

test('Google：门店优点超过两点也会被拦截', () => {
  const text =
    'Came in after work and got the Jasmine Green Tea Latte. The shop was clean and bright, and our drinks came out fast. ' +
    'The staff helped me pick my own sweetness level. I would come back.';
  const issues = validateDraft('google', normalizeDraft('google', { text }), ctx({ drinks: [] }));
  assert.ok(issues.some((x) => x.includes('门店优点')), JSON.stringify(issues));
});

test('提到超过两杯饮品会被拦截', () => {
  const draft = {
    ...GOOD_XHS,
    body: BODY + '还点了黑糖珍珠鲜奶和芒果冰沙，都不错。',
  };
  const issues = runXhs(draft, { drinks: [] });
  assert.ok(issues.some((x) => x.includes('最多写两杯')));
});

test('顾客选了的饮品必须出现', () => {
  const issues = runXhs(GOOD_XHS, { drinks: ['mango_smoothie'] });
  assert.ok(issues.some((x) => x.includes('必须写到')));
});

test('小红书格式：标签不足 10 个、Markdown 会被拦截', () => {
  const fewTags = runXhs({ ...GOOD_XHS, hashtags: TAGS.slice(0, 9) });
  assert.ok(fewTags.some((x) => x.includes('不足 10')));

  const bold = runXhs({ ...GOOD_XHS, body: '**好喝**' + BODY });
  assert.ok(bold.some((x) => x.includes('Markdown')));
});

test('缺 emoji 时自动补一个，不再整篇打回', () => {
  const draft = normalizeDraft('xhs', { ...GOOD_XHS, body: BODY.replace('😌', '') });
  assert.ok(/\p{Extended_Pictographic}/u.test(draft.body), '应自动补上 emoji');
  assert.ok(!runXhs({ ...GOOD_XHS, body: BODY.replace('😌', '') }).some((x) => x.includes('emoji')));
});

test('Google：中文、标签、句数不对都会被拦截', () => {
  const good = { text: GOOGLE_TEXT };
  assert.deepEqual(validateDraft('google', normalizeDraft('google', good), ctx({ drinks: [] })), []);

  const zh = { text: GOOGLE_TEXT + ' 很好喝。' };
  assert.ok(validateDraft('google', normalizeDraft('google', zh), ctx({ drinks: [] })).some((x) => x.includes('英文')));

  const hash = { text: GOOGLE_TEXT + ' #milktea' };
  assert.ok(validateDraft('google', normalizeDraft('google', hash), ctx({ drinks: [] })).some((x) => x.includes('#')));

  const tooShort = { text: 'Nice place. Good drinks.' };
  const issues = validateDraft('google', normalizeDraft('google', tooShort), ctx({ drinks: [] }));
  assert.ok(issues.some((x) => x.includes('3～5 句')));
});

test('与最近生成的开头太像会被拦截', () => {
  const issues = validateDraft('xhs', normalizeDraft('xhs', GOOD_XHS), ctx({ recent: ['下班顺路的一杯好茶'] }));
  assert.ok(issues.some((x) => x.includes('太像')));
});

test('规范化：去掉 # 号、去重、拼接全文', () => {
  const draft = normalizeDraft('xhs', {
    title: '#标题',
    body: '正文',
    hashtags: ['#湾区奶茶', '湾区奶茶', ' San Jose ', ''],
  });
  assert.equal(draft.title, '标题');
  assert.deepEqual(draft.hashtags, ['湾区奶茶', 'SanJose']);

  const { fullText } = composeDraft('xhs', GOOD_XHS);
  assert.ok(fullText.includes('📍123 Example Street, San Jose, CA 95112'));
  assert.ok(fullText.includes('#茉莉绿茶'));
});

test('提示词包含事实白名单、规则与平台规格', () => {
  const messages = buildMessages({
    platform: 'xhs',
    drinks: ['brown_sugar'],
    tags: ['tasty'],
    note: '',
    recent: [],
    variation: pickVariation(),
    autoPick: false,
  });
  const system = messages[0].content;
  const user = messages[1].content;
  assert.ok(system.includes('【店铺资料｜你唯一可以使用的事实】'));
  assert.ok(system.includes('价格、分量、排队情况、停车、营业时间'));
  assert.ok(system.includes('【输出平台：小红书】'));
  assert.ok(system.includes('"title"'));
  assert.ok(user.includes('选了的饮品：黑糖珍珠鲜奶'));
  assert.ok(user.includes('选了的体验标签：好喝'));
});

test('什么都没选时，提示词说明由系统随机挑一杯', () => {
  const messages = buildMessages({
    platform: 'xhs',
    drinks: ['mango_smoothie'],
    tags: [],
    note: '',
    recent: [],
    variation: pickVariation(),
    autoPick: true,
  });
  assert.ok(messages[1].content.includes('系统随机挑选'));
  assert.ok(messages[1].content.includes('不要提「随机」'));
});
