/** 通用工具 */

function pad2(n) {
  return n < 10 ? '0' + n : '' + n;
}

/** 兼容 iOS / Android 的日期解析 */
function parseDate(input) {
  if (input instanceof Date) return input;
  if (typeof input === 'number') return new Date(input);
  const d = new Date(input);
  if (!isNaN(d.getTime())) return d;
  const fallback = new Date(String(input).replace(/-/g, '/').replace('T', ' ').slice(0, 19));
  return fallback;
}

/**
 * 倒计时
 * @returns {{ended:boolean, days:number, hours:number, minutes:number, seconds:number, total:number}}
 */
function countdown(target) {
  const t = parseDate(target).getTime();
  const diff = t - Date.now();
  if (isNaN(t)) {
    return { ended: false, days: 0, hours: 0, minutes: 0, seconds: 0, total: 0 };
  }
  const ended = diff <= 0;
  const abs = Math.abs(diff);
  const days = Math.floor(abs / 86400000);
  const hours = Math.floor((abs % 86400000) / 3600000);
  const minutes = Math.floor((abs % 3600000) / 60000);
  const seconds = Math.floor((abs % 60000) / 1000);
  return { ended, days, hours, minutes, seconds, total: diff };
}

/** 秒 -> mm:ss */
function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
}

/** 两点间直线距离（km） */
function distanceKm(lat1, lng1, lat2, lng2) {
  const rad = (v) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

function throttle(fn, wait) {
  let last = 0;
  let timer = null;
  return function () {
    const now = Date.now();
    const args = arguments;
    const ctx = this;
    if (now - last >= wait) {
      last = now;
      fn.apply(ctx, args);
    } else if (!timer) {
      timer = setTimeout(() => {
        timer = null;
        last = Date.now();
        fn.apply(ctx, args);
      }, wait - (now - last));
    }
  };
}

/* ---------------- 本地存储 ---------------- */
const WISH_KEY = 'wedding_wishes_v1';
const RSVP_KEY = 'wedding_rsvp_v1';

function getWishes() {
  try {
    return wx.getStorageSync(WISH_KEY) || [];
  } catch (e) {
    return [];
  }
}

function saveWishes(list) {
  try {
    wx.setStorageSync(WISH_KEY, list);
  } catch (e) {}
}

function getRsvp() {
  try {
    return wx.getStorageSync(RSVP_KEY) || null;
  } catch (e) {
    return null;
  }
}

function saveRsvp(data) {
  try {
    wx.setStorageSync(RSVP_KEY, data);
  } catch (e) {}
}

/** 手机号校验 */
function isPhone(v) {
  return /^1[3-9]\d{9}$/.test(String(v || '').trim());
}

/** 轻提示 */
function toast(title, icon) {
  wx.showToast({ title, icon: icon || 'none', duration: 1600 });
}

module.exports = {
  pad2,
  parseDate,
  countdown,
  formatClock,
  distanceKm,
  throttle,
  getWishes,
  saveWishes,
  getRsvp,
  saveRsvp,
  isPhone,
  toast
};
