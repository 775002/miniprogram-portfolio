/**
 * 本地状态：唯一一份缓存，键 homebook:state:v1
 * 首次启动 / 版本不符 / 重置演示数据时写入种子。
 */
const data = require('./data.js');

const KEY = 'homebook:state:v1';
const VERSION = 1;
let S = null;

function seed() {
  return {
    v: VERSION,
    settings: { sound: true, haptic: true, motion: 'high' },
    bills: data.seedBills(),
    books: JSON.parse(JSON.stringify(data.BOOKS)),
    members: JSON.parse(JSON.stringify(data.MEMBERS)),
    rules: JSON.parse(JSON.stringify(data.RULES)),
    budget: JSON.parse(JSON.stringify(data.BUDGET)),
    deleted: [],
    seq: 9000,
    rev: 1,
    syncAt: Date.now()
  };
}

function init() {
  let raw = '';
  try { raw = wx.getStorageSync(KEY); } catch (e) { raw = ''; }
  let ok = false;
  if (raw && typeof raw === 'object' && raw.v === VERSION && Array.isArray(raw.bills)) ok = true;
  if (typeof raw === 'string' && raw) {
    try {
      const o = JSON.parse(raw);
      if (o && o.v === VERSION && Array.isArray(o.bills)) { raw = o; ok = true; }
    } catch (e) { ok = false; }
  }
  S = ok ? raw : seed();
  if (!ok) save();
  return S;
}

function save() {
  if (!S) return;
  try { wx.setStorageSync(KEY, S); } catch (e) { /* 忽略写入异常，页面仍可用内存态 */ }
}

function state() {
  if (!S) init();
  return S;
}

function setting(k) {
  return !!state().settings[k];
}

function setSetting(k, v) {
  state().settings[k] = !!v;
  save();
}

/** 任何写入后调用：推进修订号，供“实时同步”提示使用 */
function touch() {
  const s = state();
  s.rev = (s.rev || 0) + 1;
  s.syncAt = Date.now();
  save();
}

function reset() {
  S = seed();
  save();
  return S;
}

module.exports = {
  KEY: KEY,
  newId: function () {
    const s = state();
    s.seq += 1;
    return 'u' + s.seq;
  },
  init: init,
  save: save,
  state: state,
  setting: setting,
  setSetting: setSetting,
  touch: touch,
  reset: reset
};
