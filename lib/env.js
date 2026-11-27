// 本地开发用：读取 .env / .env.local（Vercel 上由平台注入环境变量，无需此文件）。
import fs from 'node:fs';
import path from 'node:path';

let loaded = false;

export function loadLocalEnv(root = process.cwd()) {
  if (loaded) return;
  loaded = true;
  for (const name of ['.env', '.env.local']) {
    const file = path.join(root, name);
    let text;
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    for (const line of text.split(/\r?\n/)) {
      const t = line.trim();
      if (!t || t.startsWith('#')) continue;
      const eq = t.indexOf('=');
      if (eq <= 0) continue;
      const key = t.slice(0, eq).trim();
      let value = t.slice(eq + 1).trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env) || !process.env[key]) process.env[key] = value;
    }
  }
}
