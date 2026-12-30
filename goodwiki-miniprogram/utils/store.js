/**
 * 本地数据层：词条合并、收藏、暖意、回声、投稿、搜索历史
 * 只用 wx.getStorageSync / setStorageSync，不依赖云开发，换设备导入即可运行。
 */

const CFG = require('../config.js');
const U = require('./util.js');
const FS = require('./fs.js');

const K = {
  user: 'jw_user_v1',
  collect: 'jw_collect_v1',
  warm: 'jw_warm_v1',
  echo: 'jw_echo_v1',
  profile: 'jw_profile_v1',
  history: 'jw_history_v1'
};

const CAT_MAP = {};
CFG.CATS.forEach(function (c) { CAT_MAP[c.key] = c; });

const BASE = CFG.STORIES;
const TOTAL = BASE.length;

function read(key, def) {
  try {
    const v = wx.getStorageSync(key);
    if (v === '' || v === null || v === undefined) return def;
    return v;
  } catch (e) {
    return def;
  }
}

function write(key, val) {
  try { wx.setStorageSync(key, val); } catch (e) {}
}

function pad3(n) {
  const s = String(n);
  return s.length >= 3 ? s : ('000' + s).slice(-3);
}

function decorate(s, no) {
  const c = CAT_MAP[s.cat] || { name: '未分类', en: '' };
  const body = s.body || [];

  // 内置影像挂在对应词条上，详情页也能看到那段视频
  const film = (CFG.FILMS || []).filter(function (f) { return f.sid === s.id; })[0];
  const media = (s.media && s.media.length) ? s.media
    : (film ? [{ kind: film.kind, src: film.src, poster: film.poster, dur: film.dur, tag: film.tag }] : []);
  return {
    id: s.id,
    no: no,
    cat: s.cat,
    catName: c.name,
    catEn: c.en,
    title: s.title,
    body: body,
    excerpt: body[0] || '',
    author: s.author || '一位读者',
    city: s.city || '',
    date: s.date,
    dateText: U.relative(s.date),
    mdText: U.mdText(s.date),
    initial: U.initial(s.author),
    warmth: s.warmth || 0,
    warmthText: U.warmText(s.warmth || 0),
    img: s.img || '',
    media: media,
    hasMedia: media.length > 0,
    mine: !!s.mine,
    moods: s.moods || []
  };
}

/** 全部词条：用户投稿在前，内置在后 */
function all() {
  const user = read(K.user, []) || [];
  const out = [];
  user.forEach(function (s, i) {
    out.push(decorate(s, pad3(TOTAL + user.length - i)));
  });
  BASE.forEach(function (s, i) {
    out.push(decorate(s, pad3(TOTAL - i)));
  });
  return out;
}

function get(id) {
  const list = all();
  for (let i = 0; i < list.length; i++) {
    if (list[i].id === id) return list[i];
  }
  return null;
}

function byCat(key, sort) {
  let list = all();
  if (key && key !== 'all') list = list.filter(function (s) { return s.cat === key; });
  if (sort === 'warm') {
    list = list.slice().sort(function (a, b) { return b.warmth - a.warmth; });
  }
  return list;
}

function catCount() {
  const map = {};
  CFG.CATS.forEach(function (c) { map[c.key] = 0; });
  all().forEach(function (s) {
    if (map[s.cat] !== undefined) map[s.cat] += 1;
  });
  return map;
}

/* ---------------- 收藏（拾光罐） ---------------- */

function collectIds() {
  return read(K.collect, []) || [];
}

function isCollected(id) {
  return collectIds().indexOf(id) >= 0;
}

function toggleCollect(id) {
  const ids = collectIds();
  const i = ids.indexOf(id);
  let on = false;
  if (i >= 0) {
    ids.splice(i, 1);
  } else {
    ids.unshift(id);
    on = true;
  }
  write(K.collect, ids);
  return { on: on, count: ids.length };
}

function collectedStories() {
  const ids = collectIds();
  return ids.map(function (id) { return get(id); }).filter(function (s) { return !!s; });
}

/* ---------------- 暖意 ---------------- */

function warmSet() {
  return read(K.warm, []) || [];
}

function hasWarm(id) {
  return warmSet().indexOf(id) >= 0;
}

function warm(id) {
  const set = warmSet();
  if (set.indexOf(id) >= 0) return { on: true, added: false };
  set.push(id);
  write(K.warm, set);
  return { on: true, added: true };
}

/* ---------------- 回声（留言） ---------------- */

function stamp() {
  const d = new Date();
  return U.pad2(d.getMonth() + 1) + '-' + U.pad2(d.getDate()) + ' ' +
    U.pad2(d.getHours()) + ':' + U.pad2(d.getMinutes());
}

function echoes(id) {
  const seed = (CFG.ECHOES[id] || []).slice();
  const mine = read(K.echo, {}) || {};
  const list = seed.concat(mine[id] || []);
  return list.map(function (e) {
    return { name: e.name, text: e.text, time: e.time, initial: U.initial(e.name) };
  });
}

function addEcho(id, text) {
  const allEcho = read(K.echo, {}) || {};
  const p = profile();
  allEcho[id] = (allEcho[id] || []).concat([{
    name: p.nickname,
    text: text,
    time: stamp()
  }]);
  write(K.echo, allEcho);
  return echoes(id);
}

/* ---------------- 投稿 ---------------- */

function addStory(data) {
  const p = profile();
  const s = {
    id: 'u' + Date.now(),
    cat: data.cat,
    title: data.title,
    body: String(data.text || '').split(/\n+/).filter(function (x) { return !!x.trim(); }),
    author: data.anonymous ? '一位读者' : p.nickname,
    city: p.city,
    date: U.today(),
    warmth: 1 + (data.moods ? data.moods.length : 0),
    mine: true,
    moods: data.moods || [],
    media: data.media || []
  };
  if (!s.body.length) s.body = [data.text || ''];
  const user = read(K.user, []) || [];
  user.unshift(s);
  write(K.user, user);
  return s;
}

function myStories() {
  const user = read(K.user, []) || [];
  return user.map(function (s, i) { return decorate(s, pad3(TOTAL + user.length - i)); });
}

/* ---------------- 影像流 ---------------- */

/** 一条 media 变成 feed 里的一项 */
function toFeedItem(story, m, key) {
  return {
    key: key,
    sid: story.id,
    kind: m.kind === 'video' ? 'video' : 'photo',
    src: m.src,
    poster: m.poster || m.src,
    dur: m.dur || 0,
    tag: m.tag || '',
    title: story.title,
    catName: story.catName,
    excerpt: story.excerpt,
    author: story.author,
    initial: story.initial,
    warmth: story.warmth,
    warmthText: story.warmthText,
    mine: story.mine
  };
}

/** 影像流：自己投的排在前面，官方影像垫后 */
function feeds() {
  const out = [];

  const user = read(K.user, []) || [];
  user.forEach(function (s, i) {
    const media = s.media || [];
    if (!media.length) return;
    const st = decorate(s, pad3(TOTAL + user.length - i));
    media.forEach(function (m, j) {
      if (!FS.exists(m.src)) return;               // 文件被系统清掉了，不放进流里
      out.push(toFeedItem(st, m, s.id + '_' + j));
    });
  });

  (CFG.FILMS || []).forEach(function (f) {
    const st = get(f.sid);
    if (!st) return;
    out.push(toFeedItem(st, f, f.id));
  });

  return out;
}

/** 首页横滑用的封面（一定带 poster） */
function filmCovers() {
  return (CFG.FILMS || []).map(function (f) {
    const st = get(f.sid) || {};
    return {
      id: f.id,
      kind: f.kind,
      poster: f.poster,
      dur: f.dur,
      tag: f.tag,
      title: st.title || f.tag,
      catName: st.catName || ''
    };
  }).concat(myFilmCovers());
}

function myFilmCovers() {
  const user = read(K.user, []) || [];
  const out = [];
  user.forEach(function (s) {
    (s.media || []).forEach(function (m, j) {
      if (!FS.exists(m.src)) return;
      out.push({
        id: s.id + '_' + j,
        kind: m.kind,
        poster: m.poster || m.src,
        dur: m.dur || 0,
        tag: '我投的',
        title: s.title,
        catName: ''
      });
    });
  });
  return out;
}

/* ---------------- 个人资料 ---------------- */

function profile() {
  const def = {
    nickname: '子琳',
    city: '杭州',
    since: '2026-12-11',
    bio: '把日子过成一件件可以收好的小事。'
  };
  const p = read(K.profile, null);
  return p ? Object.assign({}, def, p) : def;
}

function saveProfile(p) {
  write(K.profile, Object.assign({}, profile(), p));
}

function stats() {
  return {
    collect: collectIds().length,
    written: (read(K.user, []) || []).length,
    warm: warmSet().length
  };
}

/* ---------------- 搜索历史 ---------------- */

function history() {
  return read(K.history, []) || [];
}

function addHistory(kw) {
  kw = String(kw || '').trim();
  if (!kw) return history();
  let list = history().filter(function (x) { return x !== kw; });
  list.unshift(kw);
  list = list.slice(0, 10);
  write(K.history, list);
  return list;
}

function clearHistory() {
  write(K.history, []);
  return [];
}

/* ---------------- 清空 ---------------- */

function clearAll() {
  // 先把投稿里的媒体文件删掉，再清 storage，避免留下孤儿文件
  const user = read(K.user, []) || [];
  user.forEach(function (s) {
    (s.media || []).forEach(function (m) { FS.dropMedia(m); });
  });
  Object.keys(K).forEach(function (k) {
    try { wx.removeStorageSync(K[k]); } catch (e) {}
  });
}

function init() {
  if (!read(K.profile, null)) write(K.profile, profile());
}

module.exports = {
  all: all,
  get: get,
  byCat: byCat,
  catCount: catCount,
  collectIds: collectIds,
  isCollected: isCollected,
  toggleCollect: toggleCollect,
  collectedStories: collectedStories,
  warmSet: warmSet,
  hasWarm: hasWarm,
  warm: warm,
  echoes: echoes,
  addEcho: addEcho,
  addStory: addStory,
  myStories: myStories,
  feeds: feeds,
  filmCovers: filmCovers,
  profile: profile,
  saveProfile: saveProfile,
  stats: stats,
  history: history,
  addHistory: addHistory,
  clearHistory: clearHistory,
  clearAll: clearAll,
  init: init
};
