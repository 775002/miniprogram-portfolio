/**
 * common/util.js · 通用小工具（日期、颜色、节流、随机）
 */

function pad(n) {
  return n < 10 ? '0' + n : '' + n;
}

function formatDate(d, sep) {
  d = d || new Date();
  sep = sep || '-';
  return d.getFullYear() + sep + pad(d.getMonth() + 1) + sep + pad(d.getDate());
}

function dateLine(d) {
  d = d || new Date();
  var w = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
  return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 · ' + w;
}

function greeting(h) {
  h = typeof h === 'number' ? h : new Date().getHours();
  if (h < 5) return '夜深了';
  if (h < 9) return '早安';
  if (h < 12) return '上午好';
  if (h < 14) return '午安';
  if (h < 18) return '下午好';
  if (h < 23) return '晚上好';
  return '夜深了';
}

function clamp(v, a, b) {
  return v < a ? a : (v > b ? b : v);
}

function uid(prefix) {
  return (prefix || 'id') + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function debounce(key, fn, wait) {
  var map = debounce._m || (debounce._m = {});
  return function () {
    var self = this;
    var args = arguments;
    if (map[key]) clearTimeout(map[key]);
    map[key] = setTimeout(function () {
      delete map[key];
      fn.apply(self, args);
    }, wait || 200);
  };
}

/* ---------- 颜色工具 ---------- */

function hexToRgb(hex) {
  hex = (hex || '#000000').replace('#', '');
  if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
  var n = parseInt(hex, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgba(hex, a) {
  var c = hexToRgb(hex);
  return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + a + ')';
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  var max = Math.max(r, g, b), min = Math.min(r, g, b);
  var h = 0, s = 0, l = (max + min) / 2;
  if (max !== min) {
    var d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return { h: h, s: s, l: l };
}

function hexToHsl(hex) {
  var c = hexToRgb(hex);
  return rgbToHsl(c.r, c.g, c.b);
}

/** 两色混合，t 为 0~1 */
function mix(hexA, hexB, t) {
  var a = hexToRgb(hexA), b = hexToRgb(hexB);
  var r = Math.round(a.r + (b.r - a.r) * t);
  var g = Math.round(a.g + (b.g - a.g) * t);
  var bl = Math.round(a.b + (b.b - a.b) * t);
  return '#' + [r, g, bl].map(function (v) { return pad16(v); }).join('');
}

function pad16(v) {
  var s = clamp(Math.round(v), 0, 255).toString(16);
  return s.length < 2 ? '0' + s : s;
}

/** 按亮度挑文字色：深底用浅字，浅底用深字 */
function readable(hex, dark, light) {
  var c = hexToRgb(hex);
  var l = (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255;
  return l > 0.62 ? (dark || '#2B3A46') : (light || '#FFFFFF');
}

module.exports = {
  pad: pad,
  formatDate: formatDate,
  dateLine: dateLine,
  greeting: greeting,
  clamp: clamp,
  uid: uid,
  pick: pick,
  debounce: debounce,
  hexToRgb: hexToRgb,
  rgba: rgba,
  rgbToHsl: rgbToHsl,
  hexToHsl: hexToHsl,
  mix: mix,
  readable: readable
};
