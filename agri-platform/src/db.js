'use strict';

const path = require('node:path');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const { hashPassword } = require('./auth');
const { CROP_CATALOG } = require('./crops');

const DATA_DIR = path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'agri.db'));
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS sys_users (
  user_id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('ADMIN','FARMER','USER')),
  display_name TEXT NOT NULL,
  phone TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS plots (
  plot_id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  greenhouse_id TEXT NOT NULL,
  zone TEXT NOT NULL,
  area REAL NOT NULL,
  crop_type TEXT NOT NULL,
  variety TEXT,
  status TEXT NOT NULL DEFAULT 'AVAILABLE',
  price_per_season REAL NOT NULL,
  farmer_id INTEGER,
  video_url TEXT,
  image_url TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS monitoring_devices (
  device_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  zone TEXT NOT NULL,
  crop_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'online',
  last_seen TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sensor_readings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device_id TEXT NOT NULL,
  temp REAL NOT NULL,
  humidity REAL NOT NULL,
  soil_moisture REAL NOT NULL,
  light REAL NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_readings_device_time ON sensor_readings(device_id, created_at);

CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device_id TEXT NOT NULL,
  level TEXT NOT NULL,
  advice TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  needs_review INTEGER NOT NULL DEFAULT 0,
  feedback_note TEXT,
  created_at TEXT NOT NULL,
  resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS crop_thresholds (
  crop_type TEXT PRIMARY KEY,
  temp_max REAL NOT NULL,
  temp_min REAL NOT NULL,
  humidity_min REAL NOT NULL,
  humidity_max REAL NOT NULL,
  soil_moisture_min REAL NOT NULL,
  light_threshold REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS adoption_orders (
  order_id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  plot_id INTEGER NOT NULL,
  crop_type TEXT NOT NULL,
  variety TEXT,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'GROWING',
  total_amount REAL NOT NULL,
  harvest_method TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES sys_users(user_id),
  FOREIGN KEY (plot_id) REFERENCES plots(plot_id)
);

CREATE TABLE IF NOT EXISTS mall_products (
  product_id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT '鲜果',
  price REAL NOT NULL,
  stock_count INTEGER NOT NULL DEFAULT 0,
  is_presale INTEGER NOT NULL DEFAULT 0,
  harvest_date TEXT,
  status TEXT NOT NULL DEFAULT 'ON_SALE',
  plot_id INTEGER,
  trace_code TEXT UNIQUE,
  image_url TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cart_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  qty INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, product_id)
);

CREATE TABLE IF NOT EXISTS mall_orders (
  order_id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  total_amount REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'PAID',
  receiver TEXT,
  phone TEXT,
  address TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS mall_order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id TEXT NOT NULL,
  product_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  price REAL NOT NULL,
  qty INTEGER NOT NULL,
  trace_code TEXT
);

CREATE TABLE IF NOT EXISTS iot_devices (
  device_id TEXT PRIMARY KEY,
  device_name TEXT NOT NULL,
  type TEXT NOT NULL,
  control_type TEXT NOT NULL,
  current_status TEXT NOT NULL DEFAULT '{}',
  last_heartbeat TEXT,
  plot_id INTEGER,
  owner_id INTEGER,
  auto_mode INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auto_rules (
  rule_id INTEGER PRIMARY KEY AUTOINCREMENT,
  device_id TEXT NOT NULL,
  name TEXT NOT NULL,
  trigger_condition TEXT NOT NULL,
  action_command TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  last_triggered_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS device_commands (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device_id TEXT NOT NULL,
  user_id INTEGER,
  source TEXT NOT NULL DEFAULT 'MANUAL',
  command TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'SENT',
  note TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS farming_logs (
  log_id INTEGER PRIMARY KEY AUTOINCREMENT,
  plot_id INTEGER NOT NULL,
  farmer_id INTEGER NOT NULL,
  operation_type TEXT NOT NULL,
  operation_time TEXT NOT NULL,
  description TEXT,
  images TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS farm_tasks (
  task_id INTEGER PRIMARY KEY AUTOINCREMENT,
  plot_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  due_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING',
  assignee_id INTEGER,
  note TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  username TEXT,
  role TEXT,
  action TEXT NOT NULL,
  target TEXT,
  detail TEXT,
  ip TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  title TEXT NOT NULL,
  body TEXT,
  level TEXT NOT NULL DEFAULT 'INFO',
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  username TEXT,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  meta TEXT,
  created_at TEXT NOT NULL
);
`;

db.exec(SCHEMA);

const iso = (offsetMs = 0) => new Date(Date.now() + offsetMs).toISOString();
const day = 86400000;

function seed() {
  const count = db.prepare('SELECT COUNT(*) AS n FROM sys_users').get().n;
  if (count > 0) return;

  const insertUser = db.prepare(
    'INSERT INTO sys_users (username, password_hash, role, display_name, phone, status, created_at) VALUES (?,?,?,?,?,?,?)'
  );
  insertUser.run('admin', hashPassword('123456'), 'ADMIN', '平台管理员', '13800000001', 'ACTIVE', iso(-90 * day));
  insertUser.run('farmer', hashPassword('123456'), 'FARMER', '李明（农户）', '13800000002', 'ACTIVE', iso(-70 * day));
  insertUser.run('user', hashPassword('123456'), 'USER', '王芳（认养用户）', '13800000003', 'ACTIVE', iso(-40 * day));
  insertUser.run('farmer2', hashPassword('123456'), 'FARMER', '赵强（农户）', '13800000004', 'ACTIVE', iso(-30 * day));

  const ti = db.prepare(
    'INSERT INTO crop_thresholds (crop_type, temp_max, temp_min, humidity_min, humidity_max, soil_moisture_min, light_threshold) VALUES (?,?,?,?,?,?,?)'
  );
  CROP_CATALOG.forEach((c) => ti.run(c.cropType, c.threshold.tempMax, c.threshold.tempMin, c.threshold.humidityMin, c.threshold.humidityMax, c.threshold.soilMoistureMin, c.threshold.lightThreshold));

  const plots = [
    ['P-001', 'A 区 01 号地', 'GH-A-01', 'A 区', 120, '热带香蕉', '巴西蕉', 'ADOPTED', 1680, 2, '/images/plots/p1.jpg'],
    ['P-002', 'A 区 02 号地', 'GH-A-01', 'A 区', 100, '热带香蕉', '巴西蕉', 'AVAILABLE', 1480, 2, '/images/plots/p2.jpg'],
    ['P-003', 'B 区 01 号地', 'GH-B-01', 'B 区', 80, '樱桃番茄', '千禧', 'ADOPTED', 980, 4, '/images/plots/p3.jpg'],
    ['P-004', 'B 区 02 号地', 'GH-B-01', 'B 区', 75, '樱桃番茄', '千禧', 'AVAILABLE', 920, 4, '/images/plots/p4.jpg'],
    ['P-005', 'C 区 01 号地', 'GH-C-01', 'C 区', 60, '红颜草莓', '红颜', 'AVAILABLE', 760, 4, '/images/plots/p5.jpg'],
    ['P-006', 'C 区 02 号地', 'GH-C-01', 'C 区', 60, '奶油生菜', '奶油', 'AVAILABLE', 520, 4, '/images/plots/p6.jpg'],
    ['P-007', 'D 区 01 号地', 'GH-D-01', 'D 区', 90, '热带香蕉', '巴西蕉', 'ADOPTED', 1580, 2, '/images/plots/p7.jpg'],
    ['P-008', 'D 区 02 号地', 'GH-D-01', 'D 区', 70, '樱桃番茄', '千禧', 'AVAILABLE', 880, 4, '/images/plots/p8.jpg']
  ];
  const pi = db.prepare(
    `INSERT INTO plots (code, name, greenhouse_id, zone, area, crop_type, variety, status, price_per_season, farmer_id, image_url, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`
  );
  plots.forEach((p) => pi.run(...p, iso(-60 * day)));

  const devices = [
    ['GH-A-01', 'A 区 01 号棚', 'A 区', '热带香蕉'],
    ['GH-B-01', 'B 区 01 号棚', 'B 区', '樱桃番茄'],
    ['GH-C-01', 'C 区 01 号棚', 'C 区', '红颜草莓'],
    ['GH-D-01', 'D 区 01 号棚', 'D 区', '奶油生菜']
  ];
  const di = db.prepare('INSERT INTO monitoring_devices (device_id, name, zone, crop_type, status, last_seen, created_at) VALUES (?,?,?,?,?,?,?)');
  devices.forEach((d) => di.run(...d, 'online', iso(-1000), iso(-80 * day)));

  // 24 小时历史读数（每 10 分钟）
  const ri = db.prepare('INSERT INTO sensor_readings (device_id, temp, humidity, soil_moisture, light, created_at) VALUES (?,?,?,?,?,?)');
  const base = { 'GH-A-01': [26, 66, 47, 14000], 'GH-B-01': [24, 60, 42, 12000], 'GH-C-01': [21, 70, 52, 9000], 'GH-D-01': [19, 72, 55, 7000] };
  for (let m = 1440; m >= 0; m -= 10) {
    devices.forEach(([id]) => {
      const [bt, bh, bs, bl] = base[id];
      const wave = Math.sin((1440 - m) / 1440 * Math.PI * 2);
      const noise = (Math.random() - 0.5) * 2;
      const temp = +(bt + wave * 5 + noise).toFixed(1);
      const humidity = Math.round(Math.min(98, Math.max(25, bh - wave * 8 + noise * 2)));
      const soil = Math.round(Math.min(90, Math.max(18, bs - (1440 - m) / 1440 * 10 + noise)));
      const light = Math.max(200, Math.round(bl * (0.25 + Math.max(0, wave) * 0.9) + noise * 400));
      ri.run(id, temp, humidity, soil, light, iso(-m * 60000));
    });
  }

  // 告警
  const ai = db.prepare('INSERT INTO alerts (device_id, level, advice, status, needs_review, created_at) VALUES (?,?,?,?,?,?)');
  ai.run('GH-A-01', 'WARNING', '棚内温度接近上限 34.2°C，建议开启通风并检查遮阳网开度。', 'pending', 0, iso(-42 * 60000));
  ai.run('GH-C-01', 'CRITICAL', '土壤墒情 26% 低于下限 40%，建议立即启动滴灌 15 分钟。', 'pending', 1, iso(-18 * 60000));
  ai.run('GH-B-01', 'WARNING', '空气湿度 88% 偏高，建议开启排湿风机，降低病害风险。', 'accepted', 0, iso(-3 * 3600000));
  ai.run('GH-D-01', 'NORMAL', '环境参数处于适宜区间，作物长势良好。', 'resolved', 0, iso(-9 * 3600000));

  // 认养订单
  const ao = db.prepare(
    `INSERT INTO adoption_orders (order_id, user_id, plot_id, crop_type, variety, start_date, end_date, status, total_amount, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?)`
  );
  ao.run('AD20260801001', 3, 1, '热带香蕉', '巴西蕉', iso(-70 * day).slice(0, 10), iso(20 * day).slice(0, 10), 'GROWING', 1680, iso(-70 * day));
  ao.run('AD20260901002', 3, 3, '樱桃番茄', '千禧', iso(-40 * day).slice(0, 10), iso(10 * day).slice(0, 10), 'READY_TO_HARVEST', 980, iso(-40 * day));

  // 商品
  const products = [
    ['有机香蕉（5kg 礼盒）', 'A 区当日采摘，自然熟成，甜糯无催熟剂。', '鲜果', 68, 120, 0, iso(7 * day).slice(0, 10), 'ON_SALE', 2, 'TRACE-BANANA-001', '/images/products/banana.jpg'],
    ['千禧樱桃番茄（2kg）', 'B 区智能大棚种植，糖度 9.2，皮薄多汁。', '鲜果', 39.9, 80, 0, iso(4 * day).slice(0, 10), 'ON_SALE', 4, 'TRACE-TOMATO-002', '/images/products/tomato.jpg'],
    ['红颜草莓（1.5kg）', 'C 区现摘草莓，冷链直发，预售 5 天后采摘。', '预售', 88, 60, 1, iso(5 * day).slice(0, 10), 'ON_SALE', 5, 'TRACE-STRAWBERRY-003', '/images/products/strawberry.jpg'],
    ['奶油生菜（4 颗装）', '水培无土栽培，脆嫩清甜，适合沙拉。', '蔬菜', 19.9, 150, 0, iso(2 * day).slice(0, 10), 'ON_SALE', 6, 'TRACE-LETTUCE-004', '/images/products/lettuce.jpg'],
    ['智慧大棚体验礼包', '含香蕉、番茄、草莓各一份，附溯源卡。', '礼盒', 129, 40, 0, iso(6 * day).slice(0, 10), 'ON_SALE', 1, 'TRACE-GIFT-005', '/images/products/gift.jpg'],
    ['香蕉花蕾茶（预售）', '认养地块余量深加工产品，预计 14 天后上市。', '预售', 45, 0, 1, iso(14 * day).slice(0, 10), 'SOLD_OUT', 2, 'TRACE-TEA-006', '/images/products/tea.jpg']
  ];
  const pri = db.prepare(
    `INSERT INTO mall_products (name, description, category, price, stock_count, is_presale, harvest_date, status, plot_id, trace_code, image_url, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`
  );
  products.forEach((p) => pri.run(...p, iso(-20 * day)));

  // 购物车
  db.prepare('INSERT INTO cart_items (user_id, product_id, qty, created_at) VALUES (?,?,?,?)').run(3, 2, 2, iso(-3600000));

  // 商城订单
  db.prepare('INSERT INTO mall_orders (order_id, user_id, total_amount, status, receiver, phone, address, created_at) VALUES (?,?,?,?,?,?,?,?)')
    .run('MO20261015001', 3, 107.9, 'PAID', '王芳', '13800000003', '杭州市西湖区文一西路 100 号', iso(-12 * day));
  db.prepare('INSERT INTO mall_order_items (order_id, product_id, name, price, qty, trace_code) VALUES (?,?,?,?,?,?)')
    .run('MO20261015001', 1, '有机香蕉（5kg 礼盒）', 68, 1, 'TRACE-BANANA-001');
  db.prepare('INSERT INTO mall_order_items (order_id, product_id, name, price, qty, trace_code) VALUES (?,?,?,?,?,?)')
    .run('MO20261015001', 2, '千禧樱桃番茄（2kg）', 39.9, 1, 'TRACE-TOMATO-002');

  // IoT 执行设备
  const iot = [
    ['DEV-VENT-01', 'A 区通风风机', 'VENTILATOR', 'SWITCH', { is_on: false, value: 0 }, 1, 2, 1],
    ['DEV-SHADE-01', 'A 区遮阳网', 'SHADE_NET', 'PERCENTAGE', { is_on: false, value: 30 }, 1, 2, 1],
    ['DEV-SPRINK-01', 'A 区滴灌泵', 'SPRINKLER', 'SWITCH', { is_on: false, value: 0 }, 1, 2, 1],
    ['DEV-FAN-01', 'B 区循环风机', 'VENTILATOR', 'REVERSE', { is_on: false, direction: 'forward', value: 0 }, 4, 4, 1],
    ['DEV-SHADE-02', 'B 区遮阳网', 'SHADE_NET', 'PERCENTAGE', { is_on: true, value: 60 }, 4, 4, 1],
    ['DEV-LIGHT-01', 'C 区补光灯', 'LIGHT', 'PERCENTAGE', { is_on: false, value: 0 }, 5, 4, 1],
    ['DEV-VALVE-01', 'C 区水肥阀', 'SPRINKLER', 'PERCENTAGE', { is_on: false, value: 0 }, 5, 4, 1],
    ['DEV-VENT-02', 'D 区通风风机', 'VENTILATOR', 'SWITCH', { is_on: true, value: 100 }, 7, 2, 1],
    ['DEV-LIGHT-02', 'D 区补光灯', 'LIGHT', 'PERCENTAGE', { is_on: false, value: 0 }, 7, 2, 1]
  ];
  const ii = db.prepare(
    `INSERT INTO iot_devices (device_id, device_name, type, control_type, current_status, last_heartbeat, plot_id, owner_id, auto_mode, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?)`
  );
  iot.forEach((d) => ii.run(d[0], d[1], d[2], d[3], JSON.stringify(d[4]), iso(-5000), d[5], d[6], d[7], iso(-50 * day)));

  const rules = [
    ['DEV-VENT-01', '高温自动通风', { sensor: 'temp', op: '>', value: 35, deviceId: 'GH-A-01' }, { action: 'OPEN', value: 100 }, 1],
    ['DEV-SPRINK-01', '墒情不足自动滴灌', { sensor: 'soilMoisture', op: '<', value: 30, deviceId: 'GH-A-01' }, { action: 'OPEN', value: 100 }, 1],
    ['DEV-SHADE-01', '强光自动遮阳', { sensor: 'light', op: '>', value: 45000, deviceId: 'GH-A-01' }, { action: 'SET_PERCENT', value: 70 }, 1],
    ['DEV-LIGHT-01', '弱光自动补光', { sensor: 'light', op: '<', value: 5000, deviceId: 'GH-C-01' }, { action: 'SET_PERCENT', value: 60 }, 1],
    ['DEV-FAN-01', '高湿自动排湿', { sensor: 'humidity', op: '>', value: 88, deviceId: 'GH-B-01' }, { action: 'OPEN', value: 100 }, 0]
  ];
  const ri2 = db.prepare(
    'INSERT INTO auto_rules (device_id, name, trigger_condition, action_command, is_active, created_at) VALUES (?,?,?,?,?,?)'
  );
  rules.forEach((r) => ri2.run(r[0], r[1], JSON.stringify(r[2]), JSON.stringify(r[3]), r[4], iso(-30 * day)));

  // 农事日志
  const farmLogs = [
    [1, 2, 'SOWING', iso(-68 * day), '定植巴西蕉种苗 120 株，株距 2.2m，滴灌带已铺设。', 1],
    [1, 2, 'FERTILIZING', iso(-40 * day), '施用腐殖酸有机肥 8kg，配合滴灌水肥一体化。', 2],
    [1, 2, 'PRUNING', iso(-12 * day), '清除老叶与病叶，保留 8 片功能叶，改善通风。', 3],
    [1, 2, 'WEEDING', iso(-3 * day), '人工除草并覆盖防草布，未使用除草剂。', 4],
    [3, 4, 'SOWING', iso(-38 * day), '定植千禧番茄苗 200 株，挂蔓绳固定。', 5],
    [3, 4, 'FERTILIZING', iso(-9 * day), '追施高钾水溶肥 3kg，EC 值 2.1。', 6],
    [5, 4, 'SOWING', iso(-20 * day), '草莓高架基质定植 300 株，基质消毒完成。', 7],
    [6, 4, 'HARVESTING', iso(-1 * day), '采收奶油生菜 60 颗，冷链入仓，农残检测合格。', 8]
  ];
  const logImages = {
    1: ['/images/plots/p1.jpg', '/images/products/banana.jpg'],
    3: ['/images/plots/p3.jpg', '/images/products/tomato.jpg'],
    5: ['/images/plots/p5.jpg', '/images/products/strawberry.jpg'],
    6: ['/images/plots/p6.jpg', '/images/products/lettuce.jpg']
  };
  const fli = db.prepare(
    'INSERT INTO farming_logs (plot_id, farmer_id, operation_type, operation_time, description, images, created_at) VALUES (?,?,?,?,?,?,?)'
  );
  farmLogs.forEach((l) => fli.run(l[0], l[1], l[2], l[3], l[4], JSON.stringify(logImages[l[0]] || ['/images/plots/p1.jpg']), l[3]));

  const tasks = [
    [1, 'A 区香蕉套袋与疏果', iso(1 * day), 'PENDING', 2, '优先处理北侧两排'],
    [3, 'B 区番茄打杈与落蔓', iso(2 * day), 'PENDING', 4, ''],
    [5, 'C 区草莓疏花疏果', iso(3 * day), 'PENDING', 4, ''],
    [6, 'D 区生菜采收排产', iso(5 * day), 'IN_PROGRESS', 4, '对接商城预售订单'],
    [4, 'B 区 02 号地定植准备', iso(7 * day), 'PENDING', 4, '土壤消毒已完成']
  ];
  const fti = db.prepare('INSERT INTO farm_tasks (plot_id, title, due_date, status, assignee_id, note, created_at) VALUES (?,?,?,?,?,?,?)');
  tasks.forEach((t) => fti.run(t[0], t[1], t[2], t[3], t[4], t[5], iso(-5 * day)));

  // 审计与通知
  const audit = db.prepare('INSERT INTO audit_logs (user_id, username, role, action, target, detail, ip, created_at) VALUES (?,?,?,?,?,?,?,?)');
  audit.run(1, 'admin', 'ADMIN', '系统初始化', 'platform', '创建基础组织与种子数据', '127.0.0.1', iso(-90 * day));
  audit.run(2, 'farmer', 'FARMER', '录入农事日志', 'P-001', '定植巴西蕉种苗 120 株', '10.0.0.12', iso(-68 * day));

  const noti = db.prepare('INSERT INTO notifications (user_id, title, body, level, is_read, created_at) VALUES (?,?,?,?,?,?)');
  noti.run(3, '作物即将成熟', '您认养的 B 区 01 号地樱桃番茄已进入成熟期，可选择采摘方式。', 'SUCCESS', 0, iso(-2 * 3600000));
  noti.run(3, '生长周报已生成', 'A 区 01 号地香蕉本周环境稳定，农事操作 1 次。', 'INFO', 0, iso(-1 * day));
}

seed();

function ensureExtras() {
  try {
    db.exec('ALTER TABLE monitoring_devices ADD COLUMN variety TEXT');
  } catch { /* 已存在 */ }
  db.exec(`
    CREATE TABLE IF NOT EXISTS ai_feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id TEXT,
      crop_type TEXT,
      variety TEXT,
      level TEXT,
      advice TEXT,
      confidence REAL,
      mode TEXT,
      action TEXT NOT NULL,
      note TEXT,
      username TEXT,
      created_at TEXT NOT NULL
    );
  `);
  const ins = db.prepare(`
    INSERT OR IGNORE INTO crop_thresholds
      (crop_type, temp_max, temp_min, humidity_min, humidity_max, soil_moisture_min, light_threshold)
    VALUES (?,?,?,?,?,?,?)
  `);
  for (const crop of CROP_CATALOG) {
    ins.run(crop.cropType, crop.threshold.tempMax, crop.threshold.tempMin,
      crop.threshold.humidityMin, crop.threshold.humidityMax,
      crop.threshold.soilMoistureMin, crop.threshold.lightThreshold);
  }
  const setVariety = db.prepare("UPDATE monitoring_devices SET variety = ? WHERE device_id = ? AND (variety IS NULL OR variety = '')");
  [['GH-A-01', '巴西蕉'], ['GH-B-01', '千禧'], ['GH-C-01', '红颜'], ['GH-D-01', '奶油生菜']]
    .forEach(([id, v]) => setVariety.run(v, id));
}
ensureExtras();

module.exports = { db };
