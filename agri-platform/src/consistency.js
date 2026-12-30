'use strict';

const ISSUE_PENALTY = 25;
const MAX_PENALTY = 50;
const NUM_PATTERN = /(-?\d+(?:\.\d+)?)\s*(℃|°C|度|%)/g;

function contextOf(text, index, span = 10) {
  return text.slice(Math.max(0, index - span), Math.min(text.length, index + span));
}

function boundsHint(thresholds) {
  return `本作物适宜温度 ${thresholds.tempMin}–${thresholds.tempMax}℃、湿度 ${thresholds.humidityMin}–${thresholds.humidityMax}%、土壤墒情≥${thresholds.soilMoistureMin}%`;
}

/**
 * AI 建议数值一致性校验（防幻觉第三道闸门）。
 * 提取建议中与温度 / 湿度 / 墒情相关的数值，与当前作物（品种）阈值比对：
 * - 明显偏离时扣减可信度（每题 25 分，最多 50 分）；
 * - 追加“数值校正”说明，明确以阈值配置为准，不直接篡改原文，便于追溯。
 */
function checkAdviceConsistency(advice, thresholds) {
  const text = String(advice || '');
  if (!text || !thresholds) return { penalty: 0, issues: [], advice: text };

  const issues = [];
  const seen = new Set();
  const push = (key, message) => {
    if (seen.has(key)) return;
    seen.add(key);
    issues.push(message);
  };

  NUM_PATTERN.lastIndex = 0;
  let match;
  while ((match = NUM_PATTERN.exec(text)) !== null) {
    const value = Number(match[1]);
    const unit = match[2] || '';
    if (!Number.isFinite(value)) continue;
    const context = contextOf(text, match.index, 14);
    // 只校验带“目标/调节”语义的数值，引用实测值（如“当前 49℃”）不扣分
    const isTarget = /建议|保持|控制|设为|调整|降至|升至|提高|降低|维持|不低于|不超过|加湿至|补水至|降至|升至/.test(context);
    if (!isTarget) continue;

    if (unit === '℃' || unit === '°C' || unit === '度') {
      if (value < thresholds.tempMin - 2 || value > thresholds.tempMax + 2) {
        push(`temp:${value}`, `建议温度 ${value}℃ 超出作物适宜区间 ${thresholds.tempMin}–${thresholds.tempMax}℃`);
      }
      continue;
    }

    if (/墒情|土壤|含水/.test(context)) {
      if (value < thresholds.soilMoistureMin - 8) {
        push(`soil:${value}`, `建议墒情 ${value}% 明显低于下限 ${thresholds.soilMoistureMin}%`);
      }
    } else if (/湿/.test(context)) {
      if (value < thresholds.humidityMin - 8 || value > thresholds.humidityMax + 8) {
        push(`humidity:${value}`, `建议湿度 ${value}% 超出适宜区间 ${thresholds.humidityMin}–${thresholds.humidityMax}%`);
      }
    }
  }

  const penalty = Math.min(MAX_PENALTY, issues.length * ISSUE_PENALTY);
  const adjusted = issues.length
    ? `${text}\n\n（数值校正：${boundsHint(thresholds)}，请以该区间为准。）`
    : text;
  return { penalty, issues, advice: adjusted };
}

module.exports = { checkAdviceConsistency };
