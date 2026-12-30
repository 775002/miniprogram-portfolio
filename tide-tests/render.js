/**
 * 潮间 TIDELINE · 预览板生成
 * 用真实 WXML 模板 + WXSS + 本地接口数据，渲染出 16 屏静态 HTML。
 * 仅用于预览：Canvas 用同模型生成的 images/tide/*.png 代替（真机由 common/chart.js 现画）。
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', 'tide-miniprogram');
const IMG = 'file://' + ROOT + '/images';
const OUT = path.join(__dirname, '..', '潮间TIDELINE-预览.html');

const mem = {};
const fakeCtx = new Proxy({}, {
  get: (t, k) => {
    if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
    if (k === 'measureText') return () => ({ width: 12 });
    return k in t ? t[k] : () => {};
  },
  set: (t, k, v) => { t[k] = v; return true; }
});
const fakeCanvas = { width: 375, height: 260, getContext: () => fakeCtx };
global.wx = {
  getStorageSync: (k) => (k in mem ? mem[k] : ''),
  setStorageSync: (k, v) => { mem[k] = JSON.parse(JSON.stringify(v)); },
  removeStorageSync: (k) => { delete mem[k]; },
  showToast: () => {},
  showModal: (o) => { if (o && o.success) o.success({ confirm: true, cancel: false }); },
  setNavigationBarColor: () => {}, setBackgroundColor: () => {}, setNavigationBarTitle: () => {},
  navigateTo: () => {}, redirectTo: () => {}, switchTab: () => {}, navigateBack: () => {},
  vibrateShort: () => {}, stopPullDownRefresh: () => {},
  getWindowInfo: () => ({ windowWidth: 375, windowHeight: 812, pixelRatio: 2 }),
  getSystemInfoSync: () => ({ windowWidth: 375, windowHeight: 812, pixelRatio: 2 }),
  createSelectorQuery: () => {
    const q = {
      _sel: '',
      select(sel) { q._sel = sel; return q; },
      boundingClientRect(cb) {
        const r = q._sel === '#hero' ? { left: 16, top: 78, width: 343, height: 300 } : { left: 16, top: 300, width: 343, height: 260 };
        if (cb) cb(r);
        return q;
      },
      fields() { return q; },
      exec(cb) { if (cb) cb([{ node: fakeCanvas, width: 343, height: 132 }]); }
    };
    return q;
  }
};
let def = null, compDef = null;
global.Page = (d) => { def = d; };
global.Component = (d) => { compDef = d; };
global.getApp = () => ({ globalData: { clockOffset: Date.parse('2026-12-25T12:38:00+08:00') - Date.now() } });
global.getCurrentPages = () => [];

const store = require(path.join(ROOT, 'common/store.js'));
const api = require(path.join(ROOT, 'common/api.js'));
api.CONFIG.latency = 1;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function instantiate(file) {
  def = null;
  delete require.cache[require.resolve(file)];
  require(file);
  const inst = Object.create(def);
  inst.data = JSON.parse(JSON.stringify(def.data || {}));
  inst.setData = function (patch, cb) {
    Object.keys(patch).forEach((k) => {
      const parts = k.replace(/\[(\d+)\]/g, '.$1').split('.');
      let cur = inst.data;
      for (let i = 0; i < parts.length - 1; i++) {
        if (cur[parts[i]] == null || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
        cur = cur[parts[i]];
      }
      cur[parts[parts.length - 1]] = patch[k];
    });
    if (cb) cb();
  };
  inst.createSelectorQuery = () => wx.createSelectorQuery();
  inst._barData = {};
  inst.getTabBar = () => ({ setData: (p) => Object.assign(inst._barData, p) });
  return inst;
}

/* ---------------- WXML 解析 ---------------- */
const VOID = new Set(['image', 'input', 'canvas', 'br', 'hr', 'img', 'wxs']);
function parseWxml(src) {
  src = src.replace(/<!--[\s\S]*?-->/g, '');
  const root = { tag: 'root', attrs: {}, children: [] };
  const stack = [root];
  let i = 0, buf = '';
  const flush = () => { if (buf) { stack[stack.length - 1].children.push({ text: buf }); buf = ''; } };
  while (i < src.length) {
    if (src.startsWith('{{', i)) {
      const j = src.indexOf('}}', i + 2);
      if (j < 0) { buf += src.slice(i); break; }
      buf += src.slice(i, j + 2); i = j + 2; continue;
    }
    if (src[i] === '<') {
      flush();
      if (src.startsWith('</', i)) {
        const j = src.indexOf('>', i);
        const tag = src.slice(i + 2, j).trim();
        if (VOID.has(tag)) { i = j + 1; continue; }
        while (stack.length > 1) { const t = stack.pop(); if (t.tag === tag) break; }
        i = j + 1; continue;
      }
      let j = i + 1, q = null;
      while (j < src.length) {
        const c = src[j];
        if (q) { if (c === q) q = null; }
        else if (c === '"' || c === "'") q = c;
        else if (c === '>') break;
        j++;
      }
      let inner = src.slice(i + 1, j);
      let self = /\/\s*$/.test(inner);
      if (self) inner = inner.replace(/\/\s*$/, '');
      const m = inner.match(/^([\w-]+)/);
      if (!m) { i = j + 1; continue; }
      const tag = m[1];
      const attrs = {};
      const re = /([\w:-]+)(?:\s*=\s*"([^"]*)")?/g;
      let a;
      const rest = inner.slice(tag.length);
      while ((a = re.exec(rest))) attrs[a[1]] = a[2] !== undefined ? a[2] : '';
      const node = { tag, attrs, children: [] };
      stack[stack.length - 1].children.push(node);
      if (!self && !VOID.has(tag)) stack.push(node);
      i = j + 1; continue;
    }
    buf += src[i++];
  }
  return root.children;
}
function evalExpr(expr, scope) {
  try { return Function('__s', 'with(__s){ return (' + expr + '); }')(scope); }
  catch (e) { return undefined; }
}
function interp(str, scope) {
  if (str.indexOf('{{') < 0) return str;
  return str.replace(/\{\{([\s\S]*?)\}\}/g, (_, ex) => {
    const v = evalExpr(ex, scope);
    return v === undefined || v === null ? '' : String(v);
  });
}
function evalAttr(raw, scope) {
  if (raw == null) return '';
  const m = raw.match(/^\s*\{\{([\s\S]*?)\}\}\s*$/);
  if (m) return evalExpr(m[1], scope);
  return interp(raw, scope);
}
function truthy(v) { return !!v && v !== 'false'; }
const tplCache = {};
function tpl(rel) {
  if (!tplCache[rel]) tplCache[rel] = parseWxml(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
  return tplCache[rel];
}
function imgSrc(src) {
  if (!src) return '';
  if (src.indexOf('/images/') === 0) return IMG + src.slice(7);
  return src;
}
const DOCK_LIST = [
  { pagePath: '/pages/index/index', text: '潮汐', icon: 'tide' },
  { pagePath: '/pages/atlas/atlas', text: '图鉴', icon: 'atlas' },
  { pagePath: '/pages/shore/shore', text: '赶海', icon: 'shore' },
  { pagePath: '/pages/journal/journal', text: '手账', icon: 'journal' },
  { pagePath: '/pages/profile/profile', text: '我的', icon: 'me' }
];

function renderOne(n, scope, out, ctx) {
  const a = n.attrs;
  const tag = n.tag;
  if (tag === 'block') { renderNodes(n.children, scope, out, ctx); return; }
  if (tag === 'tide-bg') {
    out.push('<div class="tb-root">');
    renderNodes(tpl('components/tide-bg/tide-bg.wxml'), { calm: !!scope.calm }, out, ctx);
    out.push('</div>');
    return;
  }
  const cls = a.class !== undefined ? interp(a.class, scope) : '';
  if (tag === 'image') {
    const src = imgSrc(interp(a.src || '', scope));
    const mode = a.mode || 'scaleToFill';
    const fit = mode === 'aspectFit' ? 'contain' : (mode === 'widthFix' ? 'cover' : 'cover');
    out.push('<img class="' + cls + '" src="' + src + '" style="object-fit:' + fit + '" />');
    return;
  }
  if (tag === 'canvas') {
    const im = imgSrc(interp(a['data-img'] || '', scope));
    out.push('<img class="' + cls + ' wx-canvas" src="' + im + '" style="display:block;width:100%;height:100%;object-fit:fill" />');
    return;
  }
  if (tag === 'input') {
    const val = interp(a.value || '', scope);
    const ph = interp(a.placeholder || '', scope);
    const phCls = a['placeholder-class'] || '';
    out.push('<div class="' + cls + ' wx-input ' + (val ? '' : ('is-ph ' + phCls)) + '">' + (val || ph) + '</div>');
    return;
  }
  if (tag === 'textarea') {
    const val = interp(a.value || '', scope);
    const ph = interp(a.placeholder || '', scope);
    const phCls = a['placeholder-class'] || '';
    out.push('<div class="' + cls + ' wx-textarea ' + (val ? '' : ('is-ph ' + phCls)) + '">' + (val || ph) + '</div>');
    return;
  }
  if (tag === 'text') {
    out.push('<text class="' + cls + '">');
    renderNodes(n.children, scope, out, ctx);
    out.push('</text>');
    return;
  }
  if (tag === 'picker' || tag === 'button' || tag === 'scroll-view') {
    const style = a.style !== undefined ? interp(a.style, scope) : '';
    out.push('<div class="' + cls + (tag === 'scroll-view' ? ' wx-sv' : '') + '"' + (style ? ' style="' + style + '"' : '') + '>');
    renderNodes(n.children, scope, out, ctx);
    out.push('</div>');
    return;
  }
  const style = a.style !== undefined ? interp(a.style, scope) : '';
  out.push('<div class="' + cls + '"' + (style ? ' style="' + style + '"' : '') + '>');
  renderNodes(n.children, scope, out, ctx);
  out.push('</div>');
}

function renderNodes(nodes, scope, out, ctx) {
  let chain = null;
  for (const n of nodes) {
    if (n.text !== undefined) {
      const t = interp(n.text, scope);
      if (t.trim()) { out.push(t); chain = null; }
      continue;
    }
    const a = n.attrs;
    if ('wx:if' in a) {
      chain = truthy(evalAttr(a['wx:if'], scope));
      if (!chain) continue;
    } else if ('wx:elif' in a) {
      if (chain === true) continue;
      chain = truthy(evalAttr(a['wx:elif'], scope));
      if (!chain) continue;
    } else if ('wx:else' in a) {
      if (chain === true) continue;
      chain = true;
    } else {
      chain = null;
    }
    if (a['wx:for'] !== undefined) {
      const arr = evalAttr(a['wx:for'], scope);
      if (!Array.isArray(arr)) continue;
      const itemName = a['wx:for-item'] || 'item';
      const idxName = a['wx:for-index'] || 'index';
      arr.forEach((it, i) => {
        const s = Object.assign({}, scope);
        s[itemName] = it; s[idxName] = i;
        renderOne(n, s, out, ctx);
      });
      continue;
    }
    renderOne(n, scope, out, ctx);
  }
}
function renderPage(wxmlRel, data) {
  const out = [];
  renderNodes(tpl(wxmlRel), data, out, {});
  return out.join('');
}

/* ---------------- WXSS ---------------- */
function rpx2px(css) {
  return css.replace(/(-?\d*\.?\d+)rpx/g, (m, v) => {
    const n = parseFloat(v) / 2;
    return (Math.round(n * 1000) / 1000) + 'px';
  });
}
function prepCss(css, base) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  css = rpx2px(css);
  css = css.replace(/env\(safe-area-inset-bottom\)/g, '0px');
  css = css.replace(/url\(\/images\//g, 'url(' + IMG + '/');
  css = css.replace(/100vh/g, '812px');
  if (base) css = css.replace(/(^|\})\s*page\s*\{/g, (m, p1) => p1 + '\n.phone {');
  return css;
}
function chunks(css) {
  const out = []; let buf = '', depth = 0;
  for (const ch of css) {
    buf += ch;
    if (ch === '{') depth++;
    else if (ch === '}') { depth--; if (depth === 0) { out.push(buf); buf = ''; } }
  }
  if (buf.trim()) out.push(buf);
  return out;
}
function scopeCss(css, sel) {
  const res = [];
  for (const c of chunks(css)) {
    const s = c.trim(); if (!s) continue;
    const bi = s.indexOf('{');
    const head = s.slice(0, bi).trim();
    const body = s.slice(bi);
    if (!head || head.startsWith('@') || head.startsWith('from') || head.startsWith('to') || /%$/.test(head)) { res.push(c); continue; }
    const parts = head.split(',').map((p) => p.trim()).filter(Boolean);
    res.push(parts.map((p) => sel + ' ' + p).join(', ') + body);
  }
  return res.join('\n');
}

/* ---------------- 各屏数据 ---------------- */
async function grab(file, opts) {
  opts = opts || {};
  store.reset();
  const p = instantiate(path.join(ROOT, file));
  if (p.onLoad) p.onLoad(opts.load || {});
  if (p.onShow) p.onShow();
  await wait(70);
  if (opts.setup) await opts.setup(p);
  await wait(30);
  return { data: JSON.parse(JSON.stringify(p.data)), page: p };
}

const CSS_BASE = ['app.wxss'];
async function buildCells() {
  const list = [];

  // 01 首页
  let g = await grab('pages/index/index.js', {
    setup: async (p) => {
      p.onReady();
      await wait(10);
      p.setData({ ripples: [{ id: 'r1', x: 68, y: 36 }, { id: 'r2', x: 58, y: 57 }] });
    }
  });
  list.push({ cls: 'c01', title: '首页 · 潮汐总览', sub: 'index · 深玻璃潮位罐 · 涟漪', wxml: 'pages/index/index.wxml', data: g.data, css: ['pages/index/index.wxss'], dock: 0, cap: '此刻潮高、下一次高低潮、潮位管、指数与倒计时在一屏内读完；轻点水面起涟漪。' });

  // 02 首页 · 拖动曲线（上移视口，露出曲线卡与退潮窗口）
  g = await grab('pages/index/index.js', {
    setup: async (p) => {
      p.onReady();
      await wait(10);
      const hour = 13.6;
      p.curveStart({ touches: [{ clientX: 16 + 343 * (hour / 24) }] });
      await wait(5);
    }
  });
  list.push({ cls: 'c02', title: '首页 · 按住拖动读潮时', sub: 'index · 曲线游标 + 退潮窗口', wxml: 'pages/index/index.wxml', data: g.data, css: ['pages/index/index.wxss'], dock: 0, shift: 600, cap: '手指按住曲线任意位置，游标与潮时气泡跟着走；下方退潮窗口点一下去赶海。' });

  // 03 图鉴 · 24 种
  g = await grab('pages/atlas/atlas.js');
  list.push({ cls: 'c03', title: '海错图鉴 · 24 种', sub: 'atlas · 分类 / 搜索 / 只看已遇见', wxml: 'pages/atlas/atlas.wxml', data: g.data, css: ['pages/atlas/atlas.wxss'], dock: 1, cap: '24 种潮间带常见生物，名字按分类排，已遇见与想遇见各有标记。' });

  // 04 图鉴 · 搜索保护
  g = await grab('pages/atlas/atlas.js', {
    setup: async (p) => { p.onInput({ detail: { value: '保护' } }); await wait(360); }
  });
  list.push({ cls: 'c04', title: '海错图鉴 · 搜“保护”', sub: 'atlas · 防抖搜索', wxml: 'pages/atlas/atlas.wxml', data: g.data, css: ['pages/atlas/atlas.wxss'], dock: 1, cap: '名字、别名、学名、潮位带、栖息地与用途一起搜；保护物种一眼筛出。' });

  // 05 图鉴 · 长按偷看
  g = await grab('pages/atlas/atlas.js', {
    setup: async (p) => { p.onPeek({ currentTarget: { dataset: { id: 'urchin' } } }); await wait(30); }
  });
  list.push({ cls: 'c05', title: '海错图鉴 · 长按偷看', sub: 'atlas · 不点进去先认三个要点', wxml: 'pages/atlas/atlas.wxml', data: g.data, css: ['pages/atlas/atlas.wxss'], dock: 1, cap: '长按任意卡片，底部浮出它的三个辨认要点；松手就收起，点一下进完整图鉴。' });

  // 06 赶海 · 选点与清单
  g = await grab('pages/shore/shore.js', {
    setup: async (p) => { p.pickSpot({ currentTarget: { dataset: { i: 1 } } }); await wait(10); }
  });
  list.push({ cls: 'c06', title: '赶海 · 选点与今日指数', sub: 'shore · 潮间带示意海图 / 指数', wxml: 'pages/shore/shore.wxml', data: g.data, css: ['pages/shore/shore.wxss'], dock: 2, cap: '五个地点按当天潮汐换算指数，地图标出位置，横滑切换。' });

  // 07 赶海 · 行前确认
  g = await grab('pages/shore/shore.js', {
    setup: async (p) => {
      p.pickSpot({ currentTarget: { dataset: { i: 3 } } });
      await wait(10);
      p.toggleGear({ currentTarget: { dataset: { id: 'water' } } });
      await wait(60);
      p.openPrep();
      await wait(20);
    }
  });
  list.push({ cls: 'c07', title: '赶海 · 行前确认', sub: 'shore · 底部玻璃弹层', wxml: 'pages/shore/shore.wxml', data: g.data, css: ['pages/shore/shore.wxss'], dock: -1, cap: '出发前把窗口、指数、天气、水温与清单摊开确认；清单没齐会提醒还差几件。' });

  // 08 赶海 · 正在赶海计时
  g = await grab('pages/shore/shore.js', {
    setup: async (p) => {
      p.pickSpot({ currentTarget: { dataset: { i: 0 } } });
      await wait(10);
      p.openPrep();
      p.confirmStart();
      await wait(70);
      if (p.data.session) {
        p.data.session.startAt = api.now() - 876 * 1000;
        p.setData({ elapsedText: p.fmtElapsed(876) });
        await wait(10);
      }
    }
  });
  list.push({ cls: 'c08', title: '赶海 · 正在赶海计时', sub: 'shore · 深玻璃计时卡', wxml: 'pages/shore/shore.wxml', data: g.data, css: ['pages/shore/shore.wxss'], dock: 2, shift: 795, cap: '开始后大号计时器按秒走；结束后带着地点与时长直接进手账。' });

  // 09 赶海 · 今日潮时与行前清单
  g = await grab('pages/shore/shore.js', {
    setup: async (p) => {
      p.pickSpot({ currentTarget: { dataset: { i: 2 } } });
      await wait(10);
      p.toggleGear({ currentTarget: { dataset: { id: 'tongs' } } });
      await wait(60);
      p.toggleGear({ currentTarget: { dataset: { id: 'light' } } });
      await wait(60);
    }
  });
  list.push({ cls: 'c09', title: '赶海 · 潮时与行前清单', sub: 'shore · 今日潮时轴 / 7 件清单', wxml: 'pages/shore/shore.wxml', data: g.data, css: ['pages/shore/shore.wxss'], dock: 2, shift: 1050, cap: '今日潮时轴标出退潮窗口与当前时刻；行前清单七件逐项勾，齐了才安心。' });

  // 10 手账 · 时间线
  g = await grab('pages/journal/journal.js');
  list.push({ cls: 'c10', title: '潮间手账 · 时间线', sub: 'journal · 日期轨道 + 场景封面', wxml: 'pages/journal/journal.wxml', data: g.data, css: ['pages/journal/journal.wxss'], dock: 3, cap: '按日期倒序，左侧日期轨道，右侧场景封面，遇见的物种叠在卡片底部。' });

  // 11 写手账 · 上半
  g = await grab('pages/logEdit/logEdit.js', {
    load: {},
    setup: async (p) => {
      p.pickType({ currentTarget: { dataset: { id: 'forage' } } });
      p.pickMood({ currentTarget: { dataset: { v: '惊' } } });
      p.stepDuration({ currentTarget: { dataset: { d: 15 } } });
      p.toggleSpecies({ currentTarget: { dataset: { id: 'fiddler' } } });
      p.toggleSpecies({ currentTarget: { dataset: { id: 'clam' } } });
      p.toggleSpecies({ currentTarget: { dataset: { id: 'starfish' } } });
      p.onTitle({ detail: { value: '礁石背面的小旗' } });
      p.onNote({ detail: { value: '潮退到第二道礁脊，一只招潮蟹举着大螯在泥面上左右晃，旁边石缝里卡着半枚文蛤。' } });
      await wait(20);
    }
  });
  list.push({ cls: 'c11', title: '写手账 · 日期与当天潮时', sub: 'logEdit · 表单 / 类型 / 心情', wxml: 'pages/logEdit/logEdit.wxml', data: g.data, css: ['pages/logEdit/logEdit.wxss'], dock: -1, cap: '选日期后自动带出当天低潮与四个极值；类型、地点、天气、心情、时长一页填完。' });

  // 12 写手账 · 下半
  g = await grab('pages/logEdit/logEdit.js', {
    load: {},
    setup: async (p) => {
      p.pickType({ currentTarget: { dataset: { id: 'forage' } } });
      p.pickMood({ currentTarget: { dataset: { v: '惊' } } });
      p.stepDuration({ currentTarget: { dataset: { d: 15 } } });
      p.toggleSpecies({ currentTarget: { dataset: { id: 'fiddler' } } });
      p.toggleSpecies({ currentTarget: { dataset: { id: 'clam' } } });
      p.toggleSpecies({ currentTarget: { dataset: { id: 'starfish' } } });
      p.onTitle({ detail: { value: '礁石背面的小旗' } });
      p.onNote({ detail: { value: '潮退到第二道礁脊，一只招潮蟹举着大螯在泥面上左右晃，旁边石缝里卡着半枚文蛤。' } });
      await wait(20);
    }
  });
  list.push({ cls: 'c12', title: '写手账 · 物种多选与正文', sub: 'logEdit · 24 种可勾选 / 字数提示', wxml: 'pages/logEdit/logEdit.wxml', data: g.data, css: ['pages/logEdit/logEdit.wxss'], dock: -1, shift: 700, cap: '只勾真正认出来的物种；正文写到 4 个字才能收进手账，底部实时汇总这一篇。' });

  // 13 手账详情 · 封面与正文
  g = await grab('pages/logDetail/logDetail.js', {
    load: { id: 'L20261221' },
    setup: async (p) => { p.onReady(); await wait(20); }
  });
  list.push({ cls: 'c13', title: '手账详情 · 封面与正文', sub: 'logDetail · 场景大图 / 四格 meta', wxml: 'pages/logDetail/logDetail.wxml', data: g.data, css: ['pages/logDetail/logDetail.wxss'], dock: -1, cap: '场景大图、心情印章、正文与天气/时长/潮时/心情四格，遇见的物种列在下方。' });

  // 14 手账详情 · 潮汐回放
  g = await grab('pages/logDetail/logDetail.js', {
    load: { id: 'L20261221' },
    setup: async (p) => { p.onReady(); await wait(20); }
  });
  list.push({ cls: 'c14', title: '手账详情 · 潮汐回放', sub: 'logDetail · 当天低潮与曲线', wxml: 'pages/logDetail/logDetail.wxml', data: g.data, css: ['pages/logDetail/logDetail.wxss'], dock: -1, shift: 665, cap: '每篇手账自带当天潮汐回放：低潮时刻、潮高、最低潮前后窗口与 Canvas 曲线。' });

  // 15 我的 · 潮人证与日历
  g = await grab('pages/profile/profile.js');
  list.push({ cls: 'c15', title: '我的潮间 · 潮人证与日历', sub: 'profile · 潮龄 / 12 月潮汐日历', wxml: 'pages/profile/profile.wxml', data: g.data, css: ['pages/profile/profile.wxss'], dock: 4, cap: '潮人证记潮龄、已遇见与想遇见；12 月日历标出手账日、赶海指数 82+ 的吉日与今天。' });

  // 16 我的 · 徽章 / 海篓 / 偏好
  g = await grab('pages/profile/profile.js');
  list.push({ cls: 'c16', title: '我的潮间 · 徽章与偏好', sub: 'profile · 徽章 / 海篓 / 设置', wxml: 'pages/profile/profile.wxml', data: g.data, css: ['pages/profile/profile.wxss'], dock: 4, shift: 580, cap: '四枚徽章、海篓里已遇见的物种，以及提醒、触感、舒缓动效、潮高单位等偏好。' });

  // 17 我的 · 某天弹层
  g = await grab('pages/profile/profile.js', {
    setup: async (p) => { p.tapDay({ currentTarget: { dataset: { date: '2026-12-21' } } }); await wait(50); }
  });
  list.push({ cls: 'c17', title: '我的潮间 · 点一天看潮时', sub: 'profile · 某天详情弹层', wxml: 'pages/profile/profile.wxml', data: g.data, css: ['pages/profile/profile.wxss'], dock: -1, cap: '日历里点任意一天：当天极值、低潮窗口，有手账的话直接点进详情。' });

  // 18 我的 · 徽章弹层
  g = await grab('pages/profile/profile.js', {
    setup: async (p) => { p.openBadge({ currentTarget: { dataset: { id: 'keeper' } } }); await wait(20); }
  });
  list.push({ cls: 'c18', title: '我的潮间 · 徽章条件', sub: 'profile · 未解锁也看得见进度', wxml: 'pages/profile/profile.wxml', data: g.data, css: ['pages/profile/profile.wxss'], dock: -1, cap: '每枚徽章写明条件与当前进度，没点亮也知道还差几步。' });

  // 19 关于 · 头图与缘由
  g = await grab('pages/about/about.js');
  list.push({ cls: 'c19', title: '关于潮间 · 模型与分工', sub: 'about · 为什么做它 / 潮汐怎么算', wxml: 'pages/about/about.wxml', data: g.data, css: ['pages/about/about.wxss'], dock: -1, cap: '讲清为什么做它、潮汐公式、演示日期与数据隐私；头图用深水玻璃与琥珀波条。' });

  // 20 关于 · 隐私与下滩安全
  g = await grab('pages/about/about.js');
  list.push({ cls: 'c20', title: '关于潮间 · 下滩之前', sub: 'about · 隐私声明 / 三条安全规则', wxml: 'pages/about/about.wxml', data: g.data, css: ['pages/about/about.wxss'], dock: -1, shift: 360, cap: '只写本机、不上传；下滩之前三条安全规则与“不作航海与安全依据”的声明。' });
  return list;
}

/* ---------------- 组装 ---------------- */
function dockHtml(cell) {
  const data = { selected: cell.dock, hidden: false, moving: false, list: DOCK_LIST };
  return renderPage('custom-tab-bar/index.wxml', data);
}

const MOCK = `
* { box-sizing: border-box; }
* { animation-play-state: paused !important; animation-delay: -3s !important; }
html, body { margin: 0; padding: 0; background: #DCEBE5; }
body { font-family: "Noto Sans CJK SC", "PingFang SC", sans-serif; }
.num { font-family: "DejaVu Sans", "Noto Sans", sans-serif; }
.serif { font-family: "Noto Serif CJK SC", "Songti SC", "STSong", serif !important; }
.board { width: 1720px; padding: 52px 62px 44px; background:
  radial-gradient(42% 30% at 96% 0%, rgba(135, 219, 207, .50), rgba(220, 235, 229, 0) 70%),
  radial-gradient(36% 30% at 0% 18%, rgba(255, 214, 199, .55), rgba(220, 235, 229, 0) 72%),
  radial-gradient(40% 26% at 40% 100%, rgba(250, 226, 168, .38), rgba(220, 235, 229, 0) 70%), #DCEBE5; }
.top { display: flex; align-items: flex-end; justify-content: space-between; margin-bottom: 34px; }
.top h1 { margin: 0; font-size: 46px; letter-spacing: 9px; font-weight: 700; color: #06262E; font-family: "Noto Serif CJK SC", "Songti SC", serif; }
.top h1 span { font-family: "DejaVu Sans", sans-serif; font-size: 13px; letter-spacing: 7px; color: #0E7C86; margin-left: 18px; vertical-align: middle; font-weight: 700; }
.top .sub { font-size: 14px; color: #4E6E70; letter-spacing: 1.4px; margin-top: 12px; }
.top .note { text-align: right; font-size: 12.5px; color: #587877; line-height: 1.95; letter-spacing: .8px; }
.grid { display: flex; flex-wrap: wrap; justify-content: space-between; }
.cell { width: 375px; margin-bottom: 32px; }
.cap2 { display: flex; align-items: baseline; margin: 0 0 10px 4px; white-space: nowrap; }
.cap2 b { font-size: 15px; letter-spacing: 1.2px; font-weight: 700; color: #06262E; }
.cap2 i { font-style: normal; font-size: 10px; color: #7B9796; margin-left: 9px; letter-spacing: .4px; overflow: hidden; text-overflow: ellipsis; }
.cap3 { font-size: 11.5px; line-height: 1.55; color: #5A7878; margin: 9px 2px 0 4px; height: 36px; overflow: hidden; }
.phone { position: relative; width: 375px; height: 812px; border-radius: 40px; overflow: hidden; transform: translateZ(0);
  box-shadow: 0 26px 64px rgba(6, 38, 46, .22), 0 0 0 1px rgba(255, 255, 255, .9); background: #E9F3EE; }
.sbar { position: absolute; left: 0; right: 0; top: 0; height: 44px; z-index: 300; display: flex; align-items: center; justify-content: space-between; padding: 0 26px; font-size: 12.5px; color: #06262E; font-weight: 600; letter-spacing: .4px; pointer-events: none; }
.sbar .r { letter-spacing: 1.5px; opacity: .74; }
.hbar { position: absolute; left: 50%; bottom: 7px; width: 122px; height: 4px; margin-left: -61px; border-radius: 2px; background: rgba(6, 38, 46, .26); z-index: 320; pointer-events: none; }
.phone > .page { padding-top: 44px; }
.wx-input { display: flex; align-items: center; overflow: hidden; white-space: nowrap; }
.wx-input.is-ph, .wx-textarea.is-ph { color: #8AA5A4; opacity: .95; font-weight: 400; }
.wx-textarea { white-space: pre-wrap; overflow: hidden; }
.wx-sv { overflow: hidden; }
img { display: block; }
.clip { position: absolute; left: 0; right: 0; top: 44px; bottom: 0; overflow: hidden; }
.c01 .ripple { animation-play-state: paused !important; animation-delay: -0.3s !important; }
.c01 .ripple + .ripple { animation-delay: -0.16s !important; }
.foot2 { color: #587877; font-size: 12px; letter-spacing: .8px; margin-top: 6px; }
`;

function buildBoard(cells) {
  const css = ['/* base */', prepCss(fs.readFileSync(path.join(ROOT, 'app.wxss'), 'utf8'), true), MOCK];
  css.push('\n/* tide-bg 组件 */\n' + scopeCss(prepCss(fs.readFileSync(path.join(ROOT, 'components/tide-bg/tide-bg.wxss'), 'utf8')), '.tb-root'));
  css.push('\n/* dock 组件 */\n' + prepCss(fs.readFileSync(path.join(ROOT, 'custom-tab-bar/index.wxss'), 'utf8')));
  for (const c of cells) {
    css.push('\n/* ' + c.title + ' */\n' + scopeCss(prepCss(fs.readFileSync(path.join(ROOT, c.css[0]), 'utf8')), '.' + c.cls));
  }
  const cards = cells.map((c) => {
    let body = renderPage(c.wxml, c.data);
    body = body.replace(/style="([^"]*)"/g, function (m, s) {
      return 'style="' + s.replace(/(-?\d*\.?\d+)rpx/g, function (_, n) { return (parseFloat(n) * 0.5) + 'px'; }) + '"';
    });
    const dock = c.dock >= 0 ? dockHtml(c) : '';
    const inner = c.shift ? '<div class="clip"><div class="shift" style="margin-top:-' + c.shift + 'px">' + body + '</div></div>' : body;
    return '<div class="cell"><div class="cap2"><b>' + c.title + '</b><i>' + c.sub + '</i></div>' +
      '<div class="phone ' + c.cls + '"><div class="sbar"><span>12:38</span><span class="r">●●● 5G ▮▮▮</span></div>' +
      inner + dock + '<div class="hbar"></div></div><div class="cap3">' + c.cap + '</div></div>';
  }).join('\n');
  return '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><style>' + css.join('\n') + '</style></head><body>\n' +
    '<div class="board">\n' +
    '<div class="top"><div><h1>潮间<span>TIDELINE</span></h1><div class="sub">潮汐观测与赶海手账小程序 · 十六屏界面预览（演示日期 2026-12-25 · 12:38）</div></div>' +
    '<div class="note">正午浅海透光玻璃：底色 #E9F3EE→#D5EBE4 · 墨 #06262E · 海青 #0E7C86 · 珊瑚 #F26B4F · 琥珀 #F3C55C<br>玻璃只浮在前景：潮位罐、曲线卡、弹层与底栏；珊瑚只标“低潮 / 此刻 / 行动”<br>潮汐为演示模型，曲线由同一公式生成，真机由 Canvas 2D 现画</div></div>\n' +
    '<div class="grid">\n' + cards + '\n</div>\n' +
    '<div class="foot2">本图为按真实 WXML / WXSS 与演示数据还原的界面预览；倒计时、潮位管与日历均为 2026-12-25 12:38 的快照。潮汐曲线为演示模型，不作航海与安全依据。</div>\n' +
    '</div></body></html>';
}

(async function () {
  const cells = await buildCells();
  const html = buildBoard(cells);
  fs.writeFileSync(OUT, html);
  console.log('ok', OUT, (html.length / 1024).toFixed(0) + 'KB', 'cells', cells.length);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
