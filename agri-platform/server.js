'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { URL } = require('node:url');

const { db } = require('./src/db');
const auth = require('./src/auth');
const realtime = require('./src/realtime');
const iot = require('./src/iot');
const simulator = require('./src/simulator');
const { listCrops, getCrop, resolveThresholds, resolveOptimal, matchCrops } = require('./src/crops');
const { evaluateRules, LEVEL_WEIGHT } = require('./src/rules');
const { evaluateConfidence } = require('./src/confidence');
const { checkAdviceConsistency } = require('./src/consistency');
const { retrieve } = require('./src/knowledge');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');
const startedAt = Date.now();
const systemState = { aiOffline: false, aiDegraded: false, aiError: '' };
const agentLastAsk = new Map();
const aiJudgeCache = new Map();
const BACKUP_DIR = path.join(__dirname, 'data', 'backups');
const MAINTENANCE = { retentionDays: 30, alertKeepDays: 180, backupKeep: 7 };
const aiConfig = {
  baseUrl: (process.env.AI_BASE_URL || '').replace(/\/+$/, ''),
  apiKey: process.env.AI_API_KEY || '',
  model: process.env.AI_MODEL || 'deepseek-chat',
  timeoutMs: Math.max(3000, Number(process.env.AI_TIMEOUT_MS || 15000))
};
const aiConfigured = Boolean(aiConfig.baseUrl && aiConfig.apiKey);

/* ------------------------------------------------------------------ */
/* 通用工具                                                            */
/* ------------------------------------------------------------------ */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

function sendJson(res, status, data, headers = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers
  });
  res.end(body);
}

function sendError(res, status, message) {
  sendJson(res, status, { error: message });
}

function readBody(req, limit = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error('请求体过大'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('请求体不是合法 JSON'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.user_id,
    username: user.username,
    name: user.display_name,
    role: user.role,
    phone: user.phone,
    status: user.status
  };
}

function getClientIp(req) {
  return (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '';
}

function audit(session, action, target, detail, req) {
  db.prepare(
    'INSERT INTO audit_logs (user_id, username, role, action, target, detail, ip, created_at) VALUES (?,?,?,?,?,?,?,?)'
  ).run(
    session ? session.userId : null,
    session ? session.username : 'anonymous',
    session ? session.role : '-',
    action,
    target || '',
    detail ? String(detail).slice(0, 500) : '',
    req ? getClientIp(req) : '',
    new Date().toISOString()
  );
}

function notify(userId, title, body, level = 'INFO') {
  if (!userId) return;
  db.prepare('INSERT INTO notifications (user_id, title, body, level, is_read, created_at) VALUES (?,?,?,?,?,?)')
    .run(userId, title, body || '', level, 0, new Date().toISOString());
}

function orderId(prefix) {
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `${prefix}${stamp}${crypto.randomInt(1000, 9999)}`;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function round(value, digits = 1) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const p = 10 ** digits;
  return Math.round(n * p) / p;
}

/* ------------------------------------------------------------------ */
/* 查询辅助                                                            */
/* ------------------------------------------------------------------ */

function farmerPlotIds(userId) {
  return db.prepare('SELECT plot_id FROM plots WHERE farmer_id = ?').all(userId).map((r) => r.plot_id);
}

function userAdoptedPlotIds(userId) {
  return db.prepare(
    "SELECT DISTINCT plot_id FROM adoption_orders WHERE user_id = ? AND status IN ('GROWING','READY_TO_HARVEST','HARVESTED')"
  ).all(userId).map((r) => r.plot_id);
}

function visiblePlotIds(session) {
  if (!session) return [];
  if (session.role === 'ADMIN') return db.prepare('SELECT plot_id FROM plots').all().map((r) => r.plot_id);
  if (session.role === 'FARMER') return farmerPlotIds(session.userId);
  return userAdoptedPlotIds(session.userId);
}

function canAccessPlot(session, plotId) {
  if (!session) return false;
  if (session.role === 'ADMIN') return true;
  return visiblePlotIds(session).includes(Number(plotId));
}

function refreshAdoptionStatuses() {
  const rows = db.prepare("SELECT * FROM adoption_orders WHERE status = 'GROWING' AND substr(end_date,1,10) <= ?").all(today());
  for (const row of rows) {
    db.prepare("UPDATE adoption_orders SET status = 'READY_TO_HARVEST' WHERE order_id = ?").run(row.order_id);
    notify(row.user_id, '作物已成熟', `您认养的「${row.crop_type}」已到收获期，请选择自行采摘或快递配送。`, 'SUCCESS');
    realtime.broadcast('adoption_update', { orderId: row.order_id, status: 'READY_TO_HARVEST' }, null);
  }
  return rows.length;
}

function adoptionRow(row) {
  return {
    orderId: row.order_id,
    userId: row.user_id,
    userName: row.user_name || '',
    plotId: row.plot_id,
    plotName: row.plot_name || '',
    plotCode: row.plot_code || '',
    cropType: row.crop_type,
    variety: row.variety,
    startDate: row.start_date,
    endDate: row.end_date,
    status: row.status,
    totalAmount: row.total_amount,
    harvestMethod: row.harvest_method,
    createdAt: row.created_at
  };
}

function iotDeviceRow(row) {
  return {
    deviceId: row.device_id,
    name: row.device_name,
    type: row.type,
    controlType: row.control_type,
    status: (() => { try { return JSON.parse(row.current_status || '{}'); } catch { return {}; } })(),
    lastHeartbeat: row.last_heartbeat,
    plotId: row.plot_id,
    plotName: row.plot_name || '',
    ownerId: row.owner_id,
    autoMode: !!row.auto_mode,
    online: row.last_heartbeat ? Date.now() - new Date(row.last_heartbeat).getTime() < 90000 : false
  };
}

/* ------------------------------------------------------------------ */
/* 路由表                                                              */
/* ------------------------------------------------------------------ */

const routes = [];

function route(method, pattern, options, handler) {
  const keys = [];
  const regex = new RegExp(
    '^' + pattern.replace(/:[^/]+/g, (m) => {
      keys.push(m.slice(1));
      return '([^/]+)';
    }) + '$'
  );
  routes.push({ method, regex, keys, options, handler });
}

function matchRoute(method, pathname) {
  for (const r of routes) {
    if (r.method !== method) continue;
    const m = r.regex.exec(pathname);
    if (!m) continue;
    const params = {};
    r.keys.forEach((key, i) => { params[key] = decodeURIComponent(m[i + 1]); });
    return { route: r, params };
  }
  return null;
}

/* ---------------------------- 认证 ---------------------------- */

route('POST', '/api/auth/login', { public: true }, async ({ body, res, req }) => {
  const username = String(body.username || '').trim();
  const password = String(body.password || '');
  if (!username || !password) return sendError(res, 400, '请输入账号与密码');
  const user = db.prepare('SELECT * FROM sys_users WHERE username = ?').get(username);
  if (!user || !auth.verifyPassword(password, user.password_hash)) {
    audit(null, '登录失败', username, '账号或密码错误', req);
    return sendError(res, 401, '账号或密码错误，请重试');
  }
  if (user.status !== 'ACTIVE') return sendError(res, 403, '账号已停用，请联系管理员');
  const token = auth.createSession(user);
  const maxAge = Math.floor(auth.SESSION_TTL / 1000);
  audit({ userId: user.user_id, username: user.username, role: user.role }, '登录成功', 'auth', '进入平台', req);
  sendJson(res, 200, { user: publicUser(user) }, {
    'Set-Cookie': `agri_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}`
  });
});

route('POST', '/api/auth/logout', { public: true }, ({ req, res }) => {
  const session = auth.getSessionFromRequest(req);
  auth.destroySession(auth.parseCookies(req).agri_session);
  if (session) audit(session, '退出登录', 'auth', '', req);
  sendJson(res, 200, { ok: true }, { 'Set-Cookie': 'agri_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0' });
});

route('GET', '/api/auth/me', { public: true }, ({ req, res }) => {
  const session = auth.getSessionFromRequest(req);
  if (!session) return sendJson(res, 200, { authenticated: false });
  const user = db.prepare('SELECT * FROM sys_users WHERE user_id = ?').get(session.userId);
  if (!user) return sendJson(res, 200, { authenticated: false });
  sendJson(res, 200, { authenticated: true, user: publicUser(user) });
});

/* ---------------------------- 总览 ---------------------------- */

route('GET', '/api/overview', {}, ({ session, res }) => {
  refreshAdoptionStatuses();
  const devices = db.prepare('SELECT * FROM monitoring_devices').all();
  const sensors = simulator.latestSensors();
  const sensorMap = Object.fromEntries(sensors.map((s) => [s.deviceId, s]));
  const avg = (key) => {
    const values = sensors.map((s) => Number(s[key])).filter(Number.isFinite);
    return values.length ? round(values.reduce((a, b) => a + b, 0) / values.length, 1) : null;
  };

  const isUser = session.role === 'USER';
  const adoptionWhere = isUser ? 'WHERE ao.user_id = ?' : '';
  const adoptionArgs = isUser ? [session.userId] : [];
  const adoptionStats = db.prepare(`
    SELECT COUNT(*) AS n, COALESCE(SUM(total_amount),0) AS amount
    FROM adoption_orders ao ${adoptionWhere}
    ${isUser ? '' : "WHERE ao.status IN ('GROWING','READY_TO_HARVEST','HARVESTED')"}
  `).get(...adoptionArgs);
  const activeAdoptions = db.prepare(`
    SELECT COUNT(*) AS n FROM adoption_orders ao
    ${isUser ? 'WHERE ao.user_id = ? AND' : 'WHERE'} ao.status IN ('GROWING','READY_TO_HARVEST')
  `).get(...adoptionArgs).n;

  const orderStats = db.prepare(`
    SELECT COUNT(*) AS n, COALESCE(SUM(total_amount),0) AS amount FROM mall_orders ${isUser ? 'WHERE user_id = ?' : ''}
  `).get(...adoptionArgs);

  const pendingAlerts = db.prepare("SELECT COUNT(*) AS n FROM alerts WHERE status = 'pending'").get().n;
  const criticalAlerts = db.prepare("SELECT COUNT(*) AS n FROM alerts WHERE status = 'pending' AND level = 'CRITICAL'").get().n;
  const todayAlerts = db.prepare('SELECT COUNT(*) AS n FROM alerts WHERE created_at >= ?').get(`${today()}T00:00:00.000Z`).n;
  const recentAlerts = db.prepare('SELECT * FROM alerts ORDER BY created_at DESC LIMIT 6').all().map((a) => ({
    id: a.id, deviceId: a.device_id, level: a.level, advice: a.advice, status: a.status,
    needsReview: !!a.needs_review, createdAt: a.created_at
  }));

  const logsWeek = db.prepare('SELECT COUNT(*) AS n FROM farming_logs WHERE operation_time >= ?').get(new Date(Date.now() - 7 * 86400000).toISOString()).n;
  const tasksDue = db.prepare("SELECT COUNT(*) AS n FROM farm_tasks WHERE status != 'DONE' AND due_date <= ?").get(new Date(Date.now() + 3 * 86400000).toISOString()).n;
  const lowStock = db.prepare('SELECT COUNT(*) AS n FROM mall_products WHERE stock_count < 10').get().n;
  const products = db.prepare('SELECT COUNT(*) AS n FROM mall_products').get().n;
  const iotDevices = iot.listIotDevices();
  const rules = iot.listRules();

  const hourly = db.prepare(`
    SELECT substr(created_at, 12, 2) AS hour, AVG(temp) AS temp, AVG(humidity) AS humidity, AVG(soil_moisture) AS soil
    FROM sensor_readings WHERE created_at >= ? GROUP BY hour ORDER BY hour
  `).all(new Date(Date.now() - 6 * 3600000).toISOString()).map((h) => ({
    hour: `${h.hour}:00`, temp: round(h.temp, 1), humidity: round(h.humidity, 1), soil: round(h.soil, 1)
  }));

  const plotSummary = db.prepare('SELECT status, COUNT(*) AS n FROM plots GROUP BY status').all();

  sendJson(res, 200, {
    env: {
      deviceCount: devices.length,
      onlineCount: sensors.length,
      avgTemp: avg('temp'),
      avgHumidity: avg('humidity'),
      avgSoil: avg('soilMoisture'),
      sensors: sensors.map((s) => ({ ...s, deviceName: (devices.find((d) => d.device_id === s.deviceId) || {}).name || s.deviceId }))
    },
    alerts: { pending: pendingAlerts, critical: criticalAlerts, today: todayAlerts, recent: recentAlerts },
    business: {
      activeAdoptions,
      adoptionRevenue: round(adoptionStats.amount, 2),
      adoptionTotal: adoptionStats.n,
      orderCount: orderStats.n,
      orderRevenue: round(orderStats.amount, 2),
      productCount: products,
      lowStock,
      plotSummary: Object.fromEntries(plotSummary.map((p) => [p.status, p.n]))
    },
    farm: { logsWeek, tasksDue },
    iot: { deviceCount: iotDevices.length, onlineCount: iotDevices.filter((d) => d.online).length, activeRules: rules.filter((r) => r.isActive).length },
    hourly,
    serverTime: new Date().toISOString()
  });
});

/* ---------------------------- 环境监测 ---------------------------- */

route('GET', '/api/devices', {}, ({ res }) => {
  const rows = db.prepare('SELECT * FROM monitoring_devices ORDER BY device_id').all();
  const devices = rows.map((d) => ({
    id: d.device_id,
    name: d.name,
    zone: d.zone,
    cropType: d.crop_type,
    variety: d.variety || null,
    status: d.status,
    lastSeen: d.last_seen,
    simulate: true
  }));
  sendJson(res, 200, { devices });
});

route('GET', '/api/sensors/latest', {}, ({ res }) => {
  const devices = db.prepare('SELECT device_id, name FROM monitoring_devices').all();
  const nameMap = Object.fromEntries(devices.map((d) => [d.device_id, d.name]));
  const sensors = simulator.latestSensors().map((s) => ({ ...s, deviceName: nameMap[s.deviceId] || s.deviceId }));
  sendJson(res, 200, { sensors });
});

route('GET', '/api/sensors/history', {}, ({ query, res }) => {
  const deviceId = String(query.get('deviceId') || '');
  const minutes = Math.min(43200, Math.max(5, Number(query.get('minutes') || 60)));
  if (!deviceId) return sendError(res, 400, '缺少 deviceId');
  const since = new Date(Date.now() - minutes * 60000).toISOString();
  const rows = db.prepare(
    'SELECT created_at, temp, humidity, soil_moisture, light FROM sensor_readings WHERE device_id = ? AND created_at >= ? ORDER BY created_at ASC'
  ).all(deviceId, since);
  sendJson(res, 200, {
    deviceId,
    points: rows.map((r) => ({
      t: r.created_at,
      temp: r.temp,
      humidity: r.humidity,
      soilMoisture: r.soil_moisture,
      light: r.light
    }))
  });
});

route('GET', '/api/sensors/forecast', {}, ({ query, res }) => {
  const deviceId = String(query.get('deviceId') || '');
  const hours = Math.min(24, Math.max(1, Number(query.get('hours') || 6)));
  if (!deviceId) return sendError(res, 400, '缺少 deviceId');
  const latest = simulator.latestSensors().find((s) => s.deviceId === deviceId);
  if (!latest) return sendJson(res, 200, { points: [], trend: null });
  const points = [];
  for (let i = 1; i <= hours * 4; i += 1) {
    const t = new Date(Date.now() + i * 15 * 60000).toISOString();
    const wave = Math.sin((i / (hours * 4)) * Math.PI);
    points.push({
      t,
      temp: round(latest.temp + wave * 2.2 + (Math.random() - 0.5) * 0.4, 1),
      humidity: round(latest.humidity - wave * 5 + (Math.random() - 0.5), 1),
      soilMoisture: round(latest.soilMoisture - i * 0.15, 1),
      light: Math.round(Math.max(200, latest.light * (1 + wave * 0.35)))
    });
  }
  sendJson(res, 200, { points, trend: points.length && points[points.length - 1].temp > latest.temp ? 'rising' : 'falling' });
});

route('GET', '/api/alerts', {}, ({ query, res }) => {
  const limit = Math.min(200, Math.max(1, Number(query.get('limit') || 60)));
  const devices = db.prepare('SELECT device_id, name FROM monitoring_devices').all();
  const nameMap = Object.fromEntries(devices.map((d) => [d.device_id, d.name]));
  const alerts = db.prepare('SELECT * FROM alerts ORDER BY created_at DESC LIMIT ?').all(limit).map((a) => ({
    id: a.id,
    deviceId: a.device_id,
    deviceName: nameMap[a.device_id] || a.device_id,
    level: a.level,
    advice: a.advice,
    status: a.status,
    needsReview: !!a.needs_review,
    feedbackNote: a.feedback_note,
    createdAt: a.created_at,
    resolvedAt: a.resolved_at
  }));
  sendJson(res, 200, { alerts });
});

route('POST', '/api/alerts/:id/feedback', {}, ({ session, params, body, req, res }) => {
  const alert = db.prepare('SELECT * FROM alerts WHERE id = ?').get(Number(params.id));
  if (!alert) return sendError(res, 404, '告警不存在');
  const action = String(body.action || 'accept');
  const statusMap = { accept: 'accepted', correct: 'corrected', reject: 'rejected' };
  const status = statusMap[action] || 'accepted';
  const now = new Date().toISOString();
  db.prepare('UPDATE alerts SET status = ?, feedback_note = ?, resolved_at = ? WHERE id = ?')
    .run(status, body.note || '', now, alert.id);
  audit(session, '告警反馈', `alert#${alert.id}`, `${action} ${body.note || ''}`, req);
  const device = db.prepare('SELECT name FROM monitoring_devices WHERE device_id = ?').get(alert.device_id);
  const updated = {
    id: alert.id,
    deviceId: alert.device_id,
    deviceName: device ? device.name : alert.device_id,
    level: alert.level,
    advice: alert.advice,
    status,
    needsReview: !!alert.needs_review,
    feedbackNote: body.note || '',
    createdAt: alert.created_at,
    resolvedAt: now
  };
  realtime.broadcast('alert_feedback', { alert: updated, actionLabel: status });
  sendJson(res, 200, { alert: updated });
});

route('GET', '/api/thresholds', {}, ({ res }) => {
  sendJson(res, 200, { crops: listThresholdCrops() });
});

route('GET', '/api/crops', {}, ({ res }) => {
  sendJson(res, 200, { crops: listCrops() });
});

route('PUT', '/api/thresholds', { roles: ['ADMIN'] }, ({ session, body, req, res }) => {
  const cropType = String(body.cropType || '').trim();
  if (!cropType) return sendError(res, 400, '缺少作物类型');
  db.prepare(`
    INSERT INTO crop_thresholds (crop_type, temp_max, temp_min, humidity_min, humidity_max, soil_moisture_min, light_threshold)
    VALUES (?,?,?,?,?,?,?)
    ON CONFLICT(crop_type) DO UPDATE SET
      temp_max = excluded.temp_max, temp_min = excluded.temp_min,
      humidity_min = excluded.humidity_min, humidity_max = excluded.humidity_max,
      soil_moisture_min = excluded.soil_moisture_min, light_threshold = excluded.light_threshold
  `).run(cropType, body.tempMax, body.tempMin, body.humidityMin, body.humidityMax, body.soilMoistureMin, body.lightThreshold);
  audit(session, '更新阈值', cropType, JSON.stringify(body), req);
  const crops = listThresholdCrops();
  realtime.broadcast('thresholds_update', { crops });
  sendJson(res, 200, { crops });
});

/* ---------------------------- 地块与认养 ---------------------------- */

route('GET', '/api/plots', {}, ({ session, res }) => {
  let rows;
  if (session.role === 'ADMIN') {
    rows = db.prepare(`SELECT p.*, u.display_name AS farmer_name FROM plots p LEFT JOIN sys_users u ON u.user_id = p.farmer_id ORDER BY p.plot_id`).all();
  } else if (session.role === 'FARMER') {
    rows = db.prepare(`SELECT p.*, u.display_name AS farmer_name FROM plots p LEFT JOIN sys_users u ON u.user_id = p.farmer_id WHERE p.farmer_id = ? ORDER BY p.plot_id`).all(session.userId);
  } else {
    rows = db.prepare(`SELECT p.*, u.display_name AS farmer_name FROM plots p LEFT JOIN sys_users u ON u.user_id = p.farmer_id ORDER BY p.status DESC, p.plot_id`).all();
  }
  const sensors = Object.fromEntries(simulator.latestSensors().map((s) => [s.deviceId, s]));
  sendJson(res, 200, {
    plots: rows.map((p) => ({
      plotId: p.plot_id,
      code: p.code,
      name: p.name,
      greenhouseId: p.greenhouse_id,
      zone: p.zone,
      area: p.area,
      cropType: p.crop_type,
      variety: p.variety,
      status: p.status,
      pricePerSeason: p.price_per_season,
      farmerId: p.farmer_id,
      farmerName: p.farmer_name,
      videoUrl: p.video_url,
      imageUrl: p.image_url,
      sensor: sensors[p.greenhouse_id] || null
    }))
  });
});

route('POST', '/api/plots', { roles: ['ADMIN'] }, ({ session, body, req, res }) => {
  const code = String(body.code || '').trim();
  const name = String(body.name || '').trim();
  if (!code || !name) return sendError(res, 400, '请填写地块编号与名称');
  if (db.prepare('SELECT 1 FROM plots WHERE code = ?').get(code)) return sendError(res, 409, '地块编号已存在');
  const result = db.prepare(`
    INSERT INTO plots (code, name, greenhouse_id, zone, area, crop_type, variety, status, price_per_season, farmer_id, video_url, image_url, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(
    code, name, body.greenhouseId || `${body.zone || 'A 区'}-${code}`,
    body.zone || 'A 区', Number(body.area || 60), body.cropType || '热带香蕉',
    body.variety || '', body.status || 'AVAILABLE', Number(body.pricePerSeason || 0),
    body.farmerId ? Number(body.farmerId) : null, body.videoUrl || null,
    body.imageUrl || '/images/plots/p1.jpg', new Date().toISOString()
  );
  audit(session, '新增地块', code, `${name} · ${body.cropType || ''}`, req);
  const row = db.prepare('SELECT * FROM plots WHERE plot_id = ?').get(Number(result.lastInsertRowid));
  realtime.broadcast('plot_update', { plotId: row.plot_id });
  sendJson(res, 201, { plot: { plotId: row.plot_id, code: row.code, name: row.name } });
});

route('PUT', '/api/plots/:id', { roles: ['ADMIN', 'FARMER'] }, ({ session, params, body, req, res }) => {
  const row = db.prepare('SELECT * FROM plots WHERE plot_id = ?').get(Number(params.id));
  if (!row) return sendError(res, 404, '地块不存在');
  if (session.role === 'FARMER' && row.farmer_id !== session.userId) return sendError(res, 403, '只能管理自己负责的地块');
  db.prepare(`
    UPDATE plots SET name = ?, zone = ?, area = ?, crop_type = ?, variety = ?, status = ?, price_per_season = ?, image_url = ?
    WHERE plot_id = ?
  `).run(
    body.name ?? row.name, body.zone ?? row.zone, Number(body.area ?? row.area),
    body.cropType ?? row.crop_type, body.variety ?? row.variety,
    body.status ?? row.status, Number(body.pricePerSeason ?? row.price_per_season),
    body.imageUrl ?? row.image_url, row.plot_id
  );
  audit(session, '更新地块', row.code, `${body.cropType || row.crop_type} / ${body.status || row.status}`, req);
  realtime.broadcast('plot_update', { plotId: row.plot_id });
  sendJson(res, 200, { ok: true });
});

route('GET', '/api/adoptions', {}, ({ session, res }) => {
  refreshAdoptionStatuses();
  let sql = `SELECT ao.*, p.name AS plot_name, p.code AS plot_code, u.display_name AS user_name
             FROM adoption_orders ao
             JOIN plots p ON p.plot_id = ao.plot_id
             LEFT JOIN sys_users u ON u.user_id = ao.user_id`;
  const args = [];
  if (session.role === 'USER') {
    sql += ' WHERE ao.user_id = ?';
    args.push(session.userId);
  } else if (session.role === 'FARMER') {
    sql += ' WHERE p.farmer_id = ?';
    args.push(session.userId);
  }
  sql += ' ORDER BY ao.created_at DESC';
  sendJson(res, 200, { orders: db.prepare(sql).all(...args).map(adoptionRow) });
});

route('POST', '/api/adoptions', { roles: ['USER', 'ADMIN'] }, ({ session, body, req, res }) => {
  const plotId = Number(body.plotId);
  const months = Math.min(12, Math.max(1, Number(body.months || 3)));
  const plot = db.prepare('SELECT * FROM plots WHERE plot_id = ?').get(plotId);
  if (!plot) return sendError(res, 404, '地块不存在');
  if (plot.status !== 'AVAILABLE') return sendError(res, 409, '该地块已被认养或暂不可用');
  const total = round(plot.price_per_season * (months / 3), 2);
  const start = today();
  const end = new Date(Date.now() + months * 30 * 86400000).toISOString().slice(0, 10);
  const id = orderId('AD');
  db.prepare(
    `INSERT INTO adoption_orders (order_id, user_id, plot_id, crop_type, variety, start_date, end_date, status, total_amount, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?)`
  ).run(id, session.userId, plotId, plot.crop_type, plot.variety, start, end, 'GROWING', total, new Date().toISOString());
  db.prepare("UPDATE plots SET status = 'ADOPTED' WHERE plot_id = ?").run(plotId);
  notify(session.userId, '认养成功', `您已成功认养「${plot.name}」${plot.crop_type}，认养周期 ${months} 个月。`, 'SUCCESS');
  audit(session, '认养下单', plot.code, `${plot.crop_type} ${months} 个月 ¥${total}`, req);
  realtime.broadcast('adoption_update', { orderId: id, plotId, status: 'GROWING' });
  const row = db.prepare(`SELECT ao.*, p.name AS plot_name, p.code AS plot_code, u.display_name AS user_name
    FROM adoption_orders ao JOIN plots p ON p.plot_id = ao.plot_id LEFT JOIN sys_users u ON u.user_id = ao.user_id
    WHERE ao.order_id = ?`).get(id);
  sendJson(res, 201, { order: adoptionRow(row) });
});

route('POST', '/api/adoptions/:id/harvest', {}, ({ session, params, body, req, res }) => {
  const row = db.prepare('SELECT * FROM adoption_orders WHERE order_id = ?').get(params.id);
  if (!row) return sendError(res, 404, '认养订单不存在');
  if (session.role === 'USER' && row.user_id !== session.userId) return sendError(res, 403, '无权操作该订单');
  if (session.role === 'FARMER') {
    const plot = db.prepare('SELECT farmer_id FROM plots WHERE plot_id = ?').get(row.plot_id);
    if (!plot || plot.farmer_id !== session.userId) return sendError(res, 403, '无权操作非负责区域订单');
  }
  if (!['GROWING', 'READY_TO_HARVEST'].includes(row.status)) return sendError(res, 409, '当前订单状态不可申请收获');
  const method = body.method === 'DELIVERY' ? 'DELIVERY' : 'SELF';
  db.prepare("UPDATE adoption_orders SET status = 'HARVESTED', harvest_method = ? WHERE order_id = ?").run(method, row.order_id);
  db.prepare('UPDATE plots SET status = ? WHERE plot_id = ?').run('AVAILABLE', row.plot_id);
  audit(session, '申请收获', row.order_id, method === 'SELF' ? '自行采摘' : '快递配送', req);
  notify(row.user_id, '收获申请已受理', method === 'SELF' ? '请按预约时间到园区自行采摘。' : '我们将安排冷链快递，请留意物流通知。', 'SUCCESS');
  realtime.broadcast('adoption_update', { orderId: row.order_id, status: 'HARVESTED' });
  sendJson(res, 200, { order: { ...row, status: 'HARVESTED', harvestMethod: method } });
});

route('PUT', '/api/adoptions/:id/status', { roles: ['ADMIN', 'FARMER'] }, ({ session, params, body, req, res }) => {
  const row = db.prepare('SELECT * FROM adoption_orders WHERE order_id = ?').get(params.id);
  if (!row) return sendError(res, 404, '认养订单不存在');
  if (session.role === 'FARMER') {
    const plot = db.prepare('SELECT farmer_id FROM plots WHERE plot_id = ?').get(row.plot_id);
    if (!plot || plot.farmer_id !== session.userId) return sendError(res, 403, '无权操作非负责区域订单');
  }
  const status = String(body.status || '');
  if (!['GROWING', 'READY_TO_HARVEST', 'HARVESTED', 'EXPIRED'].includes(status)) return sendError(res, 400, '状态不合法');
  db.prepare('UPDATE adoption_orders SET status = ? WHERE order_id = ?').run(status, row.order_id);
  if (status === 'READY_TO_HARVEST') {
    db.prepare("UPDATE plots SET status = 'ADOPTED' WHERE plot_id = ?").run(row.plot_id);
    notify(row.user_id, '作物已成熟', `您的认养订单 ${row.order_id} 已成熟，请选择自行采摘或快递配送。`, 'SUCCESS');
  } else if (['HARVESTED', 'EXPIRED'].includes(status)) {
    db.prepare("UPDATE plots SET status = 'AVAILABLE' WHERE plot_id = ?").run(row.plot_id);
  }
  audit(session, '认养状态调整', row.order_id, status, req);
  realtime.broadcast('adoption_update', { orderId: row.order_id, status });
  sendJson(res, 200, { ok: true, status });
});

route('GET', '/api/adoptions/:id/timeline', {}, ({ session, params, res }) => {
  const row = db.prepare(`SELECT ao.*, p.name AS plot_name, p.code AS plot_code, u.display_name AS user_name
    FROM adoption_orders ao JOIN plots p ON p.plot_id = ao.plot_id LEFT JOIN sys_users u ON u.user_id = ao.user_id
    WHERE ao.order_id = ?`).get(params.id);
  if (!row) return sendError(res, 404, '认养订单不存在');
  if (session.role === 'USER' && row.user_id !== session.userId) return sendError(res, 403, '无权查看该订单');
  if (session.role === 'FARMER') {
    const plot = db.prepare('SELECT farmer_id FROM plots WHERE plot_id = ?').get(row.plot_id);
    if (!plot || plot.farmer_id !== session.userId) return sendError(res, 403, '无权查看该订单');
  }
  const plot = db.prepare('SELECT * FROM plots WHERE plot_id = ?').get(row.plot_id);
  const logs = db.prepare(`SELECT fl.*, u.display_name AS farmer_name FROM farming_logs fl
    LEFT JOIN sys_users u ON u.user_id = fl.farmer_id WHERE fl.plot_id = ? ORDER BY fl.operation_time DESC`).all(row.plot_id).map((l) => ({
      logId: l.log_id, plotId: l.plot_id, plotName: plot.name, farmerName: l.farmer_name,
      operationType: l.operation_type, operationTime: l.operation_time, description: l.description,
      images: JSON.parse(l.images || '[]')
    }));
  const env = db.prepare(`SELECT AVG(temp) AS temp, AVG(humidity) AS humidity, AVG(soil_moisture) AS soil, AVG(light) AS light, COUNT(*) AS n
    FROM sensor_readings WHERE device_id = ? AND created_at >= ?`)
    .get(plot.greenhouse_id, new Date(Date.now() - 7 * 86400000).toISOString());
  sendJson(res, 200, {
    order: adoptionRow(row),
    plot: { plotId: plot.plot_id, code: plot.code, name: plot.name, zone: plot.zone, cropType: plot.crop_type, variety: plot.variety, videoUrl: plot.video_url },
    logs,
    envSummary: { temp: round(env.temp, 1), humidity: round(env.humidity, 1), soil: round(env.soil, 1), light: Math.round(env.light || 0), samples: env.n }
  });
});

/* ---------------------------- 有机商城 ---------------------------- */

function productRow(p) {
  return {
    productId: p.product_id,
    name: p.name,
    description: p.description,
    category: p.category,
    price: p.price,
    stockCount: p.stock_count,
    isPresale: !!p.is_presale,
    harvestDate: p.harvest_date,
    status: p.status,
    plotId: p.plot_id,
    plotName: p.plot_name || '',
    traceCode: p.trace_code,
    imageUrl: p.image_url
  };
}

route('GET', '/api/products', { public: true }, ({ res }) => {
  const rows = db.prepare('SELECT p.*, pl.name AS plot_name FROM mall_products p LEFT JOIN plots pl ON pl.plot_id = p.plot_id ORDER BY p.product_id').all();
  sendJson(res, 200, { products: rows.map(productRow) });
});

route('POST', '/api/products', { roles: ['ADMIN'] }, ({ session, body, req, res }) => {
  if (!body.name || !Number(body.price)) return sendError(res, 400, '请填写商品名称与价格');
  const code = `TRACE-${Date.now().toString(36).toUpperCase()}`;
  const result = db.prepare(`INSERT INTO mall_products (name, description, category, price, stock_count, is_presale, harvest_date, status, plot_id, trace_code, image_url, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    body.name, body.description || '', body.category || '鲜果', body.price, body.stockCount || 0,
    body.isPresale ? 1 : 0, body.harvestDate || null, body.status || 'ON_SALE', body.plotId || null,
    code, body.imageUrl || '', new Date().toISOString()
  );
  audit(session, '新增商品', body.name, `¥${body.price}`, req);
  const row = db.prepare('SELECT * FROM mall_products WHERE product_id = ?').get(Number(result.lastInsertRowid));
  realtime.broadcast('product_update', { product: productRow(row) });
  sendJson(res, 201, { product: productRow(row) });
});

route('PUT', '/api/products/:id', { roles: ['ADMIN'] }, ({ session, params, body, req, res }) => {
  const row = db.prepare('SELECT * FROM mall_products WHERE product_id = ?').get(Number(params.id));
  if (!row) return sendError(res, 404, '商品不存在');
  db.prepare(`UPDATE mall_products SET name = ?, description = ?, category = ?, price = ?, stock_count = ?,
    is_presale = ?, harvest_date = ?, status = ?, image_url = ? WHERE product_id = ?`).run(
    body.name ?? row.name, body.description ?? row.description, body.category ?? row.category,
    Number(body.price ?? row.price), Number(body.stockCount ?? row.stock_count),
    body.isPresale === undefined ? row.is_presale : (body.isPresale ? 1 : 0),
    body.harvestDate ?? row.harvest_date, body.status || row.status,
    body.imageUrl ?? row.image_url, row.product_id
  );
  audit(session, '更新商品', row.name, `¥${body.price ?? row.price} · 库存 ${body.stockCount ?? row.stock_count}`, req);
  const updated = db.prepare('SELECT * FROM mall_products WHERE product_id = ?').get(row.product_id);
  realtime.broadcast('product_update', { product: productRow(updated) });
  sendJson(res, 200, { product: productRow(updated) });
});

route('PUT', '/api/orders/:id/status', { roles: ['ADMIN'] }, ({ session, params, body, req, res }) => {
  const row = db.prepare('SELECT * FROM mall_orders WHERE order_id = ?').get(params.id);
  if (!row) return sendError(res, 404, '订单不存在');
  const status = String(body.status || '');
  if (!['SHIPPED', 'COMPLETED', 'CANCELLED'].includes(status)) return sendError(res, 400, '状态不合法');
  if (row.status === 'CANCELLED') return sendError(res, 409, '订单已取消');
  if (status === 'CANCELLED') {
    const items = db.prepare('SELECT * FROM mall_order_items WHERE order_id = ?').all(row.order_id);
    for (const item of items) {
      const product = db.prepare('SELECT is_presale FROM mall_products WHERE product_id = ?').get(item.product_id);
      if (product && !product.is_presale) {
        db.prepare('UPDATE mall_products SET stock_count = stock_count + ? WHERE product_id = ?').run(item.qty, item.product_id);
      }
    }
  }
  db.prepare('UPDATE mall_orders SET status = ? WHERE order_id = ?').run(status, row.order_id);
  const label = { SHIPPED: '已发货', COMPLETED: '已完成', CANCELLED: '已取消' }[status];
  notify(row.user_id, `订单${label}`, `您的订单 ${row.order_id} ${label}。`, status === 'CANCELLED' ? 'WARNING' : 'SUCCESS');
  audit(session, `订单${label}`, row.order_id, `¥${row.total_amount}`, req);
  realtime.broadcast('order_update', { orderId: row.order_id, status });
  sendJson(res, 200, { ok: true, status });
});

route('GET', '/api/cart', {}, ({ session, res }) => {
  const rows = db.prepare(`SELECT c.id, c.qty, p.* FROM cart_items c JOIN mall_products p ON p.product_id = c.product_id WHERE c.user_id = ? ORDER BY c.id`).all(session.userId);
  const items = rows.map((r) => ({
    id: r.id, productId: r.product_id, name: r.name, price: r.price, qty: r.qty,
    stock: r.stock_count, image: r.image_url, traceCode: r.trace_code, isPresale: !!r.is_presale
  }));
  sendJson(res, 200, { items, total: round(items.reduce((sum, i) => sum + i.price * i.qty, 0), 2), count: items.reduce((n, i) => n + i.qty, 0) });
});

route('POST', '/api/cart', {}, ({ session, body, res }) => {
  const productId = Number(body.productId);
  const qty = Math.max(1, Number(body.qty || 1));
  const product = db.prepare('SELECT * FROM mall_products WHERE product_id = ?').get(productId);
  if (!product) return sendError(res, 404, '商品不存在');
  if (product.status !== 'ON_SALE') return sendError(res, 409, '商品已下架');
  if (!product.is_presale && product.stock_count < qty) return sendError(res, 409, '库存不足');
  db.prepare(`INSERT INTO cart_items (user_id, product_id, qty, created_at) VALUES (?,?,?,?)
    ON CONFLICT(user_id, product_id) DO UPDATE SET qty = qty + excluded.qty`).run(session.userId, productId, qty, new Date().toISOString());
  sendJson(res, 200, { ok: true });
});

route('PUT', '/api/cart/:id', {}, ({ session, params, body, res }) => {
  const item = db.prepare('SELECT * FROM cart_items WHERE id = ? AND user_id = ?').get(Number(params.id), session.userId);
  if (!item) return sendError(res, 404, '购物车条目不存在');
  const qty = Math.max(1, Number(body.qty || 1));
  db.prepare('UPDATE cart_items SET qty = ? WHERE id = ?').run(qty, item.id);
  sendJson(res, 200, { ok: true });
});

route('DELETE', '/api/cart/:id', {}, ({ session, params, res }) => {
  db.prepare('DELETE FROM cart_items WHERE id = ? AND user_id = ?').run(Number(params.id), session.userId);
  sendJson(res, 200, { ok: true });
});

route('POST', '/api/orders', { roles: ['USER', 'ADMIN'] }, ({ session, body, req, res }) => {
  const items = db.prepare(`SELECT c.id, c.qty, p.* FROM cart_items c JOIN mall_products p ON p.product_id = c.product_id WHERE c.user_id = ?`).all(session.userId);
  if (!items.length) return sendError(res, 400, '购物车为空');
  for (const item of items) {
    if (item.status !== 'ON_SALE') return sendError(res, 409, `商品「${item.name}」已下架`);
    if (!item.is_presale && item.stock_count < item.qty) return sendError(res, 409, `商品「${item.name}」库存不足`);
  }
  const total = round(items.reduce((sum, i) => sum + i.price * i.qty, 0), 2);
  const id = orderId('MO');
  const now = new Date().toISOString();
  db.prepare('INSERT INTO mall_orders (order_id, user_id, total_amount, status, receiver, phone, address, created_at) VALUES (?,?,?,?,?,?,?,?)')
    .run(id, session.userId, total, 'PAID', body.receiver || '', body.phone || '', body.address || '', now);
  const insertItem = db.prepare('INSERT INTO mall_order_items (order_id, product_id, name, price, qty, trace_code) VALUES (?,?,?,?,?,?)');
  for (const item of items) {
    insertItem.run(id, item.product_id, item.name, item.price, item.qty, item.trace_code);
    if (!item.is_presale) {
      db.prepare('UPDATE mall_products SET stock_count = stock_count - ? WHERE product_id = ?').run(item.qty, item.product_id);
    }
  }
  db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(session.userId);
  notify(session.userId, '订单支付成功', `订单 ${id} 已支付 ¥${total}，我们将尽快为您安排发货。`, 'SUCCESS');
  audit(session, '商城下单', id, `${items.length} 件商品 ¥${total}`, req);
  realtime.broadcast('order_update', { orderId: id, total });
  sendJson(res, 201, { order: { orderId: id, totalAmount: total, status: 'PAID', createdAt: now } });
});

route('GET', '/api/orders', {}, ({ session, res }) => {
  const sql = session.role === 'ADMIN'
    ? `SELECT o.*, u.display_name AS user_name FROM mall_orders o LEFT JOIN sys_users u ON u.user_id = o.user_id ORDER BY o.created_at DESC`
    : 'SELECT * FROM mall_orders WHERE user_id = ? ORDER BY created_at DESC';
  const rows = session.role === 'ADMIN' ? db.prepare(sql).all() : db.prepare(sql).all(session.userId);
  const itemsStmt = db.prepare('SELECT product_id, name, price, qty, trace_code FROM mall_order_items WHERE order_id = ?');
  sendJson(res, 200, {
    orders: rows.map((o) => ({
      orderId: o.order_id, totalAmount: o.total_amount, status: o.status, receiver: o.receiver,
      userName: o.user_name || null,
      phone: o.phone, address: o.address, createdAt: o.created_at,
      items: itemsStmt.all(o.order_id).map((i) => ({ productId: i.product_id, name: i.name, price: i.price, qty: i.qty, traceCode: i.trace_code }))
    }))
  });
});

route('GET', '/api/trace/:code', { public: true }, ({ params, res }) => {
  const product = db.prepare(`SELECT p.*, pl.name AS plot_name, pl.code AS plot_code, pl.zone, pl.greenhouse_id, pl.farmer_id, u.display_name AS farmer_name
    FROM mall_products p LEFT JOIN plots pl ON pl.plot_id = p.plot_id LEFT JOIN sys_users u ON u.user_id = pl.farmer_id
    WHERE p.trace_code = ?`).get(params.code);
  if (!product) return sendError(res, 404, '溯源码不存在');
  const logs = product.plot_id ? db.prepare(`SELECT fl.*, u.display_name AS farmer_name FROM farming_logs fl LEFT JOIN sys_users u ON u.user_id = fl.farmer_id WHERE fl.plot_id = ? ORDER BY fl.operation_time DESC`).all(product.plot_id) : [];
  const env = product.greenhouse_id ? db.prepare(`SELECT AVG(temp) AS temp, AVG(humidity) AS humidity, AVG(soil_moisture) AS soil, COUNT(*) AS n FROM sensor_readings WHERE device_id = ? AND created_at >= ?`)
    .get(product.greenhouse_id, new Date(Date.now() - 30 * 86400000).toISOString()) : null;
  sendJson(res, 200, {
    product: productRow(product),
    farm: {
      plotCode: product.plot_code, plotName: product.plot_name, zone: product.zone,
      farmerName: product.farmer_name
    },
    logs: logs.map((l) => ({
      logId: l.log_id, operationType: l.operation_type, operationTime: l.operation_time,
      description: l.description, farmerName: l.farmer_name, images: JSON.parse(l.images || '[]')
    })),
    envSummary: env ? { temp: round(env.temp, 1), humidity: round(env.humidity, 1), soil: round(env.soil, 1), samples: env.n } : null
  });
});

/* ---------------------------- 农事管理 ---------------------------- */

function logRow(l) {
  return {
    logId: l.log_id,
    plotId: l.plot_id,
    plotName: l.plot_name || '',
    farmerId: l.farmer_id,
    farmerName: l.farmer_name || '',
    operationType: l.operation_type,
    operationTime: l.operation_time,
    description: l.description,
    images: JSON.parse(l.images || '[]')
  };
}

route('GET', '/api/farm/logs', {}, ({ session, query, res }) => {
  const plotFilter = query.get('plotId') ? Number(query.get('plotId')) : null;
  if (plotFilter && !canAccessPlot(session, plotFilter)) return sendError(res, 403, '无权查看该地块农事日志');
  const ids = plotFilter ? [plotFilter] : visiblePlotIds(session);
  if (!ids.length) return sendJson(res, 200, { logs: [] });
  const placeholders = ids.map(() => '?').join(',');
  const rows = db.prepare(`SELECT fl.*, p.name AS plot_name, u.display_name AS farmer_name
    FROM farming_logs fl JOIN plots p ON p.plot_id = fl.plot_id LEFT JOIN sys_users u ON u.user_id = fl.farmer_id
    WHERE fl.plot_id IN (${placeholders}) ORDER BY fl.operation_time DESC LIMIT 200`).all(...ids);
  sendJson(res, 200, { logs: rows.map(logRow) });
});

route('POST', '/api/farm/logs', { roles: ['FARMER', 'ADMIN'] }, ({ session, body, req, res }) => {
  const plotId = Number(body.plotId);
  if (!plotId) return sendError(res, 400, '请选择地块');
  if (session.role === 'FARMER') {
    const plot = db.prepare('SELECT farmer_id FROM plots WHERE plot_id = ?').get(plotId);
    if (!plot || plot.farmer_id !== session.userId) return sendError(res, 403, '只能录入负责地块的农事日志');
  }
  const type = String(body.operationType || 'SOWING').toUpperCase();
  const allowed = ['SOWING', 'FERTILIZING', 'WEEDING', 'HARVESTING', 'PRUNING'];
  if (!allowed.includes(type)) return sendError(res, 400, '不支持的农事类型');
  const images = Array.isArray(body.images) ? body.images.slice(0, 6) : [];
  const result = db.prepare(`INSERT INTO farming_logs (plot_id, farmer_id, operation_type, operation_time, description, images, created_at)
    VALUES (?,?,?,?,?,?,?)`).run(plotId, session.userId, type, body.operationTime || new Date().toISOString(), body.description || '', JSON.stringify(images), new Date().toISOString());
  audit(session, '录入农事日志', `plot#${plotId}`, type, req);
  realtime.broadcast('farm_log_update', { plotId, type });
  const row = db.prepare(`SELECT fl.*, p.name AS plot_name, u.display_name AS farmer_name FROM farming_logs fl
    JOIN plots p ON p.plot_id = fl.plot_id LEFT JOIN sys_users u ON u.user_id = fl.farmer_id WHERE fl.log_id = ?`).get(Number(result.lastInsertRowid));
  sendJson(res, 201, { log: logRow(row) });
});

function taskRow(t) {
  return {
    taskId: t.task_id, plotId: t.plot_id, plotName: t.plot_name || '',
    title: t.title, dueDate: t.due_date, status: t.status,
    assigneeId: t.assignee_id, assigneeName: t.assignee_name || '', note: t.note
  };
}

route('GET', '/api/farm/tasks', {}, ({ session, res }) => {
  const ids = visiblePlotIds(session);
  if (!ids.length) return sendJson(res, 200, { tasks: [] });
  const placeholders = ids.map(() => '?').join(',');
  const rows = db.prepare(`SELECT t.*, p.name AS plot_name, u.display_name AS assignee_name FROM farm_tasks t
    JOIN plots p ON p.plot_id = t.plot_id LEFT JOIN sys_users u ON u.user_id = t.assignee_id
    WHERE t.plot_id IN (${placeholders}) ORDER BY t.due_date ASC`).all(...ids);
  sendJson(res, 200, { tasks: rows.map(taskRow) });
});

route('POST', '/api/farm/tasks', { roles: ['FARMER', 'ADMIN'] }, ({ session, body, req, res }) => {
  const plotId = Number(body.plotId);
  if (!plotId || !body.title) return sendError(res, 400, '请填写地块与任务标题');
  if (session.role === 'FARMER') {
    const plot = db.prepare('SELECT farmer_id FROM plots WHERE plot_id = ?').get(plotId);
    if (!plot || plot.farmer_id !== session.userId) return sendError(res, 403, '只能为负责地块创建任务');
  }
  const result = db.prepare('INSERT INTO farm_tasks (plot_id, title, due_date, status, assignee_id, note, created_at) VALUES (?,?,?,?,?,?,?)')
    .run(plotId, body.title, body.dueDate || new Date().toISOString(), body.status || 'PENDING', body.assigneeId || session.userId, body.note || '', new Date().toISOString());
  audit(session, '创建农事任务', `plot#${plotId}`, body.title, req);
  const row = db.prepare(`SELECT t.*, p.name AS plot_name, u.display_name AS assignee_name FROM farm_tasks t
    JOIN plots p ON p.plot_id = t.plot_id LEFT JOIN sys_users u ON u.user_id = t.assignee_id WHERE t.task_id = ?`).get(Number(result.lastInsertRowid));
  sendJson(res, 201, { task: taskRow(row) });
});

route('PUT', '/api/farm/tasks/:id', { roles: ['FARMER', 'ADMIN'] }, ({ session, params, body, req, res }) => {
  const task = db.prepare('SELECT * FROM farm_tasks WHERE task_id = ?').get(Number(params.id));
  if (!task) return sendError(res, 404, '任务不存在');
  const status = ['PENDING', 'IN_PROGRESS', 'DONE'].includes(body.status) ? body.status : task.status;
  db.prepare('UPDATE farm_tasks SET status = ? WHERE task_id = ?').run(status, task.task_id);
  audit(session, '更新农事任务', `task#${task.task_id}`, status, req);
  const row = db.prepare(`SELECT t.*, p.name AS plot_name, u.display_name AS assignee_name FROM farm_tasks t
    JOIN plots p ON p.plot_id = t.plot_id LEFT JOIN sys_users u ON u.user_id = t.assignee_id WHERE t.task_id = ?`).get(task.task_id);
  sendJson(res, 200, { task: taskRow(row) });
});

/* ---------------------------- 智能设备控制 ---------------------------- */

route('GET', '/api/iot/devices', {}, ({ session, res }) => {
  let rows;
  if (session.role === 'ADMIN') {
    rows = db.prepare(`SELECT d.*, p.name AS plot_name FROM iot_devices d LEFT JOIN plots p ON p.plot_id = d.plot_id ORDER BY d.device_id`).all();
  } else if (session.role === 'FARMER') {
    rows = db.prepare(`SELECT d.*, p.name AS plot_name FROM iot_devices d LEFT JOIN plots p ON p.plot_id = d.plot_id WHERE d.owner_id = ? ORDER BY d.device_id`).all(session.userId);
  } else {
    rows = [];
  }
  sendJson(res, 200, { devices: rows.map(iotDeviceRow) });
});

route('POST', '/api/iot/devices/:id/command', { roles: ['ADMIN', 'FARMER'] }, ({ session, params, body, req, res }) => {
  try {
    const result = iot.applyCommand(params.id, { action: body.action, value: body.value }, session, 'MANUAL', body.note || '');
    if (result.skipped) return sendError(res, 429, result.reason);
    audit(session, '设备控制', params.id, `${body.action} ${body.value ?? ''}`, req);
    sendJson(res, 200, result);
  } catch (error) {
    sendError(res, error.statusCode || 500, error.message);
  }
});

route('POST', '/api/iot/batch', { roles: ['ADMIN', 'FARMER'] }, ({ session, body, req, res }) => {
  const ids = Array.isArray(body.deviceIds) ? body.deviceIds : [];
  if (!ids.length) return sendError(res, 400, '请选择设备');
  const results = [];
  for (const id of ids) {
    try {
      const result = iot.applyCommand(id, { action: body.action, value: body.value }, session, 'MANUAL', body.note || '批量控制');
      results.push({ deviceId: id, ok: !result.skipped, ...result });
    } catch (error) {
      results.push({ deviceId: id, ok: false, error: error.message });
    }
  }
  audit(session, '批量设备控制', ids.join(','), `${body.action} ${body.value ?? ''}`, req);
  sendJson(res, 200, { results });
});

route('GET', '/api/iot/rules', { roles: ['ADMIN', 'FARMER'] }, ({ session, res }) => {
  const devices = db.prepare('SELECT device_id, device_name, owner_id FROM iot_devices').all();
  const nameMap = Object.fromEntries(devices.map((d) => [d.device_id, d.device_name]));
  const ownMap = Object.fromEntries(devices.map((d) => [d.device_id, d.owner_id]));
  let rules = iot.listRules();
  if (session.role === 'FARMER') {
    rules = rules.filter((r) => ownMap[r.deviceId] === session.userId);
  }
  sendJson(res, 200, { rules: rules.map((r) => ({ ...r, deviceName: nameMap[r.deviceId] || r.deviceId })) });
});

route('POST', '/api/iot/rules', { roles: ['ADMIN', 'FARMER'] }, ({ session, body, req, res }) => {
  const deviceId = String(body.deviceId || '');
  const device = db.prepare('SELECT * FROM iot_devices WHERE device_id = ?').get(deviceId);
  if (!device) return sendError(res, 404, '设备不存在');
  if (session.role === 'FARMER' && device.owner_id !== session.userId) return sendError(res, 403, '只能为负责区域设备配置规则');
  const result = db.prepare('INSERT INTO auto_rules (device_id, name, trigger_condition, action_command, is_active, created_at) VALUES (?,?,?,?,?,?)')
    .run(deviceId, body.name || '未命名规则', JSON.stringify(body.trigger || {}), JSON.stringify(body.action || {}), body.isActive === false ? 0 : 1, new Date().toISOString());
  audit(session, '新增自动化规则', deviceId, body.name || '', req);
  const rule = iot.parseRule(db.prepare('SELECT * FROM auto_rules WHERE rule_id = ?').get(Number(result.lastInsertRowid)));
  sendJson(res, 201, { rule: { ...rule, deviceName: device.device_name } });
});

route('PUT', '/api/iot/rules/:id', { roles: ['ADMIN', 'FARMER'] }, ({ session, params, body, req, res }) => {
  const rule = db.prepare('SELECT * FROM auto_rules WHERE rule_id = ?').get(Number(params.id));
  if (!rule) return sendError(res, 404, '规则不存在');
  const device = db.prepare('SELECT * FROM iot_devices WHERE device_id = ?').get(rule.device_id);
  if (session.role === 'FARMER' && (!device || device.owner_id !== session.userId)) return sendError(res, 403, '无权修改该规则');
  db.prepare('UPDATE auto_rules SET name = ?, trigger_condition = ?, action_command = ?, is_active = ? WHERE rule_id = ?').run(
    body.name ?? rule.name,
    body.trigger ? JSON.stringify(body.trigger) : rule.trigger_condition,
    body.action ? JSON.stringify(body.action) : rule.action_command,
    body.isActive === undefined ? rule.is_active : (body.isActive ? 1 : 0),
    rule.rule_id
  );
  audit(session, '更新自动化规则', `rule#${rule.rule_id}`, body.name || rule.name, req);
  const updated = iot.parseRule(db.prepare('SELECT * FROM auto_rules WHERE rule_id = ?').get(rule.rule_id));
  sendJson(res, 200, { rule: { ...updated, deviceName: device ? device.device_name : rule.device_id } });
});

route('DELETE', '/api/iot/rules/:id', { roles: ['ADMIN', 'FARMER'] }, ({ session, params, req, res }) => {
  const rule = db.prepare('SELECT * FROM auto_rules WHERE rule_id = ?').get(Number(params.id));
  if (!rule) return sendError(res, 404, '规则不存在');
  const device = db.prepare('SELECT * FROM iot_devices WHERE device_id = ?').get(rule.device_id);
  if (session.role === 'FARMER' && (!device || device.owner_id !== session.userId)) return sendError(res, 403, '无权删除该规则');
  db.prepare('DELETE FROM auto_rules WHERE rule_id = ?').run(rule.rule_id);
  audit(session, '删除自动化规则', `rule#${rule.rule_id}`, rule.name, req);
  sendJson(res, 200, { ok: true });
});

route('GET', '/api/iot/logs', { roles: ['ADMIN', 'FARMER'] }, ({ query, res }) => {
  const limit = Math.min(200, Math.max(1, Number(query.get('limit') || 60)));
  const rows = db.prepare(`SELECT c.*, d.device_name, u.display_name AS user_name FROM device_commands c
    LEFT JOIN iot_devices d ON d.device_id = c.device_id LEFT JOIN sys_users u ON u.user_id = c.user_id
    ORDER BY c.created_at DESC LIMIT ?`).all(limit);
  sendJson(res, 200, {
    logs: rows.map((r) => ({
      id: r.id, deviceId: r.device_id, deviceName: r.device_name || r.device_id,
      userId: r.user_id, userName: r.user_name || (r.source === 'AUTO' ? '规则引擎' : '系统'),
      source: r.source, command: (() => { try { return JSON.parse(r.command); } catch { return {}; } })(),
      status: r.status, note: r.note, createdAt: r.created_at
    }))
  });
});

/* ---------------------------- 用户与权限 ---------------------------- */

route('GET', '/api/users', { roles: ['ADMIN'] }, ({ res }) => {
  const rows = db.prepare('SELECT * FROM sys_users ORDER BY user_id').all();
  sendJson(res, 200, { users: rows.map(publicUser) });
});

route('POST', '/api/users', { roles: ['ADMIN'] }, ({ session, body, req, res }) => {
  const username = String(body.username || '').trim();
  if (!username || !body.password) return sendError(res, 400, '请填写账号与密码');
  if (!['ADMIN', 'FARMER', 'USER'].includes(body.role)) return sendError(res, 400, '角色不合法');
  if (db.prepare('SELECT 1 FROM sys_users WHERE username = ?').get(username)) return sendError(res, 409, '账号已存在');
  const result = db.prepare('INSERT INTO sys_users (username, password_hash, role, display_name, phone, status, created_at) VALUES (?,?,?,?,?,?,?)')
    .run(username, auth.hashPassword(body.password), body.role, body.name || username, body.phone || '', 'ACTIVE', new Date().toISOString());
  audit(session, '新增用户', username, body.role, req);
  const user = db.prepare('SELECT * FROM sys_users WHERE user_id = ?').get(Number(result.lastInsertRowid));
  sendJson(res, 201, { user: publicUser(user) });
});

route('PUT', '/api/users/:id', { roles: ['ADMIN'] }, ({ session, params, body, req, res }) => {
  const user = db.prepare('SELECT * FROM sys_users WHERE user_id = ?').get(Number(params.id));
  if (!user) return sendError(res, 404, '用户不存在');
  const role = ['ADMIN', 'FARMER', 'USER'].includes(body.role) ? body.role : user.role;
  const status = ['ACTIVE', 'DISABLED'].includes(body.status) ? body.status : user.status;
  const hash = body.password ? auth.hashPassword(body.password) : user.password_hash;
  db.prepare('UPDATE sys_users SET display_name = ?, role = ?, phone = ?, status = ?, password_hash = ? WHERE user_id = ?')
    .run(body.name || user.display_name, role, body.phone ?? user.phone, status, hash, user.user_id);
  audit(session, '更新用户', user.username, `${role}/${status}`, req);
  const updated = db.prepare('SELECT * FROM sys_users WHERE user_id = ?').get(user.user_id);
  sendJson(res, 200, { user: publicUser(updated) });
});

route('DELETE', '/api/users/:id', { roles: ['ADMIN'] }, ({ session, params, req, res }) => {
  const user = db.prepare('SELECT * FROM sys_users WHERE user_id = ?').get(Number(params.id));
  if (!user) return sendError(res, 404, '用户不存在');
  if (user.user_id === session.userId) return sendError(res, 400, '不能删除当前登录账号');
  db.prepare('DELETE FROM sys_users WHERE user_id = ?').run(user.user_id);
  audit(session, '删除用户', user.username, '', req);
  sendJson(res, 200, { ok: true });
});

route('GET', '/api/audit', { roles: ['ADMIN'] }, ({ query, res }) => {
  const limit = Math.min(300, Math.max(1, Number(query.get('limit') || 80)));
  const rows = db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?').all(limit);
  sendJson(res, 200, {
    entries: rows.map((r) => ({
      id: r.id, userId: r.user_id, username: r.username, role: r.role, action: r.action,
      target: r.target, detail: r.detail, ip: r.ip, createdAt: r.created_at
    }))
  });
});

/* ---------------------------- 通知与系统 ---------------------------- */

route('GET', '/api/notifications', {}, ({ session, res }) => {
  const rows = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').all(session.userId);
  sendJson(res, 200, {
    notifications: rows.map((n) => ({
      id: n.id, title: n.title, body: n.body, level: n.level, isRead: !!n.is_read, createdAt: n.created_at
    })),
    unread: rows.filter((n) => !n.is_read).length
  });
});

route('POST', '/api/notifications/:id/read', {}, ({ session, params, res }) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(Number(params.id), session.userId);
  sendJson(res, 200, { ok: true });
});

route('POST', '/api/notifications/read-all', {}, ({ session, res }) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(session.userId);
  sendJson(res, 200, { ok: true });
});

route('GET', '/api/system/status', {}, ({ res }) => {
  sendJson(res, 200, {
    mode: systemState.aiOffline ? 'LOCAL_RULE_MODE' : 'AI_MODE',
    aiOffline: systemState.aiOffline,
    aiConfigured,
    aiModel: aiConfigured ? aiConfig.model : null,
    aiDegraded: systemState.aiDegraded,
    aiError: systemState.aiError || null,
    simulatorEnabled: simulator.isEnabled(),
    wsClients: realtime.clientCount(),
    dbDriver: 'sqlite',
    mqtt: iot.getMqttStatus(),
    uptimeSec: Math.round((Date.now() - startedAt) / 1000),
    serverTime: new Date().toISOString()
  });
});

route('PUT', '/api/system/ai-offline', { roles: ['ADMIN'] }, ({ session, body, req, res }) => {
  systemState.aiOffline = Boolean(body.offline);
  const mode = systemState.aiOffline ? 'LOCAL_RULE_MODE' : 'AI_MODE';
  audit(session, '切换AI运行模式', mode, systemState.aiOffline ? '断网演练：本地规则接管' : '恢复AI研判', req);
  realtime.broadcast('system_update', { aiOffline: systemState.aiOffline, mode });
  sendJson(res, 200, { mode, aiOffline: systemState.aiOffline });
});

/* ---------------------------- AI 助手 ---------------------------- */

function agentThreshold(cropType) {
  return db.prepare('SELECT * FROM crop_thresholds WHERE crop_type = ?').get(cropType) || {
    temp_min: 18, temp_max: 32, humidity_min: 45, humidity_max: 88, soil_moisture_min: 35, light_threshold: 2000
  };
}

function listThresholdCrops() {
  const rows = db.prepare('SELECT * FROM crop_thresholds').all();
  const rowMap = Object.fromEntries(rows.map((r) => [r.crop_type, r]));
  return listCrops().map((c) => {
    const row = rowMap[c.cropType];
    return {
      cropType: c.cropType,
      category: c.category,
      note: c.note,
      varieties: c.varieties,
      varietyDetails: c.varietyDetails,
      optimal: c.optimal,
      tempMax: row ? row.temp_max : c.threshold.tempMax,
      tempMin: row ? row.temp_min : c.threshold.tempMin,
      humidityMin: row ? row.humidity_min : c.threshold.humidityMin,
      humidityMax: row ? row.humidity_max : c.threshold.humidityMax,
      soilMoistureMin: row ? row.soil_moisture_min : c.threshold.soilMoistureMin,
      lightThreshold: row ? row.light_threshold : c.threshold.lightThreshold
    };
  });
}

/** 作物级 DB 阈值 + 品种级固定知识，解析为规则引擎使用的 camelCase 阈值 */
function cropThreshold(cropType, variety) {
  const crop = getCrop(cropType);
  const row = db.prepare('SELECT * FROM crop_thresholds WHERE crop_type = ?').get(cropType);
  const base = crop ? { ...crop.threshold } : {
    tempMin: 18, tempMax: 32, humidityMin: 45, humidityMax: 88, soilMoistureMin: 35, lightThreshold: 2000
  };
  const merged = {
    ...base,
    tempMax: row ? row.temp_max : base.tempMax,
    tempMin: row ? row.temp_min : base.tempMin,
    humidityMin: row ? row.humidity_min : base.humidityMin,
    humidityMax: row ? row.humidity_max : base.humidityMax,
    soilMoistureMin: row ? row.soil_moisture_min : base.soilMoistureMin,
    lightThreshold: row ? row.light_threshold : base.lightThreshold
  };
  const item = (crop?.varieties || []).find((v) => v.name === variety);
  return { cropType, variety: item ? item.name : null, ...merged, ...(item?.threshold || {}) };
}

async function callDeepSeekJson(userPrompt, maxTokens = 500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), aiConfig.timeoutMs);
  try {
    const response = await fetch(`${aiConfig.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiConfig.apiKey}` },
      body: JSON.stringify({
        model: aiConfig.model,
        temperature: 0.2,
        max_tokens: maxTokens,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: '你是严谨的热带农业专家，只依据给定数据与资料作答，严禁编造未提供的信息。' },
          { role: 'user', content: userPrompt }
        ],
        stream: false
      }),
      signal: controller.signal
    });
    if (!response.ok) throw new Error(`DeepSeek HTTP ${response.status}`);
    const payload = await response.json();
    const text = payload?.choices?.[0]?.message?.content || '';
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0 || end < 0) throw new Error('AI 输出不是合法 JSON');
    return JSON.parse(text.slice(start, end + 1));
  } finally {
    clearTimeout(timer);
  }
}

/** 完整研判链路：本地规则基线 + 大模型增强 + 可信度/数值一致性校验（不写库） */
async function analyzeCondition({ sensorData, thresholds, cropType, variety, deviceId, hasImageEvidence = false }) {
  const local = evaluateRules(sensorData, thresholds);
  let raw = { level: local.level, advice: local.advice, latencyMs: 0 };
  let mode = 'LOCAL_RULE_MODE';
  let error = null;
  if (!systemState.aiOffline && aiConfigured) {
    const startedAt = Date.now();
    try {
      const kb = retrieve(`${cropType} ${variety || ''} 温度 湿度 墒情 光照 病害`, 3)
        .map((item, i) => `[资料${i + 1}] ${item.title}（${item.source}）：${item.content}`).join('\n');
      const prompt = `作物：${cropType}${variety ? `（品种：${variety}）` : ''}；设备：${deviceId || 'DEMO'}。
实时数据：温度 ${sensorData.temperature}°C，空气湿度 ${sensorData.humidity}%，土壤墒情 ${sensorData.soilMoisture}%，光照 ${sensorData.light} lux。
参考阈值：温度 ${thresholds.tempMin}-${thresholds.tempMax}°C，湿度 ${thresholds.humidityMin}-${thresholds.humidityMax}%，墒情 ≥${thresholds.soilMoistureMin}%，光照 ≥${thresholds.lightThreshold} lux。
权威资料：
${kb}
约束：无图像证据不得诊断病虫害；建议必须具体可执行，15-80 字；仅输出 JSON：{"level":"NORMAL|WARNING|CRITICAL","advice":"..."}。`;
      const parsed = await callDeepSeekJson(prompt);
      if (!['NORMAL', 'WARNING', 'CRITICAL'].includes(parsed.level) || !String(parsed.advice || '').trim()) {
        throw new Error('AI 返回字段非法');
      }
      raw = { level: parsed.level, advice: String(parsed.advice).trim().slice(0, 200), latencyMs: Date.now() - startedAt };
      mode = 'AI_MODE';
      systemState.aiDegraded = false;
      systemState.aiError = '';
    } catch (err) {
      const message = String(err.message || err);
      error = `AI 调用异常：${message}，已切换本地规则`;
      systemState.aiDegraded = true;
      systemState.aiError = /402|insufficient balance/i.test(message) ? 'DeepSeek 账户余额不足'
        : /401|authentication/i.test(message) ? 'DeepSeek 密钥无效' : 'DeepSeek 暂时不可用';
    }
  } else {
    error = systemState.aiOffline ? 'AI 熔断开关已开启，本地规则引擎接管' : '未配置大模型，使用本地规则';
  }

  if (mode === 'AI_MODE' && LEVEL_WEIGHT[local.level] > LEVEL_WEIGHT[raw.level]) {
    raw = { level: local.level, advice: local.advice, latencyMs: raw.latencyMs };
    mode = 'LOCAL_RULE_MODE';
    error = `本地规则判定 ${local.level} 高于 AI 判定，按安全优先采用本地规则`;
  }

  const confidence = evaluateConfidence(raw, sensorData, { thresholds, hasImageEvidence });
  const consistency = checkAdviceConsistency(raw.advice, thresholds);
  const confidenceScore = Math.max(0, Math.min(100, confidence.confidenceScore - consistency.penalty));
  return {
    level: raw.level,
    advice: consistency.advice,
    confidenceScore,
    reasons: [error, ...confidence.reasons, ...consistency.issues].filter(Boolean),
    reliable: confidenceScore >= 70,
    needsReview: confidenceScore < 70,
    mode,
    latencyMs: raw.latencyMs,
    error,
    local: { level: local.level, advice: local.advice },
    thresholds
  };
}

function sensorLines() {
  const devices = db.prepare('SELECT device_id, name, crop_type FROM monitoring_devices ORDER BY device_id').all();
  const sensorMap = Object.fromEntries(simulator.latestSensors().map((s) => [s.deviceId, s]));
  return devices.map((d) => {
    const s = sensorMap[d.device_id] || {};
    return { ...d, temp: s.temp, humidity: s.humidity, soilMoisture: s.soilMoisture, light: s.light };
  });
}

function buildAgentReply(question, deviceId) {
  const q = String(question || '');
  const rows = sensorLines();
  const target = deviceId ? rows.filter((r) => r.device_id === deviceId) : rows;
  const scope = deviceId ? `监测点 ${deviceId}` : '全部监测点';
  const sources = ['实时环境数据', '作物阈值知识库'];

  if (/温度|湿度|墒情|光照|环境|空气|热|冷|闷/.test(q)) {
    const lines = target.map((r) => {
      const t = agentThreshold(r.crop_type);
      const flags = [];
      if (r.temp > t.temp_max) flags.push('温度偏高');
      if (r.temp < t.temp_min) flags.push('温度偏低');
      if (r.humidity > t.humidity_max) flags.push('湿度偏高');
      if (r.humidity < t.humidity_min) flags.push('湿度偏低');
      if (r.soilMoisture < t.soil_moisture_min) flags.push('墒情不足');
      if (r.light < t.light_threshold) flags.push('光照不足');
      return `· ${r.name}（${r.crop_type}）：${r.temp ?? '--'}°C / ${r.humidity ?? '--'}% / 墒情 ${r.soilMoisture ?? '--'}% / 光照 ${r.light ?? '--'} lux；适宜区间 ${t.temp_min}-${t.temp_max}°C、${t.humidity_min}-${t.humidity_max}%、墒情≥${t.soil_moisture_min}%。${flags.length ? '当前' + flags.join('、') + '，建议立即检查对应设备。' : '当前处于适宜区间。'}`;
    });
    return {
      reply: `${scope}实时环境如下：\n${lines.join('\n')}\n\n处置建议：温度偏高时优先开启通风风机并下调遮阳网开度；墒情不足时启动滴灌 10-15 分钟；湿度过高时开启排湿并避免傍晚浇水。`,
      sources
    };
  }

  if (/设备|风机|遮阳|滴灌|补光|控制|自动化|规则/.test(q)) {
    const devices = iot.listIotDevices();
    const lines = devices.map((d) => `· ${d.name}（${d.deviceId}）：${d.status.is_on ? '运行中' : '已停止'}${d.controlType === 'PERCENTAGE' ? '，开度 ' + (d.status.value ?? 0) + '%' : ''}，${d.autoMode ? '自动联动开启' : '手动模式'}，${d.online ? '在线' : '离线'}`);
    const rules = iot.listRules();
    return {
      reply: `当前执行设备 ${devices.length} 台，自动化规则 ${rules.filter((r) => r.isActive).length} 条生效：\n${lines.join('\n')}\n\n可在「智能设备控制」页单台或批量下发指令；规则可配置为「温度>35 开通风」「墒情<30 开滴灌」等 IF-THEN 联动。`,
      sources: [...sources, '设备状态与自动化规则']
    };
  }

  if (/认养|订单|商城|库存|销售|收益|商品/.test(q)) {
    const adoption = db.prepare("SELECT COUNT(*) n, COALESCE(SUM(total_amount),0) amount FROM adoption_orders WHERE status IN ('GROWING','READY_TO_HARVEST')").get();
    const available = db.prepare("SELECT COUNT(*) n FROM plots WHERE status = 'AVAILABLE'").get().n;
    const orders = db.prepare('SELECT COUNT(*) n, COALESCE(SUM(total_amount),0) amount FROM mall_orders').get();
    const lowStock = db.prepare('SELECT name, stock_count FROM mall_products WHERE stock_count < 10').all();
    return {
      reply: `经营概况：\n· 进行中的认养订单 ${adoption.n} 单，认养金额 ¥${round(adoption.amount, 2)}；可认养地块 ${available} 块。\n· 商城累计订单 ${orders.n} 单，交易额 ¥${round(orders.amount, 2)}。\n· 低库存商品：${lowStock.length ? lowStock.map((p) => p.name + '（剩 ' + p.stock_count + '）').join('、') : '暂无'}。\n\n建议根据成熟期提前 3-5 天开启预售，并在商品详情补充农事日志与溯源码，提升转化。`,
      sources: [...sources, '认养与商城订单数据']
    };
  }

  if (/病|虫|霉|叶黄|黄叶|枯萎|炭疽|霜霉|防治/.test(q)) {
    return {
      reply: '病虫害研判需要现场症状或清晰照片，无法仅凭文字确诊。可先按以下步骤排查：\n1. 检查叶背与茎基部是否有虫卵、蛛网或霉层；\n2. 记录发病株比例与最近 3 天温湿度，高湿低温易诱发霜霉、灰霉；\n3. 立即隔离病株、降低棚内湿度并加强通风；\n4. 用药前确认登记作物与安全间隔期，优先物理与生物防治。\n如需进一步判断，可在「农事管理」上传现场照片并标注地块。',
      sources: [...sources, '病虫害防治知识库']
    };
  }

  if (/施肥|浇水|灌溉|种植|育苗|授粉|修剪|疏果/.test(q)) {
    return {
      reply: '农事建议：\n· 浇水：优先清晨滴灌，避免傍晚增湿；墒情低于下限 5 个百分点时补水 10-15 分钟。\n· 施肥：果期以高钾水溶肥为主，少量多次，EC 控制在 1.8-2.4。\n· 修剪：及时清除老叶病叶，保留功能叶，改善通风透光。\n· 授粉：番茄可用振荡棒辅助，草莓注意通风与蜜蜂活动温度。\n以上为通用建议，具体用量需结合土壤检测与作物长势调整。',
      sources: [...sources, '农艺管理知识库']
    };
  }

  const overview = db.prepare("SELECT COUNT(*) n FROM alerts WHERE status='pending'").get().n;
  return {
    reply: `我是平台内置的农业智能助手，可结合实时环境、设备、认养与商城数据回答问题。\n当前共有 ${overview} 条待处理告警，${rows.length} 个监测点在线。\n你可以这样问：\n· A 区香蕉棚现在的温湿度是否正常？\n· 哪些设备处于自动模式？\n· 本周认养与商城经营情况如何？\n· 番茄叶片发黄可能是什么原因？`,
    sources
  };
}

function agentContextText(deviceId) {
  const rows = sensorLines().filter((r) => !deviceId || r.device_id === deviceId);
  return rows.map((r) => {
    const t = agentThreshold(r.crop_type);
    return `${r.name}（${r.crop_type}）：温度 ${r.temp ?? '--'}°C，湿度 ${r.humidity ?? '--'}%，土壤墒情 ${r.soilMoisture ?? '--'}%，光照 ${r.light ?? '--'} lux；适宜区间 ${t.temp_min}-${t.temp_max}°C、湿度 ${t.humidity_min}-${t.humidity_max}%、墒情≥${t.soil_moisture_min}%。`;
  }).join('\n');
}

async function askDeepSeek(question, deviceId) {
  const devices = iot.listIotDevices();
  const online = devices.filter((d) => d.online).length;
  const pending = db.prepare("SELECT COUNT(*) n FROM alerts WHERE status = 'pending'").get().n;
  const systemPrompt = `你是"智慧农业大棚管理平台"的 AI 农艺助手，服务对象包括管理员、农户和认养用户。
回答要求：使用中文，简洁、专业、可执行，优先依据下方实时数据与作物阈值；数据不足时明确说明，不要编造传感器读数或产量承诺。可使用短项目符号，控制在 300 字以内。

【当前时间】${new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}
【实时环境】
${agentContextText(deviceId) || '暂无监测数据'}
【设备概况】执行设备 ${devices.length} 台，在线 ${online} 台，待处理告警 ${pending} 条。`;
  const history = db.prepare('SELECT role, content FROM agent_messages ORDER BY id DESC LIMIT 8').all().reverse()
    .map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content }));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), aiConfig.timeoutMs);
  try {
    const response = await fetch(`${aiConfig.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${aiConfig.apiKey}`
      },
      body: JSON.stringify({
        model: aiConfig.model,
        messages: [{ role: 'system', content: systemPrompt }, ...history, { role: 'user', content: question }],
        temperature: 0.4,
        max_tokens: 800,
        stream: false
      }),
      signal: controller.signal
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`DeepSeek HTTP ${response.status}: ${detail.slice(0, 160)}`);
    }
    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content?.trim();
    if (!content) throw new Error('DeepSeek 返回空内容');
    return content;
  } finally {
    clearTimeout(timer);
  }
}

route('GET', '/api/agent/messages', {}, ({ query, res }) => {
  const limit = Math.min(200, Math.max(1, Number(query.get('limit') || 50)));
  const rows = db.prepare('SELECT * FROM agent_messages ORDER BY id DESC LIMIT ?').all(limit).reverse();
  sendJson(res, 200, {
    messages: rows.map((m) => ({
      id: m.id, role: m.role, username: m.username, content: m.content, createdAt: m.created_at,
      meta: (() => { try { return JSON.parse(m.meta || '{}'); } catch { return {}; } })()
    }))
  });
});

route('POST', '/api/agent/chat', {}, async ({ session, body, req, res }) => {
  const question = String(body.question || '').trim();
  if (!question) return sendError(res, 400, '请输入问题');
  if (question.length > 500) return sendError(res, 400, '问题过长，请控制在 500 字以内');
  const last = agentLastAsk.get(session.userId) || 0;
  if (Date.now() - last < 1200) return sendError(res, 429, '提问过于频繁，请稍后再试');
  agentLastAsk.set(session.userId, Date.now());

  let result;
  let fallback = false;
  if (!systemState.aiOffline && aiConfigured) {
    try {
      const reply = await askDeepSeek(question, body.deviceId || null);
      systemState.aiDegraded = false;
      systemState.aiError = '';
      result = { reply, sources: ['DeepSeek 大模型', '实时环境数据', '作物阈值知识库'] };
    } catch (error) {
      fallback = true;
      const message = String(error.message || '');
      systemState.aiDegraded = true;
      if (/402|insufficient balance/i.test(message)) systemState.aiError = 'DeepSeek 账户余额不足';
      else if (/401|authentication/i.test(message)) systemState.aiError = 'DeepSeek 密钥无效';
      else systemState.aiError = 'DeepSeek 暂时不可用';
      console.error('[agent] DeepSeek 调用失败，回退本地规则:', message);
      result = buildAgentReply(question, body.deviceId || null);
    }
  } else {
    result = buildAgentReply(question, body.deviceId || null);
  }
  const now = new Date().toISOString();
  const insert = db.prepare('INSERT INTO agent_messages (user_id, username, role, content, meta, created_at) VALUES (?,?,?,?,?,?)');
  insert.run(session.userId, session.username, 'user', question, '{}', now);
  const meta = JSON.stringify({ sources: result.sources, mode: systemState.aiOffline ? 'LOCAL_RULE_MODE' : 'AI_MODE', model: fallback ? null : aiConfig.model, fallback });
  const info = insert.run(session.userId, 'AI 助手', 'assistant', result.reply, meta, new Date().toISOString());
  realtime.broadcast('agent_message', { id: Number(info.lastInsertRowid), role: 'assistant' });
  sendJson(res, 200, {
    reply: result.reply,
    sources: result.sources,
    mode: systemState.aiOffline ? 'LOCAL_RULE_MODE' : 'AI_MODE',
    aiConfigured,
    model: aiConfigured && !fallback ? aiConfig.model : null,
    fallback
  });
});

/* ---------------------------- 演示台 ---------------------------- */

route('POST', '/api/demo/simulate', { roles: ['ADMIN', 'FARMER'] }, async ({ body, res }) => {
  const cropType = String(body.cropType || '热带香蕉');
  const variety = body.variety ? String(body.variety) : null;
  const thresholds = cropThreshold(cropType, variety);
  const sensorData = {
    temperature: Number(body.temperature),
    humidity: Number(body.humidity),
    soilMoisture: Number(body.soilMoisture),
    light: Number(body.lightIntensity)
  };
  if (!Object.values(sensorData).every(Number.isFinite)) return sendError(res, 400, '演示参数不合法');
  const analysis = await analyzeCondition({
    sensorData, thresholds, cropType, variety,
    deviceId: body.deviceId || 'DEMO-CLASS', hasImageEvidence: false
  });
  const optimal = resolveOptimal(cropType, variety) || {};
  const crop = getCrop(cropType);
  sendJson(res, 200, {
    cropType,
    variety,
    category: crop?.category || '',
    note: crop?.note || '',
    thresholds,
    optimal,
    sensorData,
    level: analysis.level,
    advice: analysis.advice,
    confidenceScore: analysis.confidenceScore,
    reasons: analysis.reasons,
    reliable: analysis.reliable,
    needsReview: analysis.needsReview,
    local: analysis.local,
    ai: {
      level: analysis.level,
      advice: analysis.advice,
      confidenceScore: analysis.confidenceScore,
      reasons: analysis.reasons,
      reliable: analysis.reliable,
      needsReview: analysis.needsReview,
      mode: analysis.mode,
      latencyMs: analysis.latencyMs,
      error: analysis.error
    },
    mode: analysis.mode,
    simulated: true
  });
});

/* ---------------------------- AI 实时研判 ---------------------------- */

route('GET', '/api/ai/judge', {}, async ({ query, res }) => {
  const deviceId = String(query.get('deviceId') || '');
  const force = query.get('refresh') === '1';
  if (!deviceId) return sendError(res, 400, '缺少 deviceId');
  const cached = aiJudgeCache.get(deviceId);
  if (!force && cached && Date.now() - cached.at < 60000) return sendJson(res, 200, cached.data);
  const device = db.prepare('SELECT * FROM monitoring_devices WHERE device_id = ?').get(deviceId);
  if (!device) return sendError(res, 404, '监测点不存在');
  const sensor = simulator.latestSensors().find((s) => s.deviceId === deviceId);
  if (!sensor) return sendJson(res, 200, { deviceId, empty: true });
  const thresholds = cropThreshold(device.crop_type, device.variety);
  const analysis = await analyzeCondition({
    sensorData: { temperature: sensor.temp, humidity: sensor.humidity, soilMoisture: sensor.soilMoisture, light: sensor.light },
    thresholds, cropType: device.crop_type, variety: device.variety, deviceId
  });
  const data = {
    deviceId,
    deviceName: device.name,
    cropType: device.crop_type,
    variety: device.variety,
    sensor,
    ...analysis,
    judgedAt: new Date().toISOString()
  };
  aiJudgeCache.set(deviceId, { at: Date.now(), data });
  sendJson(res, 200, data);
});

route('POST', '/api/ai/feedback', {}, ({ session, body, req, res }) => {
  const action = ['accept', 'correct', 'reject'].includes(body.action) ? body.action : 'accept';
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO ai_feedback (device_id, crop_type, variety, level, advice, confidence, mode, action, note, username, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)
  `).run(body.deviceId || null, body.cropType || null, body.variety || null, body.level || null,
    body.advice || null, Number(body.confidence) || 0, body.mode || null, action,
    String(body.note || '').slice(0, 300), session.username, now);
  audit(session, 'AI 研判反馈', body.deviceId || 'demo', `${action} ${body.note || ''}`, req);
  sendJson(res, 200, { ok: true, action });
});

/* ---------------------------- 数据维护 ---------------------------- */

function listBackups() {
  try {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    return fs.readdirSync(BACKUP_DIR).filter((n) => n.endsWith('.db')).map((name) => {
      const stat = fs.statSync(path.join(BACKUP_DIR, name));
      return { name, size: stat.size, mtime: stat.mtime.toISOString() };
    }).sort((a, b) => (a.mtime < b.mtime ? 1 : -1));
  } catch { return []; }
}

route('GET', '/api/system/maintenance', { roles: ['ADMIN'] }, ({ res }) => {
  const backups = listBackups();
  sendJson(res, 200, {
    ...MAINTENANCE,
    backupDir: BACKUP_DIR,
    backups,
    lastBackupAt: backups[0]?.mtime || null
  });
});

route('POST', '/api/system/backup', { roles: ['ADMIN'] }, ({ session, req, res }) => {
  try {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+$/, '').replace('T', '-');
    const file = path.join(BACKUP_DIR, `agri-${stamp}.db`);
    db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
    const backups = listBackups();
    backups.slice(MAINTENANCE.backupKeep).forEach((b) => fs.rmSync(path.join(BACKUP_DIR, b.name), { force: true }));
    audit(session, '手动备份', 'database', file, req);
    sendJson(res, 200, { file, backups: listBackups().slice(0, MAINTENANCE.backupKeep) });
  } catch (error) {
    sendError(res, 500, `备份失败：${error.message}`);
  }
});

route('POST', '/api/system/cleanup', { roles: ['ADMIN'] }, ({ session, req, res }) => {
  const dayMs = 86400000;
  const cutoff = new Date(Date.now() - MAINTENANCE.retentionDays * dayMs).toISOString();
  const alertCutoff = new Date(Date.now() - MAINTENANCE.alertKeepDays * dayMs).toISOString();
  const env = db.prepare('DELETE FROM sensor_readings WHERE created_at < ?').run(cutoff);
  const alerts = db.prepare('DELETE FROM alerts WHERE created_at < ?').run(alertCutoff);
  const logs = db.prepare('DELETE FROM audit_logs WHERE created_at < ?').run(alertCutoff);
  audit(session, '数据清理', 'database', `env=${env.changes} alerts=${alerts.changes} audit=${logs.changes}`, req);
  sendJson(res, 200, { deleted: { envData: env.changes, alerts: alerts.changes, audit: logs.changes }, cutoff });
});

/* ---------------------------- 监测点管理 ---------------------------- */

route('POST', '/api/devices', { roles: ['ADMIN'] }, ({ session, body, req, res }) => {
  const id = String(body.deviceId || '').trim().toUpperCase();
  const name = String(body.name || '').trim();
  const zone = String(body.zone || '').trim();
  const cropType = String(body.cropType || '').trim();
  if (!id || !name || !zone || !cropType) return sendError(res, 400, '请填写完整监测点信息');
  if (db.prepare('SELECT 1 FROM monitoring_devices WHERE device_id = ?').get(id)) return sendError(res, 409, '设备编号已存在');
  db.prepare('INSERT INTO monitoring_devices (device_id, name, zone, crop_type, variety, status, last_seen, created_at) VALUES (?,?,?,?,?,?,?,?)')
    .run(id, name, zone, cropType, body.variety || null, 'online', new Date().toISOString(), new Date().toISOString());
  audit(session, '新增监测点', id, `${name} · ${cropType}`, req);
  realtime.broadcast('devices_update', {});
  sendJson(res, 200, { device: { id, name, zone, cropType, variety: body.variety || null, status: 'online' } });
});

route('PUT', '/api/devices/:id', { roles: ['ADMIN'] }, ({ session, params, body, req, res }) => {
  const existing = db.prepare('SELECT * FROM monitoring_devices WHERE device_id = ?').get(params.id);
  if (!existing) return sendError(res, 404, '监测点不存在');
  db.prepare('UPDATE monitoring_devices SET name = ?, zone = ?, crop_type = ?, variety = ? WHERE device_id = ?')
    .run(body.name || existing.name, body.zone || existing.zone, body.cropType || existing.crop_type,
      body.variety ?? existing.variety, params.id);
  audit(session, '编辑监测点', params.id, JSON.stringify(body), req);
  realtime.broadcast('devices_update', {});
  sendJson(res, 200, { ok: true });
});

route('DELETE', '/api/devices/:id', { roles: ['ADMIN'] }, ({ session, params, req, res }) => {
  const existing = db.prepare('SELECT * FROM monitoring_devices WHERE device_id = ?').get(params.id);
  if (!existing) return sendError(res, 404, '监测点不存在');
  db.prepare('DELETE FROM sensor_readings WHERE device_id = ?').run(params.id);
  db.prepare('DELETE FROM alerts WHERE device_id = ?').run(params.id);
  db.prepare('DELETE FROM monitoring_devices WHERE device_id = ?').run(params.id);
  audit(session, '删除监测点', params.id, existing.name, req);
  realtime.broadcast('devices_update', {});
  sendJson(res, 200, { ok: true });
});

/* ------------------------------------------------------------------ */
/* 静态资源与主入口                                                    */
/* ------------------------------------------------------------------ */

function serveStatic(req, res, pathname) {
  let rel = pathname;
  if (rel === '/') rel = '/index.html';
  const filePath = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff'
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(url.pathname);

  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-eval' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"
  );

  if (pathname.startsWith('/api/')) {
    const matched = matchRoute(req.method, pathname);
    if (!matched) return sendError(res, 404, '接口不存在');
    const { route: r, params } = matched;
    const session = auth.getSessionFromRequest(req);
    if (!r.options.public) {
      if (!session) return sendError(res, 401, '登录已过期，请重新登录');
      if (r.options.roles && !r.options.roles.includes(session.role)) {
        return sendError(res, 403, '无权访问该资源');
      }
    }
    try {
      const body = ['POST', 'PUT', 'PATCH'].includes(req.method) ? await readBody(req) : {};
      await r.handler({ req, res, session, params, body, query: url.searchParams });
    } catch (error) {
      console.error(`[api] ${req.method} ${pathname}`, error);
      if (!res.headersSent) sendError(res, error.statusCode || 500, error.message || '服务器内部错误');
    }
    return;
  }

  if (pathname === '/' || pathname === '/index.html') {
    const session = auth.getSessionFromRequest(req);
    if (!session) {
      res.writeHead(302, { Location: '/login.html' });
      return res.end();
    }
    return serveStatic(req, res, '/index.html');
  }

  if (pathname === '/login.html') {
    const session = auth.getSessionFromRequest(req);
    if (session) {
      res.writeHead(302, { Location: '/' });
      return res.end();
    }
    return serveStatic(req, res, '/login.html');
  }

  if (pathname === '/logout') {
    res.writeHead(302, { Location: '/login.html' });
    return res.end();
  }

  serveStatic(req, res, pathname);
});

realtime.attach(server);
iot.initMqtt();
simulator.start();

server.listen(PORT, HOST, () => {
  console.log(`智慧农业大棚管理平台已启动: http://${HOST}:${PORT}`);
  console.log(`数据库: data/agri.db · MQTT: ${iot.getMqttStatus().mode}`);
});
