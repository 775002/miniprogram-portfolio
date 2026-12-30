/**
 * common/store.js · 本地状态层
 * 全项目唯一直接读写 wx.getStorageSync / wx.setStorageSync 的地方。
 * 状态键 starport:state:v1，包含设置、地址簿、订单、优惠券与订单序号。
 */

var data = require('./data.js');

var KEY = 'starport:state:v1';
var cache = null;

function build() {
  return {
    v: 1,
    settings: { motion: 'high', haptic: true },
    addresses: data.seedAddresses(),
    orders: data.seedOrders(),
    coupons: data.seedCoupons(),
    seq: 6
  };
}

function persist() {
  try {
    wx.setStorageSync(KEY, cache);
  } catch (e) {
    // 存储失败时保留内存态，不阻断流程
  }
}

function init() {
  if (cache) return cache;
  var saved = null;
  try {
    saved = wx.getStorageSync(KEY);
  } catch (e) {
    saved = null;
  }
  if (!saved || saved.v !== 1) {
    cache = build();
    persist();
  } else {
    // 补齐旧版本可能缺的字段
    if (!saved.settings) saved.settings = { motion: 'high', haptic: true };
    if (!saved.addresses) saved.addresses = data.seedAddresses();
    if (!saved.orders) saved.orders = data.seedOrders();
    if (!saved.coupons) saved.coupons = data.seedCoupons();
    if (!saved.seq) saved.seq = 6;
    cache = saved;
  }
  return cache;
}

function state() {
  if (!cache) init();
  return cache;
}

function save() {
  if (!cache) cache = build();
  persist();
}

function setting(key) {
  return state().settings[key];
}

function setSetting(key, value) {
  state().settings[key] = value;
  save();
}

/** 重置演示数据：订单、地址、优惠券、设置全部回到初始 */
function reset() {
  cache = build();
  persist();
  return cache;
}

module.exports = {
  KEY: KEY,
  init: init,
  state: state,
  save: save,
  setting: setting,
  setSetting: setSetting,
  reset: reset
};
