/**
 * 潮间 TIDELINE · 本地状态唯一入口
 * 结构：{ logs, wish, gear, settings, session }
 * 所有读写的 key 都是 tide:state:v1；接入真实后端后只需替换 api.js。
 */
var util = require('./util.js');
var DATA = require('./data.js');

var KEY = 'tide:state:v1';

function defaultGear() {
  var g = {};
  DATA.GEAR.forEach(function (it, i) { g[it.id] = i < 3; });
  return g;
}

function defaults() {
  return {
    logs: util.clone(DATA.SEED_LOGS),
    wish: ['seahorse', 'horseshoe', 'urchin', 'abalone'],
    gear: defaultGear(),
    settings: { remind: true, haptic: true, calm: false, unit: 'm' },
    session: null
  };
}

function normalize(s) {
  var d = defaults();
  if (!s || typeof s !== 'object') return d;
  if (!Array.isArray(s.logs)) s.logs = d.logs;
  if (!Array.isArray(s.wish)) s.wish = d.wish;
  if (!s.gear || typeof s.gear !== 'object') s.gear = d.gear;
  DATA.GEAR.forEach(function (it) { if (typeof s.gear[it.id] !== 'boolean') s.gear[it.id] = d.gear[it.id]; });
  if (!s.settings || typeof s.settings !== 'object') s.settings = d.settings;
  Object.keys(d.settings).forEach(function (k) { if (s.settings[k] === undefined) s.settings[k] = d.settings[k]; });
  if (s.session === undefined) s.session = null;
  return s;
}

function get() {
  var raw = '';
  try { raw = wx.getStorageSync(KEY); } catch (e) { raw = ''; }
  if (!raw) {
    var d = defaults();
    save(d);
    return d;
  }
  var s = raw;
  if (typeof raw === 'string') {
    try { s = JSON.parse(raw); } catch (e) { s = null; }
  }
  return normalize(s);
}

function save(state) {
  try { wx.setStorageSync(KEY, state); } catch (e) { /* 存储满时忽略，页面仍有内存态 */ }
  return state;
}

function reset() {
  var d = defaults();
  save(d);
  return d;
}

module.exports = { KEY: KEY, get: get, save: save, reset: reset, defaults: defaults };
