/**
 * common/api.js · 接口层
 * apiBase 留空时走本地数据层（store + data），返回 Promise；
 * 填上后端根地址后走 wx.request，页面代码不需要改。
 */
var data = require('./data.js');
var store = require('./store.js');
var util = require('./util.js');
var emotion = require('./emotion.js');

var CONFIG = {
  apiBase: '',            // 后端服务根地址（留空则走本地数据层）
  tokenKey: 'lumina:token',
  latency: 120
};

function delay(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function request(opts) {
  if (CONFIG.apiBase) {
    return new Promise(function (resolve, reject) {
      var token = '';
      try { token = wx.getStorageSync(CONFIG.tokenKey) || ''; } catch (e) { token = ''; }
      wx.request({
        url: CONFIG.apiBase + opts.path,
        method: opts.method || 'GET',
        data: opts.data || {},
        header: token ? { Authorization: 'Bearer ' + token } : {},
        success: function (res) {
          if (res.statusCode === 200) resolve(res.data);
          else {
            try { wx.showToast({ title: (res.data && res.data.msg) || '请求失败', icon: 'none' }); } catch (e) {}
            reject(res);
          }
        },
        fail: function (err) { reject(err); }
      });
    });
  }
  return delay(opts.wait || CONFIG.latency).then(function () { return opts.mock(); });
}

function sceneById(id) {
  for (var i = 0; i < data.SCENES.length; i++) if (data.SCENES[i].id === id) return data.SCENES[i];
  return data.SCENES[0];
}

function moodById(id) {
  for (var i = 0; i < data.MOODS.length; i++) if (data.MOODS[i].id === id) return data.MOODS[i];
  return data.MOODS[0];
}

function decorateArt(a) {
  var sc = sceneById(a.scene);
  var md = moodById(a.mood);
  var liked = !!store.state().likes[a.id];
  return {
    id: a.id,
    title: a.title,
    author: a.author || '我',
    tag: a.tag || '我的作品',
    scene: a.scene,
    sceneName: sc.name,
    sceneBg: sc.bg,
    sceneInk: sc.ink,
    sceneAccent: sc.accent,
    mood: a.mood,
    moodName: md.name,
    moodColor: md.color,
    quote: a.quote || md.quote,
    key: a.key || '',
    date: a.date || util.formatDate(),
    colors: a.colors || [sc.accent, sc.soft, '#FFFFFF'],
    img: a.cover || '',
    likes: (a.likes || 0) + (liked ? 1 : 0),
    liked: liked,
    mine: !!a.mine,
    strokes: a.strokes || 0,
    warm: a.warm
  };
}

function myWorks() {
  return store.state().works.map(function (w) {
    var o = {};
    for (var k in w) o[k] = w[k];
    o.mine = true;
    return o;
  });
}

function getHome() {
  return request({
    path: '/home',
    mock: function () {
      var works = myWorks();
      var likes = 0;
      data.GALLERY.forEach(function (g) { likes += g.likes; });
      return {
        greeting: util.greeting(),
        dateLine: util.dateLine(),
        featured: data.GALLERY.filter(function (g) { return g.hero; }).map(decorateArt),
        pick: decorateArt(data.GALLERY[6]),
        scenes: data.SCENES,
        moods: data.MOODS,
        works: works.slice(0, 2).map(decorateArt),
        stats: {
          works: works.length,
          likes: likes + store.state().works.reduce(function (s, w) { return s + (w.likes || 0); }, 0),
          days: 46 + works.length
        }
      };
    }
  });
}

function getGallery(cat) {
  cat = cat || '全部';
  return request({
    path: '/gallery',
    data: { tag: cat },
    mock: function () {
      var all = data.GALLERY.slice();
      var mine = myWorks();
      var list;
      if (cat === '我的') list = mine;
      else if (cat === '全部') list = all;
      else list = all.filter(function (g) { return g.tag === cat; });

      var tabs = data.TAGS.map(function (t) {
        var n = t === '我的' ? mine.length : (t === '全部' ? all.length : all.filter(function (g) { return g.tag === t; }).length);
        return { key: t, label: t, count: n };
      });
      return {
        list: list.map(decorateArt),
        tabs: tabs,
        total: list.length,
        tag: cat
      };
    }
  });
}

function getArt(id) {
  return request({
    path: '/art/' + id,
    mock: function () {
      var pool = data.GALLERY.concat(myWorks());
      var found = null;
      for (var i = 0; i < pool.length; i++) if (pool[i].id === id) found = pool[i];
      if (!found) return { art: null, related: [] };
      var related = data.GALLERY.filter(function (g) {
        return g.id !== id && (g.tag === found.tag || g.mood === found.mood);
      }).slice(0, 4).map(decorateArt);
      return { art: decorateArt(found), related: related };
    }
  });
}

function toggleLike(id) {
  return request({
    path: '/art/' + id + '/like',
    method: 'POST',
    wait: 60,
    mock: function () {
      var s = store.state();
      if (s.likes[id]) delete s.likes[id];
      else s.likes[id] = 1;
      store.save();
      var pool = data.GALLERY.concat(myWorks());
      var base = 0;
      for (var i = 0; i < pool.length; i++) if (pool[i].id === id) base = pool[i].likes || 0;
      return { liked: !!s.likes[id], likes: base + (s.likes[id] ? 1 : 0) };
    }
  });
}

function getEmotion(id) {
  return request({
    path: '/emotion/' + id,
    mock: function () {
      var m = moodById(id);
      var sc = sceneById(m.scene);
      var colors = m.palette.map(function (hex) {
        return { hex: hex, name: emotion.nearestName(hex) };
      });
      return { mood: m, colors: colors, scene: sc, brush: m.brush };
    }
  });
}

/** 保存画作：生成 id，写入本地作品集 */
function saveWork(input) {
  return request({
    path: '/works',
    method: 'POST',
    data: input,
    mock: function () {
      var colors = input.colors && input.colors.length ? input.colors : ['#A8D3DC', '#E4C3CF', '#F0D49A'];
      var id = store.nextId();
      var work = {
        id: id,
        title: input.title || '无题',
        scene: input.scene || 'paper',
        brush: input.brush || 'flow',
        mood: input.mood || 'calm',
        colors: colors,
        strokes: input.strokes || 0,
        key: input.key || '',
        quote: input.quote || '',
        cover: input.cover || '',
        date: util.formatDate(),
        likes: 0,
        mine: true
      };
      store.addWork(work);
      return { work: decorateArt(work) };
    }
  });
}

function deleteWork(id) {
  return request({
    path: '/works/' + id,
    method: 'DELETE',
    wait: 80,
    mock: function () {
      store.removeWork(id);
      return { ok: true };
    }
  });
}

function getMine() {
  return request({
    path: '/mine',
    mock: function () {
      var works = myWorks();
      var s = store.state();
      return {
        works: works.map(decorateArt),
        stats: { works: works.length, days: 46 + works.length, strokes: works.reduce(function (a, w) { return a + (w.strokes || 0); }, 0) },
        settings: s.settings,
        likes: Object.keys(s.likes).length + works.reduce(function (a, w) { return a + (w.likes || 0); }, 0)
      };
    }
  });
}

function resetDemo() {
  return request({
    path: '/reset',
    method: 'POST',
    wait: 100,
    mock: function () {
      store.reset();
      return { ok: true };
    }
  });
}

module.exports = {
  CONFIG: CONFIG,
  request: request,
  getHome: getHome,
  getGallery: getGallery,
  getArt: getArt,
  toggleLike: toggleLike,
  getEmotion: getEmotion,
  saveWork: saveWork,
  deleteWork: deleteWork,
  getMine: getMine,
  resetDemo: resetDemo,
  sceneById: sceneById,
  moodById: moodById
};
