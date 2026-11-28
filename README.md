# Sunny Tea House · 顾客端评价页

碰一下（Ezgo AI）AI 应用工程师实操作业。顾客碰一下台牌打开本页，选几样（也可以什么都不选），AI 写出一条**不用改就能发**的小红书笔记或 Google 评价草稿，顾客可编辑、一键复制并跳转对应平台。

**在线体验：https://sunny-tea-house-review.netlify.app**

- 代码仓库：https://github.com/q15151512w/sunny-tea-house-review

- **功能清单（逐项验收）**：[`docs/FEATURES.md`](docs/FEATURES.md)
- 前后端讲解：[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)（每个文件在做什么、一次请求的完整流程）
- 设计文档：[`docs/DESIGN.md`](docs/DESIGN.md)
- 提示词全文：[`docs/PROMPTS.md`](docs/PROMPTS.md)
- 自测表（5 种输入 × 5 篇 = 25 篇）：[`docs/SELF_TEST.md`](docs/SELF_TEST.md)

---

## 技术栈

- **前端**：原生 HTML / CSS / JS，零框架、零构建，移动端优先
- **后端**：Serverless Function（Node.js，零第三方依赖；Vercel / Netlify 双适配，当前部署在 Netlify），唯一模型出口
- **模型**：默认 DeepSeek `deepseek-chat`，任何 OpenAI 兼容接口均可通过环境变量切换
- **校验**：服务端程序化校验（格式 / 事实边界 / 顾客保真 / 避重）+ 带原因重试（本地最多 4 次，线上 3 次）

## 本地运行

需要 Node.js ≥ 18（推荐 20+）。

```bash
# 1. 配置密钥（只放本地文件，不要提交到仓库）
cp .env.example .env.local
# 编辑 .env.local，填入 DEEPSEEK_API_KEY

# 2. 启动（零依赖，无需 npm install）
npm run dev
# 打开 http://localhost:3000
# 如果 3000 被占用：PORT=3100 npm run dev
```

> 自测脚本默认打本地接口 `http://localhost:3000`，换端口时用 `npm run selftest:http -- --base http://localhost:3100`。

`.env.local` 示例：

```bash
DEEPSEEK_API_KEY=sk-xxxx
# 可选：切换模型 / 供应商（任何 OpenAI 兼容 endpoint）
# LLM_PROVIDER=openai
# LLM_BASE_URL=https://api.openai.com/v1
# LLM_MODEL=gpt-4o-mini
# LLM_API_KEY=sk-xxxx
```

## 部署

两份适配层共用同一个 `lib/handler.js`，部署到哪个平台都行。

### Netlify（推荐 · 当前测试链接用的这个）

```bash
npm i -g netlify-cli
netlify login
netlify sites:create --name sunny-tea-house-review
netlify env:set DEEPSEEK_API_KEY sk-xxxx --context production
netlify env:set LLM_MAX_ATTEMPTS 3 --context production   # 同步函数默认 10s 超时
netlify deploy --prod
```

配置见 `netlify.toml`：静态目录为仓库根，`/api/generate` 转发到 `netlify/functions/generate`。

> Netlify 同步函数默认 10 秒超时，所以线上把重试上限调到 3 次（本地/其他平台默认 4 次）。

### Node 常驻进程（Render / VPS）

前端静态文件与 `/api/generate` 由**同一个 Node 进程**提供，不需要 Serverless：

```bash
npm start            # 默认 3000 端口；PORT=3100 npm start 可改
```

- **Render**：仓库根已带 `render.yaml`。在 Render 用 GitHub 登录 → New Web Service → 选择本仓库，平台会自动识别启动命令 `node scripts/dev-server.mjs`；在环境变量里填 `DEEPSEEK_API_KEY` 即可。免费实例空闲会休眠，冷启动约 30 秒。
- **任意 VPS**：`git clone` 后 `DEEPSEEK_API_KEY=... npm start`，前面挂 Nginx/Caddy 做 HTTPS 反向代理。

### Vercel（备选）

```bash
npm i -g vercel
vercel            # 首次部署
```

在 Vercel 项目 **Settings → Environment Variables** 添加：

| 变量 | 必填 | 说明 |
|---|---|---|
| `DEEPSEEK_API_KEY` | 是 | 默认供应商密钥 |
| `LLM_BASE_URL` | 否 | 自定义 OpenAI 兼容 endpoint |
| `LLM_MODEL` | 否 | 默认 `deepseek-chat` |
| `LLM_API_KEY` | 否 | 优先于 `DEEPSEEK_API_KEY` |

核心逻辑在 `lib/`，只依赖 Node 标准 API；目前已验证 Vercel 与 Netlify 两种部署，其他平台需要另写一层薄适配（未验证）。

> **密钥安全**：前端代码中不存在任何密钥；所有模型调用经由 `POST /api/generate`，密钥只从服务端环境变量读取。
> 仓库、文档、截图里都只有 `sk-xxxx` 占位符；本地 `.env*` 与 `.netlify-token` 均已被 `.gitignore` 忽略。
> 如果部署时终端的命令回显过真实密钥，建议立即在 DeepSeek 控制台轮换（删除旧 key → 新建 → `netlify env:set` 后重新部署）。

## 配置 Place ID

`config.json`：

```json
{
  "googlePlaceId": "",
  "googleMapsSearchQuery": "Sunny Tea House, 123 Example Street, San Jose, CA 95112",
  "xhsUrl": "https://creator.xiaohongshu.com/publish/publish"
}
```

- `googlePlaceId` 为空时，「打开 Google」自动降级为地图搜索链接；配置后打开的是该店的「写评价」弹窗；
- `xhsUrl` 默认指向小红书官方**网页发布页**（`creator.xiaohongshu.com/publish/publish`，电脑端粘贴即可发布）；改回 `https://www.xiaohongshu.com` 即为作业原文给的首页链接；
- 测试跳转可填入任意真实店铺的 Place ID（在 [Google Place ID 查找工具](https://developers.google.com/maps/documentation/places/web-service/place-id) 搜店名可查），**不要实际发布评价**。

### 跳转测试记录

| 设备 / 浏览器 | Place ID | 表现 |
|---|---|---|
| 未配置 Place ID（默认） | — | 自动降级为 Google 地图搜索链接（逻辑已实现并上线） |
| Android 手机（已装小红书） | — | 点「复制并打开小红书」打开官方网页发布页；移动端页面自身引导下载 App，网页内「打开 App」回落到应用宝（渠道包 App Links 未匹配） |
| Android 手机（尝试直接唤起） | — | intent:// 与 xhsdiscover:// 均未拉起 App（应用宝渠道包未注册唤起协议）；已移除该入口，回退为「复制 + 手动打开 App 粘贴」 |
| 手机 + 真实 Place ID | 未测 | 需在手机上验证 writereview 跳转（只验证，不发布评价） |

## 用了哪个模型 & 为什么

默认 **DeepSeek `deepseek-chat`**：中文口语化表达自然、价格低（单次生成约 ¥0.002～0.004），支持 JSON 输出模式。通过 `LLM_BASE_URL` / `LLM_MODEL` 可无缝切换 OpenAI 或任意兼容接口，提示词不依赖特定模型。

## 提示词思路（详见 `docs/PROMPTS.md`）

1. **客观事实白名单**：店铺资料作为唯一事实来源，价格/分量/排队/停车/营业时间禁止编造；
2. **顾客输入保真**：选了哪杯写哪杯、选了什么标签体现什么感受、写了什么必须保留（不满只缓和、不删除不放大）；
3. **随机写作变量**：场景/同伴/开头/结尾/语气/附加约束 + 正文版式（分段/标题句式/emoji 分布）每篇重抽，解决「不能雷同」；
4. **结构化输出**：强制 JSON（标题/正文/标签），让校验器和前端渲染都有稳定结构；
5. **校验回灌**：不通过时把具体问题写回提示词重试，而不是盲目重来。

## 校验与重试（「怎么证明能直接发」）

`lib/validate.js` 实现平台格式、事实边界、顾客保真、避重四类检查（完整清单见 `docs/DESIGN.md` §5）。生成管线：**校验不通过 → 回灌问题 → 重抽写作变量重试（本地最多 4 次、线上 3 次） → 仍失败则明确提示「生成失败，请重试」，绝不返回空稿或半截稿。**

两个确定性兜底（不改语义）：小红书正文缺 emoji 时自动补一个；地址与话题标签由程序统一拼接。

## 自动化测试

```bash
npm test    # 20 个校验器 / 提示词单元测试，不需要密钥、不联网
```

覆盖：事实边界（价格/分量/排队/停车/营业时间）、不满不放大、出餐快×等待的矛盾、顾客原文保真（覆盖度 + 数字保留）、饮品数量、小红书格式（标签数/emoji/Markdown）、Google 格式（纯英文/句数）、避重、规范化、提示词关键约束。

## 自测复现

```bash
npm run selftest                 # 直接跑生成管线（与线上同一份代码），约 1.5 分钟
npm run selftest:http            # 也可以打本地 HTTP 接口
```

脚本会把原始结果写到本地 `docs/self-test-results.md`（已 gitignore，不随仓库发布），人工审阅后的交付版本见 `docs/SELF_TEST.md`。

## 已知问题

1. 事实校验基于主题词表，是保守护栏，无法判断「口吻是否夸张」，需人工抽检；分量类表述（如「杯子再大一点」）、等待类措辞（如「没站一会儿」「干坐着等」）已在 v1.2 补进规则，但同义改写仍可能漏检；
2. 顾客提了等待时，模型偶尔仍会补充顾客没说的细节（如「傍晚人不少」）或加评价（「有点烦」），提示词已明确禁止，但校验器无法穷举；最新自测 21/25 可直接发，4 篇小改都逐条列在自测表里；
3. 保真检查用字二元组覆盖率（阈值 0.4），轻微改写可能漏检；
4. 「门店优点四项全列」已由校验器拦截（顾客自己选了对应标签的不算），但识别依赖词表，换个说法可能漏检；
5. 话题标签偶发把地点写错（自测中出现过 `#桑尼维尔奶茶`，店其实在圣何塞）；
6. Google `writereview` 链接非官方格式，不同手机表现不同，已做降级方案；
7. 限流为单实例内存级，仅作成本兜底；
8. 未对用户输入做 prompt injection 防护（输出仍会经过事实与格式校验，影响有限）；
9. 计划内的功能均已完成；仍有两个未验证项——Google Place ID 真机跳转（测试网络无法访问 Google）与小红书 App 唤起（平台限制），原因见上文。

## 成本控制

- 模型选便宜档（deepseek-chat），`max_tokens` 700；
- 自测中 17/25 一次通过，其余 1~3 次重试后通过；重试上限本地 4 次、线上 3 次；
- 服务端按 IP 限流 20 次/分钟；
- 前端不轮询、不自动重试，仅用户点击触发。

## 目录结构

```
.
├── index.html            # 页面
├── styles.css            # 样式（移动端优先）
├── app.js                # 交互逻辑 + 中英界面切换
├── config.json           # Place ID / 小红书链接（可配置）
├── api/generate.js       # Vercel 适配层（唯一模型出口）
├── netlify/functions/
│   └── generate.mjs      # Netlify 适配层（共用 lib/handler.js）
├── netlify.toml          # 静态目录 + /api/generate 转发
├── lib/
│   ├── handler.js        # 平台无关的请求处理（Vercel/Netlify 共用）
│   ├── store.js          # 店铺资料（唯一事实来源）
│   ├── prompts.js        # 提示词构建 + 随机写作变量
│   ├── llm.js            # OpenAI 兼容调用
│   ├── validate.js       # 校验规则
│   ├── generate.js       # 生成管线（校验 + 重试）
│   └── env.js            # 本地 .env 加载
├── scripts/
│   ├── dev-server.mjs    # 零依赖本地服务器
│   └── selftest.mjs      # 25 篇自测脚本
├── tests/
│   └── validate.test.mjs # 校验器 / 提示词单元测试（npm test）
├── docs/                 # 设计 / 提示词 / 自测 / 功能清单 / 前后端讲解
├── vercel.json
└── .env.example
```
