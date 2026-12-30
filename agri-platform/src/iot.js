'use strict';

const { db } = require('./db');
const realtime = require('./realtime');

let mqttClient = null;
let mqttState = 'SIMULATED';
let mqttUrl = '';
const lastCommandAt = new Map();
const lastRuleAt = new Map();

const COMMAND_COOLDOWN_MS = 45 * 1000; // 同一设备同类指令 45s 防抖动
const RULE_COOLDOWN_MS = 120 * 1000;

function getMqttStatus() {
  return { mode: mqttState, broker: mqttUrl || '未配置（使用本地模拟总线）' };
}

function initMqtt() {
  mqttUrl = process.env.MQTT_URL || '';
  if (!mqttUrl) {
    mqttState = 'SIMULATED';
    return;
  }
  try {
    const mqtt = require('mqtt');
    mqttClient = mqtt.connect(mqttUrl, { connectTimeout: 4000, reconnectPeriod: 8000 });
    mqttClient.on('connect', () => {
      mqttState = 'CONNECTED';
      mqttClient.subscribe('agri/device/+/state');
      console.log(`[mqtt] 已连接 ${mqttUrl}`);
    });
    mqttClient.on('error', (error) => {
      mqttState = 'ERROR';
      console.warn('[mqtt] 连接异常，自动回退模拟总线：', error.message);
    });
    mqttClient.on('close', () => {
      if (mqttState === 'CONNECTED') mqttState = 'DISCONNECTED';
    });
    mqttClient.on('message', (topic, payload) => {
      const match = /^agri\/device\/([^/]+)\/state$/.exec(topic);
      if (!match) return;
      try {
        const state = JSON.parse(payload.toString());
        db.prepare('UPDATE iot_devices SET current_status = ?, last_heartbeat = ? WHERE device_id = ?')
          .run(JSON.stringify(state), new Date().toISOString(), match[1]);
        const device = getIotDevice(match[1]);
        if (device) realtime.broadcast('iot_update', { device });
      } catch { /* 忽略非法载荷 */ }
    });
  } catch (error) {
    mqttState = 'SIMULATED';
    console.warn('[mqtt] 模块不可用，使用模拟总线：', error.message);
  }
}

function parseDevice(row) {
  if (!row) return null;
  let status = {};
  try { status = JSON.parse(row.current_status || '{}'); } catch { status = {}; }
  return {
    deviceId: row.device_id,
    name: row.device_name,
    type: row.type,
    controlType: row.control_type,
    status,
    lastHeartbeat: row.last_heartbeat,
    plotId: row.plot_id,
    ownerId: row.owner_id,
    autoMode: !!row.auto_mode,
    online: row.last_heartbeat ? Date.now() - new Date(row.last_heartbeat).getTime() < 90000 : false
  };
}

function getIotDevice(deviceId) {
  return parseDevice(db.prepare('SELECT * FROM iot_devices WHERE device_id = ?').get(deviceId));
}

function listIotDevices() {
  return db.prepare('SELECT * FROM iot_devices ORDER BY device_id').all().map(parseDevice);
}

function computeNextStatus(device, command) {
  const current = { ...device.status };
  const action = String(command.action || '').toUpperCase();
  const value = Number(command.value);
  if (action === 'CLOSE' || action === 'OFF') {
    current.is_on = false;
    current.value = 0;
    return current;
  }
  if (action === 'OPEN' || action === 'ON') {
    current.is_on = true;
    current.value = 100;
    return current;
  }
  if (action === 'REVERSE') {
    current.direction = current.direction === 'reverse' ? 'forward' : 'reverse';
    current.is_on = true;
    current.value = 100;
    return current;
  }
  if (action === 'SET_PERCENT') {
    const pct = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
    current.value = pct;
    current.is_on = pct > 0;
    return current;
  }
  return current;
}

function publishToBus(deviceId, command, status) {
  const topic = `agri/device/${deviceId}/control`;
  const payload = JSON.stringify({ cmd: command.action, value: command.value, status, timestamp: Date.now() });
  if (mqttState === 'CONNECTED' && mqttClient) {
    mqttClient.publish(topic, payload, { qos: 1 }, (err) => {
      if (err) console.warn('[mqtt] 发布失败：', err.message);
    });
    return { simulated: false, topic };
  }
  console.log(`[mqtt:simulated] ${topic} <- ${payload}`);
  return { simulated: true, topic };
}

function applyCommand(deviceId, command, user, source = 'MANUAL', note = '') {
  const device = getIotDevice(deviceId);
  if (!device) {
    const error = new Error('设备不存在');
    error.statusCode = 404;
    throw error;
  }
  if (user && user.role === 'FARMER' && device.ownerId && device.ownerId !== user.userId) {
    const error = new Error('无权操作非负责区域的设备');
    error.statusCode = 403;
    throw error;
  }

  const action = String(command.action || '').toUpperCase();
  const key = `${deviceId}:${action}`;
  if (source === 'AUTO') {
    const last = lastRuleAt.get(key) || 0;
    if (Date.now() - last < RULE_COOLDOWN_MS) {
      return { skipped: true, reason: '自动化指令冷却中（防抖动）' };
    }
    lastRuleAt.set(key, Date.now());
  } else {
    const last = lastCommandAt.get(key) || 0;
    if (Date.now() - last < 1500) {
      return { skipped: true, reason: '操作过于频繁，请稍后再试' };
    }
    lastCommandAt.set(key, Date.now());
  }

  const nextStatus = computeNextStatus(device, command);
  const now = new Date().toISOString();
  db.prepare('UPDATE iot_devices SET current_status = ?, last_heartbeat = ? WHERE device_id = ?')
    .run(JSON.stringify(nextStatus), now, deviceId);
  db.prepare(
    'INSERT INTO device_commands (device_id, user_id, source, command, status, note, created_at) VALUES (?,?,?,?,?,?,?)'
  ).run(deviceId, user ? user.userId : null, source, JSON.stringify({ action, value: command.value }), 'SENT', note, now);

  const bus = publishToBus(deviceId, { action, value: command.value }, nextStatus);
  const updated = getIotDevice(deviceId);
  realtime.broadcast('iot_update', { device: updated, command: { action, value: command.value }, source });
  return { device: updated, command: { action, value: command.value }, source, simulated: bus.simulated, topic: bus.topic };
}

function parseRule(row) {
  if (!row) return null;
  let trigger = {};
  let action = {};
  try { trigger = JSON.parse(row.trigger_condition); } catch { trigger = {}; }
  try { action = JSON.parse(row.action_command); } catch { action = {}; }
  return {
    ruleId: row.rule_id,
    deviceId: row.device_id,
    name: row.name,
    trigger,
    action,
    isActive: !!row.is_active,
    lastTriggeredAt: row.last_triggered_at,
    createdAt: row.created_at
  };
}

function listRules() {
  return db.prepare('SELECT * FROM auto_rules ORDER BY rule_id').all().map(parseRule);
}

function compare(value, op, target) {
  switch (op) {
    case '>': return value > target;
    case '>=': return value >= target;
    case '<': return value < target;
    case '<=': return value <= target;
    case '==': return value === target;
    default: return false;
  }
}

function ruleMatchesState(device, action) {
  const status = device.status || {};
  const act = String(action.action || '').toUpperCase();
  if (act === 'CLOSE' || act === 'OFF') return status.is_on === false || status.value === 0;
  if (act === 'OPEN' || act === 'ON') return status.is_on === true && Number(status.value) >= 100;
  if (act === 'SET_PERCENT') return status.is_on === true && Number(status.value) === Number(action.value);
  return false;
}

function evaluateRules(readings) {
  const rules = listRules().filter((rule) => rule.isActive);
  const triggered = [];
  for (const rule of rules) {
    const condition = rule.trigger || {};
    const reading = readings[condition.deviceId];
    if (!reading) continue;
    const current = Number(reading[condition.sensor]);
    if (!Number.isFinite(current)) continue;
    if (!compare(current, condition.op, Number(condition.value))) continue;
    const device = getIotDevice(rule.deviceId);
    if (!device) continue;
    if (ruleMatchesState(device, rule.action)) continue;
    try {
      const result = applyCommand(rule.deviceId, rule.action, null, 'AUTO', `规则「${rule.name}」自动触发`);
      if (result && result.device) {
        db.prepare('UPDATE auto_rules SET last_triggered_at = ? WHERE rule_id = ?').run(new Date().toISOString(), rule.ruleId);
        realtime.broadcast('rule_triggered', {
          rule: { ...rule, lastTriggeredAt: new Date().toISOString() },
          reading: { deviceId: condition.deviceId, sensor: condition.sensor, value: current },
          device: result.device
        });
        triggered.push({ ruleId: rule.ruleId, deviceId: rule.deviceId, value: current });
      }
    } catch (error) {
      console.warn('[rules] 执行失败：', error.message);
    }
  }
  return triggered;
}

module.exports = {
  initMqtt,
  getMqttStatus,
  getIotDevice,
  listIotDevices,
  applyCommand,
  listRules,
  parseRule,
  evaluateRules
};
