/**
 * common/data.js · 内容源
 * 城市分区、物品分类、包装、时段、AR 样本、预置地址 / 优惠券 / 订单。
 * 首次启动由 store 写入本地状态，此后所有变动都发生在 store 的那一份状态里。
 */

var CITIES = [
  { name: '广州市', province: '广东', zone: 'local', lat: 23.13, lng: 113.26 },
  { name: '深圳市', province: '广东', zone: 'province', lat: 22.54, lng: 114.06 },
  { name: '佛山市', province: '广东', zone: 'province', lat: 23.02, lng: 113.12 },
  { name: '东莞市', province: '广东', zone: 'province', lat: 23.02, lng: 113.75 },
  { name: '珠海市', province: '广东', zone: 'province', lat: 22.27, lng: 113.58 },
  { name: '杭州市', province: '浙江', zone: 'cross', lat: 30.27, lng: 120.15 },
  { name: '上海市', province: '上海', zone: 'cross', lat: 31.23, lng: 121.47 },
  { name: '北京市', province: '北京', zone: 'cross', lat: 39.90, lng: 116.41 },
  { name: '成都市', province: '四川', zone: 'cross', lat: 30.57, lng: 104.07 },
  { name: '武汉市', province: '湖北', zone: 'cross', lat: 30.59, lng: 114.31 },
  { name: '西安市', province: '陕西', zone: 'cross', lat: 34.34, lng: 108.94 },
  { name: '乌鲁木齐市', province: '新疆', zone: 'remote', lat: 43.83, lng: 87.62 },
  { name: '拉萨市', province: '西藏', zone: 'remote', lat: 29.65, lng: 91.14 }
];

var ZONES = {
  local: { id: 'local', name: '同城', base: 8, step: 2 },
  province: { id: 'province', name: '省内', base: 10, step: 3 },
  cross: { id: 'cross', name: '跨省', base: 12, step: 5 },
  remote: { id: 'remote', name: '偏远', base: 18, step: 8 }
};

var CATEGORIES = [
  { id: 'digital', name: '数码电子', glyph: '电' },
  { id: 'doc', name: '文件票据', glyph: '文' },
  { id: 'cloth', name: '服饰鞋包', glyph: '衣' },
  { id: 'beauty', name: '美妆个护', glyph: '妆' },
  { id: 'food', name: '食品特产', glyph: '食' },
  { id: 'book', name: '图书文创', glyph: '书' },
  { id: 'other', name: '其他物品', glyph: '物' }
];

var PACKS = [
  { id: 'box', name: '标准纸箱', fee: 0, glyph: '箱', desc: '三层加厚' },
  { id: 'file', name: '文件封', fee: 0, glyph: '封', desc: '防水耐磨' },
  { id: 'shock', name: '防震箱', fee: 6, glyph: '震', desc: '气柱缓冲' },
  { id: 'cool', name: '冷链箱', fee: 12, glyph: '冷', desc: '六小时保温' },
  { id: 'eco', name: '环保袋', fee: 2, glyph: '袋', desc: '可降解材质' }
];

var SLOTS = [
  { id: 's1', day: '今天', range: '立刻取件', tag: '标准', fee: 0, note: '1 小时内上门' },
  { id: 's2', day: '今天', range: '1 小时加急', tag: '极速', fee: 8, note: '专送直达' },
  { id: 's3', day: '今天', range: '18:00 - 20:00', tag: '夜间', fee: 4, note: '晚间揽收' },
  { id: 's4', day: '明天', range: '09:00 - 11:00', tag: '预约', fee: 0, note: '预约上门' },
  { id: 's5', day: '明天', range: '14:00 - 16:00', tag: '预约', fee: 0, note: '预约上门' },
  { id: 's6', day: '后天', range: '09:00 - 11:00', tag: '预约', fee: 0, note: '预约上门' }
];

/** AR 识别用的三个示例包裹：分类、尺寸、估值不同，计费结果也不同 */
var SCAN_SAMPLES = [
  {
    id: 'digital',
    kind: 'digital',
    kindName: '数码电子',
    itemName: '蓝牙耳机 · 降噪款',
    confidence: 0.94,
    dims: { l: 20, w: 15, h: 10 },
    weight: 0.6,
    value: 1299,
    packaging: 'shock',
    packagingName: '防震箱',
    glyph: '电',
    hint: '识别到盒装数码产品，建议防震箱与保价'
  },
  {
    id: 'book',
    kind: 'book',
    kindName: '图书文创',
    itemName: '《设计中的设计》等 2 册',
    confidence: 0.91,
    dims: { l: 26, w: 19, h: 5 },
    weight: 1.1,
    value: 168,
    packaging: 'box',
    packagingName: '标准纸箱',
    glyph: '书',
    hint: '识别到纸册类物品，建议标准纸箱防压'
  },
  {
    id: 'cloth',
    kind: 'cloth',
    kindName: '服饰鞋包',
    itemName: '换季衣物 · 卫衣两件',
    confidence: 0.88,
    dims: { l: 32, w: 24, h: 8 },
    weight: 0.9,
    value: 399,
    packaging: 'eco',
    packagingName: '环保袋',
    glyph: '衣',
    hint: '识别到软质衣物，环保袋即可直接封装'
  }
];

var STATUS = {
  pending: { key: 'pending', text: '待揽收', color: '#FFB454' },
  transit: { key: 'transit', text: '运输中', color: '#23E6FF' },
  delivering: { key: 'delivering', text: '派送中', color: '#5CFFC8' },
  signed: { key: 'signed', text: '已签收', color: '#8FA6C2' },
  canceled: { key: 'canceled', text: '已取消', color: '#FF5D6C' }
};

function seedAddresses() {
  return [
    {
      id: 'ad1', name: '刘子琳', phone: '13800006021', city: '广州市',
      detail: '天河区长兴路 198 号 计算机与人工智能学院 3 栋 502', tag: '学校', isDefault: true
    },
    {
      id: 'ad2', name: '刘子琳', phone: '13800006021', city: '广州市',
      detail: '海珠区新港中路 88 号 2 栋 1103', tag: '家', isDefault: false
    },
    {
      id: 'ad3', name: '陈敏', phone: '13900002017', city: '广州市',
      detail: '天河区体育西路 66 号 城建大厦 12 层', tag: '公司', isDefault: false
    }
  ];
}

function seedCoupons() {
  return [
    { id: 'c1', title: '全场立减券', desc: '寄件满 20 元可用', amount: 5, min: 20, expire: '2027-01-31', used: false },
    { id: 'c2', title: '跨省专享券', desc: '寄件满 30 元可用', amount: 8, min: 30, expire: '2027-01-15', used: false },
    { id: 'c3', title: '极速加急券', desc: '无门槛，加急件更划算', amount: 6, min: 0, expire: '2027-02-28', used: false },
    { id: 'c4', title: '新人体验券', desc: '首单无门槛立减', amount: 3, min: 0, expire: '2026-12-31', used: true }
  ];
}

function node(text, time, done, current) {
  return { text: text, time: time, done: !!done, current: !!current };
}

/** 标准五段轨迹：下单、揽收、运输、派送、签收；active 为当前所处节点 */
function std(times, active) {
  var texts = ['契约已签署，等待揽收', '快递员已揽收，完成安检', '快件已到达转运中心，运输中', '派送中，快递员正在路上', '已签收，时空任务完成'];
  var arr = [];
  for (var i = 0; i < texts.length; i++) {
    arr.push({ text: texts[i], time: times[i], done: i <= active, current: i === active });
  }
  return arr;
}

function seedOrders() {
  var now = Date.now();
  var H = 3600 * 1000;
  var M = 60 * 1000;

  return [
    {
      id: 'o1',
      no: 'SP2612170001',
      status: 'transit',
      createdAt: now - 3 * H,
      updatedAt: now - 80 * M,
      eta: now + 9 * H,
      progress: 0.58,
      pickupCode: '',
      from: { name: '刘子琳', phone: '13800006021', city: '广州市', detail: '天河区长兴路 198 号 计算机与人工智能学院 3 栋 502' },
      to: { name: '林知夏', phone: '13600004512', city: '杭州市', detail: '西湖区文三路 478 号 华星时代广场 A 座 9 层' },
      item: { kind: 'digital', kindName: '数码电子', name: '机械键盘 · 75% 配列', weight: 1.2, value: 2000, packaging: 'shock', packagingName: '防震箱', insured: 2000 },
      slot: { id: 's2', day: '今天', range: '1 小时加急', tag: '极速', fee: 8 },
      fee: { base: 12, extra: 5, packagingFee: 6, insuranceFee: 10, slotFee: 8, discount: 0, total: 41 },
      courier: { name: '周远', phone: '13700002044' },
      timeline: std([now - 3 * H, now - 2 * H - 40 * M, now - 80 * M, now + 6 * H, now + 9 * H], 2)
    },
    {
      id: 'o2',
      no: 'SP2612170002',
      status: 'pending',
      createdAt: now - 25 * M,
      updatedAt: now - 25 * M,
      eta: now + 2 * H,
      progress: 0.12,
      pickupCode: 'B-1146',
      from: { name: '刘子琳', phone: '13800006021', city: '广州市', detail: '天河区长兴路 198 号 计算机与人工智能学院 3 栋 502' },
      to: { name: '何川', phone: '13500007823', city: '深圳市', detail: '南山区科技园科苑路 15 号 朋年大厦 6 层' },
      item: { kind: 'doc', kindName: '文件票据', name: '实习证明与成绩单', weight: 0.5, value: 0, packaging: 'file', packagingName: '文件封', insured: 0 },
      slot: { id: 's1', day: '今天', range: '立刻取件', tag: '标准', fee: 0 },
      fee: { base: 10, extra: 0, packagingFee: 0, insuranceFee: 0, slotFee: 0, discount: 3, total: 7 },
      courier: { name: '周远', phone: '13700002044' },
      timeline: std([now - 25 * M, now + 30 * M, now + 90 * M, now + 100 * M, now + 2 * H], 0)
    },
    {
      id: 'o3',
      no: 'SP2612160003',
      status: 'delivering',
      createdAt: now - 26 * H,
      updatedAt: now - 12 * M,
      eta: now + 40 * M,
      progress: 0.92,
      pickupCode: '',
      from: { name: '刘子琳', phone: '13800006021', city: '广州市', detail: '天河区长兴路 198 号 计算机与人工智能学院 3 栋 502' },
      to: { name: '刘子琳', phone: '13800006021', city: '广州市', detail: '海珠区新港中路 88 号 2 栋 1103' },
      item: { kind: 'other', kindName: '其他物品', name: '生日礼物 · 手作陶杯', weight: 1.8, value: 500, packaging: 'box', packagingName: '标准纸箱', insured: 500 },
      slot: { id: 's1', day: '今天', range: '立刻取件', tag: '标准', fee: 0 },
      fee: { base: 8, extra: 2, packagingFee: 0, insuranceFee: 2.5, slotFee: 0, discount: 0, total: 12.5 },
      courier: { name: '陈立', phone: '13700002044' },
      timeline: std([now - 26 * H, now - 25 * H, now - 4 * H, now - 12 * M, now + 40 * M], 3)
    },
    {
      id: 'o4',
      no: 'SP2612140004',
      status: 'signed',
      createdAt: now - 72 * H,
      updatedAt: now - 40 * H,
      eta: now - 40 * H,
      progress: 1,
      pickupCode: '',
      from: { name: '刘子琳', phone: '13800006021', city: '广州市', detail: '天河区长兴路 198 号 计算机与人工智能学院 3 栋 502' },
      to: { name: '苏沐', phone: '13400003218', city: '北京市', detail: '海淀区中关村大街 27 号 中关村大厦 15 层' },
      item: { kind: 'book', kindName: '图书文创', name: '《写作这回事》与手写明信片', weight: 0.9, value: 0, packaging: 'box', packagingName: '标准纸箱', insured: 0 },
      slot: { id: 's4', day: '明天', range: '09:00 - 11:00', tag: '预约', fee: 0 },
      fee: { base: 12, extra: 0, packagingFee: 0, insuranceFee: 0, slotFee: 0, discount: 0, total: 12 },
      courier: { name: '赵宁', phone: '13700002044' },
      timeline: std([now - 72 * H, now - 70 * H, now - 52 * H, now - 44 * H, now - 40 * H], 4)
    },
    {
      id: 'o5',
      no: 'SP2612110005',
      status: 'canceled',
      createdAt: now - 140 * H,
      updatedAt: now - 138 * H,
      eta: 0,
      progress: 0,
      pickupCode: '',
      from: { name: '刘子琳', phone: '13800006021', city: '广州市', detail: '天河区长兴路 198 号 计算机与人工智能学院 3 栋 502' },
      to: { name: '周棠', phone: '13300006690', city: '成都市', detail: '武侯区天府大道北段 1700 号 环球中心 W6' },
      item: { kind: 'cloth', kindName: '服饰鞋包', name: '换季衣物一箱', weight: 0.9, value: 0, packaging: 'eco', packagingName: '环保袋', insured: 0 },
      slot: { id: 's1', day: '今天', range: '立刻取件', tag: '标准', fee: 0 },
      fee: { base: 12, extra: 0, packagingFee: 2, insuranceFee: 0, slotFee: 0, discount: 0, total: 14 },
      courier: { name: '周远', phone: '13700002044' },
      timeline: [
        node('契约已签署，等待揽收', now - 140 * H, true, false),
        node('下单后 2 小时内已取消', now - 138 * H, true, true)
      ]
    }
  ];
}

module.exports = {
  CITIES: CITIES,
  ZONES: ZONES,
  CATEGORIES: CATEGORIES,
  PACKS: PACKS,
  SLOTS: SLOTS,
  SCAN_SAMPLES: SCAN_SAMPLES,
  STATUS: STATUS,
  seedAddresses: seedAddresses,
  seedCoupons: seedCoupons,
  seedOrders: seedOrders
};
