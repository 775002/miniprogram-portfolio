/**
 * common/api.js · 统一接口层
 * 页面只认这里的 Promise 接口，不关心数据来自本地还是云端。
 * CONFIG.apiBase 为空 → 使用本地数据层（离线可用）；
 * 填上后端地址后自动切换到 wx.request，并统一带上 token。
 */
var store = require('./store.js');
var util = require('./util.js');

var CONFIG = {
  apiBase: '',            // 留空 = 本地数据；填后端地址即可切到真实接口
  tokenKey: 'yeblog:token',
  latency: 110            // 本地模拟的网络延迟，让骨架屏与过渡看起来真实
};

/* ---------- 基础请求：统一拦截、统一报错 ---------- */

function request(handler, payload) {
  return new Promise(function (resolve, reject) {
    var token = wx.getStorageSync(CONFIG.tokenKey) || 'guest';

    if (CONFIG.apiBase) {
      wx.request({
        url: CONFIG.apiBase + handler.url,
        method: handler.method || 'GET',
        data: payload || {},
        header: {
          'content-type': 'application/json',
          token: token
        },
        success: function (res) {
          if (res.statusCode === 200 && res.data && res.data.code === 0) {
            resolve(res.data.data);
          } else {
            wx.showToast({ title: '请求失败', icon: 'none' });
            reject(res);
          }
        },
        fail: function (err) {
          wx.showToast({ title: '网络开小差了', icon: 'none' });
          reject(err);
        }
      });
      return;
    }

    setTimeout(function () {
      try {
        resolve(handler.fn(payload || {}, token));
      } catch (e) {
        console.error('[api]', handler.url, e);
        wx.showToast({ title: '数据开小差了', icon: 'none' });
        reject(e);
      }
    }, CONFIG.latency);
  });
}

/* ---------- 装饰：把原始记录加工成页面要用的样子 ---------- */

function catOf(id) {
  var cats = require('./posts.js').CATS;
  for (var i = 0; i < cats.length; i++) {
    if (cats[i].id === id) return cats[i];
  }
  return { id: id, name: '未分类', glyph: '文', color: '#8A8172' };
}

function countComments(aid) {
  var n = 0;
  store.state().comments.forEach(function (c) {
    if (c.aid === aid && c.status !== 'blocked') n++;
  });
  return n;
}

function decorate(a) {
  var s = store.state();
  var c = catOf(a.cat);
  return {
    id: a.id,
    title: a.title,
    summary: a.summary,
    cat: a.cat,
    catName: c.name,
    catColor: c.color,
    glyph: c.glyph,
    tags: a.tags || [],
    date: a.date,
    md: util.monthDay(a.date),
    yearMonth: util.formatDate(a.date, 'YYYY-MM'),
    fromNow: util.fromNow(a.date),
    views: a.views || 0,
    viewsText: (a.views || 0) >= 1000 ? ((a.views || 0) / 1000).toFixed(1) + 'k' : (a.views || 0),
    likes: a.likes || 0,
    comments: countComments(a.id),
    liked: s.likes.indexOf(a.id) >= 0,
    faved: s.favs.indexOf(a.id) >= 0,
    featured: !!a.featured,
    readMin: util.readMinutes(util.blocksToText(a.blocks)),
    status: a.status || 'published',
    author: a.author || { name: '刘子琳', initial: '琳', color: '#BF5636' }
  };
}

function findArticle(id) {
  var list = store.state().articles;
  for (var i = 0; i < list.length; i++) {
    if (list[i].id === id) return list[i];
  }
  return null;
}

/* ---------- 文章 ---------- */

function sortList(list, sort) {
  var arr = list.slice();
  if (sort === 'hot') {
    arr.sort(function (a, b) { return (b.views + b.likes * 4) - (a.views + a.likes * 4); });
  } else {
    arr.sort(function (a, b) { return new Date(b.date.replace(/-/g, '/')) - new Date(a.date.replace(/-/g, '/')); });
  }
  return arr;
}

function getPosts(opt) {
  var o = opt || {};
  var page = o.page || 1;
  var size = o.pageSize || 5;
  var cat = o.cat || '';
  var kw = (o.kw || '').trim().toLowerCase();
  var sort = o.sort || 'new';

  var all = store.state().articles.filter(function (a) {
    if ((a.status || 'published') !== 'published') return false;
    if (cat && a.cat !== cat) return false;
    if (kw) {
      var hay = (a.title + ' ' + a.summary + ' ' + (a.tags || []).join(' ')).toLowerCase();
      if (hay.indexOf(kw) < 0) return false;
    }
    return true;
  });

  all = sortList(all, sort);
  var start = (page - 1) * size;
  var slice = all.slice(start, start + size);
  return {
    list: slice.map(decorate),
    total: all.length,
    page: page,
    hasMore: start + size < all.length
  };
}

function getPost(id) {
  var a = findArticle(id);
  if (!a) throw new Error('文章不存在');
  var out = decorate(a);
  var body = { blocks: a.blocks || [] };
  // 上一页 / 下一页（按发布时间）
  var pub = sortList(store.state().articles.filter(function (x) {
    return (x.status || 'published') === 'published';
  }), 'new');
  for (var i = 0; i < pub.length; i++) {
    if (pub[i].id === id) {
      out.prev = pub[i + 1] ? { id: pub[i + 1].id, title: pub[i + 1].title } : null;
      out.next = pub[i - 1] ? { id: pub[i - 1].id, title: pub[i - 1].title } : null;
      break;
    }
  }
  out.body = body;
  return out;
}

function view(id) {
  var s = store.state();
  var a = findArticle(id);
  if (!a) return { views: 0 };
  a.views = (a.views || 0) + 1;
  s.reads[id] = (s.reads[id] || 0) + 1;
  s.traffic[s.traffic.length - 1] = (s.traffic[s.traffic.length - 1] || 0) + 1;
  store.persist();
  return { views: a.views };
}

function toggleLike(id) {
  var s = store.state();
  var a = findArticle(id);
  if (!a) return { liked: false, likes: 0 };
  var i = s.likes.indexOf(id);
  if (i >= 0) {
    s.likes.splice(i, 1);
    a.likes = Math.max(0, (a.likes || 0) - 1);
  } else {
    s.likes.push(id);
    a.likes = (a.likes || 0) + 1;
  }
  store.persist();
  return { liked: i < 0, likes: a.likes };
}

function toggleFav(id) {
  var s = store.state();
  var i = s.favs.indexOf(id);
  if (i >= 0) s.favs.splice(i, 1); else s.favs.push(id);
  store.persist();
  return { faved: i < 0 };
}

/* ---------- 分类 ---------- */

function getCats() {
  var cats = require('./posts.js').CATS.map(function (c) {
    return { id: c.id, name: c.name, glyph: c.glyph, color: c.color, desc: c.desc, count: 0 };
  });
  store.state().articles.forEach(function (a) {
    if ((a.status || 'published') !== 'published') return;
    for (var i = 0; i < cats.length; i++) {
      if (cats[i].id === a.cat) cats[i].count++;
    }
  });
  return cats;
}

/* ---------- 评论 ---------- */

function getComments(aid) {
  return store.state().comments
    .filter(function (c) { return c.aid === aid && c.status !== 'blocked'; })
    .map(function (c) {
      return {
        id: c.id,
        aid: c.aid,
        name: c.name,
        initial: c.initial || (c.name || '读').slice(0, 1),
        color: c.color || '#BF5636',
        text: c.text,
        date: c.date,
        fromNow: util.fromNow(c.date),
        likes: c.likes || 0,
        mine: !!c.mine
      };
    })
    .sort(function (a, b) { return a.id < b.id ? 1 : -1; });
}

function addComment(aid, text) {
  var s = store.state();
  var t = String(text || '').trim();
  if (t.length < 2) throw new Error('评论太短了');
  var c = {
    id: util.uid('c'),
    aid: aid,
    name: '刘子琳',
    initial: '琳',
    color: '#BF5636',
    text: t,
    date: util.formatDate(new Date(), 'YYYY-MM-DD HH:mm'),
    likes: 0,
    mine: true
  };
  s.comments.push(c);
  store.persist();
  return c;
}

function delComment(cid) {
  var s = store.state();
  s.comments = s.comments.filter(function (c) { return c.id !== cid; });
  store.persist();
  return { ok: true };
}

function getMyComments() {
  return store.state().comments
    .filter(function (c) { return c.mine; })
    .map(function (c) {
      return {
        id: c.id, aid: c.aid, text: c.text, date: c.date,
        fromNow: util.fromNow(c.date),
        title: (findArticle(c.aid) || {}).title || '文章已删除'
      };
    })
    .sort(function (a, b) { return a.id < b.id ? 1 : -1; });
}

/* ---------- 投稿 / 审核 ---------- */

function submitPost(payload) {
  var s = store.state();
  var text = util.blocksToText(payload.blocks || []);
  var status = payload.direct === false ? 'pending' : (store.isAuthor() ? 'published' : 'pending');
  var a = {
    id: util.uid('n'),
    title: payload.title,
    summary: payload.summary || text.slice(0, 60),
    cat: payload.cat || 'think',
    tags: payload.tags || [],
    date: util.formatDate(new Date(), 'YYYY-MM-DD HH:mm'),
    views: 0,
    likes: 0,
    featured: false,
    status: status,
    cover: payload.cover || '',
    author: { name: '刘子琳', initial: '琳', color: '#BF5636' },
    blocks: payload.blocks || []
  };
  s.articles.unshift(a);
  store.persist();
  return { id: a.id, status: status };
}

function approve(id) {
  var a = findArticle(id);
  if (!a) return { ok: false };
  a.status = 'published';
  a.date = util.formatDate(new Date(), 'YYYY-MM-DD HH:mm');
  store.persist();
  return { ok: true };
}

function reject(id) {
  var s = store.state();
  s.articles = s.articles.filter(function (a) { return a.id !== id; });
  store.persist();
  return { ok: true };
}

function removePost(id) {
  var s = store.state();
  s.articles = s.articles.filter(function (a) { return a.id !== id; });
  s.favs = s.favs.filter(function (x) { return x !== id; });
  s.likes = s.likes.filter(function (x) { return x !== id; });
  s.comments = s.comments.filter(function (c) { return c.aid !== id; });
  store.persist();
  return { ok: true };
}

function getManage() {
  var s = store.state();
  var pending = [];
  var published = [];
  s.articles.forEach(function (a) {
    var st = a.status || 'published';
    if (st === 'pending') pending.push(decorate(a));
    else if (st === 'published') published.push(decorate(a));
  });
  return {
    pending: pending,
    published: sortList(published, 'new').map(function (a) { return decorate(a); }),
    comments: s.comments.map(function (c) {
      return {
        id: c.id, aid: c.aid, text: c.text, name: c.name, initial: c.initial, color: c.color,
        date: c.date, fromNow: util.fromNow(c.date),
        title: (findArticle(c.aid) || {}).title || '文章已删除'
      };
    }).sort(function (a, b) { return a.id < b.id ? 1 : -1; })
  };
}

/* ---------- 收藏 ---------- */

function getFavs() {
  var s = store.state();
  var out = [];
  s.favs.forEach(function (id) {
    var a = findArticle(id);
    if (a) out.push(decorate(a));
  });
  return out;
}

/* ---------- 作品 ---------- */

function getWorks() {
  return store.state().works.map(function (w, i) {
    return {
      id: w.id, name: w.name, glyph: w.glyph, en: w.en, year: w.year, brief: w.brief,
      cover: w.cover, color: w.color, stack: w.stack, metrics: w.metrics,
      index: i + 1, indexText: (i + 1) < 10 ? '0' + (i + 1) : '' + (i + 1),
      mine: !!w.mine
    };
  });
}

function getWork(id) {
  var list = getWorks();
  for (var i = 0; i < list.length; i++) {
    if (list[i].id === id) {
      var raw = store.state().works[i];
      var out = list[i];
      out.highlights = raw.highlights || [];
      out.story = raw.story || [];
      out.next = list[(i + 1) % list.length];
      return out;
    }
  }
  throw new Error('作品不存在');
}

function submitWork(payload) {
  var s = store.state();
  var w = {
    id: util.uid('w'),
    name: payload.name,
    glyph: (payload.name || '作').slice(0, 1),
    en: 'NEW WORK',
    year: payload.year || '2026',
    brief: payload.brief,
    cover: payload.cover || '/images/art/cover-default.jpg',
    color: '#4E7C68',
    stack: payload.stack || [],
    metrics: payload.metrics || [],
    highlights: payload.highlights || [],
    story: [{ t: 'p', x: payload.story || payload.brief || '' }],
    mine: true
  };
  s.works.push(w);
  store.persist();
  return { id: w.id };
}

/* ---------- 统计 ---------- */

function getStats() {
  var s = store.state();
  var totalViews = 0;
  var totalWords = 0;
  var published = 0;
  var pending = 0;
  s.articles.forEach(function (a) {
    var st = a.status || 'published';
    if (st === 'published') {
      published++;
      totalViews += a.views || 0;
      totalWords += util.wordCount(util.blocksToText(a.blocks));
    } else if (st === 'pending') {
      pending++;
    }
  });
  var cats = getCats().filter(function (c) { return c.count > 0; });
  var max = 1;
  cats.forEach(function (c) { if (c.count > max) max = c.count; });
  var days = ['周三', '周四', '周五', '周六', '周日', '周一', '今天'];
  var maxT = 1;
  s.traffic.forEach(function (n) { if (n > maxT) maxT = n; });
  return {
    totalViews: totalViews,
    totalWords: totalWords,
    published: published,
    pending: pending,
    comments: s.comments.length,
    likes: s.likes.length,
    favs: s.favs.length,
    readKinds: Object.keys(s.reads).length,
    traffic: s.traffic.map(function (n, i) {
      return { label: days[i] || '', value: n, ratio: Math.round((n / maxT) * 100) / 100 };
    }),
    catDist: cats.map(function (c) {
      return { name: c.name, color: c.color, count: c.count, ratio: Math.round((c.count / max) * 100) / 100 };
    })
  };
}

/* ---------- 回忆 ---------- */

function getMemories() {
  return store.state().memories || require('./posts.js').MEMORIES;
}

module.exports = {
  CONFIG: CONFIG,
  getPosts: function (o) { return request({ url: '/articles/list', fn: getPosts }, o); },
  getPost: function (id) { return request({ url: '/articles/' + id, fn: function () { return getPost(id); } }); },
  view: function (id) { return request({ url: '/articles/' + id + '/view', method: 'POST', fn: function () { return view(id); } }); },
  toggleLike: function (id) { return request({ url: '/articles/' + id + '/like', method: 'POST', fn: function () { return toggleLike(id); } }); },
  toggleFav: function (id) { return request({ url: '/articles/' + id + '/fav', method: 'POST', fn: function () { return toggleFav(id); } }); },
  getCats: function () { return request({ url: '/cats', fn: getCats }); },
  getComments: function (id) { return request({ url: '/comments', fn: function () { return getComments(id); } }, { aid: id }); },
  addComment: function (id, text) { return request({ url: '/comments/add', method: 'POST', fn: function () { return addComment(id, text); } }, { aid: id, text: text }); },
  delComment: function (cid) { return request({ url: '/comments/del', method: 'POST', fn: function () { return delComment(cid); } }, { id: cid }); },
  getMyComments: function () { return request({ url: '/comments/mine', fn: getMyComments }); },
  submitPost: function (p) { return request({ url: '/articles/add', method: 'POST', fn: function () { return submitPost(p); } }, p); },
  getManage: function () { return request({ url: '/manage', fn: getManage }); },
  approve: function (id) { return request({ url: '/manage/approve', method: 'POST', fn: function () { return approve(id); } }, { id: id }); },
  reject: function (id) { return request({ url: '/manage/reject', method: 'POST', fn: function () { return reject(id); } }, { id: id }); },
  removePost: function (id) { return request({ url: '/manage/remove', method: 'POST', fn: function () { return removePost(id); } }, { id: id }); },
  getFavs: function () { return request({ url: '/favs', fn: getFavs }); },
  getWorks: function () { return request({ url: '/works', fn: getWorks }); },
  getWork: function (id) { return request({ url: '/works/' + id, fn: function () { return getWork(id); } }); },
  submitWork: function (p) { return request({ url: '/works/add', method: 'POST', fn: function () { return submitWork(p); } }, p); },
  getStats: function () { return request({ url: '/stats', fn: getStats }); },
  getMemories: function () { return request({ url: '/memories', fn: getMemories }); }
};
