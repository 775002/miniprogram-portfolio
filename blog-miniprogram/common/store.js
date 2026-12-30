/**
 * common/store.js · 本地持久化层
 * 唯一负责「读写 wx.storage」的地方；api.js 通过它拿状态，页面不直接碰 storage。
 * 换成云开发时，改 api.js 即可，这里的结构就是数据表结构的映射。
 */
var seedData = require('./posts.js');

var KEY = 'yeblog:state:v2';
var S = null;

function clone(o) {
  return JSON.parse(JSON.stringify(o));
}

function build() {
  return {
    v: 2,
    theme: 'light',
    role: 'author',
    articles: clone(seedData.POSTS),
    works: clone(seedData.WORKS),
    comments: clone(seedData.COMMENTS),
    favs: [],
    likes: ['a02', 'a06'],
    reads: {},
    history: [],
    traffic: [62, 78, 71, 95, 88, 110, 126],
    draft: null,
    createdAt: Date.now()
  };
}

function init() {
  if (S) return S;
  var raw = null;
  try {
    raw = wx.getStorageSync(KEY);
  } catch (e) {
    raw = null;
  }
  if (raw && raw.v === 2 && raw.articles && raw.articles.length) {
    S = raw;
    // 兼容：老数据缺少的字段补上默认值
    if (!S.works) S.works = clone(seedData.WORKS);
    if (!S.traffic) S.traffic = [62, 78, 71, 95, 88, 110, 126];
    if (!S.reads) S.reads = {};
    if (!S.likes) S.likes = [];
  } else {
    S = build();
    persist();
  }
  return S;
}

function state() {
  return init();
}

function persist() {
  if (!S) return;
  try {
    wx.setStorageSync(KEY, S);
  } catch (e) {
    console.error('[store] 写入失败', e);
  }
}

function getTheme() {
  return state().theme || 'light';
}

function setTheme(t) {
  state().theme = t === 'dark' ? 'dark' : 'light';
  persist();
  return state().theme;
}

function getRole() {
  return state().role || 'author';
}

function setRole(r) {
  state().role = r === 'guest' ? 'guest' : 'author';
  persist();
  return state().role;
}

function isAuthor() {
  return getRole() === 'author';
}

/** 只清内容数据，保留主题与身份 */
function resetContent() {
  var theme = getTheme();
  var role = getRole();
  S = build();
  S.theme = theme;
  S.role = role;
  persist();
  return S;
}

/** 全部恢复出厂 */
function resetAll() {
  S = build();
  persist();
  return S;
}

module.exports = {
  init: init,
  state: state,
  persist: persist,
  getTheme: getTheme,
  setTheme: setTheme,
  getRole: getRole,
  setRole: setRole,
  isAuthor: isAuthor,
  resetContent: resetContent,
  resetAll: resetAll
};
