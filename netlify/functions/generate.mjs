// Netlify Function 适配层（与 Vercel 版共用 lib/handler.js）。
import { handleGenerate } from '../../lib/handler.js';

const HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };

export async function handler(event) {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers: HEADERS, body: JSON.stringify({ ok: false, message: 'Method Not Allowed' }) };
  }

  let body = {};
  try {
    body = event.body ? JSON.parse(event.body) : {};
  } catch {
    return { statusCode: 400, headers: HEADERS, body: JSON.stringify({ ok: false, message: '请求体不是合法 JSON' }) };
  }

  const ip = (event.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  const { statusCode, payload } = await handleGenerate({ body, ip });
  return { statusCode, headers: HEADERS, body: JSON.stringify(payload) };
}
