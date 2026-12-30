/** 通用小工具：日期、哈希、格式化、轻提示 */

function pad2(n) {
  return n < 10 ? '0' + n : '' + n;
}

function parseDate(str) {
  const p = String(str).split('-');
  return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2] || 1));
}

function today() {
  const d = new Date();
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

const CN_NUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

/** 12 → 十二，21 → 二十一 */
function cnNumber(n) {
  n = Number(n);
  if (n <= 10) return n === 10 ? '十' : CN_NUM[n];
  if (n < 20) return '十' + CN_NUM[n - 10];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return CN_NUM[t] + '十' + (o ? CN_NUM[o] : '');
}

/** 2026-12-10 → 12月10日 */
function mdText(str) {
  const d = parseDate(str);
  return (d.getMonth() + 1) + '月' + d.getDate() + '日';
}

/** 2026-12-10 → 十二月十日 */
function cnDate(str) {
  const d = parseDate(str);
  return cnNumber(d.getMonth() + 1) + '月' + cnNumber(d.getDate()) + '日';
}

const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function weekday(str) {
  return WEEK[parseDate(str).getDay()];
}

/** 今天 / 昨天 / 3 天前 / 11月2日 */
function relative(str) {
  const d = parseDate(str);
  const now = new Date();
  const a = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const diff = Math.round((b - a) / 86400000);
  if (diff <= 0) return '今天';
  if (diff === 1) return '昨天';
  if (diff < 7) return diff + '天前';
  return mdText(str);
}

/** FNV-1a，用来做「同一天同一结果」的确定性随机 */
function hash(str) {
  let h = 2166136261;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h * 16777619) >>> 0;
  }
  return h >>> 0;
}

/** 1284 → 1.2k */
function warmText(n) {
  n = Number(n) || 0;
  if (n < 1000) return String(n);
  return (n / 1000).toFixed(1).replace('.0', '') + 'k';
}

function toast(title) {
  wx.showToast({ title: title, icon: 'none', duration: 1600 });
}

function haptic(type) {
  try {
    if (wx.vibrateShort) wx.vibrateShort({ type: type || 'light' });
  } catch (e) {}
}

/** 把作者名压成 1 个字做头像 */
function initial(name) {
  const s = String(name || '读者').trim();
  if (!s || s === '一位读者') return '读';
  return s.slice(0, 1);
}

module.exports = {
  pad2, parseDate, today, cnNumber, mdText, cnDate, weekday,
  relative, hash, warmText, toast, haptic, initial
};
