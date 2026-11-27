// 平台无关的请求处理：Vercel（api/generate.js）、Netlify（netlify/functions/generate.mjs）、
// 本地 dev server 共用这一份逻辑。

import { generateDraft } from './generate.js';
import { STORE } from './store.js';

const LIMIT_WINDOW_MS = 60_000;
const LIMIT_MAX = Number(process.env.RATE_LIMIT_PER_MIN || 20);
const hits = new Map();

function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < LIMIT_WINDOW_MS);
  if (list.length >= LIMIT_MAX) {
    hits.set(ip, list);
    return true;
  }
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return false;
}

export function sanitizeInput(input) {
  const platform = input.platform === 'google' ? 'google' : 'xhs';
  const drinkIds = new Set(STORE.drinks.map((d) => d.id));
  const tagIds = new Set(STORE.tags.map((t) => t.id));
  const drinks = Array.isArray(input.drinks)
    ? [...new Set(input.drinks.filter((d) => drinkIds.has(d)))].slice(0, 3)
    : [];
  const tags = Array.isArray(input.tags)
    ? [...new Set(input.tags.filter((t) => tagIds.has(t)))].slice(0, 6)
    : [];
  const note = typeof input.note === 'string' ? input.note.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
  const recent = Array.isArray(input.recent)
    ? input.recent.filter((r) => typeof r === 'string').map((r) => r.slice(0, 60)).slice(0, 8)
    : [];
  return { platform, drinks, tags, note, recent };
}

// 返回 { statusCode, payload }，由各平台适配器转成各自的响应格式
export async function handleGenerate({ body, ip }) {
  if (rateLimited(ip || 'unknown')) {
    return { statusCode: 429, payload: { ok: false, message: '请求太频繁，请稍后再试' } };
  }
  try {
    const input = sanitizeInput(body || {});
    const result = await generateDraft(input);
    if (!result.ok) {
      return {
        statusCode: 200,
        payload: { ok: false, message: result.message, attempts: result.attempts },
      };
    }
    return {
      statusCode: 200,
      payload: {
        ok: true,
        platform: result.platform,
        draft: result.draft,
        fullText: result.fullText,
        signature: result.signature,
        meta: result.meta,
      },
    };
  } catch {
    return { statusCode: 502, payload: { ok: false, message: '生成失败，请重试' } };
  }
}
