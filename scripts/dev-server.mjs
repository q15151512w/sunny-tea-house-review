// 零依赖本地开发服务器：静态文件 + /api/generate（与 Vercel Function 同一入口）。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadLocalEnv } from '../lib/env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 3000);

loadLocalEnv(ROOT);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.md': 'text/markdown; charset=utf-8',
  '.woff2': 'font/woff2',
};

const BLOCKED_DIRS = ['api', 'lib', 'scripts', 'node_modules', '.git', '.vercel'];

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/') rel = '/index.html';
  const seg = rel.split('/').filter(Boolean);
  if (seg.some((s) => s.startsWith('.')) || BLOCKED_DIRS.includes(seg[0] || '')) {
    res.statusCode = 404;
    return res.end('Not Found');
  }
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT)) {
    res.statusCode = 403;
    return res.end('Forbidden');
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.statusCode = 404;
      return res.end('Not Found');
    }
    res.setHeader('content-type', MIME[path.extname(file)] || 'application/octet-stream');
    res.setHeader('cache-control', 'no-store');
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === '/api/generate') {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString('utf8');
    let body = {};
    try {
      body = raw ? JSON.parse(raw) : {};
    } catch {
      res.statusCode = 400;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      return res.end(JSON.stringify({ ok: false, message: '请求体不是合法 JSON' }));
    }
    req.body = body;
    // Vercel handler 的响应接口兼容层
    res.setHeader = res.setHeader.bind(res);
    try {
      const mod = await import(pathToFileURL(path.join(ROOT, 'api/generate.js')).href);
      await mod.default(req, res);
    } catch (e) {
      console.error(e);
      if (!res.writableEnded) {
        res.statusCode = 500;
        res.setHeader('content-type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, message: '服务器内部错误' }));
      }
    }
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    return res.end('Method Not Allowed');
  }
  serveStatic(req, res, url.pathname);
});

server.listen(PORT, () => {
  const key = process.env.LLM_API_KEY || process.env.DEEPSEEK_API_KEY || process.env.OPENAI_API_KEY;
  console.log(`\n  Sunny Tea House dev server: http://localhost:${PORT}`);
  console.log(`  模型密钥：${key ? '已配置' : '未配置（请在 .env.local 填入 DEEPSEEK_API_KEY）'}\n`);
});
