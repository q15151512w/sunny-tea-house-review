// 25 篇自测：作业要求的 5 种输入 × 5 篇。
// 默认直接调用生成管线（需要本地环境变量里的密钥）；加 --base http://... 改为打到线上接口。
// 产物：docs/self-test-results.md（自动校验结果 + 全文 + 人工判定栏）

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadLocalEnv } from '../lib/env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

loadLocalEnv(ROOT);

const args = process.argv.slice(2);
const baseIdx = args.indexOf('--base');
const BASE = baseIdx >= 0 ? args[baseIdx + 1] : null;
const OUT = path.join(ROOT, 'docs', 'self-test-results.md');

const CASES = [
  { key: 'xhs-empty', platform: 'xhs', drinks: [], tags: [], note: '', label: '小红书 · 什么都不选，直接生成' },
  { key: 'xhs-tags', platform: 'xhs', drinks: [], tags: ['tasty', 'not_too_sweet'], note: '', label: '小红书 · 只选 2 个标签（好喝、不太甜）' },
  { key: 'xhs-note-good', platform: 'xhs', drinks: [], tags: [], note: '黑糖珍珠很好喝，珍珠很 Q', label: '小红书 · 写一句话：「黑糖珍珠很好喝，珍珠很 Q」' },
  { key: 'xhs-note-bad', platform: 'xhs', drinks: [], tags: [], note: '奶茶好喝，就是等了 15 分钟', label: '小红书 · 写一句带不满的话：「奶茶好喝，就是等了 15 分钟」' },
  { key: 'google-empty', platform: 'google', drinks: [], tags: [], note: '', label: 'Google · 什么都不选，直接生成' },
];

const PER_CASE = 5;

async function generate(input) {
  if (BASE) {
    const res = await fetch(`${BASE.replace(/\/$/, '')}/api/generate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = await res.json();
    return data;
  }
  const { generateDraft } = await import('../lib/generate.js');
  return generateDraft(input);
}

function esc(s) {
  return String(s || '').replace(/\|/g, '\\|');
}

async function main() {
  const started = new Date();
  const results = [];
  const recent = [];
  let total = 0;
  let firstTry = 0;
  let retried = 0;
  let failed = 0;

  for (const c of CASES) {
    for (let i = 1; i <= PER_CASE; i++) {
      total++;
      const input = {
        platform: c.platform,
        drinks: c.drinks,
        tags: c.tags,
        note: c.note,
        recent: [...recent],
      };
      process.stdout.write(`[${total}/25] ${c.label} #${i} ... `);
      const t0 = Date.now();
      let out;
      try {
        out = await generate(input);
      } catch (e) {
        out = { ok: false, message: e.message };
      }
      const ms = Date.now() - t0;
      const attempt = out.meta?.attempt || (out.attempts ? out.attempts.length : 0);

      if (out.ok) {
        if (attempt === 1) firstTry++;
        else retried++;
        recent.push(out.signature);
        if (recent.length > 8) recent.shift();
      } else {
        failed++;
      }

      results.push({ case: c, index: i, out, attempt, ms });
      console.log(out.ok ? `ok (attempt ${attempt}, ${(ms / 1000).toFixed(1)}s)` : `FAILED (${out.message})`);
    }
  }

  const model = results.find((r) => r.out.meta)?.out.meta.model || 'unknown';
  const version = results.find((r) => r.out.meta)?.out.meta.promptVersion || 'unknown';
  const elapsed = ((Date.now() - started.getTime()) / 1000).toFixed(0);

  const lines = [];
  lines.push('# 自测结果 · 5 种输入 × 5 篇 = 25 篇');
  lines.push('');
  lines.push('> 由 `npm run selftest` 自动生成草稿与自动校验结果；「人工判定」「问题」两栏需逐篇人工填写。');
  lines.push('> 判为「可以直接发」的，评审会用同样输入在测试链接上重跑并逐篇检查。');
  lines.push('');
  lines.push('| 项目 | 值 |');
  lines.push('|---|---|');
  lines.push(`| 生成时间 | ${started.toLocaleString('zh-CN')} |`);
  lines.push(`| 模型 | \`${model}\` |`);
  lines.push(`| 提示词版本 | ${version} |`);
  lines.push(`| 被测入口 | ${BASE || '本地生成管线（与线上同一代码）'} |`);
  lines.push(`| 总耗时 | ${elapsed} 秒 |`);
  lines.push(`| 一次通过 | ${firstTry} / ${total} |`);
  lines.push(`| 重试后通过 | ${retried} / ${total} |`);
  lines.push(`| 失败 | ${failed} / ${total} |`);
  lines.push('');
  lines.push('## 汇总');
  lines.push('');
  lines.push('| 用例 | 输入 | 篇数 | 一次通过 | 重试通过 | 失败 | 人工判定 |');
  lines.push('|---|---|---|---|---|---|---|');
  for (const c of CASES) {
    const rs = results.filter((r) => r.case.key === c.key);
    const ok = rs.filter((r) => r.out.ok);
    lines.push(
      `| ${esc(c.label.split(' · ')[0])} | ${esc(c.label.split(' · ')[1] || '')} | ${rs.length} | ${
        ok.filter((r) => r.attempt === 1).length
      } | ${ok.filter((r) => r.attempt > 1).length} | ${rs.length - ok.length} | （待填） |`,
    );
  }
  lines.push('');

  for (const c of CASES) {
    lines.push(`## ${c.label}`);
    lines.push('');
    lines.push('| # | 自动校验 | 尝试次数 | 耗时 | 人工判定 | 问题（哪一句有什么问题） |');
    lines.push('|---|---|---|---|---|---|');
    const rs = results.filter((r) => r.case.key === c.key);
    rs.forEach((r, i) => {
      const status = r.out.ok ? '通过' : '失败';
      lines.push(`| ${i + 1} | ${status} | ${r.attempt || '-'} | ${(r.ms / 1000).toFixed(1)}s | （待填） | （待填） |`);
    });
    lines.push('');
    rs.forEach((r, i) => {
      lines.push(`### ${c.label} · 第 ${i + 1} 篇`);
      lines.push('');
      if (r.out.ok) {
        lines.push(`- 自动校验：通过（第 ${r.attempt} 次尝试）`);
        lines.push(`- 写作变量：场景「${r.out.meta.variation.occasion}」/ 开头「${r.out.meta.variation.opening}」/ 结尾「${r.out.meta.variation.ending}」`);
        lines.push('');
        lines.push('全文：');
        lines.push('');
        lines.push('```text');
        lines.push(r.out.fullText);
        lines.push('```');
      } else {
        lines.push(`- 自动校验：**失败**（${r.out.message}）`);
        if (Array.isArray(r.out.attempts)) {
          for (const a of r.out.attempts) {
            lines.push(`  - 第 ${a.attempt} 次：${a.issues.join('；')}`);
          }
        }
      }
      lines.push('');
    });
  }

  lines.push('## 改进案例（必填一项）');
  lines.push('');
  lines.push('> 从自测里挑一个真实发现的问题，按下面格式填写。');
  lines.push('');
  lines.push('- **发现的问题**：（待填）');
  lines.push('- **改之前的输出**：（待填）');
  lines.push('- **改了什么**：（提示词 / 校验规则 / 参数，待填）');
  lines.push('- **改之后的输出**：（待填）');
  lines.push('');

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, lines.join('\n'), 'utf8');
  console.log(`\nSaved -> ${OUT}`);
  console.log(`一次通过 ${firstTry}/${total}，重试通过 ${retried}，失败 ${failed}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
