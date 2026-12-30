/**
 * 通用小工具：金额、日期、新鲜度、高亮、倒计时、防抖
 */
function pad(n) {
  return n < 10 ? '0' + n : '' + n;
}

/** 金额：39.9 / 68 / 1234.5 -> '39.9' '68' '1,234.5'（最多两位小数，去掉无意义的 0） */
function price(n) {
  var v = Math.round((Number(n) || 0) * 100) / 100;
  var s = v.toFixed(2).replace(/\.?0+$/, '');
  var parts = s.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return parts.join('.');
}

/** 价格拆分，便于大小字号排版 */
function splitPrice(n) {
  var s = price(n);
  var i = s.indexOf('.');
  return i < 0 ? { int: s, dec: '' } : { int: s.slice(0, i), dec: s.slice(i) };
}

/** 两位小数金额（账单、合计） */
function amount(n) {
  var v = Math.round((Number(n) || 0) * 100) / 100;
  var parts = v.toFixed(2).split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return parts.join('.');
}

function dateStr(d) {
  d = d ? new Date(d) : new Date();
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

function monthDay(d) {
  d = new Date(d);
  return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
}

function timeStr(d) {
  d = new Date(d);
  return pad(d.getHours()) + ':' + pad(d.getMinutes());
}

function weekText(d) {
  var w = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][new Date(d).getDay()];
  return w;
}

function fullTime(d) {
  d = new Date(d);
  return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + timeStr(d);
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function debounce(fn, wait) {
  var timer = null;
  return function () {
    var ctx = this;
    var args = arguments;
    if (timer) clearTimeout(timer);
    timer = setTimeout(function () {
      timer = null;
      fn.apply(ctx, args);
    }, wait);
  };
}

/**
 * 新鲜度：以商品入店时间（seededAt）为锚点倒计时
 * 等级：剩余 > 50% 最佳赏味 / > 20% 尽快食用 / 其余 限时特惠
 */
function freshInfo(p, now, base) {
  now = now || Date.now();
  base = base || now;
  var totalSec = p.shelfHours * 3600;
  var usedSec = p.pickHoursAgo * 3600 + Math.max(0, (now - base) / 1000);
  var remainSec = Math.max(0, totalSec - usedSec);
  var ratio = totalSec > 0 ? remainSec / totalSec : 0;
  var level = ratio > 0.5 ? 'good' : ratio > 0.2 ? 'warn' : 'urgent';
  var remainH = remainSec / 3600;
  var text;
  if (remainSec <= 0) {
    text = '已到赏味期末';
  } else if (remainH >= 1) {
    text = Math.floor(remainH) + ' 小时 ' + Math.floor((remainSec % 3600) / 60) + ' 分';
  } else {
    text = Math.max(1, Math.ceil(remainSec / 60)) + ' 分钟';
  }
  return {
    remainSec: Math.floor(remainSec),
    remainH: Math.round(remainH * 10) / 10,
    ratio: ratio,
    pct: Math.round(ratio * 100),
    level: level,
    levelText: level === 'good' ? '最佳赏味' : level === 'warn' ? '尽快食用' : '限时特惠',
    text: text
  };
}

/** 拼团剩余时间：毫秒 -> '1 天 04:12' / '03:18' */
function countdown(ms) {
  if (ms <= 0) return '已结束';
  var s = Math.floor(ms / 1000);
  var d = Math.floor(s / 86400);
  var h = Math.floor((s % 86400) / 3600);
  var m = Math.floor((s % 3600) / 60);
  var sec = s % 60;
  if (d > 0) return d + ' 天 ' + pad(h) + ':' + pad(m);
  return pad(h) + ':' + pad(m) + ':' + pad(sec);
}

/** 搜索高亮：把命中关键词切成 {t, hit} 片段 */
function highlight(text, q) {
  text = text || '';
  q = (q || '').trim();
  if (!q) return [{ t: text, hit: false }];
  var out = [];
  var lower = text.toLowerCase();
  var needle = q.toLowerCase();
  var idx = 0;
  while (idx < text.length) {
    var hit = lower.indexOf(needle, idx);
    if (hit < 0) {
      out.push({ t: text.slice(idx), hit: false });
      break;
    }
    if (hit > idx) out.push({ t: text.slice(idx, hit), hit: false });
    out.push({ t: text.slice(hit, hit + q.length), hit: true });
    idx = hit + q.length;
  }
  return out;
}

function orderNo(now) {
  var d = new Date(now || Date.now());
  return 'CZ' + String(d.getFullYear()).slice(2) + pad(d.getMonth() + 1) + pad(d.getDate()) +
    pad(d.getHours()) + pad(d.getMinutes()) + pad(Math.floor(Math.random() * 90) + 10);
}

module.exports = {
  pad: pad,
  price: price,
  splitPrice: splitPrice,
  amount: amount,
  dateStr: dateStr,
  monthDay: monthDay,
  timeStr: timeStr,
  weekText: weekText,
  fullTime: fullTime,
  clamp: clamp,
  debounce: debounce,
  freshInfo: freshInfo,
  countdown: countdown,
  highlight: highlight,
  orderNo: orderNo
};
