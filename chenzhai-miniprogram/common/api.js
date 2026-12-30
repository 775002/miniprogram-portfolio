/**
 * 接口层：页面只认这里的函数，不直接读 data/store
 * CONFIG.apiBase 为空 -> 本机演示数据；填上 Node 服务地址 -> 自动改走 HTTP
 */
var data = require('./data.js');
var store = require('./store.js');
var util = require('./util.js');

var CONFIG = { apiBase: '', tokenKey: 'chenzhai:token', latency: 55 };
var ME_AVATAR = '/images/art/av2.jpg';

function r2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function delay(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

/** 统一出口：有 apiBase 走 wx.request，失败或未配置回落本机 */
function call(method, path, params, local) {
  if (CONFIG.apiBase) {
    return new Promise(function (resolve) {
      var token = '';
      try { token = wx.getStorageSync(CONFIG.tokenKey) || ''; } catch (e) {}
      wx.request({
        url: CONFIG.apiBase + path,
        method: method,
        data: params || {},
        header: { 'content-type': 'application/json', Authorization: token },
        success: function (res) {
          var body = res.data;
          if (body && typeof body === 'object' && 'data' in body) body = body.data;
          resolve(body);
        },
        fail: function () { resolve(local()); }
      });
    });
  }
  return delay(CONFIG.latency).then(function () { return local(); });
}

function catName(id) {
  return data.CAT_MAP[id] ? data.CAT_MAP[id].name : '';
}

function freshOf(p, st, now) {
  return util.freshInfo(p, now || Date.now(), st.seededAt);
}

function decorateProduct(p, st, now) {
  var f = freshOf(p, st, now);
  var sp = util.splitPrice(p.price);
  return {
    id: p.id,
    name: p.name,
    en: p.en,
    cat: p.cat,
    catName: catName(p.cat),
    price: p.price,
    priceText: util.price(p.price),
    priceInt: sp.int,
    priceDec: sp.dec,
    orig: p.orig,
    origText: util.price(p.orig),
    unit: p.unit,
    spec: p.spec,
    origin: p.origin,
    farm: p.farm,
    farmer: p.farmer,
    badge: p.badge,
    tags: p.tags,
    sales: p.sales,
    soldText: p.sales >= 1000 ? (p.sales / 1000).toFixed(1) + 'k' : '' + p.sales,
    rating: p.rating,
    stock: p.stock,
    lowStock: p.stock <= 80,
    shelfHours: p.shelfHours,
    desc: p.desc,
    tips: p.tips,
    img: p.img,
    img2: p.img2 || '',
    fresh: f,
    fav: st.favs.indexOf(p.id) >= 0
  };
}

function decorateItem(item, st, now) {
  var p = data.PRODUCT_MAP[item.id];
  if (!p) return null;
  var deco = decorateProduct(p, st, now);
  deco.qty = item.qty;
  deco.checked = item.checked;
  deco.line = r2(p.price * item.qty);
  deco.lineText = util.price(deco.line);
  return deco;
}

function cartCount(st) {
  return (st.cart || []).reduce(function (s, i) { return s + i.qty; }, 0);
}

/** 满减与合计：满 99 减 20，满 59 减 8，满 49 免配送费（否则 6 元） */
function calcCart(items, st, couponId) {
  var stRef = st || store.get();
  var checked = (items || []).filter(function (i) { return i.checked && data.PRODUCT_MAP[i.id]; });
  var subtotal = 0;
  var count = 0;
  checked.forEach(function (i) {
    subtotal += data.PRODUCT_MAP[i.id].price * i.qty;
    count += i.qty;
  });
  subtotal = r2(subtotal);
  var promo = subtotal >= 99 ? 20 : subtotal >= 59 ? 8 : 0;
  var next;
  if (subtotal < 59) {
    next = { need: r2(59 - subtotal), off: 8, text: '再买 ¥' + util.price(59 - subtotal) + ' 可减 ¥8' };
  } else if (subtotal < 99) {
    next = { need: r2(99 - subtotal), off: 20, text: '再买 ¥' + util.price(99 - subtotal) + ' 可减 ¥20' };
  } else {
    next = { need: 0, off: 0, text: '已享满 99 减 20' };
  }
  var progress = subtotal >= 99 ? 100 : subtotal >= 59 ? r2(50 + (subtotal - 59) / 40 * 50) : r2(subtotal / 59 * 50);
  var coupon = null;
  if (couponId) {
    for (var i = 0; i < data.COUPONS.length; i++) {
      if (data.COUPONS[i].id === couponId) coupon = data.COUPONS[i];
    }
  }
  var couponDiscount = coupon && subtotal >= coupon.threshold && stRef.usedCoupons.indexOf(coupon.id) < 0 ? Math.min(coupon.amount, subtotal) : 0;
  var delivery = count === 0 ? 0 : subtotal >= 49 ? 0 : 6;
  var total = Math.max(0, r2(subtotal - promo - couponDiscount + delivery));
  return {
    count: count,
    skuCount: checked.length,
    subtotal: subtotal,
    subtotalText: util.amount(subtotal),
    promo: promo,
    promoText: promo ? '-¥' + promo : '未满 59',
    next: next,
    progress: util.clamp(progress, 0, 100),
    coupon: coupon,
    couponId: couponDiscount ? coupon.id : '',
    couponDiscount: couponDiscount,
    couponText: couponDiscount ? '-¥' + couponDiscount : '未使用',
    delivery: delivery,
    deliveryText: delivery ? '¥' + delivery : '免配送费',
    total: total,
    totalText: util.amount(total),
    save: promo + couponDiscount,
    saveText: promo + couponDiscount ? '已省 ¥' + util.price(promo + couponDiscount) : '',
    canCheckout: count > 0
  };
}

function findGroup(id) {
  var st = store.get();
  var all = data.GROUPS.concat(st.customGroups || []);
  for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
  return null;
}

function groupLeft(st, id) {
  return (st.groupEnds && st.groupEnds[id] ? st.groupEnds[id] : 0) - Date.now();
}

function decorateGroup(g, st, now) {
  var p = data.PRODUCT_MAP[g.pid];
  var extra = (st.groupExtra && st.groupExtra[g.id]) || [];
  var joined = g.joined.slice();
  extra.forEach(function () { joined.push({ name: '我', avatar: ME_AVATAR, me: true }); });
  var leftMs = Math.max(0, groupLeft(st, g.id));
  var need = Math.max(0, g.size - joined.length);
  var slots = [];
  for (var i = 0; i < g.size; i++) {
    if (i < joined.length) {
      slots.push({ filled: true, name: joined[i].name, avatar: joined[i].avatar, me: !!joined[i].me });
    } else {
      slots.push({ filled: false, name: '', avatar: '', me: false });
    }
  }
  return {
    id: g.id,
    pid: g.pid,
    product: decorateProduct(p, st, now),
    price: g.price,
    priceText: util.price(g.price),
    origText: util.price(p.orig),
    savedText: '比单买省 ¥' + util.price(p.orig - g.price),
    size: g.size,
    need: need,
    slots: slots,
    joinedByMe: st.groupsJoined.indexOf(g.id) >= 0,
    full: need <= 0,
    leftMs: leftMs,
    leftText: util.countdown(leftMs),
    urgent: leftMs > 0 && leftMs <= 30 * 60000,
    custom: !!g.custom
  };
}

function homeData() {
  var st = store.get();
  var now = Date.now();
  var catCounts = {};
  data.PRODUCTS.forEach(function (p) { catCounts[p.cat] = (catCounts[p.cat] || 0) + 1; });
  var cats = data.CATS.map(function (c) {
    return { id: c.id, name: c.name, en: c.en, note: c.note, icon: c.icon, count: catCounts[c.id] || 0 };
  });
  var pickIds = ['strawberry', 'cherry', 'bamboo', 'orange', 'blueberry', 'avocado'];
  var picks = pickIds.map(function (id) { return decorateProduct(data.PRODUCT_MAP[id], st, now); });
  var flowIds = ['tomato', 'mandarin', 'pumpkin', 'lettuce', 'shiitake', 'kiwi', 'cucumber', 'carrot'];
  var flow = flowIds.map(function (id) { return decorateProduct(data.PRODUCT_MAP[id], st, now); });
  var all = data.PRODUCTS.concat([]);
  var groups = data.GROUPS.slice(0, 2).map(function (g) { return decorateGroup(g, st, now); });
  var pickedToday = data.PRODUCTS.filter(function (p) { return p.pickHoursAgo <= 8; }).length;
  return {
    now: now,
    cats: cats,
    banners: data.BANNERS,
    picks: picks,
    flow: flow,
    groups: groups,
    stats: {
      total: all.length,
      today: pickedToday,
      hot: data.HOT_WORDS.slice(0, 4)
    },
    unread: st.messages.filter(function (m) { return m.unread; }).length,
    cartCount: cartCount(st)
  };
}

function categoryData(params) {
  params = params || {};
  var st = store.get();
  var now = Date.now();
  var q = (params.q || '').trim();
  var cat = params.cat || '';
  var sort = params.sort || 'default';
  var filter = params.filter || 'all';
  var list = data.PRODUCTS.filter(function (p) {
    if (cat && cat !== 'all' && p.cat !== cat) return false;
    if (q) {
      var hay = (p.name + ' ' + p.tags.join(' ') + ' ' + p.origin + ' ' + catName(p.cat) + ' ' + p.desc + ' ' + p.en).toLowerCase();
      if (hay.indexOf(q.toLowerCase()) < 0) return false;
    }
    if (filter === 'today' && p.pickHoursAgo > 8) return false;
    if (filter === 'deal' && (p.orig - p.price) / p.orig < 0.22) return false;
    return true;
  });
  if (sort === 'fresh') {
    list = list.slice().sort(function (a, b) { return freshOf(b, st, now).ratio - freshOf(a, st, now).ratio; });
  } else if (sort === 'price') {
    list = list.slice().sort(function (a, b) { return a.price - b.price; });
  } else {
    list = list.slice().sort(function (a, b) { return b.sales - a.sales; });
  }
  var counts = {};
  data.PRODUCTS.forEach(function (p) { counts[p.cat] = (counts[p.cat] || 0) + 1; });
  counts.all = data.PRODUCTS.length;
  var out = list.map(function (p) {
    var d = decorateProduct(p, st, now);
    d.nameParts = util.highlight(p.name, q);
    return d;
  });
  return {
    q: q,
    cat: cat || 'all',
    sort: sort,
    filter: filter,
    counts: counts,
    cats: data.CATS,
    list: out,
    total: out.length,
    hotWords: data.HOT_WORDS,
    recent: (st.recentSearch || []).slice(0, 6),
    cartCount: cartCount(st)
  };
}

function suggestData(q) {
  q = (q || '').trim();
  if (!q) return [];
  var st = store.get();
  var now = Date.now();
  var low = q.toLowerCase();
  var hit = data.PRODUCTS.filter(function (p) {
    return (p.name + ' ' + p.tags.join(' ') + ' ' + p.origin + ' ' + p.en).toLowerCase().indexOf(low) >= 0;
  }).slice(0, 5);
  return hit.map(function (p) {
    return {
      id: p.id,
      name: p.name,
      parts: util.highlight(p.name, q),
      catName: catName(p.cat),
      priceText: util.price(p.price),
      img: p.img,
      badge: p.badge,
      hot: p.sales > 2000
    };
  });
}

function productData(id) {
  var st = store.get();
  var now = Date.now();
  var p = data.PRODUCT_MAP[id];
  if (!p) return { missing: true };
  var deco = decorateProduct(p, st, now);
  var gallery = [p.img];
  if (p.img2) gallery.push(p.img2);
  var pairs = p.pair.map(function (pid) { return decorateProduct(data.PRODUCT_MAP[pid], st, now); }).filter(function (x) { return x && x.id; });
  var pickAt = new Date(st.seededAt - p.pickHoursAgo * 3600 * 1000);
  return {
    product: deco,
    gallery: gallery,
    pairs: pairs,
    trace: {
      origin: p.origin,
      farm: p.farm,
      farmer: p.farmer,
      pickTime: util.monthDay(pickAt) + ' ' + util.timeStr(pickAt),
      pickClock: util.timeStr(pickAt),
      shelf: p.shelfHours + ' 小时',
      cert: '农残快检 · 合格',
      batch: 'CZ' + util.dateStr(now).replace(/-/g, '').slice(2) + '-' + p.id.slice(0, 3).toUpperCase()
    },
    reviews: [
      { name: '周阿姨', avatar: '/images/art/av1.jpg', text: '第三次买了，这次个头比上次还匀。', time: '昨天', rating: 5 },
      { name: '阿哲', avatar: '/images/art/av3.jpg', text: '包装有冰袋，到手还是凉的，新鲜度没得说。', time: '3 天前', rating: 5 }
    ],
    cartCount: cartCount(st)
  };
}

function getCart() {
  var st = store.get();
  var now = Date.now();
  var items = [];
  st.cart.forEach(function (i) {
    var d = decorateItem(i, st, now);
    if (d) items.push(d);
  });
  var summary = calcCart(st.cart, st, st.couponId);
  var inCart = st.cart.map(function (i) { return i.id; });
  var rec = data.PRODUCTS.filter(function (p) { return inCart.indexOf(p.id) < 0; }).slice(0, 2).map(function (p) {
    return decorateProduct(p, st, now);
  });
  return {
    items: items,
    summary: summary,
    count: cartCount(st),
    empty: items.length === 0,
    recommend: rec
  };
}

function addToCart(id, qty) {
  var st = store.get();
  var p = data.PRODUCT_MAP[id];
  if (!p) return { ok: false, msg: '没有这件菜' };
  qty = Math.max(1, parseInt(qty, 10) || 1);
  var found = null;
  st.cart.forEach(function (i) { if (i.id === id) found = i; });
  if (found) {
    found.qty = Math.min(p.stock, found.qty + qty);
    found.checked = true;
  } else {
    st.cart.unshift({ id: id, qty: Math.min(p.stock, qty), checked: true });
  }
  store.save();
  return { ok: true, count: cartCount(st), msg: '已放进菜篮' };
}

function buyNow(id, qty) {
  var st = store.get();
  var p = data.PRODUCT_MAP[id];
  if (!p) return { ok: false, msg: '没有这件菜' };
  st.cart.forEach(function (i) { i.checked = false; });
  var found = null;
  st.cart.forEach(function (i) { if (i.id === id) found = i; });
  if (found) {
    found.qty = Math.max(1, parseInt(qty, 10) || found.qty);
    found.checked = true;
  } else {
    st.cart.unshift({ id: id, qty: Math.max(1, parseInt(qty, 10) || 1), checked: true });
  }
  store.save();
  return { ok: true, count: cartCount(st) };
}

function setQty(id, qty) {
  var st = store.get();
  qty = parseInt(qty, 10) || 0;
  if (qty <= 0) {
    st.cart = st.cart.filter(function (i) { return i.id !== id; });
  } else {
    st.cart.forEach(function (i) { if (i.id === id) i.qty = Math.min(99, qty); });
  }
  store.save();
  return { ok: true, count: cartCount(st) };
}

function toggleItem(id, checked) {
  var st = store.get();
  st.cart.forEach(function (i) { if (i.id === id) i.checked = !!checked; });
  store.save();
  return { ok: true };
}

function toggleAll(checked) {
  var st = store.get();
  st.cart.forEach(function (i) { i.checked = !!checked; });
  store.save();
  return { ok: true };
}

function removeItems(ids) {
  var st = store.get();
  ids = ids || [];
  st.cart = st.cart.filter(function (i) { return ids.indexOf(i.id) < 0; });
  store.save();
  return { ok: true, count: cartCount(st) };
}

function getCheckout() {
  var st = store.get();
  var now = Date.now();
  var items = st.cart.filter(function (i) { return i.checked; }).map(function (i) { return decorateItem(i, st, now); }).filter(Boolean);
  var summary = calcCart(st.cart, st, st.couponId);
  var address = null;
  data.ADDRESSES.forEach(function (a) { if (a.id === st.addressId) address = a; });
  if (!address) address = data.ADDRESSES[0];
  var slots = data.SLOTS.map(function (s) {
    return {
      id: s.id, day: s.day, date: s.date, time: s.time, note: s.note, remain: s.remain,
      soldOut: s.remain <= 0,
      selected: s.id === (st.slotId || 's1')
    };
  });
  var coupons = data.COUPONS.map(function (c) {
    return {
      id: c.id, title: c.title, amount: c.amount, amountText: String(c.amount), threshold: c.threshold,
      thresholdText: '满 ' + c.threshold + ' 可用', expire: c.expire, scope: c.scope,
      usable: summary.subtotal >= c.threshold,
      used: st.usedCoupons.indexOf(c.id) >= 0,
      selected: st.couponId === c.id
    };
  });
  return {
    empty: items.length === 0,
    items: items,
    address: address,
    addresses: data.ADDRESSES,
    slots: slots,
    coupons: coupons,
    selectedSlot: slots.filter(function (s) { return s.selected; })[0] || slots[0],
    summary: summary,
    points: st.points
  };
}

function selectSlot(id) {
  var st = store.get();
  var ok = data.SLOTS.some(function (s) { return s.id === id && s.remain > 0; });
  if (!ok) return { ok: false, msg: '这个时段约满了' };
  st.slotId = id;
  store.save();
  return { ok: true };
}

function selectCoupon(id) {
  var st = store.get();
  if (!id || id === 'none') {
    st.couponId = '';
    store.save();
    return { ok: true, couponId: '' };
  }
  var c = null;
  data.COUPONS.forEach(function (x) { if (x.id === id) c = x; });
  if (!c) return { ok: false, msg: '没有这张券' };
  var sum = calcCart(st.cart, st, '').subtotal;
  if (sum < c.threshold) return { ok: false, msg: '还差 ¥' + util.price(c.threshold - sum) + ' 可用' };
  st.couponId = id;
  store.save();
  return { ok: true, couponId: id };
}

function selectAddress(id) {
  var st = store.get();
  var ok = data.ADDRESSES.some(function (a) { return a.id === id; });
  if (!ok) return { ok: false };
  st.addressId = id;
  store.save();
  return { ok: true };
}

function placeOrder(params) {
  params = params || {};
  var st = store.get();
  var now = new Date();
  var items = st.cart.filter(function (i) { return i.checked; }).map(function (i) {
    var p = data.PRODUCT_MAP[i.id];
    return { id: p.id, qty: i.qty, price: p.price, name: p.name, spec: p.spec, img: p.img };
  });
  if (!items.length) return { ok: false, msg: '菜篮里还没有选中的菜' };
  if (params.slotId) {
    var slotOk = data.SLOTS.some(function (s) { return s.id === params.slotId && s.remain > 0; });
    if (slotOk) st.slotId = params.slotId;
  }
  var couponId = params.couponId !== undefined ? params.couponId : st.couponId;
  var sum = calcCart(st.cart, st, couponId);
  var slot = data.SLOTS[1];
  data.SLOTS.forEach(function (s) { if (s.id === (st.slotId || 's1')) slot = s; });
  var seq = store.nextSeq();
  var id = util.orderNo();
  while (st.orders.some(function (o) { return o.id === id; })) id = util.orderNo();
  var order = {
    id: id,
    status: 'waiting',
    createdAt: util.dateStr(now) + ' ' + util.timeStr(now),
    slot: slot.day + ' ' + slot.time,
    addressId: st.addressId,
    note: (params.note || '').slice(0, 40),
    items: items,
    goods: sum.subtotal,
    promo: sum.promo,
    coupon: sum.couponDiscount,
    delivery: sum.delivery,
    total: sum.total,
    couponId: sum.couponDiscount ? couponId : '',
    courier: '待分配',
    courierPhone: '',
    eta: slot.day + ' ' + slot.time.split('–')[0],
    steps: [
      { t: util.timeStr(now), label: '订单已支付', note: '西湖前置仓已接单，开始分拣' },
      { t: '预计 ' + slot.day + ' ' + slot.time.split('–')[0], label: '送达', note: '保温袋 + 冰袋，送到家门口' }
    ],
    route: []
  };
  st.orders.unshift(order);
  var cleared = [];
  st.cart.forEach(function (i) { if (i.checked) cleared.push(i.id); });
  st.cart = st.cart.filter(function (i) { return cleared.indexOf(i.id) < 0; });
  if (sum.couponDiscount && couponId) {
    if (st.usedCoupons.indexOf(couponId) < 0) st.usedCoupons.push(couponId);
    st.couponId = '';
  }
  var gained = Math.floor(sum.total);
  st.points += gained;
  st.messages.unshift({
    id: 'm' + seq,
    kind: 'order',
    title: '订单已支付',
    desc: '订单 ' + id + ' 共 ' + items.reduce(function (s, i) { return s + i.qty; }, 0) + ' 件，' + slot.day + ' ' + slot.time + ' 送到。',
    time: '刚刚',
    unread: true
  });
  store.save();
  return {
    ok: true,
    orderId: id,
    totalText: util.amount(sum.total),
    points: gained,
    order: order
  };
}

function orderView(o, st) {
  var statusKey = o.status;
  var statusText = statusKey === 'waiting' ? '待配送' : statusKey === 'delivering' ? '配送中' : '已完成';
  var count = o.items.reduce(function (s, i) { return s + i.qty; }, 0);
  var todoSlots = o.steps.map(function (s) { return s.label; });
  var nowIdx = statusKey === 'done' ? o.steps.length : statusKey === 'delivering' ? 2 : 0;
  var steps = o.steps.map(function (s, i) {
    return {
      t: s.t, label: s.label, note: s.note,
      state: statusKey === 'done' ? 'done' : i < nowIdx ? 'done' : i === nowIdx ? (statusKey === 'delivering' ? 'now' : 'done') : 'todo'
    };
  });
  var addr = data.ADDRESSES[0];
  data.ADDRESSES.forEach(function (a) { if (a.id === o.addressId) addr = a; });
  return {
    id: o.id,
    status: statusKey,
    statusText: statusText,
    createdAt: o.createdAt,
    slot: o.slot,
    note: o.note,
    items: o.items.map(function (i) {
      return { id: i.id, qty: i.qty, price: i.price, priceText: util.price(i.price), name: i.name, spec: i.spec, img: i.img };
    }),
    goodsText: util.amount(o.goods),
    promoText: o.promo ? '-¥' + o.promo : '',
    couponText: o.coupon ? '-¥' + o.coupon : '',
    deliveryText: o.delivery ? '¥' + o.delivery : '免配送费',
    total: o.total,
    totalText: util.amount(o.total),
    count: count,
    countText: '共 ' + count + ' 件',
    canConfirm: statusKey === 'delivering',
    steps: steps,
    route: o.route || [],
    courier: o.courier || '',
    courierPhone: o.courierPhone || '',
    eta: o.eta || '',
    address: addr,
    activeStep: statusKey === 'delivering' ? 2 : statusKey === 'done' ? o.steps.length - 1 : 0
  };
}

function getOrders(status) {
  var st = store.get();
  status = status || 'all';
  var all = st.orders.map(function (o) { return orderView(o, st); });
  var counts = { all: all.length, waiting: 0, delivering: 0, done: 0 };
  all.forEach(function (o) { counts[o.status] = (counts[o.status] || 0) + 1; });
  var list = status === 'all' ? all : all.filter(function (o) { return o.status === status; });
  var active = all.filter(function (o) { return o.status === 'delivering'; })[0] || null;
  return {
    status: status,
    tabs: [
      { key: 'all', label: '全部', count: counts.all },
      { key: 'waiting', label: '待配送', count: counts.waiting },
      { key: 'delivering', label: '配送中', count: counts.delivering },
      { key: 'done', label: '已完成', count: counts.done }
    ],
    list: list,
    active: active,
    hasActive: !!active,
    total: list.length
  };
}

function getOrder(id) {
  var st = store.get();
  for (var i = 0; i < st.orders.length; i++) {
    if (st.orders[i].id === id) return orderView(st.orders[i], st);
  }
  return null;
}

function confirmOrder(id) {
  var st = store.get();
  var target = null;
  st.orders.forEach(function (o) { if (o.id === id) target = o; });
  if (!target) return { ok: false, msg: '没有这笔订单' };
  if (target.status !== 'delivering') return { ok: false, msg: '只有配送中的订单可以确认收货' };
  target.status = 'done';
  if (target.steps.length) target.steps[target.steps.length - 1].note = '已签收 · 感谢选择晨摘';
  st.points += 20;
  st.messages.unshift({
    id: 'm' + store.nextSeq(), kind: 'order', title: '订单已签收',
    desc: '订单 ' + id + ' 已送达，本次获得 ' + (Math.floor(target.total) + 20) + ' 积分。',
    time: '刚刚', unread: true
  });
  store.save();
  return { ok: true, points: 20 };
}

function getGroup() {
  var st = store.get();
  var now = Date.now();
  var all = data.GROUPS.concat(st.customGroups || []);
  // 演示保活：结束的团重新给 45 分钟，方便打开就能看到进行中的拼团
  var changed = false;
  all.forEach(function (g) {
    if (groupLeft(st, g.id) <= 0) {
      st.groupEnds[g.id] = now + 45 * 60000;
      changed = true;
    }
  });
  if (changed) store.save();
  var list = all.map(function (g) { return decorateGroup(g, st, now); });
  var mine = list.filter(function (g) { return g.joinedByMe; });
  return {
    list: list,
    mine: mine,
    count: list.length,
    activeCount: list.filter(function (g) { return !g.full; }).length,
    cartCount: cartCount(st)
  };
}

function joinGroup(id) {
  var st = store.get();
  var g = findGroup(id);
  if (!g) return { ok: false, msg: '这个团已经散了' };
  if (st.groupsJoined.indexOf(id) >= 0) return { ok: false, msg: '你已经在这个团里了' };
  if (groupLeft(st, id) <= 0) return { ok: false, msg: '这个团刚结束，换一个吧' };
  if (!st.groupExtra[id]) st.groupExtra[id] = [];
  if (g.joined.length + st.groupExtra[id].length >= g.size) return { ok: false, msg: '这个团已经满了' };
  st.groupExtra[id].push('我');
  st.groupsJoined.push(id);
  var p = data.PRODUCT_MAP[g.pid];
  var joinedCount = g.joined.length + st.groupExtra[id].length;
  var success = joinedCount >= g.size;
  st.messages.unshift({
    id: 'm' + store.nextSeq(), kind: 'group',
    title: success ? '拼团成功' : '已加入拼团',
    desc: success ? p.name + ' 已成团，等待配送。' : p.name + ' 还差 ' + (g.size - joinedCount) + ' 人，喊一声家人。',
    time: '刚刚', unread: true
  });
  store.save();
  return {
    ok: true,
    success: success,
    groupId: id,
    productName: p.name,
    priceText: util.price(g.price),
    need: Math.max(0, g.size - joinedCount),
    msg: success ? '成团了！' : '已参团，还差 ' + (g.size - joinedCount) + ' 人'
  };
}

function startGroup(pid) {
  var st = store.get();
  var p = data.PRODUCT_MAP[pid];
  if (!p) return { ok: false, msg: '没有这件菜' };
  var id = 'g' + store.nextSeq();
  var g = {
    id: id, pid: pid, price: r2(p.price * 0.82), size: 3,
    joined: [], endsMin: 1440, custom: true
  };
  st.customGroups = st.customGroups || [];
  st.customGroups.unshift(g);
  st.groupEnds[id] = Date.now() + 24 * 3600 * 1000;
  st.groupExtra[id] = ['我'];
  st.groupsJoined.push(id);
  st.messages.unshift({
    id: 'm' + store.nextSeq(), kind: 'group', title: '开团成功',
    desc: p.name + ' 3 人团 ¥' + util.price(g.price) + '，24 小时内成团，还差 2 人。',
    time: '刚刚', unread: true
  });
  store.save();
  return { ok: true, groupId: id, productName: p.name, priceText: util.price(g.price) };
}

function getKitchen() {
  var st = store.get();
  var recipes = data.RECIPES.map(function (r, i) {
    return {
      id: r.id, title: r.title, type: r.type, duration: r.duration, tag: r.tag,
      cover: r.cover, author: r.author, likes: r.likes,
      likesText: r.likes >= 1000 ? (r.likes / 1000).toFixed(1) + 'k' : '' + r.likes,
      intro: r.intro, steps: r.steps,
      video: r.type === '视频'
    };
  });
  var posts = [
    { id: 'p1', name: '周阿姨', avatar: '/images/art/av1.jpg', time: '1 小时前', text: '草莓按你教的方法没洗，晚上打开还是干爽的，一颗没烂。', img: '/images/fruit/strawberry.jpg', likes: 46, productId: 'strawberry', productName: '丹东红颜草莓' },
    { id: 'p2', name: '阿哲', avatar: '/images/art/av3.jpg', time: '3 小时前', text: '冬笋切片炒腊肉，焯过水真的不麻嘴，切成滚刀块更挂汁。', img: '/images/veg/bamboo.jpg', likes: 71, productId: 'bamboo', productName: '临安冬笋' },
    { id: 'p3', name: '陈师奶', avatar: '/images/art/av4.jpg', time: '昨天', text: '贝贝南瓜微波 8 分钟，切开挖籽直接吃，早饭省事了。', img: '/images/veg/pumpkin.jpg', likes: 38, productId: 'pumpkin', productName: '贝贝南瓜' }
  ];
  return { recipes: recipes, featured: recipes[1], posts: posts, cartCount: cartCount(st) };
}

function getProfile() {
  var st = store.get();
  var counts = { waiting: 0, delivering: 0, done: 0 };
  st.orders.forEach(function (o) { counts[o.status] = (counts[o.status] || 0) + 1; });
  var unusedCoupons = data.COUPONS.filter(function (c) { return st.usedCoupons.indexOf(c.id) < 0; });
  return {
    user: {
      name: '刘子琳',
      avatar: ME_AVATAR,
      level: '青叶会员 Lv.3',
      levelNo: 3,
      points: st.points,
      pointsText: String(st.points).replace(/\B(?=(\d{3})+(?!\d))/g, ','),
      lvPct: Math.max(4, Math.min(100, Math.round(st.points / 2000 * 100))),
      upgradeText: '再攒 ' + Math.max(0, 2000 - st.points) + ' 积分升 Lv.4'
    },
    orderCounts: counts,
    couponsCount: unusedCoupons.length,
    favCount: st.favs.length,
    unread: st.messages.filter(function (m) { return m.unread; }).length,
    groupCount: st.groupsJoined.length,
    cartCount: cartCount(st),
    coupons: data.COUPONS.map(function (c) {
      return {
        id: c.id, title: c.title, amount: c.amount, amountText: String(c.amount),
        thresholdText: '满 ' + c.threshold + ' 可用', expire: c.expire, scope: c.scope,
        used: st.usedCoupons.indexOf(c.id) >= 0
      };
    }),
    addresses: data.ADDRESSES,
    defaults: { address: data.ADDRESSES[0] }
  };
}

function getMessages() {
  var st = store.get();
  var kindMap = {
    logistics: { label: '配送', cls: 'logistics' },
    group: { label: '拼团', cls: 'group' },
    promo: { label: '上新', cls: 'promo' },
    system: { label: '提醒', cls: 'system' },
    order: { label: '订单', cls: 'order' }
  };
  var list = st.messages.map(function (m) {
    var k = kindMap[m.kind] || kindMap.system;
    return {
      id: m.id, kind: m.kind, kindLabel: k.label, kindCls: k.cls,
      title: m.title, desc: m.desc, time: m.time, unread: !!m.unread
    };
  });
  return { list: list, unread: list.filter(function (m) { return m.unread; }).length, total: list.length };
}

function readMessage(id) {
  var st = store.get();
  st.messages.forEach(function (m) { if (m.id === id) m.unread = false; });
  store.save();
  return { ok: true, unread: st.messages.filter(function (m) { return m.unread; }).length };
}

function readAll() {
  var st = store.get();
  st.messages.forEach(function (m) { m.unread = false; });
  store.save();
  return { ok: true, unread: 0 };
}

function toggleFav(id) {
  var st = store.get();
  var p = data.PRODUCT_MAP[id];
  if (!p) return { ok: false };
  var i = st.favs.indexOf(id);
  var fav;
  if (i >= 0) { st.favs.splice(i, 1); fav = false; } else { st.favs.push(id); fav = true; }
  store.save();
  return { ok: true, fav: fav, msg: fav ? '已收藏，降价会提醒你' : '已取消收藏' };
}

function addRecent(word) {
  word = (word || '').trim();
  if (!word) return { ok: false };
  var st = store.get();
  var list = (st.recentSearch || []).filter(function (w) { return w !== word; });
  list.unshift(word);
  st.recentSearch = list.slice(0, 6);
  store.save();
  return { ok: true, recent: st.recentSearch };
}

function clearRecent() {
  var st = store.get();
  st.recentSearch = [];
  store.save();
  return { ok: true };
}

function resetDemo() {
  var st = store.reset();
  return { ok: true, cartCount: cartCount(st) };
}

module.exports = {
  CONFIG: CONFIG,
  calcCart: calcCart,
  getHome: function () { return call('GET', '/api/home', {}, homeData); },
  getCategory: function (params) { return call('GET', '/api/products', params, function () { return categoryData(params); }); },
  suggest: function (q) { return call('GET', '/api/products/suggest', { q: q }, function () { return suggestData(q); }); },
  getProduct: function (id) { return call('GET', '/api/products/' + id, {}, function () { return productData(id); }); },
  getCart: function () { return call('GET', '/api/cart', {}, getCart); },
  addToCart: function (id, qty) { return call('POST', '/api/cart/add', { id: id, qty: qty }, function () { return addToCart(id, qty); }); },
  buyNow: function (id, qty) { return call('POST', '/api/cart/buy', { id: id, qty: qty }, function () { return buyNow(id, qty); }); },
  setQty: function (id, qty) { return call('POST', '/api/cart/qty', { id: id, qty: qty }, function () { return setQty(id, qty); }); },
  toggleItem: function (id, checked) { return call('POST', '/api/cart/toggle', { id: id, checked: checked }, function () { return toggleItem(id, checked); }); },
  toggleAll: function (checked) { return call('POST', '/api/cart/toggleAll', { checked: checked }, function () { return toggleAll(checked); }); },
  removeItems: function (ids) { return call('POST', '/api/cart/remove', { ids: ids }, function () { return removeItems(ids); }); },
  getCheckout: function () { return call('GET', '/api/checkout', {}, getCheckout); },
  selectSlot: function (id) { return call('POST', '/api/checkout/slot', { id: id }, function () { return selectSlot(id); }); },
  selectCoupon: function (id) { return call('POST', '/api/checkout/coupon', { id: id }, function () { return selectCoupon(id); }); },
  selectAddress: function (id) { return call('POST', '/api/checkout/address', { id: id }, function () { return selectAddress(id); }); },
  placeOrder: function (params) { return call('POST', '/api/orders', params || {}, function () { return placeOrder(params); }); },
  getOrders: function (status) { return call('GET', '/api/orders', { status: status }, function () { return getOrders(status); }); },
  getOrder: function (id) { return call('GET', '/api/orders/' + id, {}, function () { return getOrder(id); }); },
  confirmOrder: function (id) { return call('POST', '/api/orders/' + id + '/confirm', {}, function () { return confirmOrder(id); }); },
  getGroup: function () { return call('GET', '/api/groups', {}, getGroup); },
  joinGroup: function (id) { return call('POST', '/api/groups/' + id + '/join', {}, function () { return joinGroup(id); }); },
  startGroup: function (pid) { return call('POST', '/api/groups', { pid: pid }, function () { return startGroup(pid); }); },
  getKitchen: function () { return call('GET', '/api/kitchen', {}, getKitchen); },
  getProfile: function () { return call('GET', '/api/profile', {}, getProfile); },
  getMessages: function () { return call('GET', '/api/messages', {}, getMessages); },
  readMessage: function (id) { return call('POST', '/api/messages/' + id + '/read', {}, function () { return readMessage(id); }); },
  readAll: function () { return call('POST', '/api/messages/readAll', {}, readAll); },
  toggleFav: function (id) { return call('POST', '/api/favs/' + id, {}, function () { return toggleFav(id); }); },
  addRecent: function (word) { return call('POST', '/api/search/recent', { word: word }, function () { return addRecent(word); }); },
  clearRecent: function () { return call('POST', '/api/search/recent/clear', {}, clearRecent); },
  resetDemo: function () { return call('POST', '/api/reset', {}, resetDemo); }
};
