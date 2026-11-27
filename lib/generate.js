// 生成管线：组装提示词 → 调用模型 → 规范化 → 校验 → 带原因重试。
// 任何一次尝试都不会把未通过校验的内容返回给前端。

import { buildMessages, pickVariation, PROMPT_VERSION } from './prompts.js';
import { chatJSON, getLLMConfig } from './llm.js';
import { normalizeDraft, composeDraft, validateDraft, signatureOf } from './validate.js';
import { STORE } from './store.js';

// Netlify 同步函数默认 10 秒超时，部署时可把 LLM_MAX_ATTEMPTS 设为 3
const MAX_ATTEMPTS = Math.min(5, Math.max(1, Number(process.env.LLM_MAX_ATTEMPTS || 4)));

export async function generateDraft({ platform, drinks, tags, note, recent, temperature }) {
  const attempts = [];
  let feedback = [];
  // 作业要求：顾客什么都没选时，由程序挑一杯来写
  const autoPick = drinks.length === 0;
  const effectiveDrinks = autoPick ? [STORE.drinks[Math.floor(Math.random() * STORE.drinks.length)].id] : drinks;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const variation = pickVariation();
    const messages = buildMessages({
      platform,
      drinks: effectiveDrinks,
      tags,
      note,
      recent,
      variation,
      feedback,
      autoPick,
    });

    let raw;
    try {
      raw = await chatJSON({ messages, temperature: temperature ?? (platform === 'google' ? 1.0 : 1.15) });
    } catch (e) {
      attempts.push({ attempt, issues: [`调用失败：${e.message}`] });
      feedback = ['上一次生成失败，请重新输出完整的 JSON 对象。'];
      continue;
    }

    const draft = normalizeDraft(platform, raw);
    const issues = validateDraft(platform, draft, { drinks: effectiveDrinks, tags, note, recent });
    attempts.push({ attempt, issues, draft });

    if (issues.length === 0) {
      const { fullText, structured } = composeDraft(platform, draft);
      return {
        ok: true,
        platform,
        draft: structured,
        fullText,
        signature: signatureOf(platform, draft),
        meta: {
          model: getLLMConfig().model,
          promptVersion: PROMPT_VERSION,
          attempt,
          variation,
          autoPickedDrink: autoPick ? effectiveDrinks[0] : null,
        },
      };
    }
    feedback = issues;
  }

  return {
    ok: false,
    platform,
    message: '生成失败，请重试',
    attempts,
  };
}
