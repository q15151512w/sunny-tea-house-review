// Vercel Serverless Function：前端唯一的模型出口。
// API 密钥只从服务端环境变量读取，绝不返回给客户端。

import { generateDraft } from '../lib/generate.js';
import { STORE } from '../lib/store.js';

const LIMIT_WINDOW_MS = 60_000;
const LIMIT_MAX = 20;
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

function parseBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return {};
}

function sanitize(input) {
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

export default async function handler(req, res) {
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');

  if (req.method !== 'POST') {
    res.statusCode = 405;
    return res.end(JSON.stringify({ ok: false, message: 'Method Not Allowed' }));
  }

  const ip =
    (req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.socket?.remoteAddress ||
    'unknown';
  if (rateLimited(ip)) {
    res.statusCode = 429;
    return res.end(JSON.stringify({ ok: false, message: '请求太频繁，请稍后再试' }));
  }

  const input = sanitize(parseBody(req));

  try {
    const result = await generateDraft(input);
    if (!result.ok) {
      res.statusCode = 200;
      return res.end(JSON.stringify({ ok: false, message: result.message, attempts: result.attempts }));
    }
    res.statusCode = 200;
    return res.end(
      JSON.stringify({
        ok: true,
        platform: result.platform,
        draft: result.draft,
        fullText: result.fullText,
        signature: result.signature,
        meta: result.meta,
      }),
    );
  } catch (e) {
    res.statusCode = 502;
    return res.end(JSON.stringify({ ok: false, message: '生成失败，请重试' }));
  }
}
