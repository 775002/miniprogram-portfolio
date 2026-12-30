/**
 * 通用工具：日期、时长、余票生成、价格计算
 * 余票用「车次+日期+席别」的哈希决定，同一个车次同一天永远一致，
 * 列表页和详情页不会出现两张皮。
 */

function pad2(n) {
  return (n < 10 ? '0' : '') + n;
}

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** 'YYYY-MM-DD' 形式的今天 */
function todayStr() {
  const d = new Date();
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

function parseDate(s) {
  const p = String(s).split('-').map(Number);
  return new Date(p[0], p[1] - 1, p[2]);
}

/** 未来 n 天的日期列表 */
function dateList(n) {
  const out = [];
  const base = new Date();
  base.setHours(0, 0, 0, 0);
  for (let i = 0; i < n; i++) {
    const d = new Date(base.getTime() + i * 86400000);
    out.push({
      date: d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()),
      md: (d.getMonth() + 1) + '月' + d.getDate() + '日',
      day: d.getDate(),
      month: d.getMonth() + 1,
      week: '周' + '日一二三四五六'[d.getDay()],
      isWeekend: d.getDay() === 0 || d.getDay() === 6,
      isToday: i === 0,
      isTomorrow: i === 1
    });
  }
  return out;
}

function weekdayOf(dateStr) {
  const d = parseDate(dateStr);
  return '周' + '日一二三四五六'[d.getDay()];
}

function mdOf(dateStr) {
  const d = parseDate(dateStr);
  return (d.getMonth() + 1) + '月' + d.getDate() + '日';
}

function timeToMin(t) {
  const p = String(t).split(':').map(Number);
  return p[0] * 60 + p[1];
}

/** 运行时长（自动处理跨天） */
function duration(depart, arrive) {
  let m = timeToMin(arrive) - timeToMin(depart);
  let cross = 0;
  if (m < 0) { m += 1440; cross = 1; }
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return {
    minutes: m,
    cross: cross,
    text: (cross ? '+' : '') + h + '时' + (mm ? mm + '分' : '')
  };
}

/** 席别配置：动车没有商务座 */
function seatTypes(train) {
  const isD = String(train.code).charAt(0) === 'D';
  return isD
    ? [
        { type: '一等座', mult: 1.6 },
        { type: '二等座', mult: 1 },
        { type: '无座', mult: 1 }
      ]
    : [
        { type: '商务座', mult: 3.15 },
        { type: '一等座', mult: 1.68 },
        { type: '二等座', mult: 1 },
        { type: '无座', mult: 1 }
      ];
}

function money(n) {
  const v = Math.round(n * 10) / 10;
  return v % 1 === 0 ? String(v) : v.toFixed(1);
}

/**
 * 生成某车次某天的席别列表（含价格与余票）
 * 价格随周末小幅上浮，余票按哈希稳定分布
 */
function buildSeats(train, dateStr) {
  const d = parseDate(dateStr);
  const weekendUp = (d.getDay() === 5 || d.getDay() === 6 || d.getDay() === 0) ? 1.06 : 1;
  return seatTypes(train).map(function (s) {
    const key = train.code + '|' + dateStr + '|' + s.type;
    const h = hash(key);
    let left;
    if (s.type === '商务座') left = h % 7;
    else if (s.type === '一等座') left = h % 34;
    else if (s.type === '二等座') left = h % 180;
    else left = h % 60;
    // 让部分车次出现"无票"，更真实
    if (s.type !== '无座' && h % 11 === 0) left = 0;
    return {
      type: s.type,
      price: money(train.base * s.mult * weekendUp),
      left: left,
      available: left > 0
    };
  });
}

/** 最低可售价（用于列表展示） */
function lowestPrice(train, dateStr) {
  const seats = buildSeats(train, dateStr).filter(function (s) { return s.type !== '无座'; });
  const avail = seats.filter(function (s) { return s.available; });
  const pool = avail.length ? avail : seats;
  return pool.reduce(function (min, s) { return Math.min(min, Number(s.price)); }, 99999);
}

/** 距离发车还剩多久（用于行程卡） */
function untilDeparture(dateStr, timeStr) {
  const d = parseDate(dateStr);
  const t = String(timeStr).split(':').map(Number);
  d.setHours(t[0], t[1], 0, 0);
  const diff = d.getTime() - Date.now();
  if (diff <= 0) return { passed: true, text: '已发车' };
  const day = Math.floor(diff / 86400000);
  const hour = Math.floor((diff % 86400000) / 3600000);
  const min = Math.floor((diff % 3600000) / 60000);
  let text;
  if (day > 0) text = day + ' 天 ' + hour + ' 小时后发车';
  else if (hour > 0) text = hour + ' 小时 ' + min + ' 分钟后发车';
  else text = min + ' 分钟后发车';
  return { passed: false, text: text, urgent: diff < 3600000 };
}

function toast(title, icon) {
  wx.showToast({ title: title, icon: icon || 'none', duration: 1600 });
}

function vibrate(type) {
  if (wx.vibrateShort) wx.vibrateShort({ type: type || 'light' });
}

/** 订单号：日期 + 6 位随机 */
function orderNo() {
  const d = new Date();
  return '' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) +
    pad2(d.getHours()) + pad2(d.getMinutes()) + Math.floor(Math.random() * 900000 + 100000);
}

module.exports = {
  pad2: pad2,
  hash: hash,
  todayStr: todayStr,
  parseDate: parseDate,
  dateList: dateList,
  weekdayOf: weekdayOf,
  mdOf: mdOf,
  timeToMin: timeToMin,
  duration: duration,
  seatTypes: seatTypes,
  buildSeats: buildSeats,
  lowestPrice: lowestPrice,
  money: money,
  untilDeparture: untilDeparture,
  toast: toast,
  vibrate: vibrate,
  orderNo: orderNo
};
