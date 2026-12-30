/**
 * common/util.js · 跨页面公共工具
 * 日期、金额、手机号脱敏、防抖、距离与随机数，全项目只此一份，避免出现第二个重复工具文件。
 */

function pad(n) {
  return n < 10 ? '0' + n : '' + n;
}

/** 时间戳格式化，支持 YYYY MM DD HH mm */
function formatDate(ts, fmt) {
  var d = ts instanceof Date ? ts : new Date(ts);
  var f = fmt || 'MM-DD HH:mm';
  return f
    .replace('YYYY', d.getFullYear())
    .replace('MM', pad(d.getMonth() + 1))
    .replace('DD', pad(d.getDate()))
    .replace('HH', pad(d.getHours()))
    .replace('mm', pad(d.getMinutes()))
    .replace('ss', pad(d.getSeconds()));
}

function weekday(ts) {
  var names = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  return names[new Date(ts).getDay()];
}

/** 抬头：问候语按小时分段 */
function greeting(hour) {
  if (hour < 5) return '夜深了';
  if (hour < 9) return '早安';
  if (hour < 12) return '上午好';
  if (hour < 14) return '午安';
  if (hour < 18) return '下午好';
  if (hour < 23) return '晚上好';
  return '夜深了';
}

function dateLine(ts) {
  var d = ts instanceof Date ? ts : new Date(ts);
  return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 · ' + weekday(d.getTime());
}

/** 相对时间：刚刚 / n 分钟前 / n 小时前 / 昨天 / MM-DD */
function fromNow(ts) {
  var diff = Date.now() - new Date(ts).getTime();
  if (diff < 0) return formatDate(ts, 'MM-DD HH:mm');
  var min = Math.floor(diff / 60000);
  if (min < 1) return '刚刚';
  if (min < 60) return min + ' 分钟前';
  var hour = Math.floor(min / 60);
  if (hour < 24) return hour + ' 小时前';
  if (hour < 48) return '昨天';
  return formatDate(ts, 'MM-DD');
}

/** 倒计时文案：还有 x 小时 y 分 */
function countdown(target) {
  var diff = target - Date.now();
  if (diff <= 0) return '即将送达';
  var min = Math.ceil(diff / 60000);
  if (min < 60) return '约 ' + min + ' 分钟';
  var hour = Math.floor(min / 60);
  var rest = min % 60;
  return '约 ' + hour + ' 小时' + (rest ? ' ' + rest + ' 分' : '');
}

function money(n) {
  return Number(n || 0).toFixed(2);
}

/** 去掉无意义小数：12.00 → 12，12.50 → 12.5 */
function price(n) {
  var v = Number(n || 0);
  return v.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
}

function maskPhone(p) {
  var s = String(p || '');
  if (s.length !== 11) return s;
  return s.slice(0, 3) + '****' + s.slice(7);
}

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

var timers = {};
/** 防抖：同一个 key 只保留最后一次调用 */
function debounce(key, fn, wait) {
  return function () {
    var ctx = this;
    var args = arguments;
    if (timers[key]) clearTimeout(timers[key]);
    timers[key] = setTimeout(function () {
      timers[key] = null;
      fn.apply(ctx, args);
    }, wait || 300);
  };
}

function uid(prefix) {
  return (prefix || 'id') + '_' + Date.now().toString(36) + Math.floor(Math.random() * 900 + 100);
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/** 两点球面距离，返回公里，保留一位小数 */
function distanceKm(lat1, lng1, lat2, lng2) {
  var R = 6371;
  var toRad = Math.PI / 180;
  var dLat = (lat2 - lat1) * toRad;
  var dLng = (lng2 - lng1) * toRad;
  var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

/** 订单号：SP + 年月日 + 4 位序号 */
function orderNo(seq) {
  var d = new Date();
  return 'SP' + String(d.getFullYear()).slice(2) + pad(d.getMonth() + 1) + pad(d.getDate()) +
    String(seq).padStart(4, '0');
}

module.exports = {
  pad: pad,
  formatDate: formatDate,
  weekday: weekday,
  greeting: greeting,
  dateLine: dateLine,
  fromNow: fromNow,
  countdown: countdown,
  money: money,
  price: price,
  maskPhone: maskPhone,
  clamp: clamp,
  debounce: debounce,
  uid: uid,
  pick: pick,
  distanceKm: distanceKm,
  orderNo: orderNo
};
