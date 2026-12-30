/**
 * common/store.js · 本地状态唯一入口
 * 所有持久化读写只经由这里，KEY 固定为 lumina:state:v1。
 */
var KEY = 'lumina:state:v1';
var cache = null;

function seed() {
  return {
    v: 1,
    settings: { sound: true, motion: 'high', haptic: true },
    works: [
      {
        id: 'w1', title: '无题 · 午后', scene: 'paper', brush: 'flow', mood: 'calm',
        colors: ['#A8D3DC', '#E4C3CF', '#F0D49A'], strokes: 14, likes: 0,
        date: '2026-12-15', key: '午后', quote: '阳光落在桌角，什么都不用做的一个下午。', cover: '', mine: true
      },
      {
        id: 'w2', title: '给雨的一封信', scene: 'rain', brush: 'ink', mood: 'tired',
        colors: ['#7FB6D9', '#A8BFA5', '#DCEBEF'], strokes: 21, likes: 0,
        date: '2026-12-13', key: '听雨', quote: '有些话写给雨听，它会替你收好。', cover: '', mine: true
      }
    ],
    likes: {},
    seq: 3
  };
}

function init() {
  if (cache) return cache;
  var s = null;
  try { s = wx.getStorageSync(KEY); } catch (e) { s = null; }
  if (!s || typeof s !== 'object' || !s.v) {
    cache = seed();
    save();
  } else {
    cache = s;
    if (!cache.settings) cache.settings = { sound: true, motion: 'high', haptic: true };
    if (!cache.works) cache.works = [];
    if (!cache.likes) cache.likes = {};
    if (!cache.seq) cache.seq = cache.works.length + 1;
  }
  return cache;
}

function save() {
  try { wx.setStorageSync(KEY, cache); } catch (e) {}
}

function state() {
  return init();
}

function setting(key) {
  return init().settings[key];
}

function setSetting(key, val) {
  init().settings[key] = val;
  save();
  return val;
}

function addWork(work) {
  var s = init();
  s.works.unshift(work);
  save();
  return work;
}

function nextId() {
  var s = init();
  var id = 'w' + s.seq;
  s.seq += 1;
  save();
  return id;
}

function removeWork(id) {
  var s = init();
  s.works = s.works.filter(function (w) { return w.id !== id; });
  save();
}

function reset() {
  cache = seed();
  save();
  return cache;
}

module.exports = {
  KEY: KEY,
  init: init,
  save: save,
  state: state,
  setting: setting,
  setSetting: setSetting,
  addWork: addWork,
  nextId: nextId,
  removeWork: removeWork,
  reset: reset
};
