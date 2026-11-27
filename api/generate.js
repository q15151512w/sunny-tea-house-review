// Vercel Serverless Function 适配层：前端唯一的模型出口。
// API 密钥只从服务端环境变量读取，绝不返回给客户端。

import { handleGenerate } from '../lib/handler.js';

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

export default async function handler(req, res) {
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');

  if (req.method !== 'POST') {
    res.statusCode = 405;
    return res.end(JSON.stringify({ ok: false, message: 'Method Not Allowed' }));
  }

  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || 'unknown';
  const { statusCode, payload } = await handleGenerate({ body: parseBody(req), ip });
  res.statusCode = statusCode;
  return res.end(JSON.stringify(payload));
}
