/**
 * 潮间 TIDELINE · 接口层
 * 默认全部走本地数据（common/data.js + common/store.js + common/tide.js），
 * 把 CONFIG.apiBase 填成后端地址后自动切到 wx.request，失败再回落本地。
 * 所有导出函数都返回 Promise，页面只认 then/catch。
 */
var util = require('./util.js');
var DATA = require('./data.js');
var store = require('./store.js');
var tide = require('./tide.js');

var CONFIG = { apiBase: '', latency: 40 };

function now() {
  try {
    if (typeof getApp === 'function') {
      var app = getApp();
      if (app && app.globalData && typeof app.globalData.clockOffset === 'number') {
        return Date.now() + app.globalData.clockOffset;
      }
    }
  } catch (e) { /* 忽略 */ }
  return Date.now();
}

function todayStr() {
  return util.fmtDate(now());
}

function delay(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function call(method, path, params, local) {
  if (!CONFIG.apiBase) {
    return delay(CONFIG.latency).then(function () { return local(); });
  }
  return new Promise(function (resolve) {
    wx.request({
      url: CONFIG.apiBase.replace(/\/$/, '') + path,
      method: method,
      data: params || {},
      header: { 'content-type': 'application/json' },
      success: function (res) {
        if (res && res.statusCode >= 200 && res.statusCode < 300 && res.data && res.data.code === 0) {
          resolve(res.data.data);
        } else {
          resolve(local());
        }
      },
      fail: function () { resolve(local()); }
    });
  });
}

function spById(id) {
  for (var i = 0; i < DATA.SPECIES.length; i++) if (DATA.SPECIES[i].id === id) return DATA.SPECIES[i];
  return null;
}
function spotById(id) {
  for (var i = 0; i < DATA.SPOTS.length; i++) if (DATA.SPOTS[i].id === id) return DATA.SPOTS[i];
  return DATA.SPOTS[0];
}
function typeById(id) {
  for (var i = 0; i < DATA.TYPES.length; i++) if (DATA.TYPES[i].id === id) return DATA.TYPES[i];
  return DATA.TYPES[0];
}
function sceneById(id) {
  for (var i = 0; i < DATA.SCENES.length; i++) if (DATA.SCENES[i].id === id) return DATA.SCENES[i];
  return DATA.SCENES[0];
}

function seenIds(state) {
  var map = {};
  (state.logs || []).forEach(function (l) { (l.species || []).forEach(function (id) { map[id] = true; }); });
  return Object.keys(map);
}

function statsOf(state, today) {
  var logs = state.logs || [];
  var seen = seenIds(state);
  var forage = 0, watch = 0, night = 0, longest = 0, minutes = 0;
  logs.forEach(function (l) {
    if (l.type === 'forage') forage++;
    else if (l.type === 'watch') watch++;
    else if (l.type === 'night') night++;
    longest = Math.max(longest, l.duration || 0);
    minutes += l.duration || 0;
  });
  return {
    total: logs.length,
    forage: forage, watch: watch, night: night,
    seen: seen.length,
    longest: longest,
    minutes: minutes,
    tideDays: Math.max(1, util.daysBetween(DATA.PROFILE.joined, today) + 1)
  };
}

function curveImgFor(dateStr, today) {
  var off = util.daysBetween(today, dateStr);
  if (off >= -6 && off <= 6) return '/images/tide/' + dateStr + '.png';
  return '';
}

function decorateLog(log, state, today) {
  var spot = spotById(log.spotId);
  var type = typeById(log.type);
  var info = tide.dayInfo(log.date, null, today);
  var seen = seenIds(state);
  return {
    id: log.id,
    date: log.date,
    dateLabel: util.monthDay(log.date),
    day: String(parseInt(log.date.slice(8, 10), 10)),
    monthShort: parseInt(log.date.slice(5, 7), 10) + ' 月',
    weekday: util.weekday(util.dayStart(log.date)),
    rel: util.relDay(log.date, today),
    type: log.type,
    typeName: type.name,
    verb: type.verb,
    spotId: spot.id,
    spotName: spot.name,
    spotShort: spot.short,
    weather: log.weather,
    mood: log.mood,
    moodName: (DATA.MOODS.filter(function (m) { return m.id === log.mood; })[0] || DATA.MOODS[0]).name,
    duration: log.duration,
    durationText: util.durationText(log.duration),
    species: (log.species || []).slice(),
    speciesObjs: (log.species || []).map(function (id) {
      var s = spById(id);
      return s ? { id: s.id, name: s.name, img: s.img } : null;
    }).filter(Boolean),
    title: log.title,
    note: log.note,
    scene: log.scene || type.scene,
    sceneImg: sceneById(log.scene || type.scene).img,
    sceneName: sceneById(log.scene || type.scene).name,
    tideTime: info.window ? info.window.lowTime : '',
    tideHeight: info.window ? info.window.lowHeight : 0,
    tideText: info.window ? '低潮 ' + info.window.lowTime + ' · ' + tide.heightText(info.window.lowHeight) : '',
    windowText: info.window ? info.window.short : '',
    index: info.index,
    indexText: info.indexText,
    curveImg: curveImgFor(log.date, today),
    isNew: !!(log.id && log.id.indexOf('L2026') !== 0)
  };
}

function pickOf(s, state) {
  var seen = seenIds(state);
  return {
    id: s.id, name: s.name, alias: s.alias, img: s.img, cat: s.cat, zone: s.zone,
    seen: seen.indexOf(s.id) >= 0,
    wish: (state.wish || []).indexOf(s.id) >= 0
  };
}

/* ------------------------------ 首页 ------------------------------ */
function localHome() {
  var ts = now();
  var date = todayStr();
  var state = store.get();
  var p = util.parts(ts);
  var info = tide.dayInfo(date, ts, date);
  var ns = tide.nowState(ts);
  var days = util.dateList(date, 7).map(function (ds, i) {
    var di = tide.dayInfo(ds, i === 0 ? ts : null, date);
    di.label = i === 0 ? '今天' : (i === 1 ? '明天' : util.weekday(util.dayStart(ds)));
    di.dayNum = ds.slice(8);
    di.curveImg = curveImgFor(ds, date);
    di.events = di.events.map(function (e) {
      var o = util.clone(e);
      o.active = i === 0 && ns.next && e.key === ns.next.key;
      return o;
    });
    return di;
  });
  if (info.events) {
    info.events = days[0].events;
  }
  var picks = DATA.FEATURED.map(function (id) { return spById(id); }).filter(Boolean).slice(0, 6).map(function (s) {
    return pickOf(s, state);
  });
  var logs = state.logs.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 2).map(function (l) {
    return decorateLog(l, state, date);
  });
  return {
    profile: DATA.PROFILE,
    date: date,
    today: date,
    dateLine: p.y + ' 年 ' + p.m + ' 月 ' + p.d + ' 日 · ' + util.weekday(ts),
    dateShort: p.m + '月' + p.d + '日',
    greeting: util.greeting(p.hh, p.hh >= 19 || p.hh < 5),
    weather: '晴 · 东北风 2 级',
    water: DATA.SPOTS[0] ? 17.2 : 17.2,
    location: '厦门 · 环岛路',
    moon: info.moon,
    day: info,
    window: info.window,
    index: info.index,
    indexText: info.indexText,
    indexReason: info.indexReason,
    next: ns.next,
    after: ns.after,
    countdown: ns.countdown,
    status: ns.status.text,
    nowHeightText: ns.nowHeightText,
    levelPct: ns.levelPct,
    nextName: ns.next.name,
    nextTime: ns.next.time,
    nextHeightText: ns.next.heightText,
    afterName: ns.after ? ns.after.name : '',
    afterTime: ns.after ? ns.after.time : '',
    afterHeightText: ns.after ? ns.after.heightText : '',
    days: days,
    picks: picks,
    logs: logs,
    calm: !!state.settings.calm
  };
}

/* ------------------------------ 图鉴 ------------------------------ */
function localAtlas() {
  var state = store.get();
  var seen = seenIds(state);
  var species = DATA.SPECIES.map(function (s) {
    return Object.assign({}, s, { seen: seen.indexOf(s.id) >= 0, wish: (state.wish || []).indexOf(s.id) >= 0 });
  });
  var cats = DATA.CATS.map(function (c) {
    return {
      id: c.id, name: c.name, tint: c.tint || '',
      count: c.id === 'all' ? species.length : species.filter(function (s) { return s.cat === c.id; }).length
    };
  });
  return { species: species, cats: cats, total: species.length, seenCount: seen.length, wishCount: (state.wish || []).length };
}

function localSpecies(id) {
  var state = store.get();
  var s = spById(id);
  if (!s) return null;
  var today = todayStr();
  var seen = seenIds(state);
  return Object.assign({}, s, {
    seen: seen.indexOf(s.id) >= 0,
    wish: (state.wish || []).indexOf(s.id) >= 0,
    records: state.logs.filter(function (l) { return (l.species || []).indexOf(id) >= 0; })
      .sort(function (a, b) { return a.date < b.date ? 1 : -1; })
      .map(function (l) { return decorateLog(l, state, today); }),
    catLabel: (DATA.CATS.filter(function (c) { return c.id === s.cat; })[0] || {}).name || ''
  });
}

/* ------------------------------ 赶海 ------------------------------ */
function localShore() {
  var ts = now();
  var date = todayStr();
  var state = store.get();
  var info = tide.dayInfo(date, ts, date);
  var spots = DATA.SPOTS.map(function (sp) {
    var idx = util.clamp(sp.base + (info.index - 86), 42, 97);
    return Object.assign({}, sp, {
      index: idx,
      indexText: idx >= 85 ? '很适合' : idx >= 70 ? '适合' : idx >= 55 ? '可以看看' : '不建议',
      window: info.window,
      windowText: info.window ? info.window.short : '',
      speciesObjs: sp.species.slice(0, 5).map(function (id) { return pickOf(spById(id), state); })
    });
  });
  var gearDone = 0;
  var gear = DATA.GEAR.map(function (g) {
    var on = !!state.gear[g.id];
    if (on) gearDone++;
    return { id: g.id, name: g.name, hint: g.hint, on: on };
  });
  var win = info.window;
  var nowHour = (ts - util.dayStart(date)) / util.HOUR;
  var session = null;
  if (state.session) {
    var sp = spotById(state.session.spotId);
    session = {
      spotId: state.session.spotId,
      spotName: sp.name,
      short: sp.short,
      startAt: state.session.startAt,
      elapsedSec: Math.max(0, Math.floor((ts - state.session.startAt) / 1000))
    };
  }
  return {
    calm: !!state.settings.calm,
    today: date,
    dateLine: util.monthDay(date) + ' ' + util.weekday(ts),
    info: info,
    window: win,
    windowText: win ? win.short : '',
    nowHour: Math.round(util.clamp(nowHour, 0, 24) * 100) / 100,
    nowPct: Math.round(util.clamp(nowHour / 24, 0, 1) * 1000) / 10,
    weather: '晴 18°C · 东北风 2 级',
    water: '17.2°C',
    index: info.index,
    spots: spots,
    gear: gear,
    gearDone: gearDone,
    gearTotal: DATA.GEAR.length,
    gearReady: gearDone === DATA.GEAR.length,
    session: session,
    tips: [
      '涨潮前 30 分钟必须离开礁石，潮水回得比看起来快。',
      '不背对大海站着拍照，不跨过警戒线和湿滑的礁石脊。',
      '幼体、抱卵个体、保护物种一律放回；翻过的石头原样盖好。'
    ]
  };
}

/* ------------------------------ 手账 ------------------------------ */
function localJournal() {
  var state = store.get();
  var today = todayStr();
  var logs = state.logs.slice().sort(function (a, b) {
    if (a.date === b.date) return a.id < b.id ? 1 : -1;
    return a.date < b.date ? 1 : -1;
  }).map(function (l) { return decorateLog(l, state, today); });
  var stats = statsOf(state, today);
  var filters = [
    { id: 'all', name: '全部', count: logs.length },
    { id: 'forage', name: '赶海', count: stats.forage },
    { id: 'watch', name: '观潮', count: stats.watch },
    { id: 'night', name: '夜观', count: stats.night }
  ];
  return { logs: logs, stats: stats, filters: filters, today: today };
}

function localLog(id) {
  var state = store.get();
  var today = todayStr();
  var raw = state.logs.filter(function (l) { return l.id === id; })[0];
  if (!raw) return null;
  var log = decorateLog(raw, state, today);
  var info = tide.dayInfo(log.date, null, today);
  var events = info.events.map(function (e) {
    var o = util.clone(e);
    o.active = info.window && e.key === info.window.lowKey;
    return o;
  });
  return {
    log: log,
    day: {
      dateStr: info.dateStr, monthDay: info.monthDay, weekday: info.weekday,
      events: events, window: info.window, index: info.index, indexText: info.indexText,
      curve: info.curve, lowHeightText: info.window ? tide.heightText(info.window.lowHeight) : '',
      curveImg: curveImgFor(log.date, today), hasCurve: !!curveImgFor(log.date, today)
    },
    related: state.logs.filter(function (l) { return l.id !== id && l.spotId === raw.spotId; })
      .sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 2)
      .map(function (l) { return { id: l.id, title: l.title, dateLabel: util.monthDay(l.date), sceneImg: sceneById(l.scene || typeById(l.type).scene).img }; }),
    curveImg: curveImgFor(log.date, today)
  };
}

function autoTitle(form) {
  var spot = spotById(form.spotId);
  if (form.type === 'watch') return '在' + spot.short + '看一会儿潮';
  if (form.type === 'night') return '夜里去' + spot.short;
  return '在' + spot.short + '翻石头';
}

function localAddLog(form) {
  var state = store.get();
  var today = todayStr();
  var type = typeById(form.type);
  var spot = spotById(form.spotId);
  var date = form.date || today;
  var species = [];
  (form.species || []).forEach(function (id) { if (spById(id) && species.indexOf(id) < 0) species.push(id); });
  var note = String(form.note || '').trim().slice(0, 120);
  var title = String(form.title || '').trim().slice(0, 20) || autoTitle({ type: type.id, spotId: spot.id });
  var log = {
    id: util.uid('L'),
    date: date,
    type: type.id,
    spotId: spot.id,
    weather: form.weather || '晴',
    mood: form.mood || '松',
    duration: util.clamp(Math.round(form.duration || 45), 5, 300),
    species: species,
    title: title,
    note: note,
    scene: form.scene || type.scene,
    createdAt: now()
  };
  state.logs.unshift(log);
  store.save(state);
  return decorateLog(log, state, today);
}

/* ------------------------------ 我的 ------------------------------ */
function monthDays(dateStr) {
  var p = util.parts(util.dayStart(dateStr));
  var first = p.y + '-' + util.pad(p.m) + '-01';
  var dim = new Date(Date.UTC(p.y, p.m, 0)).getUTCDate();
  var firstWd = new Date(util.dayStart(first) + util.TZ).getUTCDay();
  return { year: p.y, month: p.m, firstWd: firstWd, dim: dim, first: first };
}

function calendarOf(state, today) {
  var m = monthDays(today);
  var logsByDate = {};
  state.logs.forEach(function (l) { (logsByDate[l.date] = logsByDate[l.date] || []).push(l); });
  var cells = [];
  for (var b = 0; b < m.firstWd; b++) cells.push({ empty: true, key: 'b' + b });
  for (var d = 1; d <= m.dim; d++) {
    var ds = m.year + '-' + util.pad(m.month) + '-' + util.pad(d);
    var info = tide.dayInfo(ds, null, today);
    cells.push({
      empty: false, key: ds, day: d, dateStr: ds,
      isToday: ds === today,
      hasLog: !!logsByDate[ds],
      logCount: (logsByDate[ds] || []).length,
      prime: info.index >= 82,
      index: info.index,
      lowTime: info.window ? info.window.lowTime : ''
    });
  }
  return { title: m.year + ' 年 ' + m.month + ' 月', cells: cells, month: m.month, year: m.year };
}

function badgeList(state, stats) {
  return DATA.BADGES.map(function (b) {
    var cur = 0;
    if (b.id === 'first') cur = Math.min(stats.total, 1);
    else if (b.id === 'picker') cur = Math.min(stats.seen, 8);
    else if (b.id === 'night') cur = Math.min(stats.night, 1);
    else if (b.id === 'keeper') cur = Math.min(stats.total, 12);
    return {
      id: b.id, name: b.name, desc: b.desc, img: b.img,
      unlocked: cur >= b.need, cur: cur, need: b.need,
      progressText: cur + '/' + b.need,
      pct: Math.round(cur / b.need * 100)
    };
  });
}

function localProfile() {
  var state = store.get();
  var today = todayStr();
  var stats = statsOf(state, today);
  var seen = seenIds(state);
  return {
    profile: DATA.PROFILE,
    stats: stats,
    badges: badgeList(state, stats),
    calendar: calendarOf(state, today),
    settings: state.settings,
    wishCount: (state.wish || []).length,
    totalSpecies: DATA.SPECIES.length,
    seenSpecies: seen.map(function (id) { return pickOf(spById(id), state); }).filter(function (s) { return s; }),
    logs: state.logs.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 3).map(function (l) {
      return { id: l.id, title: l.title, dateLabel: util.monthDay(l.date), typeName: typeById(l.type).name, sceneImg: sceneById(l.scene || typeById(l.type).scene).img };
    })
  };
}

function localDayDetail(dateStr) {
  var state = store.get();
  var today = todayStr();
  var info = tide.dayInfo(dateStr, null, today);
  var logs = state.logs.filter(function (l) { return l.date === dateStr; }).map(function (l) { return decorateLog(l, state, today); });
  return {
    dateStr: dateStr,
    dateLabel: util.monthDay(dateStr) + ' ' + util.weekday(util.dayStart(dateStr)),
    isToday: dateStr === today,
    events: info.events.map(function (e) {
      var o = util.clone(e);
      o.active = info.window && e.key === info.window.lowKey;
      return o;
    }),
    window: info.window,
    lowHeightText: info.window ? tide.heightText(info.window.lowHeight) : '',
    windowShort: info.window ? info.window.short : '',
    index: info.index,
    indexText: info.indexText,
    moon: info.moon,
    logs: logs,
    curveImg: curveImgFor(dateStr, today)
  };
}

var ABOUT = {
  name: '潮间 TIDELINE',
  slogan: '潮水每天退两次，赶海只有四十分钟。',
  intro: '潮间带是高潮线与低潮线之间的那条窄带。潮水退下去，它露出几个小时；潮水回来，它又不见了。潮间把潮时、图鉴、赶海清单和手账放进同一块玻璃里，让你在出发前知道几点退潮，回来以后记得住看见了什么。',
  model: '本小程序的潮汐由一组简化的双分潮公式现场计算：以平均海面为底，叠加半日分潮与全日分潮，并按 12 小时 25 分与 24 小时 50 分的周期推算高低潮。它能让时间、潮高和曲线彼此自洽，但没有接入海洋站的实测数据，不能用于航海、垂钓或任何安全决策。',
  dateNote: '演示日期固定为 2026-12-25（周五），手账与遇见记录保存在本机。',
  privacy: '所有手账、收藏与设置只写入本机缓存（tide:state:v1），不上传服务器。',
  safety: [
    '出发前看当天潮时与天气，涨潮前 30 分钟离开礁石。',
    '不单独下滩，不背对大海，不跨越警戒线。',
    '幼体、抱卵个体与保护物种一律放回，翻过的石头原样盖好。'
  ],
  version: '1.0.0 · 2026 期末项目'
};

function localReset() {
  store.reset();
  tide.resetCache();
  return true;
}

/* ------------------------------ 对外导出 ------------------------------ */
module.exports = {
  CONFIG: CONFIG,
  now: now,
  today: todayStr,
  nowState: tide.nowState,
  pointAt: tide.pointAt,
  getHome: function () { return call('GET', '/api/home', {}, localHome); },
  getAtlas: function (params) { return call('GET', '/api/atlas', params || {}, localAtlas); },
  getSpecies: function (id) { return call('GET', '/api/species/' + id, {}, function () { return localSpecies(id); }); },
  toggleWish: function (id) {
    return call('POST', '/api/wish/toggle', { id: id }, function () {
      var st = store.get();
      var i = st.wish.indexOf(id);
      if (i >= 0) st.wish.splice(i, 1); else st.wish.push(id);
      store.save(st);
      return { id: id, wish: i < 0 };
    });
  },
  getShore: function () { return call('GET', '/api/shore', {}, localShore); },
  toggleGear: function (id) {
    return call('POST', '/api/gear/toggle', { id: id }, function () {
      var st = store.get();
      st.gear[id] = !st.gear[id];
      store.save(st);
      return { id: id, on: !!st.gear[id] };
    });
  },
  startSession: function (spotId) {
    return call('POST', '/api/session/start', { spotId: spotId }, function () {
      var st = store.get();
      st.session = { spotId: spotId, startAt: now() };
      store.save(st);
      return util.clone(st.session);
    });
  },
  endSession: function () {
    return call('POST', '/api/session/end', {}, function () {
      var st = store.get();
      var s = st.session;
      var durationMin = 5;
      if (s) durationMin = Math.max(5, Math.round((now() - s.startAt) / 60000));
      st.session = null;
      store.save(st);
      return { spotId: s ? s.spotId : '', startAt: s ? s.startAt : 0, durationMin: durationMin };
    });
  },
  getJournal: function () { return call('GET', '/api/journal', {}, localJournal); },
  getLog: function (id) { return call('GET', '/api/logs/' + id, {}, function () { return localLog(id); }); },
  addLog: function (form) { return call('POST', '/api/logs', form || {}, function () { return localAddLog(form || {}); }); },
  getProfile: function () { return call('GET', '/api/profile', {}, localProfile); },
  saveSettings: function (patch) {
    return call('POST', '/api/settings', patch || {}, function () {
      var st = store.get();
      Object.keys(patch || {}).forEach(function (k) { st.settings[k] = patch[k]; });
      store.save(st);
      return util.clone(st.settings);
    });
  },
  getDayDetail: function (dateStr) { return call('GET', '/api/day/' + dateStr, {}, function () { return localDayDetail(dateStr); }); },
  getAbout: function () { return call('GET', '/api/about', {}, function () { return util.clone(ABOUT); }); },
  resetDemo: function () { return call('POST', '/api/reset', {}, localReset); },
  // 纯函数，测试与页面都会直接用
  _private: {
    spById: spById, spotById: spotById, decorateLog: decorateLog, statsOf: statsOf,
    seenIds: seenIds, curveImgFor: curveImgFor, calendarOf: calendarOf, monthDays: monthDays
  }
};
