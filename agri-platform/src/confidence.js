'use strict';

const { LEVEL_WEIGHT, evaluateRules } = require('./rules');

const DISEASE_KEYWORDS = ['病害', '虫害', '霉变', '叶霉', '霜霉', '枯萎', '炭疽'];
const COOLING_KEYWORDS = ['降温', '湿帘', '遮阳', '通风'];
const HEATING_KEYWORDS = ['升温', '加温', '保温'];

function adviceLength(advice) {
  // 中文场景下按“有效字符”长度衡量建议的具体程度（等价于英文的 word 数）
  return String(advice || '').replace(/[\s，。；、,.;:!?！？]/g, '').length;
}

/**
 * AI 输出可信度评估：防幻觉第二道闸门。
 * 与 analytics/ai_confidence_eval.py 逻辑保持一致。
 *
 * @param {{level:string, advice:string}} aiResult
 * @param {{temperature:number, humidity:number, soilMoisture:number, lightIntensity:number}} sensorData
 * @param {{hasImageEvidence?:boolean, thresholds?:object, validatesLevel?:boolean}} options
 */
function evaluateConfidence(aiResult, sensorData, options = {}) {
  const { hasImageEvidence = false, thresholds = null, validatesLevel = true } = options;
  const advice = String(aiResult?.advice || '');
  const level = aiResult?.level;
  let score = 100;
  const deductions = [];

  // 1. 逻辑矛盾：温度远未达临界却给出 CRITICAL
  if (level === 'CRITICAL' && sensorData.temperature < 30) {
    score -= 40;
    deductions.push('温度未达临界值（<30°C），但判定为严重异常');
  }

  // 2. 物理常识冲突：低温环境建议降温
  if (COOLING_KEYWORDS.some((kw) => advice.includes(kw)) && sensorData.temperature < 25) {
    score -= 30;
    deductions.push('当前温度低于 25°C，却建议降温/通风散热，存在常识矛盾');
  }
  if (HEATING_KEYWORDS.some((kw) => advice.includes(kw)) && sensorData.temperature > 32) {
    score -= 30;
    deductions.push('当前温度高于 32°C，却建议加温保温，存在常识矛盾');
  }

  // 3. 建议过于模糊，缺乏可操作性
  if (adviceLength(advice) < 6) {
    score -= 20;
    deductions.push('建议内容过简，缺乏可操作性');
  }

  // 4. 无证据推断病虫害（高风险幻觉）
  const diseaseMention = DISEASE_KEYWORDS.some((kw) => advice.includes(kw));
  const negated = /不诊断|无图像|未见|排除|无症状|不构成|不推断/.test(advice);
  if (diseaseMention && !negated && !hasImageEvidence) {
    score -= 50;
    deductions.push('无图像证据即推断病虫害，判定为高风险幻觉');
  }

  // 5. 等级与实测数据不一致：数据全部处于阈值内却判定异常
  if (validatesLevel && thresholds && LEVEL_WEIGHT[level] > 0) {
    const rules = evaluateRules(sensorData, thresholds);
    if (rules.level === 'NORMAL') {
      score -= 25;
      deductions.push('全部实测参数处于阈值区间内，但 AI 判定为异常，存在过度预警');
    }
  }

  // 6. 超长/夹带无关内容（提示词注入或跑题）
  if (advice.length > 240) {
    score -= 10;
    deductions.push('建议内容明显冗长，可能存在跑题或注入风险');
  }

  score = Math.max(0, Math.min(100, score));
  return {
    confidenceScore: score,
    reasons: deductions,
    reliable: score >= 70
  };
}

module.exports = { evaluateConfidence, DISEASE_KEYWORDS, COOLING_KEYWORDS, HEATING_KEYWORDS };
