/* Sunny Tea House · 顾客端评价页
 * 交互逻辑 + 中英文界面切换。所有模型调用都走 POST /api/generate（密钥在服务端）。
 */

const DRINKS = [
  { id: 'brown_sugar', zh: '黑糖珍珠鲜奶', en: 'Brown sugar boba', emoji: '🧋' },
  { id: 'jasmine_latte', zh: '茉莉绿茶拿铁', en: 'Jasmine green tea latte', emoji: '🍵' },
  { id: 'mango_smoothie', zh: '芒果冰沙', en: 'Mango smoothie', emoji: '🥭' },
];

const TAGS = [
  { id: 'tasty', zh: '好喝', en: 'Tasty' },
  { id: 'not_too_sweet', zh: '不太甜', en: 'Not too sweet' },
  { id: 'fast_serving', zh: '出餐快', en: 'Quick service' },
  { id: 'clean', zh: '环境干净', en: 'Clean space' },
  { id: 'photo_worthy', zh: '适合拍照', en: 'Photo-worthy' },
  { id: 'will_return', zh: '会再来', en: 'Will come back' },
];

const I18N = {
  zh: {
    kicker: 'FRESHLY BREWED · SAN JOSE',
    nameZh: '阳光茶屋',
    greeting: '碰一下，说说这杯怎么样。',
    drinksTitle: '喝了什么',
    drinksHint: '最多选两杯 · 可以不选',
    tagsTitle: '感觉怎么样',
    tagsHint: '选几个词 · 可以不选',
    noteTitle: '想说的话',
    noteHint: '一句话就行 · 可以跳过',
    notePh: '比如：珍珠真的很 Q，甜度刚好…',
    platformTitle: '发到哪里',
    platformHint: '选择发布平台',
    generate: '帮我写一条',
    loading: '正在写…',
    fineprint: '草稿由 AI 根据店铺资料撰写 · 发布前请确认内容真实',
    resultTitle: '你的草稿',
    resultHint: '可以直接改，改满意了再发',
    regen: '换一篇',
    copy: '仅复制',
    copyOpenXhs: '复制并打开小红书',
    copyOpenGoogle: '复制并打开 Google',
    openApp: '直接打开小红书 App',
    openAppFail: '没能直接打开 App：草稿已复制，请手动打开小红书粘贴',
    retry: '再试一次',
    footer: '感谢你来喝一杯 · 你的真实评价对小店很重要',
    copied: '已复制，去粘贴发布吧',
    maxDrinks: '最多选两杯哦',
    errNetwork: '网络开小差了，请再试一次',
    attemptOne: '1 次通过',
    attemptN: '{n} 次尝试',
    platformDescXhs: '中文笔记 · 带话题标签',
    platformDescGoogle: '英文评价 · 3–5 句',
    langBtn: 'EN',
    msgRate: '请求太频繁，请稍后再试',
    msgFail: '生成失败，请重试',
  },
  en: {
    kicker: 'FRESHLY BREWED · SAN JOSE',
    nameZh: 'Milk tea · San Jose',
    greeting: 'Tap in — tell us how it tasted.',
    drinksTitle: 'What did you drink',
    drinksHint: 'Up to 2 · optional',
    tagsTitle: 'How was it',
    tagsHint: 'Pick a few · optional',
    noteTitle: 'Anything to add',
    noteHint: 'One line is enough · optional',
    notePh: 'e.g. The boba was perfectly chewy…',
    platformTitle: 'Post to',
    platformHint: 'Choose a platform',
    generate: 'Write it for me',
    loading: 'Writing…',
    fineprint: 'Drafted by AI from store info · please confirm before posting',
    resultTitle: 'Your draft',
    resultHint: 'Edit it until it sounds like you',
    regen: 'Another one',
    copy: 'Copy only',
    copyOpenXhs: 'Copy & open 小红书',
    copyOpenGoogle: 'Copy & open Google',
    openApp: 'Open the 小红书 app',
    openAppFail: 'Could not open the app — draft copied, open 小红书 and paste it',
    retry: 'Try again',
    footer: 'Thanks for stopping by · your honest words help our little shop',
    copied: 'Copied — paste and post',
    maxDrinks: 'Two drinks max',
    errNetwork: 'Network hiccup — please try again',
    attemptOne: 'passed first try',
    attemptN: '{n} attempts',
    platformDescXhs: 'Chinese post with hashtags',
    platformDescGoogle: 'English review · 3–5 sentences',
    langBtn: '中文',
    msgRate: 'Too many requests — please wait a moment',
    msgFail: 'Generation failed — please try again',
  },
};

const CONFIG = {
  googlePlaceId: '',
  googleMapsSearchQuery: 'Sunny Tea House, 123 Example Street, San Jose, CA 95112',
  xhsUrl: 'https://www.xiaohongshu.com',
};

const state = {
  lang: localStorage.getItem('sth_lang') === 'en' ? 'en' : 'zh',
  drinks: new Set(),
  tags: new Set(),
  note: '',
  platform: 'xhs',
  loading: false,
  recent: readRecent(),
};

const $ = (sel) => document.querySelector(sel);
const els = {
  drinkChips: $('#drinkChips'),
  tagChips: $('#tagChips'),
  noteInput: $('#noteInput'),
  noteCount: $('#noteCount'),
  platformCards: $('#platformCards'),
  generateBtn: $('#generateBtn'),
  btnLabel: document.querySelector('#generateBtn .btn-label'),
  resultCard: $('#resultCard'),
  draftBox: $('#draftBox'),
  draftCount: $('#draftCount'),
  attemptBadge: $('#attemptBadge'),
  openBtn: $('#openBtn'),
  openBtnLabel: $('#openBtnLabel'),
  openAppBtn: $('#openAppBtn'),
  regenBtn: $('#regenBtn'),
  copyBtn: $('#copyBtn'),
  errorBox: $('#errorBox'),
  errorText: $('#errorText'),
  retryBtn: $('#retryBtn'),
  langBtn: $('#langBtn'),
  toast: $('#toast'),
};

function t(key) {
  return I18N[state.lang][key] ?? key;
}

function readRecent() {
  try {
    const raw = JSON.parse(localStorage.getItem('sth_recent') || '[]');
    return Array.isArray(raw) ? raw.filter((x) => typeof x === 'string').slice(-8) : [];
  } catch {
    return [];
  }
}

function saveRecent(sig) {
  if (!sig) return;
  state.recent = [...state.recent, sig].slice(-8);
  try {
    localStorage.setItem('sth_recent', JSON.stringify(state.recent));
  } catch {}
}

function toast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('show');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => els.toast.classList.remove('show'), 2200);
}

/* ---------- 渲染 ---------- */

function renderChips() {
  els.drinkChips.innerHTML = '';
  for (const d of DRINKS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.setAttribute('aria-pressed', String(state.drinks.has(d.id)));
    btn.innerHTML = `<span class="emoji" aria-hidden="true">${d.emoji}</span>${d[state.lang]}`;
    btn.addEventListener('click', () => {
      if (state.drinks.has(d.id)) state.drinks.delete(d.id);
      else {
        if (state.drinks.size >= 2) {
          toast(t('maxDrinks'));
          return;
        }
        state.drinks.add(d.id);
      }
      btn.setAttribute('aria-pressed', String(state.drinks.has(d.id)));
    });
    els.drinkChips.appendChild(btn);
  }

  els.tagChips.innerHTML = '';
  for (const tag of TAGS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.setAttribute('aria-pressed', String(state.tags.has(tag.id)));
    btn.textContent = tag[state.lang];
    btn.addEventListener('click', () => {
      if (state.tags.has(tag.id)) state.tags.delete(tag.id);
      else state.tags.add(tag.id);
      btn.setAttribute('aria-pressed', String(state.tags.has(tag.id)));
    });
    els.tagChips.appendChild(btn);
  }
}

function renderPlatforms() {
  els.platformCards.innerHTML = '';
  const items = [
    { id: 'xhs', icon: '📕', name: state.lang === 'zh' ? '小红书' : '小红书 (RED)', desc: t('platformDescXhs') },
    { id: 'google', icon: 'G', name: 'Google', desc: t('platformDescGoogle') },
  ];
  for (const item of items) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'platform';
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(state.platform === item.id));
    btn.dataset.platform = item.id;
    btn.innerHTML = `<span class="p-icon" aria-hidden="true">${item.icon}</span><b>${item.name}</b><small>${item.desc}</small>`;
    btn.addEventListener('click', () => {
      state.platform = item.id;
      renderPlatforms();
      updateOpenLabel();
    });
    els.platformCards.appendChild(btn);
  }
}

function isMobile() {
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

function updateOpenLabel() {
  els.openBtnLabel.textContent = state.platform === 'xhs' ? t('copyOpenXhs') : t('copyOpenGoogle');
  els.openAppBtn.classList.toggle('hidden', !(state.platform === 'xhs' && isMobile()));
}

function applyI18n() {
  document.documentElement.lang = state.lang === 'zh' ? 'zh-CN' : 'en';
  els.langBtn.textContent = t('langBtn');
  els.langBtn.setAttribute('aria-label', state.lang === 'zh' ? 'Switch to English' : '切换为中文');
  document.title = state.lang === 'zh' ? 'Sunny Tea House · 说说这杯怎么样' : 'Sunny Tea House · Tell us how it tasted';
  for (const node of document.querySelectorAll('[data-i18n]')) {
    const key = node.dataset.i18n;
    if (I18N[state.lang][key]) node.textContent = t(key);
  }
  for (const node of document.querySelectorAll('[data-i18n-ph]')) {
    node.placeholder = t(node.dataset.i18nPh);
  }
  updateOpenLabel();
}

/* ---------- 生成 ---------- */

function setLoading(on) {
  state.loading = on;
  els.generateBtn.classList.toggle('loading', on);
  els.generateBtn.disabled = on;
  els.regenBtn.disabled = on;
  els.btnLabel.textContent = on ? t('loading') : t('generate');
}

function showError(message) {
  els.errorText.textContent = message;
  els.errorBox.classList.remove('hidden');
}

function hideError() {
  els.errorBox.classList.add('hidden');
}

function mapServerMessage(msg) {
  if (!msg) return t('msgFail');
  if (msg.includes('频繁') || /too many/i.test(msg)) return t('msgRate');
  if (msg.includes('生成失败')) return t('msgFail');
  return state.lang === 'zh' ? msg : t('msgFail');
}

async function requestDraft() {
  const payload = {
    platform: state.platform,
    drinks: [...state.drinks],
    tags: [...state.tags],
    note: state.note,
    recent: state.recent,
  };
  const res = await fetch('/api/generate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {}
  if (!data) throw new Error(t('errNetwork'));
  if (!data.ok) {
    throw new Error(mapServerMessage(data.message));
  }
  return data;
}

async function generate() {
  if (state.loading) return;
  hideError();
  setLoading(true);
  try {
    const data = await requestDraft();
    showResult(data);
  } catch (e) {
    showError(e.message || t('errNetwork'));
  } finally {
    setLoading(false);
  }
}

function autosizeDraft() {
  const el = els.draftBox;
  el.style.height = 'auto';
  el.style.height = `${Math.max(el.scrollHeight + 2, 300)}px`;
}

function showResult(data) {
  els.resultCard.classList.remove('hidden');
  els.draftBox.value = data.fullText;
  autosizeDraft();
  updateDraftCount();
  const attempt = data.meta?.attempt || 1;
  const model = data.meta?.model || 'AI';
  const attemptText = attempt === 1 ? t('attemptOne') : t('attemptN').replace('{n}', attempt);
  els.attemptBadge.textContent = `${model} · ${attemptText}`;
  els.attemptBadge.title = `prompt ${data.meta?.promptVersion || ''}`;
  saveRecent(data.signature);
  updateOpenLabel();
  els.resultCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function updateDraftCount() {
  const text = els.draftBox.value || '';
  const chars = [...text].length;
  els.draftCount.textContent = state.lang === 'zh' ? `${chars} 字` : `${chars} chars`;
}

/* ---------- 复制 / 打开 ---------- */

async function copyDraft() {
  const text = els.draftBox.value || '';
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    els.draftBox.focus();
    els.draftBox.select();
    document.execCommand('copy');
    window.getSelection()?.removeAllRanges();
  }
  toast(t('copied'));
}

function platformUrl() {
  if (state.platform === 'xhs') return CONFIG.xhsUrl;
  if (CONFIG.googlePlaceId) {
    return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(CONFIG.googlePlaceId)}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(CONFIG.googleMapsSearchQuery)}`;
}

function copyDraftSync() {
  const ta = document.createElement('textarea');
  ta.value = els.draftBox.value || '';
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.top = '0';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, ta.value.length);
  try {
    document.execCommand('copy');
  } catch {}
  ta.remove();
  toast(t('copied'));
}

// 直接唤起小红书 App：Android 用 intent，iOS 用 scheme；失败时由系统/浏览器回落
function openXhsApp() {
  const fallback = encodeURIComponent(CONFIG.xhsUrl || 'https://www.xiaohongshu.com');
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) {
    window.location.href =
      `intent://home#Intent;scheme=xhsdiscover;package=com.xingin.xhs;` +
      `action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;` +
      `S.browser_fallback_url=${fallback};end`;
  } else if (/iPhone|iPad|iPod/i.test(ua)) {
    window.location.href = 'xhsdiscover://home';
  } else {
    toast(t('openAppFail'));
    return;
  }
  // 1.5 秒后页面还在前台 → 说明没拉起 App，明确告诉用户下一步
  setTimeout(() => {
    if (!document.hidden) toast(t('openAppFail'));
  }, 1500);
}

async function copyAndOpen() {
  // 先开窗口再写剪贴板：避免 await 之后被浏览器拦截弹窗
  const w = window.open(platformUrl(), '_blank', 'noopener');
  if (!w) toast(state.lang === 'zh' ? '请允许弹出窗口后再试' : 'Please allow pop-ups and try again');
  await copyDraft();
}

/* ---------- 启动 ---------- */

function bindEvents() {
  els.noteInput.addEventListener('input', () => {
    state.note = els.noteInput.value;
    els.noteCount.textContent = `${[...state.note].length}/200`;
  });
  els.generateBtn.addEventListener('click', generate);
  els.retryBtn.addEventListener('click', generate);
  els.regenBtn.addEventListener('click', generate);
  els.copyBtn.addEventListener('click', copyDraft);
  els.openBtn.addEventListener('click', copyAndOpen);
  els.openAppBtn.addEventListener('click', () => {
    // 同步复制 + 同步跳转：都在用户手势内完成，避免 intent 被浏览器拦截、剪贴板被跳转取消
    copyDraftSync();
    openXhsApp();
  });
  els.draftBox.addEventListener('input', () => {
    updateDraftCount();
    autosizeDraft();
  });
  els.langBtn.addEventListener('click', () => {
    state.lang = state.lang === 'zh' ? 'en' : 'zh';
    localStorage.setItem('sth_lang', state.lang);
    applyI18n();
    renderChips();
    renderPlatforms();
    updateDraftCount();
    els.btnLabel.textContent = state.loading ? t('loading') : t('generate');
  });
}

async function loadConfig() {
  try {
    const res = await fetch('config.json', { cache: 'no-store' });
    if (res.ok) Object.assign(CONFIG, await res.json());
  } catch {}
}

async function init() {
  await loadConfig();
  bindEvents();
  applyI18n();
  renderChips();
  renderPlatforms();
  updateOpenLabel();
}

init();
