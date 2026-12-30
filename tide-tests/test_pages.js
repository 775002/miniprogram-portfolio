/* 潮间 TIDELINE · 页面交互自测（Node 桩环境，模拟微信小程序运行时） */
var path = require('path');
var ROOT = path.resolve(__dirname, '..', 'tide-miniprogram');
var util = require(path.join(ROOT, 'common/util.js'));

var mem = {};
var calls = { toast: [], nav: [], switchTab: [], redirect: [], modal: 0, stopPull: 0, vibrate: [], title: 0, navColor: 0, bgColor: 0, back: 0 };
function resetCalls() {
  calls.toast = []; calls.nav = []; calls.switchTab = []; calls.redirect = []; calls.modal = 0;
  calls.stopPull = 0; calls.vibrate = []; calls.title = 0; calls.navColor = 0; calls.bgColor = 0; calls.back = 0;
}
var drawOps = { n: 0, arcs: 0, strokes: 0, gradient: 0, lines: 0, texts: 0 };
function mkCtx() {
  var c = {
    clearRect: function () { drawOps.n++; }, beginPath: function () {}, closePath: function () {},
    moveTo: function () { drawOps.lines++; }, lineTo: function () { drawOps.lines++; },
    quadraticCurveTo: function () { drawOps.lines++; }, arc: function () { drawOps.arcs++; },
    fill: function () {}, stroke: function () { drawOps.strokes++; }, save: function () {}, restore: function () {},
    scale: function () {}, translate: function () {}, setLineDash: function () {}, fillRect: function () {},
    fillText: function () {}, strokeRect: function () {},
    createLinearGradient: function () { drawOps.gradient++; return { addColorStop: function () {} }; }
  };
  return c;
}
var drawLog = [];
var rects = { '#curveBox': { left: 20, top: 300, width: 335, height: 260 }, '#hero': { left: 16, top: 90, width: 343, height: 300 } };
function mkCanvas() {
  var ctx = mkCtx();
  return { width: 0, height: 0, getContext: function () { return ctx; }, _ctx: ctx };
}
function mkQuery() {
  var tasks = [];
  var q = {
    _sel: '',
    select: function (sel) { q._sel = sel; return q; },
    boundingClientRect: function (cb) { tasks.push({ type: 'rect', sel: q._sel, cb: cb }); return q; },
    fields: function (opt, cb) { tasks.push({ type: 'fields', sel: q._sel, opt: opt, cb: cb }); return q; },
    exec: function (cb) {
      var res = [];
      tasks.forEach(function (t) {
        if (t.type === 'rect') { var r = rects[t.sel] || null; if (t.cb) t.cb(r); res.push(r); }
        else { var cv = mkCanvas(); res.push({ node: cv, width: 335, height: 130 }); }
      });
      if (cb) cb(res);
    }
  };
  return q;
}
global.wx = {
  getStorageSync: function (k) { return mem[k] === undefined ? '' : mem[k]; },
  setStorageSync: function (k, v) { mem[k] = JSON.parse(JSON.stringify(v)); },
  showToast: function (o) { calls.toast.push(o.title); },
  navigateTo: function (o) { calls.nav.push(o.url); },
  switchTab: function (o) { calls.switchTab.push(o.url); },
  redirectTo: function (o) { calls.redirect.push(o.url); },
  navigateBack: function () { calls.back++; },
  stopPullDownRefresh: function () { calls.stopPull++; },
  vibrateShort: function (o) { calls.vibrate.push(o.type || 'short'); },
  showModal: function (o) { calls.modal++; if (o.success) o.success({ confirm: true, cancel: false }); },
  setNavigationBarTitle: function (o) { calls.title++; wx._lastTitle = o.title; },
  setNavigationBarColor: function () { calls.navColor++; },
  setBackgroundColor: function () { calls.bgColor++; },
  createSelectorQuery: function () { return mkQuery(); },
  getWindowInfo: function () { return { pixelRatio: 2, windowWidth: 375, windowHeight: 812 }; },
  request: function () { throw new Error('测试不应发网络请求'); }
};
global.getApp = function () { return { globalData: { clockOffset: util.ts('2026-12-25', '12:38:00') - Date.now() } }; };
var pageStack = [];
global.getCurrentPages = function () { return pageStack; };

var lastPageCfg = null, lastCompCfg = null, compName = '';
global.Page = function (cfg) { lastPageCfg = cfg; };
global.Component = function (cfg) { lastCompCfg = cfg; };
global.App = function () {};

function clone(o) { return JSON.parse(JSON.stringify(o)); }
function setByPath(obj, key, val) {
  var seg = key.split('.');
  var cur = obj;
  for (var i = 0; i < seg.length - 1; i++) {
    if (cur[seg[i]] === undefined || cur[seg[i]] === null) cur[seg[i]] = {};
    cur = cur[seg[i]];
  }
  cur[seg[seg.length - 1]] = val;
}
function instantiate(cfg, extra) {
  var inst = { data: clone(cfg.data || {}), __sets: 0 };
  Object.keys(cfg).forEach(function (k) {
    if (k === 'data') return;
    if (typeof cfg[k] === 'function') inst[k] = cfg[k].bind(inst);
  });
  inst.setData = function (patch, cb) {
    var self = this;
    Object.keys(patch || {}).forEach(function (k) { setByPath(self.data, k, clone(patch[k])); });
    self.__sets++;
    if (this.__onSet) this.__onSet(Object.keys(patch || {}));
    if (typeof cb === 'function') cb.call(self);
  };
  var tabBar = { data: { selected: 0, hidden: false }, __sets: 0, setData: function (p) { Object.assign(this.data, p); this.__sets++; } };
  inst.getTabBar = function () { return tabBar; };
  inst.createSelectorQuery = function () { return wx.createSelectorQuery(); };
  inst._tabBar = tabBar;
  if (extra) Object.keys(extra).forEach(function (k) { inst[k] = extra[k]; });
  return inst;
}
function loadPage(relPath, opt) {
  lastPageCfg = null;
  var full = path.join(ROOT, relPath);
  delete require.cache[require.resolve(full)];
  require(full);
  if (!lastPageCfg) throw new Error('页面未调用 Page(): ' + relPath);
  var inst = instantiate(lastPageCfg);
  pageStack.push(inst);
  if (inst.onLoad) inst.onLoad(opt || {});
  return inst;
}
function loadComp(relPath) {
  lastCompCfg = null;
  var full = path.join(ROOT, relPath);
  delete require.cache[require.resolve(full)];
  require(full);
  var cfg = lastCompCfg;
  var inst = instantiate({ data: cfg.data, methods: {} });
  Object.keys(cfg.methods || {}).forEach(function (k) { inst[k] = cfg.methods[k].bind(inst); });
  return { inst: inst, cfg: cfg };
}
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
function ev(dataset, extra) { return Object.assign({ currentTarget: { dataset: dataset || {} } }, extra || {}); }

var pass = 0, fail = 0, lines = [];
function ok(cond, name, extra) {
  if (cond) { pass++; lines.push('  ok   ' + name + (extra !== undefined ? '  [' + extra + ']' : '')); }
  else { fail++; lines.push('  FAIL ' + name + (extra !== undefined ? '  [' + extra + ']' : '')); }
}
function has(s, sub) { return String(s).indexOf(sub) >= 0; }
function section(t) { lines.push('\n== ' + t + ' =='); }
function getState() { var raw = mem['tide:state:v1']; return typeof raw === 'string' ? JSON.parse(raw) : raw; }
function reset() {
  mem = {}; resetCalls(); pageStack = [];
  drawOps = { n: 0, arcs: 0, strokes: 0, gradient: 0, lines: 0, texts: 0 };
  wx._lastTitle = '';
}

(async function () {
  /* ---------------- 0. 全局样式与配置 ---------------- */
  section('0. 配置、样式变量与底栏/背景组件');
  var fs = require('fs');
  var appJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
  var appWxss = fs.readFileSync(path.join(ROOT, 'app.wxss'), 'utf8');
  ok(appJson.pages.length === 9 && appJson.pages[0] === 'pages/index/index', 'app.json 注册 9 个页面');
  ok(appJson.tabBar && appJson.tabBar.custom === true && appJson.tabBar.list.length === 5, '自定义 5 项底栏');
  ok(appJson.style === 'v2' && appJson.lazyCodeLoading === 'requiredComponents', 'style v2 与按需注入');
  ok(appJson.window && appJson.window.backgroundColor === '#E9F3EE' && has(appJson.window.navigationBarBackgroundColor, '#E9F3EE'), '导航栏/窗口底色为浅潮青');
  ok(has(appWxss, '--sea: #0E7C86') && has(appWxss, '--coral: #F26B4F') && has(appWxss, 'backdrop-filter: blur(36rpx)'), '全局变量：海青/珊瑚与玻璃模糊');
  var wxF = fs.readdirSync(path.join(ROOT, 'pages')).map(function (d) { return fs.readFileSync(path.join(ROOT, 'pages', d, d + '.wxss'), 'utf8'); }).join('\n');
  ok(wxF.indexOf('url(') < 0 && wxF.indexOf('http') < 0, '页面样式不依赖外链图片');

  reset();
  var tb = loadComp('custom-tab-bar/index.js');
  ok(tb.inst.data.list.length === 5 && tb.inst.data.list[0].pagePath === '/pages/index/index', '底栏 5 个入口');
  tb.inst.sync(2, true);
  ok(tb.inst.data.selected === 2 && tb.inst.data.hidden === true, 'sync 同步选中项与显隐');
  resetCalls();
  var evt = { currentTarget: { dataset: { i: 3 } } };
  tb.inst.select(evt);
  ok(tb.inst.data.selected === 3 && tb.inst.data.moving === true && calls.switchTab[0] === '/pages/journal/journal', '点击底栏切页并触发果冻动画', calls.switchTab[0]);
  ok(calls.vibrate.length === 1 && calls.vibrate[0] === 'light', '触感反馈');
  tb.inst.select(evt);
  ok(calls.switchTab.length === 1, '重复点击当前项不重复跳转');
  await sleep(480);
  ok(tb.inst.data.moving === false, '460ms 后结束移动态');
  var st = getState();
  st.settings.haptic = false; mem['tide:state:v1'] = st;
  resetCalls(); tb.inst.select({ currentTarget: { dataset: { i: 4 } } });
  ok(calls.vibrate.length === 0, '关闭触感后不再震动');
  reset();

  var bg = loadComp('components/tide-bg/tide-bg.js');
  ok(bg.cfg.lifetimes && bg.cfg.pageLifetimes && bg.cfg.methods.refresh, '潮汐背景组件含 attached/pageLifetimes');
  bg.inst.refresh();
  ok(bg.inst.data.calm === false, '默认不开启舒缓');
  st = getState(); st.settings.calm = true; mem['tide:state:v1'] = st;
  bg.inst.refresh();
  ok(bg.inst.data.calm === true, '设置后背景进入 calm 静止态');
  ok(fs.existsSync(path.join(ROOT, 'images/deco/grain.png')), '玻璃颗粒贴图存在');

  /* ---------------- 1. 首页 ---------------- */
  section('1. 首页（潮汐）');
  reset();
  var idx = loadPage('pages/index/index.js');
  idx.onShow();
  ok(idx.data.loading === true, '首屏先显示骨架');
  await sleep(70);
  ok(idx.data.loading === false && idx.data.home && idx.data.days.length === 7, '加载首页数据与 7 天预报');
  ok(idx.data.countdown.length === 8 && idx.data.home.index === 86, '倒计时与指数首屏就绪', idx.data.countdown);
  idx.onReady();
  await sleep(10);
  ok(idx._curveRect && idx._curveRect.width === 335, '测量曲线区宽度');
  ok(drawOps.strokes === 15 && drawOps.gradient === 1 && drawOps.arcs === 4, 'Canvas 画出 10 条网格/1 条曲线/1 层渐变/4 个极值点', 'stroke=' + drawOps.strokes + ' arc=' + drawOps.arcs);
  idx.tick();
  ok(idx.data.countdown === idx.data.home.countdown && idx.data.home.levelPct > 0, 'tick 更新倒计时与潮位管');
  var stroke0 = drawOps.strokes;
  idx.pickDay(ev({ i: 2 }));
  await sleep(10);
  ok(idx.data.dayIdx === 2 && idx.data.activeDay.dateStr === '2026-12-27' && idx.data.cursor === null, '切换第 3 天并清空游标', idx.data.activeDay.dateStr);
  ok(drawOps.strokes > stroke0 && idx._curveRect, '切天后重绘曲线');
  idx.curveStart({ touches: [{ clientX: 20 + 335 * 0.5 }] });
  ok(idx.data.cursor && idx.data.cursor.time === '12:00' && has(idx.data.cursor.heightText, 'm'), '拖动曲线到中点读 12:00', idx.data.cursor && idx.data.cursor.time + ' ' + idx.data.cursor.heightText);
  ok(idx.data.cursor.tipX === 50 && idx.data.cursor.x === 50 && idx.data.cursor.below === false && has(idx.data.cursor.tipStyle, 'left:50%;bottom:'), '游标与提示气泡定位（低处在上方，锚在游标）', idx.data.cursor.tipStyle);
  idx.curveMove({ touches: [{ clientX: 20 + 335 * (8 / 24) }] });
  ok(idx.data.cursor.time === '08:00' && idx.data.cursor.state === '涨潮' && idx.data.cursor.below === true && has(idx.data.cursor.tipStyle, 'top:'), '拖到 12-27 08:00 高水位时气泡翻到游标下方', idx.data.cursor.time + ' ' + idx.data.cursor.tipStyle);
  idx.curveMove({ touches: [{ clientX: 20 + 335 * 0.25 }] });
  ok(idx.data.cursor.time === '06:00' && idx.data.cursor.tipX === 25, '拖到 06:00 左边缘气泡收在安全边距内');
  idx.curveStart({ touches: [{ clientX: 1 }] });
  ok(idx.data.cursor.x === 0 && idx.data.cursor.tipX === 22, '拖出左边界被钳制并保住气泡');
  idx.curveEnd();
  ok(idx.data.cursor !== null, '松手保留游标');
  idx.tapHero({ detail: { x: 120, y: 180 } });
  ok(idx.data.ripples.length === 1 && idx.data.ripples[0].x > 20 && idx.data.ripples[0].y > 20, '轻点水面生成涟漪', JSON.stringify(idx.data.ripples[0]));
  idx.tapHero({ detail: { x: 60, y: 120 } }); idx.tapHero({ detail: { x: 200, y: 200 } }); idx.tapHero({ detail: { x: 250, y: 220 } });
  ok(idx.data.ripples.length === 3, '涟漪最多同时 3 颗');
  await sleep(820);
  ok(idx.data.ripples.length === 0, '780ms 后涟漪消失');
  idx.goShore(); idx.goAtlas(); idx.goJournal();
  ok(calls.switchTab.join(',') === '/pages/shore/shore,/pages/atlas/atlas,/pages/journal/journal', '三个入口切换底栏页');
  idx.goSpecies(ev({ id: 'fiddler' })); idx.goLog(ev({ id: 'L20261221' }));
  ok(calls.nav[0] === '/pages/species/species?id=fiddler' && calls.nav[1] === '/pages/logDetail/logDetail?id=L20261221', '精选/手账跳转带 id');
  ok(idx.onPullDownRefresh() === undefined, '下拉刷新不抛错');
  await sleep(70);
  ok(calls.stopPull === 1, '刷新后收起下拉动效');
  ok(has(idx.onShareAppMessage().title, '潮间 TIDELINE'), '首页分享文案');
  idx.onHide(); ok(idx._tick === null, 'onHide 停止秒表');
  idx.onUnload();

  /* ---------------- 2. 图鉴 ---------------- */
  section('2. 海错图鉴');
  reset();
  var at = loadPage('pages/atlas/atlas.js');
  at.onShow();
  await sleep(70);
  ok(at.data.loading === false && at.data.list.length === 24 && at.data.seenCount === 12, '图鉴 24 种 / 已见 12 种');
  ok(at.data.resultText === '共 24 种', '结果文案', at.data.resultText);
  at.onInput({ detail: { value: '石' } });
  ok(at.data.list.length === 24, '输入后防抖 280ms 内不立即筛选');
  await sleep(330);
  ok(at.data.list.length === 13 && at.data.resultText === '“石” 找到 13 种', '搜“石”命中 13 种（名字/栖息地/用途）', at.data.resultText);
  ok(at.data.list.every(function (s) { return s.parts && s.parts.length >= 1; }), '每条带名称分段');
  at.onInput({ detail: { value: '石' } });
  await sleep(330);
  var hitSp = at.data.list.filter(function (s) { return s.name === '石莼'; })[0];
  ok(at.data.list.filter(function (s) { return s.parts.length === 3 && s.parts[1].hit; }).length === 1 && hitSp && hitSp.parts.map(function (p) { return p.t; }).join('') === '石莼', '名称命中时拆成三段高亮', hitSp && hitSp.parts.map(function (p) { return p.t + (p.hit ? '*' : ''); }).join(''));
  at.onInput({ detail: { value: '保护' } });
  await sleep(330);
  ok(at.data.list.length === 2 && at.data.resultText === '“保护” 找到 2 种', '搜“保护”命中海马与中国鲎');
  at.onInput({ detail: { value: '花' } });
  await sleep(330);
  ok(at.data.resultText === '“花” 找到 ' + at.data.list.length + ' 种' && at.data.list.length === 2, '关键词结果文案', at.data.resultText);
  at.clearQuery();
  ok(at.data.query === '' && at.data.list.length === 24, '清除关键词恢复 24 种');
  at.pickCat(ev({ id: 'crab' }));
  var crabN = at.data.list.length;
  ok(crabN === 4 && at.data.resultText === '筛选出 4 种', '蟹类 4 种（寄居蟹/招潮蟹/平背蜞/梭子蟹）', crabN + ' ' + at.data.list.map(function (x) { return x.name; }).join(','));
  at.toggleSeen();
  ok(at.data.list.length < crabN && at.data.onlySeen === true && has(at.data.resultText, '筛选出'), '只看已遇见进一步收窄', at.data.list.length);
  at.onInput({ detail: { value: 'zzzz' } });
  await sleep(330);
  ok(at.data.list.length === 0 && at.data.resultText === '“zzzz” 找到 0 种', '无结果空态');
  at.clearFilters();
  ok(at.data.cat === 'all' && at.data.onlySeen === false && at.data.query === '' && at.data.list.length === 24, '清除全部筛选');
  at.pickCat(ev({ id: 'shell' }));
  at.pickCat(ev({ id: 'shell' }));
  ok(at.data.list.length === 5, '贝类 5 种（扇贝/文蛤/牡蛎/鲍鱼/花螺）', at.data.list.map(function (x) { return x.name; }).join(','));
  at.pickCat(ev({ id: 'all' }));
  at.onPeek(ev({ id: 'fiddler' }));
  ok(at.data.peek && at.data.peek.id === 'fiddler' && calls.vibrate[0] === 'medium', '长按偷看并中等震动');
  await sleep(430);
  at.onCardTap(ev({ id: 'fiddler' }));
  ok(calls.nav.length === 1 && calls.nav[0] === '/pages/species/species?id=fiddler', '偷看松手后的误触被忽略，稍后可点开');
  at.onPeek(ev({ id: 'seahorse' }));
  at.onCardTap(ev({ id: 'seahorse' }));
  ok(calls.nav.length === 1, '420ms 内点击卡片不跳转');
  at.unpeek();
  await sleep(150);
  ok(at.data.peek === null, '松手 120ms 后收起偷看');
  at.onPeek(ev({ id: 'horseshoe' }));
  at.goPeekDetail();
  ok(calls.nav[1] === '/pages/species/species?id=horseshoe' && at.data.peek === null, '偷看弹层可进完整图鉴');
  ok(has(at.onShareAppMessage().title, '海错图鉴'), '图鉴分享文案');
  at.onUnload();

  /* ---------------- 3. 赶海 ---------------- */
  section('3. 赶海与行前确认');
  reset();
  var sh = loadPage('pages/shore/shore.js');
  sh.onShow();
  await sleep(70);
  ok(sh.data.loading === false && sh.data.spots.length === 5 && sh.data.spot.id === 'huandao', '默认选中环岛路');
  ok(sh.data.shore.gearDone === 3 && sh.data.spot.index === 88, '清单 3/7、地点指数 88');
  var tabBar = sh._tabBar;
  sh.pickSpot(ev({ i: 1 }));
  ok(sh.data.spot.id === 'wuyuan' && sh.data.spot.index === 92, '切换到五缘湾（指数 92）');
  sh.toggleGear(ev({ id: 'water' }));
  await sleep(130);
  ok(sh.data.shore.gearDone === 4 && sh.data.shore.gear.filter(function (g) { return g.id === 'water'; })[0].on === true, '勾选水靴后 4/7');
  sh.toggleGear(ev({ id: 'water' }));
  await sleep(130);
  ok(sh.data.shore.gearDone === 3, '取消勾选回到 3/7');
  sh.openPrep();
  ok(sh.data.sheet === 'prep' && tabBar.data.hidden === true, '打开行前确认并隐藏底栏');
  sh.closeSheet();
  ok(sh.data.sheet === '' && tabBar.data.hidden === false, '关闭弹层恢复底栏');
  sh.openPrep();
  sh.confirmStart();
  await sleep(130);
  ok(sh.data.sheet === '' && sh.data.session && sh.data.session.spotId === 'wuyuan', '确认后开始赶海会话');
  ok(calls.toast[calls.toast.length - 1] === '开始计时，注意涨潮', '开始提示注意涨潮');
  ok(sh.data.elapsedText === '00:00:00' || /^00:00:0\d$/.test(sh.data.elapsedText), '计时从 00:00:00 起', sh.data.elapsedText);
  var oldSpot = sh.data.spot.id;
  sh.pickSpot(ev({ i: 2 }));
  ok(sh.data.spot.id === oldSpot && calls.toast[calls.toast.length - 1] === '先结束这次赶海', '赶海中切换地点被拦下');
  sh.openPrep();
  ok(sh.data.sheet === '', '赶海中不能重复打开行前确认');
  // 模拟经过了 12 分 30 秒
  var st2 = getState();
  st2.session.startAt -= 750 * 1000; mem['tide:state:v1'] = st2;
  sh.load(false);
  await sleep(110);
  ok(sh.data.session && sh.data.session.elapsedSec >= 750 && sh.data.elapsedText === '00:12:30' || sh.data.elapsedText === '00:12:31', '重载后恢复已用时长', sh.data.elapsedText);
  sh.endSession();
  await sleep(130);
  ok(sh.data.session === null, '结束后清空会话');
  var endUrl = calls.nav[calls.nav.length - 1] || '';
  ok(has(endUrl, '/pages/logEdit/logEdit?spot=wuyuan') && has(endUrl, 'date=2026-12-25') && has(endUrl, 'duration=') && has(endUrl, 'type=forage'), '结束后带参数进入写手账', endUrl);
  ok(sh.onShareAppMessage && has(sh.onShareAppMessage().title, '退潮窗口'), '赶海页分享文案');
  sh.onUnload();
  ok(tabBar.data.hidden === false, 'onUnload 恢复底栏');

  /* ---------------- 4. 手账 ---------------- */
  section('4. 手账时间线');
  reset();
  var jr = loadPage('pages/journal/journal.js');
  jr.onShow();
  await sleep(70);
  ok(jr.data.loading === false && jr.data.logs.length === 7, '默认全部 7 篇');
  jr.pickFilter(ev({ id: 'forage' }));
  ok(jr.data.logs.length === 4 && jr.data.logs.every(function (l) { return l.type === 'forage'; }), '筛赶海 4 篇');
  jr.pickFilter(ev({ id: 'watch' }));
  ok(jr.data.logs.length === 2 && jr.data.filter === 'watch', '筛观潮 2 篇');
  jr.pickFilter(ev({ id: 'night' }));
  ok(jr.data.logs.length === 1 && jr.data.logs[0].id === 'L20261214', '筛夜观 1 篇');
  jr.pickFilter(ev({ id: 'all' }));
  ok(jr.data.logs.length === 7 && jr.data.logs[0].date === '2026-12-21', '回到全部且按日期倒序');
  jr.goEdit();
  ok(calls.nav[0] === '/pages/logEdit/logEdit', '写一篇入口');
  jr.goLog(ev({ id: 'L20261214' }));
  ok(calls.nav[1] === '/pages/logDetail/logDetail?id=L20261214', '点卡片进手账详情');
  if (jr.onUnload) jr.onUnload();

  /* ---------------- 5. 我的 ---------------- */
  section('5. 我的潮间（潮人证 / 日历 / 徽章 / 偏好）');
  reset();
  var pf = loadPage('pages/profile/profile.js');
  pf.onShow();
  await sleep(70);
  ok(pf.data.loading === false && pf.data.p.stats.total === 7 && pf.data.p.stats.seen === 12, '我的潮人证统计');
  ok(pf.data.p.calendar.cells.length === 33 && pf.data.p.calendar.title === '2026 年 12 月', '12 月日历 33 格（2 空格 + 31 天）');
  ok(pf.data.p.seenSpecies.length === 12 && pf.data.p.wishCount === 4, '海篓 12 种 / 想遇见 4 种');
  ok(pf.data.p.badges.filter(function (b) { return b.unlocked; }).length === 3, '初始点亮 3 枚徽章');
  var badge = pf.data.p.badges.filter(function (b) { return b.id === 'keeper'; })[0];
  pf.openBadge(ev({ id: 'keeper' }));
  ok(pf.data.sheet === 'badge' && pf.data.badge.id === 'keeper' && pf.data.badge.unlocked === false && pf.data.badge.need === 12, '打开未解锁徽章弹层', pf.data.badge.progressText);
  ok(pf._tabBar.data.hidden === true, '弹层隐藏底栏');
  pf.goEdit();
  ok(pf.data.sheet === '' && calls.nav[0] === '/pages/logEdit/logEdit', '徽章弹层去写手账');
  pf.tapDay(ev({ date: '2026-12-21' }));
  await sleep(70);
  ok(pf.data.sheet === 'day' && pf.data.day.dateStr === '2026-12-21' && pf.data.day.logs.length === 1 && pf.data.day.window.lowTime === '09:31', '点日历 12-21 弹出当天潮时与手账');
  pf.goLog(ev({ id: 'L20261221' }));
  ok(pf.data.sheet === '' && calls.nav[1] === '/pages/logDetail/logDetail?id=L20261221', '当天弹层进手账详情');
  pf.tapDay(ev({ date: '2026-12-23' }));
  await sleep(70);
  ok(pf.data.day.logs.length === 0 && pf.data.day.events.length === 4, '无手账的日子也能看潮时');
  pf.goEditDay();
  ok(calls.nav[2] === '/pages/logEdit/logEdit?date=2026-12-23' && pf.data.sheet === '', '无手账日可带日期去写');
  var beforeVibe = calls.vibrate.length;
  pf.toggleSetting(ev({ key: 'calm' }));
  await sleep(70);
  ok(pf.data.p.settings.calm === true && pf.data.calm === true, '开启舒缓动效');
  pf.toggleSetting(ev({ key: 'haptic' }));
  await sleep(70);
  ok(pf.data.p.settings.haptic === false && calls.vibrate.length === beforeVibe, '关闭触感反馈');
  pf.toggleUnit();
  await sleep(70);
  ok(pf.data.p.settings.unit === 'cm' && calls.toast[calls.toast.length - 1] === '潮高单位：厘米', '单位切到厘米');
  pf.toggleUnit();
  await sleep(70);
  ok(pf.data.p.settings.unit === 'm', '再切回米');
  pf.goSpecies(ev({ id: 'fiddler' }));
  ok(calls.nav[3] === '/pages/species/species?id=fiddler', '海篓进物种详情');
  pf.goAtlas();
  ok(calls.switchTab[0] === '/pages/atlas/atlas', '去图鉴补齐');
  pf.goAbout();
  ok(calls.nav[4] === '/pages/about/about', '去关于页');
  pf.resetDemo();
  await sleep(100);
  ok(calls.modal === 1 && calls.toast[calls.toast.length - 1] === '已恢复初始数据', '重置演示数据需确认并提示');
  ok(pf.data.p.settings.calm === false && pf.data.p.settings.unit === 'm' && pf.data.p.settings.haptic === true, '重置后偏好恢复默认');
  pf.onUnload();

  /* ---------------- 6. 物种详情 ---------------- */
  section('6. 物种详情');
  reset();
  var sp = loadPage('pages/species/species.js', { id: 'seahorse' });
  await sleep(70);
  ok(sp.data.sp && sp.data.sp.id === 'seahorse' && sp.data.sp.catLabel === '鱼类' && sp.data.sp.protect === true, '保护物种海马详情', wx._lastTitle);
  ok(wx._lastTitle === '海马 · 图鉴', '动态导航栏标题', wx._lastTitle);
  var wish0 = sp.data.sp.wish;
  sp.toggleWish();
  await sleep(70);
  ok(sp.data.sp.wish === !wish0 && calls.toast[calls.toast.length - 1] === (sp.data.sp.wish ? '已放进想遇见' : '已移出想遇见'), '收藏/取消想遇见', String(sp.data.sp.wish));
  sp.goEdit();
  ok(calls.nav[0] === '/pages/logEdit/logEdit?species=seahorse', '从物种带物种去记一笔');
  sp.goLog(ev({ id: 'L20261214' }));
  ok(calls.nav[1] === '/pages/logDetail/logDetail?id=L20261214', '点遇见记录进手账');
  pageStack.push({});
  sp.back();
  ok(calls.back === 1, '有上一页时返回');
  pageStack = [];
  sp.back();
  ok(calls.switchTab[0] === '/pages/atlas/atlas', '无上一页时回图鉴');
  ok(has(sp.onShareAppMessage().title, '海马'), '物种分享文案');
  var spMiss = loadPage('pages/species/species.js', { id: 'none' });
  await sleep(70);
  ok(spMiss.data.missing === true && spMiss.data.loading === false, '不存在的物种显示缺失态');
  var spDefault = loadPage('pages/species/species.js', {});
  await sleep(70);
  ok(spDefault.data.sp && spDefault.data.sp.id === 'fiddler', '未传 id 默认招潮蟹');

  /* ---------------- 7. 写手账 ---------------- */
  section('7. 写手账');
  reset();
  var le = loadPage('pages/logEdit/logEdit.js', {});
  await sleep(70);
  ok(le.data.form.date === '2026-12-25' && le.data.form.type === 'forage' && le.data.form.spotId === 'huandao' && le.data.form.duration === 60, '默认表单：今天/赶海/环岛路/60 分钟');
  ok(le.data.day && le.data.day.window.lowTime === '12:52', '载入当天潮时');
  ok(le.data.canSave === false && le.data.speciesList.length === 24 && le.data.spots.length === 5, '未写正文不可保存 / 24 物种 / 5 地点');
  le.pickType(ev({ id: 'night' }));
  ok(le.data.form.type === 'night' && le.data.form.spotId === 'huandao', '夜观保持环岛路');
  le.pickSpot(ev({ id: 'zengcuo' }));
  le.pickType(ev({ id: 'watch' }));
  ok(le.data.form.spotId === 'zengcuo', '观潮保持曾厝垵');
  le.pickSpot(ev({ id: 'wuyuan' }));
  le.pickType(ev({ id: 'night' }));
  ok(le.data.form.spotId === 'wuyuan', '夜观把曾厝垵沙砾滩换成五缘湾泥滩');
  le.pickSpot(ev({ id: 'zengcuo' }));
  le.pickType(ev({ id: 'forage' }));
  le.pickWeather(ev({ v: '微雨' }));
  le.pickMood(ev({ v: '惊' }));
  le.stepDuration(ev({ d: 15 })); le.stepDuration(ev({ d: 15 }));
  ok(le.data.form.weather === '微雨' && le.data.form.mood === '惊' && le.data.form.duration === 90, '天气/心情/时长步进', le.data.form.weather + ' ' + le.data.form.mood + ' ' + le.data.form.duration);
  le.stepDuration(ev({ d: 500 }));
  ok(le.data.form.duration === 240, '时长封顶 240');
  le.stepDuration(ev({ d: -999 }));
  ok(le.data.form.duration === 15, '时长下限 15');
  le.onDate({ detail: { value: '2026-12-21' } });
  await sleep(70);
  ok(le.data.form.date === '2026-12-21' && le.data.day.window.lowTime === '09:31', '改日期同步当天潮时');
  le.toggleSpecies(ev({ id: 'fiddler' })); le.toggleSpecies(ev({ id: 'clam' }));
  ok(le.data.form.species.length === 2 && le.data.selMap.fiddler === true && le.data.selMap.clam === true, '多选物种');
  le.toggleSpecies(ev({ id: 'fiddler' }));
  ok(le.data.form.species.length === 1 && !le.data.selMap.fiddler, '再点取消物种');
  le.onTitle({ detail: { value: '  礁石背面的小旗  ' } });
  le.onNote({ detail: { value: ' 嗯。 ' } });
  ok(le.data.canSave === false && le.data.noteLen === 4, '正文太短仍不可保存', le.data.canSave);
  le.save();
  ok(calls.toast[calls.toast.length - 1] === '至少写一句再收进手账' && calls.switchTab.length === 0, '点保存被拦下并提示');
  le.onNote({ detail: { value: '潮退到第二道礁脊，一只招潮蟹举着大螯在泥面上左右晃。' } });
  ok(le.data.canSave === true && le.data.noteLen > 20, '正文写够后允许保存', le.data.noteLen);
  le.save();
  ok(le.data.saving === true, '点保存后进入保存中，按钮禁用');
  le.save();
  await sleep(70);
  ok(le.data.saving === true && calls.toast.filter(function (t) { return t === '已收进手账'; }).length === 1, '保存中再点无效，只提示一次');
  await sleep(450);
  ok(calls.switchTab[0] === '/pages/journal/journal', '保存后 420ms 切到手账');
  var savedState = getState();
  var newest = savedState.logs[0];
  ok(savedState.logs.length === 8 && newest.title === '礁石背面的小旗' && newest.date === '2026-12-21' && newest.type === 'forage' && newest.weather === '微雨' && newest.mood === '惊' && newest.duration === 15 && newest.species.join(',') === 'clam', '写入的字段与清洗正确', newest.title + '/' + newest.date + '/' + newest.duration + '/' + newest.species.join(','));
  var le2 = loadPage('pages/logEdit/logEdit.js', { spot: 'gulang', date: '2026-12-20', duration: '999', type: 'watch', species: 'starfish' });
  await sleep(70);
  ok(le2.data.form.spotId === 'gulang' && le2.data.form.date === '2026-12-20' && le2.data.form.duration === 240 && le2.data.form.type === 'watch' && le2.data.form.species.join(',') === 'starfish' && le2.data.selMap.starfish === true, '从赶海结束带入的参数生效');
  ok(le2.data.day.dateStr === '2026-12-20' && !!le2.data.day.curveImg, '带入日期对应潮时与曲线图');
  var le3 = loadPage('pages/logEdit/logEdit.js', { date: 'bad-date', type: 'night' });
  await sleep(70);
  ok(le3.data.form.date === '2026-12-25' && le3.data.form.spotId === 'wuyuan', '非法日期回落到今天 / 夜观默认五缘湾');

  /* ---------------- 8. 手账详情 ---------------- */
  section('8. 手账详情（潮汐回放）');
  reset();
  var ldp = loadPage('pages/logDetail/logDetail.js', { id: 'L20261221' });
  await sleep(70);
  ok(ldp.data.log && ldp.data.log.title === '第一排礁石下面' && ldp.data.day.hasCurve === true, '加载手账与潮汐回放数据');
  ldp.onReady();
  await sleep(10);
  ok(drawOps.gradient === 1 && drawOps.arcs === 4 && drawOps.strokes === 15, '详情页 Canvas 重绘当天曲线');
  ldp.goEdit(); ldp.goSpecies(ev({ id: 'oyster' })); ldp.goLog(ev({ id: 'L20261230' }));
  ok(calls.nav[0] === '/pages/logEdit/logEdit' && calls.nav[1] === '/pages/species/species?id=oyster' && calls.redirect[0] === '/pages/logDetail/logDetail?id=L20261230', '再写/物种/相关手账跳转');
  ok(ldp.onShareAppMessage().title === '潮间手账 · 第一排礁石下面', '手账分享标题');
  reset();
  var ldp2 = loadPage('pages/logDetail/logDetail.js', { id: 'L20261128' });
  await sleep(70);
  ok(ldp2.data.day.hasCurve === false && ldp2.data.day.events.length >= 4, '11-28 超 ±6 天：无曲线但有潮时');
  ldp2.onReady();
  await sleep(10);
  ok(drawOps.gradient === 0, '无曲线时不绘图');
  var ldp3 = loadPage('pages/logDetail/logDetail.js', { id: 'none' });
  await sleep(70);
  ok(ldp3.data.missing === true, '不存在的手账显示缺失态');

  /* ---------------- 9. 关于 ---------------- */
  section('9. 关于潮间');
  reset();
  var ab = loadPage('pages/about/about.js');
  await sleep(70);
  ok(ab.data.loading === false && ab.data.about && ab.data.about.safety.length === 3 && has(ab.data.about.dateNote, '2026-12-25'), '关于页文案与安全提示');
  ok(has(ab.onShareAppMessage().title, '关于潮间'), '关于页分享标题');
  ok(calls.navColor >= 1 && calls.bgColor >= 1, '二级页同步导航栏与窗口底色');

  console.log(lines.join('\n'));
  console.log('\n结果：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error('异常：', e && e.stack || e); process.exit(2); });
