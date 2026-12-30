'use strict';

const DEFAULTS = {
  cropType: '热带香蕉',
  tempMax: 35,
  tempMin: 20,
  humidityMin: 40,
  humidityMax: 90,
  soilMoistureMin: 30,
  lightThreshold: 800
};

const LEVEL_WEIGHT = { NORMAL: 0, WARNING: 1, CRITICAL: 2 };

/**
 * 将数据库行 / 默认值统一为规则引擎使用的阈值对象
 */
function mapThresholds(row) {
  if (!row) return { ...DEFAULTS };
  return {
    cropType: row.crop_type,
    tempMax: Number(row.temp_max),
    tempMin: Number(row.temp_min),
    humidityMin: Number(row.humidity_min),
    humidityMax: Number(row.humidity_max),
    soilMoistureMin: Number(row.soil_moisture_min),
    lightThreshold: Number(row.light_threshold)
  };
}

/**
 * 本地规则引擎：这是断网/大模型熔断时的兜底决策路径，
 * 同时也是 AI 输出的可信度交叉校验基线。
 */
function evaluateRules(data, thresholds = DEFAULTS) {
  const issues = [];
  const push = (level, code, advice) => issues.push({ level, code, advice });

  if (data.temperature >= thresholds.tempMax + 3) {
    push('CRITICAL', 'EXTREME_HEAT', '棚内温度已超过临界值，立即开启湿帘风机与外遮阳网，必要时启动喷雾降温');
  } else if (data.temperature > thresholds.tempMax) {
    push('WARNING', 'HIGH_TEMP', '温度偏高，建议开启顶部通风口并展开遮阳网');
  } else if (data.temperature < thresholds.tempMin) {
    push('WARNING', 'LOW_TEMP', '温度低于适宜区间，建议关闭通风口并开启保温幕');
  }

  if (data.humidity < thresholds.humidityMin) {
    push('WARNING', 'LOW_HUMIDITY', '空气湿度过低，建议启动喷雾系统并适当减少通风');
  } else if (data.humidity > thresholds.humidityMax) {
    push('WARNING', 'HIGH_HUMIDITY', '湿度过高，建议加强通风排湿以抑制病害滋生');
  }

  if (data.soilMoisture < thresholds.soilMoistureMin) {
    push('WARNING', 'LOW_SOIL', '土壤墒情不足，建议启动滴灌系统补水');
  }

  if (data.light < thresholds.lightThreshold) {
    push('WARNING', 'LOW_LIGHT', '光照强度不足，建议补光或调整遮阳网开合度');
  }

  const level = issues.reduce(
    (acc, issue) => (LEVEL_WEIGHT[issue.level] > LEVEL_WEIGHT[acc] ? issue.level : acc),
    'NORMAL'
  );

  const advice = issues.length ? issues.map((issue) => issue.advice).join('；') : '环境参数处于适宜区间，保持当前管理策略';

  return {
    level,
    advice,
    issues,
    triggers: issues.map((issue) => issue.code),
    mode: 'LOCAL_RULE_MODE'
  };
}

module.exports = { DEFAULTS, LEVEL_WEIGHT, mapThresholds, evaluateRules };
