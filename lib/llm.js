// OpenAI 兼容的 Chat Completions 调用。默认指向 DeepSeek，可用环境变量切换任意兼容服务。

export function getLLMConfig() {
  const provider = (process.env.LLM_PROVIDER || 'deepseek').toLowerCase();
  const defaultBase = provider === 'openai' ? 'https://api.openai.com/v1' : 'https://api.deepseek.com';
  const baseUrl = (process.env.LLM_BASE_URL || defaultBase).replace(/\/+$/, '');
  const apiKey = process.env.LLM_API_KEY || process.env.DEEPSEEK_API_KEY || process.env.OPENAI_API_KEY || '';
  const model = process.env.LLM_MODEL || (provider === 'openai' ? 'gpt-4o-mini' : 'deepseek-chat');
  return { provider, baseUrl, apiKey, model };
}

function extractJSON(text) {
  const trimmed = String(text || '').trim();
  try {
    return JSON.parse(trimmed);
  } catch {}
  // 兼容模型偶尔包裹 ```json ... ``` 或前后带说明文字的情况
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    try {
      return JSON.parse(fenced[1].trim());
    } catch {}
  }
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(trimmed.slice(start, end + 1));
    } catch {}
  }
  throw new Error('模型返回的不是合法 JSON');
}

export async function chatJSON({ messages, temperature = 1.15, maxTokens = 700, timeoutMs = Number(process.env.LLM_TIMEOUT_MS || 25000) }) {
  const { baseUrl, apiKey, model } = getLLMConfig();
  if (!apiKey) throw new Error('未配置模型密钥（DEEPSEEK_API_KEY / LLM_API_KEY）');

  const doRequest = async (useJsonMode) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const body = {
        model,
        messages,
        temperature,
        max_tokens: maxTokens,
        stream: false,
      };
      if (useJsonMode) body.response_format = { type: 'json_object' };
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        const err = new Error(`模型接口 ${res.status}: ${errText.slice(0, 300)}`);
        err.status = res.status;
        throw err;
      }
      const data = await res.json();
      const content = data?.choices?.[0]?.message?.content;
      if (!content) throw new Error('模型返回内容为空');
      return content;
    } finally {
      clearTimeout(timer);
    }
  };

  let content;
  try {
    content = await doRequest(true);
  } catch (e) {
    // 部分兼容服务不支持 response_format：降级重试一次
    if (e.status === 400 || e.status === 422) {
      content = await doRequest(false);
    } else {
      throw e;
    }
  }
  return extractJSON(content);
}
