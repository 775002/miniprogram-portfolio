/**
 * 潮间 TIDELINE · 潮汐调和模型
 * 说明：这是为课程演示写的简化双分潮模型（半日分潮 12.42 h + 全日分潮 24.84 h 叠加），
 * 以 2026-12-25 00:00（北京时间）为基准，厦门附近海域低潮约在 13:00。
 * 它能给出连续、自洽的潮高与高低潮时刻，但精度远达不到航海要求，
 * 页面与报告里都已明确标注“不作航海与安全依据”。
 */
var util = require('./util.js');

var DAY_MS = util.DAY;
var HOUR_MS = util.HOUR;
var BASE_DATE = '2026-12-25';
var BASE_TS = util.ts(BASE_DATE, '00:00');

var MODEL = {
  base: 2.05,      // 平均海面（米）
  a1: 1.50,        // 半日分潮振幅（主太阴半日分潮 M2）
  a2: 0.22,        // 全日分潮振幅（造成两次高潮不等）
  lowAt0: 13.02,   // 基准日第一个低潮时刻
  p1: 12.4206,     // 半日分潮周期（小时）
  p2: 24.8412,     // 全日分潮周期（小时）
  shift2: 6.2,
  rangeMax: 4.0    // 曲线纵轴上限（米）
};

var ENV = { wind: 2, windText: '东北风 2 级', weather: '晴', air: 18, water: 17.2 };

function heightAt(ts) {
  var h = (ts - BASE_TS) / HOUR_MS;
  var w1 = 2 * Math.PI * (h - MODEL.lowAt0) / MODEL.p1;
  var w2 = 2 * Math.PI * (h - MODEL.lowAt0 - MODEL.shift2) / MODEL.p2;
  return MODEL.base - MODEL.a1 * Math.cos(w1) + MODEL.a2 * Math.cos(w2);
}

function heightText(h) {
  return (Math.round(h * 100) / 100).toFixed(2) + ' m';
}

function levelPct(h) {
  return util.clamp(h / MODEL.rangeMax * 100, 2, 98);
}

function curveY(h) {
  return util.clamp(h / MODEL.rangeMax, 0, 1);
}

var eventsCache = {};
function eventsAround(dateStr) {
  if (eventsCache[dateStr]) return eventsCache[dateStr];
  var start = util.dayStart(dateStr) - 6 * HOUR_MS;
  var step = 2 * 60000;
  var n = 36 * 30 + 1; // -6h ~ +30h
  var vals = [];
  for (var i = 0; i < n; i++) vals.push(heightAt(start + i * step));
  var out = [];
  for (var j = 1; j < n - 1; j++) {
    var a = vals[j - 1], b = vals[j], c = vals[j + 1];
    var isHigh = b >= a && b >= c;
    var isLow = b <= a && b <= c;
    if (!isHigh && !isLow) continue;
    var denom = a - 2 * b + c;
    var delta = denom ? 0.5 * (a - c) / denom : 0;
    delta = util.clamp(delta, -0.5, 0.5);
    var t = start + (j + delta) * step;
    t = Math.round(t / 60000) * 60000;
    var h = heightAt(t);
    // 去掉同一个极值的重复命中
    if (out.length && Math.abs(out[out.length - 1].ts - t) < 20 * 60000) continue;
    out.push({
      key: (isHigh ? 'H' : 'L') + t,
      type: isHigh ? 'high' : 'low',
      name: isHigh ? '高潮' : '低潮',
      ts: t,
      time: util.fmtTime(t),
      height: Math.round(h * 100) / 100,
      heightText: heightText(h)
    });
  }
  eventsCache[dateStr] = out;
  return out;
}

function dayEvents(dateStr) {
  return eventsAround(dateStr).filter(function (e) { return util.fmtDate(e.ts) === dateStr; });
}

function nextEvent(nowTs) {
  var dateStr = util.fmtDate(nowTs);
  var evs = eventsAround(dateStr);
  for (var i = 0; i < evs.length; i++) {
    if (evs[i].ts > nowTs + 60000) return evs[i];
  }
  return evs[evs.length - 1];
}

function prevEvent(nowTs) {
  var evs = eventsAround(util.fmtDate(nowTs));
  var p = null;
  for (var i = 0; i < evs.length; i++) if (evs[i].ts <= nowTs) p = evs[i];
  return p;
}

function statusAt(nowTs) {
  var next = nextEvent(nowTs);
  if (Math.abs(next.ts - nowTs) < 9 * 60000) {
    return { key: 'slack', text: '正在平潮', active: '平潮' };
  }
  var slope = (heightAt(nowTs + 12 * 60000) - heightAt(nowTs - 12 * 60000)) / 0.4; // 米/小时
  if (slope > 0.04) return { key: 'rising', text: '正在涨潮', active: '涨潮' };
  if (slope < -0.04) return { key: 'falling', text: '正在退潮', active: '退潮' };
  return { key: 'slack', text: '正在平潮', active: '平潮' };
}

function stateAt(ts) {
  var s = statusAt(ts);
  return s.active;
}

function moonInfo(ts) {
  var knownNew = Date.UTC(2000, 0, 6, 18, 14); // 2000-01-06 18:14 UTC 新月
  var age = ((ts - knownNew) / DAY_MS) % 29.530588;
  if (age < 0) age += 29.530588;
  var name;
  if (age < 1.8 || age >= 27.7) name = '新月';
  else if (age < 5.6) name = '娥眉月';
  else if (age < 9.2) name = '上弦月';
  else if (age < 12.9) name = '盈凸月';
  else if (age < 16.6) name = '满月';
  else if (age < 20.3) name = '亏凸月';
  else if (age < 24.0) name = '下弦月';
  else name = '残月';
  return { name: name, age: Math.round(age * 10) / 10 };
}

function pickWindow(evs) {
  var lows = evs.filter(function (e) { return e.type === 'low'; });
  var day = lows.filter(function (e) {
    var hh = util.parts(e.ts).hh;
    return hh >= 5 && hh <= 19;
  });
  var pool = day.length ? day : lows;
  if (!pool.length) return null;
  var low = pool[0];
  for (var i = 1; i < pool.length; i++) if (pool[i].height < low.height) low = pool[i];
  var start = low.ts - 70 * 60000;
  var end = low.ts + 70 * 60000;
  return {
    lowKey: low.key,
    lowTime: low.time,
    lowHeight: low.height,
    startTs: start,
    endTs: end,
    start: util.fmtTime(start),
    end: util.fmtTime(end),
    short: util.fmtTime(start) + '–' + util.fmtTime(end),
    startPct: util.clamp((util.parts(start).hh + util.parts(start).mm / 60) / 24 * 100, 0, 100),
    endPct: util.clamp((util.parts(end).hh + util.parts(end).mm / 60) / 24 * 100, 0, 100),
    durationMin: 140,
    durationText: '2 小时 20 分',
    note: '最低潮前后各一小时，留意涨潮时间'
  };
}

function forageIndex(dateStr, ev, win, env) {
  env = env || ENV;
  var score = 48;
  var p = util.parts(util.dayStart(dateStr));
  var weekend = p.wd === 0 || p.wd === 6;
  if (weekend) score += 3;
  if (win) {
    var sh = util.parts(win.startTs).hh;
    var eh = util.parts(win.endTs).hh;
    if (sh >= 6 && eh <= 20) score += 12;
    else score += 4;
    if (win.lowHeight <= 0.8) score += 10;
    else if (win.lowHeight <= 1.15) score += 6;
  }
  if (env.weather === '晴' || env.weather === '多云') score += 8;
  else if (env.weather === '微雨') score += 3;
  if (env.wind <= 3) score += 8;
  else if (env.wind <= 4) score += 4;
  score = util.clamp(score, 35, 96);
  var text = score >= 85 ? '很适合赶海' : score >= 70 ? '适合赶海' : score >= 55 ? '可以看看潮' : '不建议下滩';
  return {
    index: score,
    indexText: text,
    indexReason: '低潮 ' + (win ? win.lowTime : '--') + ' · ' + (win ? heightText(win.lowHeight) : '--') + ' · ' + env.windText
  };
}

function curvePoints(dateStr) {
  var start = util.dayStart(dateStr);
  var pts = [];
  for (var h = 0; h <= 24; h += 0.5) {
    var ts = start + h * HOUR_MS;
    pts.push({ h: h, ts: ts, v: Math.round(heightAt(ts) * 1000) / 1000 });
  }
  return pts;
}

function dayInfo(dateStr, nowTs, todayStr, env) {
  env = env || ENV;
  var evs = dayEvents(dateStr).map(function (e) {
    var o = util.clone(e);
    o.name = o.type === 'high' ? '高潮' : '低潮';
    return o;
  });
  var win = pickWindow(evs);
  var idx = forageIndex(dateStr, evs, win, env);
  var moon = moonInfo(util.dayStart(dateStr) + 12 * HOUR_MS);
  var out = {
    dateStr: dateStr,
    monthDay: util.monthDay(dateStr),
    weekday: util.weekday(util.dayStart(dateStr)),
    events: evs,
    window: win,
    index: idx.index,
    indexText: idx.indexText,
    indexReason: idx.indexReason,
    moon: moon,
    curve: curvePoints(dateStr),
    isToday: dateStr === (todayStr || util.fmtDate(nowTs)),
    nowHour: null,
    nowX: null,
    nowY: null
  };
  if (nowTs && out.isToday) {
    var hour = (nowTs - util.dayStart(dateStr)) / HOUR_MS;
    out.nowHour = Math.round(util.clamp(hour, 0, 24) * 100) / 100;
    out.nowX = Math.round(util.clamp(out.nowHour / 24, 0, 1) * 1000) / 10;
    out.nowY = Math.round(curveY(heightAt(nowTs)) * 1000) / 10;
  }
  return out;
}

/** 顶部“现在”状态：页面每秒调用 */
function nowState(nowTs) {
  var next = nextEvent(nowTs);
  var evs = eventsAround(util.fmtDate(nowTs));
  var after = null;
  for (var i = 0; i < evs.length; i++) if (evs[i].ts > next.ts) { after = evs[i]; break; }
  var st = statusAt(nowTs);
  var h = heightAt(nowTs);
  return {
    ts: nowTs,
    next: next,
    after: after,
    countdownMs: Math.max(0, next.ts - nowTs),
    countdown: util.countdownText(next.ts - nowTs),
    status: st,
    nowHeight: h,
    nowHeightText: heightText(h),
    levelPct: Math.round(levelPct(h) * 10) / 10
  };
}

/** 任意时刻的读数，用于曲线拖动 */
function pointAt(dateStr, hour) {
  var ts = util.dayStart(dateStr) + hour * HOUR_MS;
  var h = heightAt(ts);
  return {
    hour: hour,
    time: util.fmtTime(Math.round(ts / 60000) * 60000),
    height: h,
    heightText: heightText(h),
    yPct: Math.round(curveY(h) * 1000) / 10,
    state: stateAt(ts),
    ts: ts
  };
}

function resetCache() {
  eventsCache = {};
}

module.exports = {
  MODEL: MODEL, ENV: ENV, BASE_DATE: BASE_DATE,
  heightAt: heightAt, heightText: heightText, levelPct: levelPct, curveY: curveY,
  eventsAround: eventsAround, dayEvents: dayEvents, nextEvent: nextEvent, prevEvent: prevEvent,
  statusAt: statusAt, moonInfo: moonInfo, pickWindow: pickWindow,
  forageIndex: forageIndex, curvePoints: curvePoints, dayInfo: dayInfo,
  nowState: nowState, pointAt: pointAt, resetCache: resetCache
};
