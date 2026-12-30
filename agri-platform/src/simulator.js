'use strict';

const { db } = require('./db');
const realtime = require('./realtime');
const iot = require('./iot');

const BASE = {
  'GH-A-01': { temp: 26, humidity: 66, soilMoisture: 47, light: 14000 },
  'GH-B-01': { temp: 24, humidity: 60, soilMoisture: 42, light: 12000 },
  'GH-C-01': { temp: 21, humidity: 70, soilMoisture: 52, light: 9000 },
  'GH-D-01': { temp: 19, humidity: 72, soilMoisture: 55, light: 7000 }
};

const state = {
  enabled: true,
  timer: null,
  current: {}
};

const ALERT_TTL_MS = 10 * 60 * 1000;

function thresholdOf(cropType) {
  return db.prepare('SELECT * FROM crop_thresholds WHERE crop_type = ?').get(cropType);
}

function latestReading(deviceId) {
  return db.prepare('SELECT * FROM sensor_readings WHERE device_id = ? ORDER BY created_at DESC LIMIT 1').get(deviceId);
}

function parseSensor(row) {
  if (!row) return null;
  return {
    deviceId: row.device_id,
    temp: row.temp,
    humidity: row.humidity,
    soilMoisture: row.soil_moisture,
    light: row.light,
    createdAt: row.created_at
  };
}

function latestSensors() {
  const rows = db.prepare(`
    SELECT r.* FROM sensor_readings r
    JOIN (SELECT device_id, MAX(created_at) AS ts FROM sensor_readings GROUP BY device_id) m
      ON r.device_id = m.device_id AND r.created_at = m.ts
    ORDER BY r.device_id
  `).all();
  return rows.map(parseSensor);
}

function buildAdvice(device, sensor, threshold) {
  if (!threshold) return null;
  let level = null;
  const advices = [];
  if (sensor.temp > threshold.temp_max) {
    level = sensor.temp > threshold.temp_max + 3 ? 'CRITICAL' : 'WARNING';
    advices.push(`棚内温度 ${sensor.temp}°C 超过上限 ${threshold.temp_max}°C，建议开启通风并检查遮阳网`);
  } else if (sensor.temp < threshold.temp_min) {
    level = sensor.temp < threshold.temp_min - 3 ? 'CRITICAL' : 'WARNING';
    advices.push(`棚内温度 ${sensor.temp}°C 低于下限 ${threshold.temp_min}°C，建议开启保温`);
  }
  if (sensor.humidity < threshold.humidity_min) {
    level = level || 'WARNING';
    advices.push(`空气湿度 ${sensor.humidity}% 低于下限 ${threshold.humidity_min}%，建议喷雾加湿`);
  } else if (sensor.humidity > threshold.humidity_max) {
    level = level || 'WARNING';
    advices.push(`空气湿度 ${sensor.humidity}% 高于上限 ${threshold.humidity_max}%，建议排湿通风`);
  }
  if (sensor.soilMoisture < threshold.soil_moisture_min) {
    level = sensor.soilMoisture < threshold.soil_moisture_min - 10 ? 'CRITICAL' : (level || 'WARNING');
    advices.push(`土壤墒情 ${sensor.soilMoisture}% 低于下限 ${threshold.soil_moisture_min}%，建议启动滴灌`);
  }
  if (sensor.light < threshold.light_threshold) {
    level = level || 'WARNING';
    advices.push(`光照 ${Math.round(sensor.light)} lux 低于光补偿点 ${threshold.light_threshold} lux，建议补光`);
  }
  if (!level) return null;
  return { level, advice: `${device.name}：${advices.join('；')}。` };
}

function recentPendingAlert(deviceId) {
  return db.prepare(
    "SELECT * FROM alerts WHERE device_id = ? AND status = 'pending' AND created_at > ? ORDER BY created_at DESC LIMIT 1"
  ).get(deviceId, new Date(Date.now() - ALERT_TTL_MS).toISOString());
}

function tick() {
  if (!state.enabled) return;
  const devices = db.prepare('SELECT * FROM monitoring_devices WHERE status = ?').all('online');
  const now = new Date().toISOString();
  const readingsForRules = {};

  for (const device of devices) {
    const base = BASE[device.device_id] || { temp: 24, humidity: 65, soilMoisture: 45, light: 10000 };
    const prev = state.current[device.device_id] || latestReading(device.device_id) || {
      temp: base.temp, humidity: base.humidity, soil_moisture: base.soilMoisture, light: base.light
    };
    const drift = (value, span, min, max) =>
      Math.min(max, Math.max(min, value + (Math.random() - 0.5) * span));
    const hour = new Date().getHours();
    const daylight = hour >= 7 && hour <= 18 ? Math.sin((hour - 7) / 11 * Math.PI) : 0.05;
    const sensor = {
      deviceId: device.device_id,
      temp: +drift(Number(prev.temp), 0.6, 5, 45).toFixed(1),
      humidity: Math.round(drift(Number(prev.humidity), 1.6, 20, 99)),
      soilMoisture: Math.round(drift(Number(prev.soil_moisture), 0.8, 10, 95)),
      light: Math.round(Math.max(150, drift(Number(prev.light), 2200, 150, 90000) * 0.72 + base.light * daylight * 0.9)),
      createdAt: now
    };
    state.current[device.device_id] = {
      temp: sensor.temp, humidity: sensor.humidity, soil_moisture: sensor.soilMoisture, light: sensor.light
    };
    db.prepare('INSERT INTO sensor_readings (device_id, temp, humidity, soil_moisture, light, created_at) VALUES (?,?,?,?,?,?)')
      .run(sensor.deviceId, sensor.temp, sensor.humidity, sensor.soilMoisture, sensor.light, now);
    db.prepare('UPDATE monitoring_devices SET last_seen = ?, status = ? WHERE device_id = ?').run(now, 'online', device.device_id);

    readingsForRules[device.device_id] = {
      temp: sensor.temp, humidity: sensor.humidity, soilMoisture: sensor.soilMoisture, light: sensor.light
    };

    const verdict = buildAdvice(device, sensor, thresholdOf(device.crop_type));
    let alertPayload = null;
    if (verdict && !recentPendingAlert(device.device_id)) {
      const result = db.prepare(
        'INSERT INTO alerts (device_id, level, advice, status, needs_review, created_at) VALUES (?,?,?,?,?,?)'
      ).run(device.device_id, verdict.level, verdict.advice, 'pending', verdict.level === 'CRITICAL' ? 1 : 0, now);
      alertPayload = {
        id: Number(result.lastInsertRowid),
        deviceId: device.device_id,
        deviceName: device.name,
        level: verdict.level,
        advice: verdict.advice,
        status: 'pending',
        needsReview: verdict.level === 'CRITICAL',
        createdAt: now
      };
      realtime.broadcast('new_alert', alertPayload);
    }

    realtime.broadcast('sensor_update', {
      sensor: { ...sensor, deviceName: device.name },
      device: {
        id: device.device_id,
        name: device.name,
        zone: device.zone,
        cropType: device.crop_type,
        status: 'online',
        lastSeen: now,
        latest: sensor
      },
      alert: alertPayload
    });
  }

  try {
    db.prepare('UPDATE iot_devices SET last_heartbeat = ?').run(now);
    iot.evaluateRules(readingsForRules);
  } catch (error) {
    console.warn('[simulator] 规则引擎执行异常：', error.message);
  }
}

function start() {
  if (state.timer) return;
  tick();
  state.timer = setInterval(tick, 5000);
  state.timer.unref();
}

function setEnabled(enabled) {
  state.enabled = Boolean(enabled);
  if (state.enabled) tick();
  realtime.broadcast('system_update', { simulatorEnabled: state.enabled });
  return state.enabled;
}

function isEnabled() {
  return state.enabled;
}

module.exports = {
  start,
  setEnabled,
  isEnabled,
  latestSensors,
  latestReading,
  parseSensor,
  thresholdOf,
  state
};
