/**
 * common/fee.js · 动态计费引擎
 * 运费 = 分区基础价 + 续重 + 包装 + 保价 + 时段服务费 - 优惠券
 * 体积重按 长×宽×高 / 6000 计算，与实重取大。
 */

var util = require('./util.js');
var data = require('./data.js');

function city(cityName) {
  for (var i = 0; i < data.CITIES.length; i++) {
    if (data.CITIES[i].name === cityName) return data.CITIES[i];
  }
  return data.CITIES[0];
}

function zoneOf(cityName) {
  var c = city(cityName);
  return data.ZONES[c.zone];
}

function packById(id) {
  for (var i = 0; i < data.PACKS.length; i++) {
    if (data.PACKS[i].id === id) return data.PACKS[i];
  }
  return data.PACKS[0];
}

function slotById(id) {
  for (var i = 0; i < data.SLOTS.length; i++) {
    if (data.SLOTS[i].id === id) return data.SLOTS[i];
  }
  return data.SLOTS[0];
}

function volumeWeight(dims) {
  if (!dims || !dims.l || !dims.w || !dims.h) return 0;
  return Math.round((dims.l * dims.w * dims.h) / 6000 * 100) / 100;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

/**
 * @param {Object} p
 *   fromCity 寄件城市 / toCity 收件城市 / weight 实重 kg / dims 尺寸 cm
 *   packaging 包装 id / insuredValue 保价金额 / slotId 时段 id / coupon 优惠券对象
 */
function calcQuote(p) {
  var fromCity = p.fromCity || '广州市';
  var toCity = p.toCity || '深圳市';
  var weight = Math.max(0.5, Number(p.weight) || 0.5);
  var zone = zoneOf(toCity);
  var pack = packById(p.packaging || 'box');
  var slot = slotById(p.slotId || 's1');

  var vol = volumeWeight(p.dims);
  var charge = Math.max(weight, vol);
  charge = Math.round(charge * 10) / 10;

  var extraUnits = Math.max(0, Math.ceil(charge - 1));
  var base = zone.base;
  var extra = round2(extraUnits * zone.step);
  var packagingFee = pack.fee;
  var insuredValue = Math.max(0, Number(p.insuredValue) || 0);
  var insuranceFee = insuredValue > 0 ? Math.max(2, Math.round(insuredValue * 0.005 * 10) / 10) : 0;
  var slotFee = slot.fee;

  var subtotal = round2(base + extra + packagingFee + insuranceFee + slotFee);
  var discount = 0;
  if (p.coupon && subtotal >= (p.coupon.min || 0)) {
    discount = Math.min(p.coupon.amount, subtotal);
  }
  var total = round2(subtotal - discount);

  var lines = [
    { k: '基础运费', v: base, note: zone.name + ' · 首重 1kg' },
    { k: '续重运费', v: extra, note: extraUnits ? '超出 ' + extraUnits + 'kg × ' + zone.step + ' 元' : '未超首重' },
    { k: '包装服务', v: packagingFee, note: pack.name }
  ];
  if (insuranceFee > 0) {
    lines.push({ k: '保价服务', v: insuranceFee, note: '声明价值 ¥' + util.price(insuredValue) });
  }
  if (slotFee > 0) {
    lines.push({ k: '时段服务', v: slotFee, note: slot.tag + ' · ' + slot.range });
  }

  return {
    fromCity: fromCity,
    toCity: toCity,
    from: city(fromCity),
    to: city(toCity),
    zone: zone.id,
    zoneName: zone.name,
    weight: weight,
    volumeWeight: vol,
    chargeWeight: charge,
    base: base,
    extra: extra,
    packagingFee: packagingFee,
    insuranceFee: insuranceFee,
    slotFee: slotFee,
    subtotal: subtotal,
    discount: round2(discount),
    total: total,
    pack: pack,
    slot: slot,
    coupon: p.coupon || null,
    lines: lines
  };
}

/** 城市间估算里程，用于“我的”页里程统计 */
function routeKm(fromCity, toCity) {
  var a = city(fromCity);
  var b = city(toCity);
  if (a.name === b.name) return 12;
  var d = util.distanceKm(a.lat, a.lng, b.lat, b.lng);
  return Math.round(d * 1.25);
}

module.exports = {
  city: city,
  zoneOf: zoneOf,
  packById: packById,
  slotById: slotById,
  volumeWeight: volumeWeight,
  calcQuote: calcQuote,
  routeKm: routeKm
};
