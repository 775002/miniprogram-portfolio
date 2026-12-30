/**
 * common/util.js · 公共工具（日期、文本、正则高亮、正文解析、轻量节流）
 * 所有页面共享，避免在页面里重复造轮子。
 */

function pad(n) {
  return n < 10 ? '0' + n : '' + n;
}

function toDate(v) {
  if (v instanceof Date) return v;
  var s = String(v || '').replace(/-/g, '/');
  var d = new Date(s);
  return isNaN(d.getTime()) ? new Date() : d;
}

function formatDate(v, fmt) {
  var d = toDate(v);
  var f = fmt || 'YYYY-MM-DD';
  return f
    .replace('YYYY', d.getFullYear())
    .replace('MM', pad(d.getMonth() + 1))
    .replace('DD', pad(d.getDate()))
    .replace('HH', pad(d.getHours()))
    .replace('mm', pad(d.getMinutes()));
}

function monthDay(v) {
  return formatDate(v, 'MM-DD');
}

function weekday(v) {
  var names = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  return names[toDate(v).getDay()];
}

/** 12-14 / 昨天 / 3 天前 / 2025-11-20 */
function fromNow(v) {
  var d = toDate(v);
  var now = new Date();
  var diff = now.getTime() - d.getTime();
  if (diff < 0) return formatDate(d, 'MM-DD');
  var min = Math.floor(diff / 60000);
  if (min < 1) return '刚刚';
  if (min < 60) return min + ' 分钟前';
  var hour = Math.floor(min / 60);
  if (hour < 24) return hour + ' 小时前';
  var day = Math.floor(hour / 24);
  if (day === 1) return '昨天';
  if (day < 8) return day + ' 天前';
  return formatDate(d, 'MM-DD');
}

function greeting(hour) {
  if (hour < 5) return '夜深了';
  if (hour < 8) return '清晨好';
  if (hour < 12) return '上午好';
  if (hour < 14) return '中午好';
  if (hour < 18) return '下午好';
  if (hour < 23) return '晚上好';
  return '夜深了';
}

/** 中文字数：汉字按 1 计，英文单词按 1 计 */
function wordCount(str) {
  var s = String(str || '');
  var cn = (s.match(/[\u4e00-\u9fa5]/g) || []).length;
  var en = (s.match(/[a-zA-Z]+/g) || []).length;
  return cn + en;
}

function readMinutes(str) {
  return Math.max(1, Math.round(wordCount(str) / 330));
}

/** 把 blocks 拍平成纯文本，用于统计字数与搜索 */
function blocksToText(blocks) {
  var out = [];
  (blocks || []).forEach(function (b) {
    if (b.x) out.push(b.x);
    if (b.items) {
      b.items.forEach(function (it) { out.push(it.k + ' ' + it.v); });
    }
  });
  return out.join('\n');
}

function uid(prefix) {
  return (prefix || 'id') + '_' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
}

var _timers = {};
/** 按 key 防抖，避免多个页面互相覆盖 */
function debounce(key, fn, wait) {
  return function () {
    var ctx = this;
    var args = arguments;
    if (_timers[key]) clearTimeout(_timers[key]);
    _timers[key] = setTimeout(function () {
      _timers[key] = null;
      fn.apply(ctx, args);
    }, wait || 200);
  };
}

/** 关键词高亮：返回 [{ s, hit }] */
function segments(text, kw) {
  var s = String(text || '');
  var k = String(kw || '').trim();
  if (!k) return [{ s: s, hit: false }];
  var out = [];
  var low = s.toLowerCase();
  var key = k.toLowerCase();
  var i = 0;
  while (i < s.length) {
    var at = low.indexOf(key, i);
    if (at < 0) {
      out.push({ s: s.slice(i), hit: false });
      break;
    }
    if (at > i) out.push({ s: s.slice(i, at), hit: false });
    out.push({ s: s.slice(at, at + k.length), hit: true });
    i = at + k.length;
  }
  return out;
}

function shuffle(arr) {
  var a = (arr || []).slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

/**
 * 轻量 Markdown → blocks
 * # 标题   > 引用   ``` 代码块   - 列表   --- 分隔线   其余为段落
 */
function parseBody(text) {
  var lines = String(text || '').replace(/\r/g, '').split('\n');
  var blocks = [];
  var i = 0;
  while (i < lines.length) {
    var line = lines[i];
    var s = line.trim();
    if (!s) { i++; continue; }

    if (s.indexOf('```') === 0) {
      var lang = s.slice(3).trim() || 'code';
      var buf = [];
      i++;
      while (i < lines.length && lines[i].trim().indexOf('```') !== 0) {
        buf.push(lines[i]);
        i++;
      }
      i++;
      blocks.push({ t: 'code', lang: lang, x: buf.join('\n') });
      continue;
    }
    if (s.indexOf('## ') === 0 || s.indexOf('# ') === 0) {
      blocks.push({ t: 'h', x: s.replace(/^#+\s*/, '') });
      i++; continue;
    }
    if (s.indexOf('> ') === 0) {
      var quote = [s.slice(2)];
      i++;
      while (i < lines.length && lines[i].trim().indexOf('> ') === 0) {
        quote.push(lines[i].trim().slice(2));
        i++;
      }
      blocks.push({ t: 'q', x: quote.join(' ') });
      continue;
    }
    if (s === '---' || s === '***') {
      blocks.push({ t: 'hr' });
      i++; continue;
    }
    if (s.indexOf('- ') === 0) {
      var items = [];
      while (i < lines.length && lines[i].trim().indexOf('- ') === 0) {
        items.push({ k: '', v: lines[i].trim().slice(2) });
        i++;
      }
      blocks.push({ t: 'li', items: items });
      continue;
    }
    // 段落：连续非空行合并
    var para = [];
    while (i < lines.length && lines[i].trim() &&
      !/^(#|> |```|- |---$|\*\*\*$)/.test(lines[i].trim())) {
      para.push(lines[i].trim());
      i++;
    }
    blocks.push({ t: 'p', x: para.join('') });
  }
  return blocks;
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

module.exports = {
  pad: pad,
  toDate: toDate,
  formatDate: formatDate,
  monthDay: monthDay,
  weekday: weekday,
  fromNow: fromNow,
  greeting: greeting,
  wordCount: wordCount,
  readMinutes: readMinutes,
  blocksToText: blocksToText,
  uid: uid,
  debounce: debounce,
  segments: segments,
  shuffle: shuffle,
  parseBody: parseBody,
  clamp: clamp
};
