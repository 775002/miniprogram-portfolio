/**
 * 潮间 TIDELINE · 时间与通用工具
 * 全项目统一按北京时间（UTC+8）处理日期，避免设备时区影响潮汐。
 */
var TZ = 8 * 3600 * 1000;
var DAY = 86400000;
var HOUR = 3600000;

function pad(n) {
  return n < 10 ? '0' + n : '' + n;
}

/** 把 'YYYY-MM-DD' + 'HH:mm' 解析为时间戳（北京时间） */
function ts(dateStr, timeStr) {
  var t = timeStr || '00:00';
  if (t.length === 5) t += ':00';
  return Date.parse(dateStr + 'T' + t + '+08:00');
}

function dayStart(dateStr) {
  return ts(dateStr, '00:00');
}

/** 用 UTC 字段读取北京时间，避免运行环境时区不同 */
function parts(t) {
  var d = new Date(t + TZ);
  return {
    y: d.getUTCFullYear(),
    m: d.getUTCMonth() + 1,
    d: d.getUTCDate(),
    hh: d.getUTCHours(),
    mm: d.getUTCMinutes(),
    ss: d.getUTCSeconds(),
    wd: d.getUTCDay()
  };
}

function fmtDate(t) {
  var p = parts(t);
  return p.y + '-' + pad(p.m) + '-' + pad(p.d);
}

function fmtTime(t) {
  var p = parts(t);
  return pad(p.hh) + ':' + pad(p.mm);
}

function fmtDateTime(t) {
  return fmtDate(t) + ' ' + fmtTime(t);
}

var WD_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function weekday(t) {
  return WD_CN[parts(t).wd];
}

function monthDay(dateStr) {
  var p = dateStr.split('-');
  return parseInt(p[1], 10) + '月' + parseInt(p[2], 10) + '日';
}

function addDays(dateStr, n) {
  return fmtDate(dayStart(dateStr) + n * DAY);
}

function dateList(startDate, count) {
  var out = [];
  for (var i = 0; i < count; i++) out.push(addDays(startDate, i));
  return out;
}

function daysBetween(a, b) {
  return Math.round((dayStart(b) - dayStart(a)) / DAY);
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function pad2(n) {
  return n < 10 ? '0' + n : '' + n;
}

/** 倒计时秒 → HH:MM:SS */
function countdownText(ms) {
  var s = Math.max(0, Math.floor(ms / 1000));
  var h = Math.floor(s / 3600);
  var m = Math.floor((s % 3600) / 60);
  var sec = s % 60;
  return pad2(h) + ':' + pad2(m) + ':' + pad2(sec);
}

/** 分钟 → '2 小时 36 分' / '45 分钟' */
function durationText(min) {
  min = Math.max(0, Math.round(min));
  if (min < 60) return min + ' 分钟';
  var h = Math.floor(min / 60);
  var m = min % 60;
  return m ? h + ' 小时 ' + m + ' 分' : h + ' 小时';
}

function greeting(hour, night) {
  if (night) return '夜里好';
  if (hour < 5) return '夜深了';
  if (hour < 9) return '早上好';
  if (hour < 12) return '上午好';
  if (hour < 14) return '午后好';
  if (hour < 18) return '下午好';
  return '晚上好';
}

function debounce(fn, ms) {
  var timer = null;
  return function () {
    var self = this;
    var args = arguments;
    if (timer) clearTimeout(timer);
    timer = setTimeout(function () { fn.apply(self, args); }, ms);
  };
}

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function uid(prefix) {
  return prefix + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
}

/** 相对日期：今天 / 昨天 / 12月21日 */
function relDay(dateStr, today) {
  var diff = daysBetween(dateStr, today);
  if (diff === 0) return '今天';
  if (diff === 1) return '昨天';
  if (diff === 2) return '前天';
  return monthDay(dateStr);
}

module.exports = {
  TZ: TZ, DAY: DAY, HOUR: HOUR,
  pad: pad, ts: ts, dayStart: dayStart, parts: parts,
  fmtDate: fmtDate, fmtTime: fmtTime, fmtDateTime: fmtDateTime,
  weekday: weekday, monthDay: monthDay, addDays: addDays, dateList: dateList,
  daysBetween: daysBetween, clamp: clamp, pad2: pad2,
  countdownText: countdownText, durationText: durationText, greeting: greeting,
  debounce: debounce, clone: clone, uid: uid, relDay: relDay
};
