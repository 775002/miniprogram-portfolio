/**
 * common/api.js · 接口层
 * 对外只暴露 Promise 接口。CONFIG.apiBase 为空时走本地数据层（模拟 140ms 网络），
 * 填入真实地址后自动改走 wx.request，并统一带上令牌、统一处理状态码。
 * 页面只关心返回什么，不关心数据来自本机还是服务器。
 */

var util = require('./util.js');
var store = require('./store.js');
var data = require('./data.js');
var fee = require('./fee.js');

var CONFIG = {
  apiBase: '',                 // 后端服务根地址（留空则走本地数据层）
  tokenKey: 'starport:token',
  latency: 140
};

function token() {
  try {
    return wx.getStorageSync(CONFIG.tokenKey) || '';
  } catch (e) {
    return '';
  }
}

/**
 * 统一请求封装
 * options: { path, method, data, wait, mock }
 * - 有 apiBase：wx.request，成功状态码 200 时 resolve，否则 toast 并 reject
 * - 无 apiBase：延迟后执行 mock()，与真实请求保持同样的异步形态
 */
function request(options) {
  return new Promise(function (resolve, reject) {
    if (CONFIG.apiBase) {
      wx.request({
        url: CONFIG.apiBase + options.path,
        method: options.method || 'GET',
        data: options.data || {},
        header: {
          'content-type': 'application/json',
          'Authorization': 'Bearer ' + token()
        },
        success: function (res) {
          if (res.statusCode === 200) {
            resolve(res.data && res.data.data !== undefined ? res.data.data : res.data);
          } else {
            wx.showToast({ title: '服务开小差了，请稍后再试', icon: 'none' });
            reject(new Error('HTTP ' + res.statusCode));
          }
        },
        fail: function (err) {
          wx.showToast({ title: '网络连接中断', icon: 'none' });
          reject(err);
        }
      });
      return;
    }
    var wait = options.wait === undefined ? CONFIG.latency : options.wait;
    setTimeout(function () {
      try {
        resolve(options.mock());
      } catch (e) {
        reject(e);
      }
    }, wait);
  });
}

/* ------------------------------ 装饰器 ------------------------------ */

function activeIndex(order) {
  var list = order.timeline || [];
  for (var i = 0; i < list.length; i++) {
    if (list[i].current) return i;
  }
  for (var j = list.length - 1; j >= 0; j--) {
    if (list[j].done) return j;
  }
  return 0;
}

function decorateOrder(o) {
  var meta = data.STATUS[o.status] || data.STATUS.pending;
  var out = {};
  for (var k in o) out[k] = o[k];
  out.statusText = meta.text;
  out.statusColor = meta.color;
  out.fromShort = fee.city(o.from.city).name.replace('市', '');
  out.toShort = fee.city(o.to.city).name.replace('市', '');
  out.createdText = util.formatDate(o.createdAt, 'MM-DD HH:mm');
  out.createdFromNow = util.fromNow(o.createdAt);
  out.etaText = o.status === 'canceled' ? '已取消'
    : (o.status === 'signed' ? '已送达' : util.countdown(o.eta));
  out.currentIndex = activeIndex(o);
  out.percent = Math.round((o.progress || 0) * 100);
  out.courierPhoneMask = util.maskPhone(o.courier && o.courier.phone);
  out.courierInitial = (o.courier && o.courier.name ? o.courier.name.slice(0, 1) : '驿');
  out.timeline = (o.timeline || []).map(function (n, i) {
    return {
      text: n.text,
      time: n.time,
      done: !!n.done,
      current: !!n.current,
      timeText: i === 0 ? util.formatDate(n.time, 'MM-DD HH:mm') : util.formatDate(n.time, 'MM-DD HH:mm'),
      pending: !n.done
    };
  });
  return out;
}

function decorateAddress(a) {
  var out = {};
  for (var k in a) out[k] = a[k];
  out.phoneMask = util.maskPhone(a.phone);
  out.cityShort = fee.city(a.city).name.replace('市', '');
  return out;
}

function decorateCoupon(c, subtotal) {
  var out = {};
  for (var k in c) out[k] = c[k];
  out.expired = new Date(c.expire.replace(/-/g, '/') + ' 23:59:59').getTime() < Date.now();
  if (subtotal !== undefined) {
    out.usable = !c.used && !out.expired && subtotal >= c.min;
    out.reason = c.used ? '已使用' : (out.expired ? '已过期' : (subtotal < c.min ? '满 ' + c.min + ' 元可用' : ''));
  }
  return out;
}

/* ------------------------------ 首页 ------------------------------ */

function stats() {
  var s = store.state();
  var valid = s.orders.filter(function (o) { return o.status !== 'canceled'; });
  var km = 0;
  valid.forEach(function (o) {
    km += fee.routeKm(o.from.city, o.to.city);
  });
  var usable = s.coupons.filter(function (c) { return !c.used; }).length;
  return {
    orders: valid.length,
    km: km,
    carbon: Math.round(km * 0.12 * 10) / 10,
    coupons: usable,
    addresses: s.addresses.length
  };
}

function getHome() {
  return request({
    path: '/home',
    mock: function () {
      var s = store.state();
      var sorted = s.orders.slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
      // 优先展示真正在路上的包裹（运输中/派送中），没有时再退回待揽收
      var active = null;
      var i;
      for (i = 0; i < sorted.length && !active; i++) {
        if (sorted[i].status === 'transit' || sorted[i].status === 'delivering') active = sorted[i];
      }
      for (i = 0; i < sorted.length && !active; i++) {
        if (sorted[i].status === 'pending') active = sorted[i];
      }
      return {
        active: active ? decorateOrder(active) : null,
        recent: sorted.slice(0, 2).map(decorateOrder),
        stats: stats()
      };
    }
  });
}

/* ------------------------------ 计费 / AR ------------------------------ */

function couponOrNull(couponId, subtotal) {
  if (!couponId) return null;
  var list = store.state().coupons;
  for (var i = 0; i < list.length; i++) {
    if (list[i].id === couponId && !list[i].used && subtotal >= list[i].min) return list[i];
  }
  return null;
}

function getQuote(payload) {
  return request({
    path: '/quote',
    mock: function () {
      var p = payload || {};
      var pre = fee.calcQuote({
        fromCity: p.fromCity, toCity: p.toCity, weight: p.weight, dims: p.dims,
        packaging: p.packaging, insuredValue: p.insuredValue, slotId: p.slotId
      });
      var coupon = couponOrNull(p.couponId, pre.subtotal);
      return fee.calcQuote({
        fromCity: p.fromCity, toCity: p.toCity, weight: p.weight, dims: p.dims,
        packaging: p.packaging, insuredValue: p.insuredValue, slotId: p.slotId, coupon: coupon
      });
    }
  });
}

/** AR 识别：等待 1.5 秒后返回置信度、尺寸、估值与建议包装 */
function scanPackage(sampleId) {
  return request({
    path: '/ai/scan',
    method: 'POST',
    data: { sampleId: sampleId },
    wait: 1500,
    mock: function () {
      var sample = null;
      for (var i = 0; i < data.SCAN_SAMPLES.length; i++) {
        if (data.SCAN_SAMPLES[i].id === sampleId) sample = data.SCAN_SAMPLES[i];
      }
      if (!sample) sample = data.SCAN_SAMPLES[0];
      var out = {};
      for (var k in sample) out[k] = sample[k];
      out.confidencePercent = Math.round(sample.confidence * 100);
      out.volumeWeight = fee.volumeWeight(sample.dims);
      out.dimsText = sample.dims.l + ' × ' + sample.dims.w + ' × ' + sample.dims.h + ' cm';
      out.valueText = util.price(sample.value);
      out.volumeText = util.price(out.volumeWeight) + ' kg';
      return out;
    }
  });
}

/* ------------------------------ 地址簿 ------------------------------ */

function getAddresses() {
  return request({
    path: '/addresses',
    mock: function () {
      // 默认地址排最前，其余保持录入顺序
      var list = store.state().addresses.slice().sort(function (a, b) {
        return (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0);
      });
      return list.map(function (a, i) {
        var d = decorateAddress(a);
        d.index = i;
        return d;
      });
    }
  });
}

function saveAddress(payload) {
  return request({
    path: '/addresses',
    method: 'POST',
    data: payload,
    mock: function () {
      var s = store.state();
      var addr = {
        id: payload.id || util.uid('ad'),
        name: (payload.name || '').trim(),
        phone: (payload.phone || '').trim(),
        city: payload.city || '广州市',
        detail: (payload.detail || '').trim(),
        tag: payload.tag || '其他',
        isDefault: !!payload.isDefault
      };
      if (!addr.name || !addr.phone || !addr.detail) throw new Error('请填写完整的联系人、电话与地址');
      var idx = -1;
      for (var i = 0; i < s.addresses.length; i++) {
        if (s.addresses[i].id === addr.id) idx = i;
      }
      if (idx >= 0) {
        s.addresses[idx] = addr;
      } else {
        if (s.addresses.length === 0) addr.isDefault = true;
        s.addresses.push(addr);
      }
      if (addr.isDefault) {
        s.addresses.forEach(function (a) {
          if (a.id !== addr.id) a.isDefault = false;
        });
      } else {
        var hasDefault = s.addresses.some(function (a) { return a.isDefault; });
        if (!hasDefault) s.addresses[0].isDefault = true;
      }
      store.save();
      return decorateAddress(addr);
    }
  });
}

function removeAddress(id) {
  return request({
    path: '/addresses/' + id,
    method: 'DELETE',
    mock: function () {
      var s = store.state();
      s.addresses = s.addresses.filter(function (a) { return a.id !== id; });
      if (s.addresses.length && !s.addresses.some(function (a) { return a.isDefault; })) {
        s.addresses[0].isDefault = true;
      }
      store.save();
      return { ok: true };
    }
  });
}

function setDefaultAddress(id) {
  return request({
    path: '/addresses/' + id + '/default',
    method: 'POST',
    mock: function () {
      var s = store.state();
      s.addresses.forEach(function (a) { a.isDefault = a.id === id; });
      store.save();
      return { ok: true };
    }
  });
}

/* ------------------------------ 优惠券 ------------------------------ */

function getCoupons(subtotal) {
  return request({
    path: '/coupons',
    mock: function () {
      var s = store.state();
      var list = s.coupons.map(function (c) { return decorateCoupon(c, subtotal); });
      list.sort(function (a, b) {
        if (a.used !== b.used) return a.used ? 1 : -1;
        return b.amount - a.amount;
      });
      return {
        list: list,
        usable: s.coupons.filter(function (c) { return !c.used; }).length
      };
    }
  });
}

function useCoupon(id) {
  return request({
    path: '/coupons/' + id + '/use',
    method: 'POST',
    mock: function () {
      var s = store.state();
      s.coupons.forEach(function (c) {
        if (c.id === id) c.used = true;
      });
      store.save();
      return { ok: true };
    }
  });
}

/* ------------------------------ 订单 ------------------------------ */

function buildTimeline(now, active, eta) {
  var texts = ['契约已签署，等待揽收', '快递员已揽收，完成安检', '快件已到达转运中心，运输中', '派送中，快递员正在路上', '已签收，时空任务完成'];
  var times = [now, now + 30 * 60000, now + 3 * 3600000, eta - 40 * 60000, eta];
  var arr = [];
  for (var i = 0; i < texts.length; i++) {
    arr.push({ text: texts[i], time: times[i], done: i <= active, current: i === active });
  }
  return arr;
}

function createOrder(payload) {
  return request({
    path: '/orders',
    method: 'POST',
    data: payload,
    mock: function () {
      var s = store.state();
      var now = Date.now();
      var coupon = couponOrNull(payload.couponId, fee.calcQuote({
        fromCity: payload.from.city, toCity: payload.to.city, weight: payload.item.weight,
        dims: payload.item.dims, packaging: payload.item.packaging,
        insuredValue: payload.item.insured, slotId: payload.slot.id
      }).subtotal);
      var q = fee.calcQuote({
        fromCity: payload.from.city, toCity: payload.to.city, weight: payload.item.weight,
        dims: payload.item.dims, packaging: payload.item.packaging,
        insuredValue: payload.item.insured, slotId: payload.slot.id, coupon: coupon
      });

      var etaMap = { s1: 4, s2: 2, s3: 8, s4: 22, s5: 26, s6: 46 };
      var eta = now + (etaMap[payload.slot.id] || 6) * 3600000;
      var seq = s.seq || 6;
      s.seq = seq + 1;

      var order = {
        id: util.uid('o'),
        no: util.orderNo(seq),
        status: 'pending',
        createdAt: now,
        updatedAt: now,
        eta: eta,
        progress: 0.12,
        pickupCode: 'C-' + String(Math.floor(Math.random() * 9000) + 1000),
        note: payload.note || '',
        from: payload.from,
        to: payload.to,
        item: payload.item,
        slot: payload.slot,
        fee: {
          base: q.base, extra: q.extra, packagingFee: q.packagingFee, insuranceFee: q.insuranceFee,
          slotFee: q.slotFee, discount: q.discount, total: q.total
        },
        courier: { name: '周远', phone: '13700002044' },
        timeline: buildTimeline(now, 0, eta)
      };
      s.orders.unshift(order);
      if (coupon) {
        s.coupons.forEach(function (c) { if (c.id === coupon.id) c.used = true; });
      }
      store.save();
      return decorateOrder(order);
    }
  });
}

function getOrders(query) {
  return request({
    path: '/orders',
    mock: function () {
      var q = query || {};
      var kw = (q.kw || '').trim().toLowerCase();
      var list = store.state().orders.filter(function (o) {
        if (q.status && q.status !== 'all' && o.status !== q.status) return false;
        if (!kw) return true;
        var hay = (o.no + ' ' + o.item.name + ' ' + o.to.name + ' ' + o.from.city + ' ' + o.to.city).toLowerCase();
        return hay.indexOf(kw) >= 0;
      });
      list.sort(function (a, b) { return b.createdAt - a.createdAt; });
      return {
        list: list.map(decorateOrder),
        total: list.length
      };
    }
  });
}

function getOrder(id) {
  return request({
    path: '/orders/' + id,
    mock: function () {
      var list = store.state().orders;
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) return decorateOrder(list[i]);
      }
      throw new Error('订单不存在');
    }
  });
}

/** 模拟推进一程：待揽收 → 运输中 → 派送中 → 已签收 */
function advanceOrder(id) {
  return request({
    path: '/orders/' + id + '/advance',
    method: 'POST',
    mock: function () {
      var s = store.state();
      var order = null;
      for (var i = 0; i < s.orders.length; i++) {
        if (s.orders[i].id === id) order = s.orders[i];
      }
      if (!order) throw new Error('订单不存在');
      if (order.status === 'signed' || order.status === 'canceled') return decorateOrder(order);

      var now = Date.now();
      var map = {
        pending: { status: 'transit', active: 2, progress: 0.55 },
        transit: { status: 'delivering', active: 3, progress: 0.92 },
        delivering: { status: 'signed', active: 4, progress: 1 }
      };
      var step = map[order.status];
      order.status = step.status;
      order.progress = step.progress;
      order.updatedAt = now;
      order.timeline.forEach(function (n, i) {
        if (i <= step.active) {
          n.done = true;
          if (n.time > now) n.time = now;
          n.current = i === step.active;
        } else {
          n.done = false;
          n.current = false;
        }
        if (n.current) n.time = now;
      });
      if (order.status === 'delivering') {
        order.eta = now + 40 * 60000;
      }
      if (order.status === 'signed') {
        order.eta = now;
        order.pickupCode = '';
      }
      store.save();
      return decorateOrder(order);
    }
  });
}

function cancelOrder(id) {
  return request({
    path: '/orders/' + id + '/cancel',
    method: 'POST',
    mock: function () {
      var s = store.state();
      var order = null;
      for (var i = 0; i < s.orders.length; i++) {
        if (s.orders[i].id === id) order = s.orders[i];
      }
      if (!order) throw new Error('订单不存在');
      if (order.status !== 'pending') throw new Error('包裹已揽收，无法取消');
      var now = Date.now();
      order.status = 'canceled';
      order.progress = 0;
      order.updatedAt = now;
      order.eta = 0;
      order.pickupCode = '';
      order.timeline = [
        { text: '契约已签署，等待揽收', time: order.createdAt, done: true, current: false },
        { text: '订单已取消，费用原路退回', time: now, done: true, current: true }
      ];
      store.save();
      return decorateOrder(order);
    }
  });
}

/* ------------------------------ 我的 / 演示 ------------------------------ */

function getMine() {
  return request({
    path: '/mine',
    mock: function () {
      return stats();
    }
  });
}

function resetDemo() {
  return request({
    path: '/demo/reset',
    method: 'POST',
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
  getQuote: getQuote,
  scanPackage: scanPackage,
  getAddresses: getAddresses,
  saveAddress: saveAddress,
  removeAddress: removeAddress,
  setDefaultAddress: setDefaultAddress,
  getCoupons: getCoupons,
  useCoupon: useCoupon,
  createOrder: createOrder,
  getOrders: getOrders,
  getOrder: getOrder,
  advanceOrder: advanceOrder,
  cancelOrder: cancelOrder,
  getMine: getMine,
  resetDemo: resetDemo,
  routeKm: fee.routeKm
};
