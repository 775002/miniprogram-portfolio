/**
 * 通用工具：格式化 / 日期 / 颜色 / 轻量函数
 */
function pad(n) {
  return (n < 10 ? '0' : '') + n;
}

/** 金额：1234.5 → '1,234.50' */
function money(n, dec) {
  const d = dec === undefined ? 2 : dec;
  let v = Number(n || 0);
  const neg = v < 0;
  v = Math.abs(v);
  v = v.toFixed(d);
  const parts = v.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (neg ? '-' : '') + parts.join('.');
}

/** 金额拆分：整数部分与小数部分，给大字号排版用 */
function splitMoney(n) {
  const v = Math.abs(Number(n || 0)).toFixed(2).split('.');
  return { int: v[0].replace(/\B(?=(\d{3})+(?!\d))/g, ','), dec: v[1] };
}

function dateStr(d) {
  const x = d instanceof Date ? d : new Date(d);
  return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate());
}

function monthStr(d) {
  const x = d instanceof Date ? d : new Date(d);
  return x.getFullYear() + '-' + pad(x.getMonth() + 1);
}

function dayLabel(str) {
  const now = new Date();
  const today = dateStr(now);
  const y = new Date(now.getTime() - 86400000);
  const p = new Date(now.getTime() - 172800000);
  if (str === today) return '今天';
  if (str === dateStr(y)) return '昨天';
  if (str === dateStr(p)) return '前天';
  const a = str.split('-');
  return Number(a[1]) + ' 月 ' + Number(a[2]) + ' 日';
}

const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function weekday(str) {
  const a = String(str).split('-');
  return WEEK[new Date(Number(a[0]), Number(a[1]) - 1, Number(a[2])).getDay()];
}

function monthTitle(str) {
  const a = String(str).split('-');
  return a[0] + ' 年 ' + Number(a[1]) + ' 月';
}

function greeting(h) {
  h = h === undefined ? new Date().getHours() : h;
  if (h < 6) return '夜深了，账还没记完吗';
  if (h < 11) return '早上好，今天想记点什么';
  if (h < 14) return '中午好，午饭记了吗';
  if (h < 18) return '下午好，账本空空的时候最美';
  if (h < 23) return '晚上好，一起把今天记下来';
  return '夜深了，明天再记也不迟';
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function uid(prefix) {
  return (prefix || 'id') + Math.random().toString(36).slice(2, 8);
}

function debounce(key, fn, wait) {
  const k = '_db_' + key;
  const self = this;
  return function () {
    const args = arguments;
    if (self[k]) clearTimeout(self[k]);
    self[k] = setTimeout(function () {
      self[k] = null;
      fn.apply(self, args);
    }, wait || 200);
  };
}

function hexToRgb(hex) {
  const h = String(hex).replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function rgba(hex, a) {
  const c = hexToRgb(hex);
  return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
}

/** 把颜色向白色（t>0）或黑色（t<0）混合 */
function mix(hex, t) {
  const c = hexToRgb(hex);
  const target = t >= 0 ? 255 : 0;
  const k = Math.abs(t);
  const out = c.map(function (v) {
    return pad(Math.round(v + (target - v) * k).toString(16)).slice(-2);
  });
  return '#' + out.join('');
}

module.exports = {
  pad: pad,
  money: money,
  splitMoney: splitMoney,
  dateStr: dateStr,
  monthStr: monthStr,
  dayLabel: dayLabel,
  weekday: weekday,
  monthTitle: monthTitle,
  greeting: greeting,
  clamp: clamp,
  pick: pick,
  uid: uid,
  debounce: debounce,
  hexToRgb: hexToRgb,
  rgba: rgba,
  mix: mix
};
