/**
 * 本机状态仓库：菜篮、订单、消息、收藏、拼团记录
 * 真实环境由服务端会话与 MySQL 承担，这里只负责“导入即用”的演示数据
 */
var data = require('./data.js');

var KEY = 'chenzhai:state:v1';

var state = null;

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function seed() {
  var now = Date.now();
  return {
    v: 1,
    seededAt: now,
    seq: 100,
    cart: [
      { id: 'strawberry', qty: 1, checked: true },
      { id: 'orange', qty: 1, checked: true },
      { id: 'lettuce', qty: 1, checked: false }
    ],
    orders: clone(data.SEED_ORDERS),
    messages: clone(data.SEED_MESSAGES),
    points: 1280,
    couponId: '',
    usedCoupons: [],
    addressId: 'a1',
    slotId: 's1',
    favs: ['strawberry'],
    recentSearch: ['草莓', '冬笋', '车厘子'],
    groupsJoined: [],
    groupExtra: {},
    groupEnds: { g1: now + 48 * 60000, g2: now + 96 * 60000, g3: now + 25 * 60000 },
    customGroups: []
  };
}

function init() {
  if (state) return state;
  try {
    var saved = wx.getStorageSync(KEY);
    if (saved && saved.v === 1 && saved.cart && saved.orders) {
      state = saved;
      return state;
    }
  } catch (e) {}
  state = seed();
  save();
  return state;
}

function save() {
  if (!state) return;
  try {
    wx.setStorageSync(KEY, state);
  } catch (e) {}
}

function get() {
  return init();
}

function touch() {
  save();
}

function nextSeq() {
  var s = get();
  s.seq = (s.seq || 100) + 1;
  return s.seq;
}

function reset() {
  state = seed();
  save();
  return state;
}

module.exports = {
  KEY: KEY,
  init: init,
  get: get,
  save: save,
  touch: touch,
  nextSeq: nextSeq,
  reset: reset
};
