/**
 * 本地数据层：乘客、订单、搜索历史
 * 全部落在 wx.storage，重开小程序依然在。
 */

const K_PASSENGERS = 'train_passengers_v1';
const K_ORDERS = 'train_orders_v1';
const K_HISTORY = 'train_search_v1';
const K_PROFILE = 'train_profile_v1';

function read(key, def) {
  try {
    const v = wx.getStorageSync(key);
    return (v === '' || v === null || v === undefined) ? def : v;
  } catch (e) {
    return def;
  }
}

function write(key, val) {
  try { wx.setStorageSync(key, val); } catch (e) {}
}

/* ---------------- 乘客 ---------------- */
function getPassengers() {
  return read(K_PASSENGERS, []);
}

function savePassengers(list) {
  write(K_PASSENGERS, list);
}

function addPassenger(p) {
  const list = getPassengers();
  list.push(p);
  savePassengers(list);
  return list;
}

function removePassenger(id) {
  const list = getPassengers().filter(function (x) { return x.id !== id; });
  savePassengers(list);
  return list;
}

function updatePassenger(p) {
  const list = getPassengers().map(function (x) { return x.id === p.id ? p : x; });
  savePassengers(list);
  return list;
}

/* ---------------- 订单 ---------------- */
function getOrders() {
  return read(K_ORDERS, []);
}

function saveOrders(list) {
  write(K_ORDERS, list);
}

function addOrder(order) {
  const list = getOrders();
  list.unshift(order);
  saveOrders(list);
  return list;
}

function updateOrder(id, patch) {
  const list = getOrders().map(function (o) {
    return o.id === id ? Object.assign({}, o, patch) : o;
  });
  saveOrders(list);
  return list;
}

function findOrder(id) {
  return getOrders().filter(function (o) { return o.id === id; })[0] || null;
}

/* ---------------- 搜索历史 ---------------- */
function getHistory() {
  return read(K_HISTORY, []);
}

function addHistory(item) {
  let list = getHistory().filter(function (h) {
    return !(h.from === item.from && h.to === item.to);
  });
  list.unshift(item);
  list = list.slice(0, 6);
  write(K_HISTORY, list);
  return list;
}

/* ---------------- 资料 ---------------- */
function getProfile() {
  return read(K_PROFILE, {
    nickname: '旅行者',
    phone: '138****8866',
    level: '银卡会员',
    miles: 2860
  });
}

/* ---------------- 初始化 ---------------- */
function init() {
  // 首次进入给两位常用乘客，方便直接走完下单流程
  if (!getPassengers().length) {
    savePassengers([
      { id: 'p1', name: '林深', idType: '身份证', idNo: '330106199208154417', type: '成人票', phone: '13800138000' },
      { id: 'p2', name: '苏晚', idType: '身份证', idNo: '330106199405206628', type: '成人票', phone: '13900139000' }
    ]);
  }
}

function clearAll() {
  [K_ORDERS, K_HISTORY].forEach(function (k) {
    try { wx.removeStorageSync(k); } catch (e) {}
  });
  try { wx.removeStorageSync(K_PASSENGERS); } catch (e) {}
  init();
}

module.exports = {
  init: init,
  getPassengers: getPassengers,
  addPassenger: addPassenger,
  removePassenger: removePassenger,
  updatePassenger: updatePassenger,
  getOrders: getOrders,
  addOrder: addOrder,
  updateOrder: updateOrder,
  findOrder: findOrder,
  getHistory: getHistory,
  addHistory: addHistory,
  getProfile: getProfile,
  clearAll: clearAll
};
