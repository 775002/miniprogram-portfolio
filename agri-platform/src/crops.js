'use strict';

/**
 * 海南热带作物「作物 → 品种」两级环境参数库（固定知识数据）。
 * - threshold：规则引擎使用的安全阈值（作物级默认，品种可覆盖）
 * - optimal：农艺推荐的最佳区间（品种可覆盖）
 * 数据为热带设施栽培的通用农艺参考，实际生产应结合生育期与土壤条件微调。
 */
const CROP_CATALOG = [
  {
    cropType: '热带香蕉',
    category: '果树',
    threshold: { tempMin: 20, tempMax: 35, humidityMin: 40, humidityMax: 90, soilMoistureMin: 30, lightThreshold: 800 },
    optimal: { tempMin: 24, tempMax: 30, humidityMin: 60, humidityMax: 85, soilMoistureMin: 65, lightMin: 15000 },
    note: '抽蕾期低于 15℃ 易出现青皮，高于 35℃ 易日灼；成熟前适当控水可提高糖度。',
    varieties: [
      { name: '巴西蕉' },
      {
        name: '皇帝蕉',
        threshold: { tempMin: 21, tempMax: 34, humidityMin: 45, humidityMax: 92 },
        optimal: { tempMin: 23, tempMax: 29, humidityMin: 65, humidityMax: 88, soilMoistureMin: 68 }
      },
      { name: '威廉斯蕉' }
    ]
  },
  {
    cropType: '芒果',
    category: '果树',
    threshold: { tempMin: 22, tempMax: 36, humidityMin: 40, humidityMax: 85, soilMoistureMin: 28, lightThreshold: 1000 },
    optimal: { tempMin: 25, tempMax: 30, humidityMin: 50, humidityMax: 75, soilMoistureMin: 55, lightMin: 30000 },
    note: '花期忌低温阴雨，湿度高于 85% 易诱发炭疽病；果实膨大期需水增加。',
    varieties: [
      { name: '台农一号', threshold: { tempMin: 23, tempMax: 35 }, optimal: { tempMin: 24, tempMax: 30 } },
      { name: '贵妃芒', optimal: { tempMin: 25, tempMax: 31, humidityMin: 55, humidityMax: 78 } },
      { name: '金煌芒', threshold: { tempMin: 24, tempMax: 37 }, optimal: { tempMin: 25, tempMax: 32, soilMoistureMin: 60 } }
    ]
  },
  {
    cropType: '海南莲雾',
    category: '果树',
    threshold: { tempMin: 20, tempMax: 33, humidityMin: 55, humidityMax: 90, soilMoistureMin: 40, lightThreshold: 1500 },
    optimal: { tempMin: 25, tempMax: 30, humidityMin: 70, humidityMax: 85, soilMoistureMin: 60, lightMin: 25000 },
    note: '花果期忌强风与积水，湿度高于 90% 易发炭疽病；低于 12℃ 易落花落果，成熟前适度控水可提升甜度。',
    varieties: [
      { name: '黑珍珠', threshold: { tempMin: 21, tempMax: 32 }, optimal: { tempMin: 25, tempMax: 30, humidityMin: 70, humidityMax: 88, soilMoistureMin: 60 } },
      { name: '黑金刚', optimal: { tempMin: 26, tempMax: 31, soilMoistureMin: 58 } },
      { name: '泰国红钻石', threshold: { tempMin: 22, tempMax: 34 }, optimal: { tempMin: 25, tempMax: 31, lightMin: 28000 } }
    ]
  },
  {
    cropType: '妃子笑荔枝',
    category: '果树',
    threshold: { tempMin: 18, tempMax: 35, humidityMin: 45, humidityMax: 90, soilMoistureMin: 30, lightThreshold: 1000 },
    optimal: { tempMin: 23, tempMax: 29, humidityMin: 60, humidityMax: 80, soilMoistureMin: 55, lightMin: 25000 },
    note: '花芽分化需 15–20℃ 低温诱导；果实成熟期水分骤变易裂果。',
    varieties: [
      { name: '妃子笑', threshold: { tempMin: 20, tempMax: 34 }, optimal: { tempMin: 22, tempMax: 28, humidityMin: 65, humidityMax: 85 } },
      { name: '白糖罂', threshold: { tempMin: 21, tempMax: 36 }, optimal: { tempMin: 24, tempMax: 30, humidityMin: 55, humidityMax: 75 } }
    ]
  },
  {
    cropType: '龙眼',
    category: '果树',
    threshold: { tempMin: 18, tempMax: 35, humidityMin: 45, humidityMax: 90, soilMoistureMin: 30, lightThreshold: 1000 },
    optimal: { tempMin: 24, tempMax: 30, humidityMin: 60, humidityMax: 80, soilMoistureMin: 55, lightMin: 25000 },
    note: '花期怕阴雨，果实发育期喜充足光照，采前控水减少裂果。',
    varieties: [{ name: '石硖' }, { name: '储良', optimal: { tempMin: 25, tempMax: 31 } }]
  },
  {
    cropType: '菠萝',
    category: '果树',
    threshold: { tempMin: 18, tempMax: 35, humidityMin: 50, humidityMax: 90, soilMoistureMin: 25, lightThreshold: 1500 },
    optimal: { tempMin: 24, tempMax: 30, humidityMin: 60, humidityMax: 80, soilMoistureMin: 50, lightMin: 30000 },
    note: '耐旱怕涝，果实成熟期适当控水提高糖度。',
    varieties: [{ name: '巴厘' }, { name: '台农 17 号', optimal: { tempMin: 25, tempMax: 31, soilMoistureMin: 55 } }]
  },
  {
    cropType: '火龙果',
    category: '果树',
    threshold: { tempMin: 15, tempMax: 38, humidityMin: 40, humidityMax: 90, soilMoistureMin: 20, lightThreshold: 2000 },
    optimal: { tempMin: 25, tempMax: 32, humidityMin: 55, humidityMax: 80, soilMoistureMin: 45, lightMin: 35000 },
    note: '耐旱怕涝，花期夜间温度低于 20℃ 会影响授粉坐果。',
    varieties: [
      { name: '红心火龙果', optimal: { soilMoistureMin: 45 } },
      { name: '白心火龙果', optimal: { tempMin: 24, tempMax: 31, soilMoistureMin: 50 } }
    ]
  },
  {
    cropType: '槟榔',
    category: '经济作物',
    threshold: { tempMin: 18, tempMax: 35, humidityMin: 50, humidityMax: 95, soilMoistureMin: 35, lightThreshold: 800 },
    optimal: { tempMin: 24, tempMax: 28, humidityMin: 70, humidityMax: 85, soilMoistureMin: 60, lightMin: 12000 },
    note: '喜高温多湿，忌积水，台风季注意防倒伏。',
    varieties: [{ name: '海南本地种' }]
  },
  {
    cropType: '天然橡胶',
    category: '经济作物',
    threshold: { tempMin: 18, tempMax: 34, humidityMin: 60, humidityMax: 95, soilMoistureMin: 35, lightThreshold: 1000 },
    optimal: { tempMin: 25, tempMax: 30, humidityMin: 75, humidityMax: 90, soilMoistureMin: 60, lightMin: 20000 },
    note: '割胶期湿度高利于排胶，气温低于 15℃ 应停割。',
    varieties: [{ name: '热研 7-33-97' }, { name: 'PR107', optimal: { tempMin: 24, tempMax: 29 } }]
  },
  {
    cropType: '椰子',
    category: '经济作物',
    threshold: { tempMin: 20, tempMax: 36, humidityMin: 60, humidityMax: 95, soilMoistureMin: 30, lightThreshold: 2000 },
    optimal: { tempMin: 26, tempMax: 32, humidityMin: 70, humidityMax: 90, soilMoistureMin: 55, lightMin: 40000 },
    note: '耐盐耐旱，果实发育需充足光照与水分。',
    varieties: [{ name: '海南高种' }, { name: '文椰 2 号', optimal: { tempMin: 25, tempMax: 31 } }]
  },
  {
    cropType: '胡椒',
    category: '经济作物',
    threshold: { tempMin: 18, tempMax: 33, humidityMin: 60, humidityMax: 95, soilMoistureMin: 35, lightThreshold: 800 },
    optimal: { tempMin: 24, tempMax: 28, humidityMin: 70, humidityMax: 90, soilMoistureMin: 60, lightMin: 15000 },
    note: '根系怕涝，雨季必须排水；幼苗期忌强光直射。',
    varieties: [{ name: '大叶种' }]
  },
  {
    cropType: '豇豆',
    category: '冬季瓜菜',
    threshold: { tempMin: 15, tempMax: 32, humidityMin: 45, humidityMax: 90, soilMoistureMin: 30, lightThreshold: 1000 },
    optimal: { tempMin: 20, tempMax: 28, humidityMin: 60, humidityMax: 80, soilMoistureMin: 55, lightMin: 20000 },
    note: '花期湿度过高易落花，注意通风排湿。',
    varieties: [{ name: '之豇 28-2' }, { name: '特长豇豆', optimal: { tempMin: 20, tempMax: 29 } }]
  },
  {
    cropType: '辣椒',
    category: '冬季瓜菜',
    threshold: { tempMin: 16, tempMax: 32, humidityMin: 45, humidityMax: 90, soilMoistureMin: 30, lightThreshold: 1000 },
    optimal: { tempMin: 22, tempMax: 28, humidityMin: 60, humidityMax: 80, soilMoistureMin: 55, lightMin: 25000 },
    note: '高温高湿易发疫病，坐果期保持通风降湿。',
    varieties: [
      { name: '泡椒' },
      { name: '线椒', threshold: { tempMin: 17, tempMax: 33 }, optimal: { tempMin: 23, tempMax: 30 } }
    ]
  },
  {
    cropType: '热带苗木',
    category: '育苗',
    threshold: { tempMin: 18, tempMax: 32, humidityMin: 45, humidityMax: 88, soilMoistureMin: 32, lightThreshold: 1200 },
    optimal: { tempMin: 22, tempMax: 28, humidityMin: 55, humidityMax: 80, soilMoistureMin: 55, lightMin: 15000 },
    note: '幼苗忌强光暴晒，移栽后保持较高空气湿度促进缓苗。',
    varieties: [
      { name: '椰子苗' },
      { name: '槟榔苗', optimal: { tempMin: 23, tempMax: 29 } },
      { name: '绿化苗木', threshold: { tempMin: 17, tempMax: 33 }, optimal: { tempMin: 20, tempMax: 28 } }
    ]
  },
  {
    cropType: '樱桃番茄',
    category: '茄果类',
    threshold: { tempMin: 16, tempMax: 32, humidityMin: 45, humidityMax: 85, soilMoistureMin: 35, lightThreshold: 3000 },
    optimal: { tempMin: 22, tempMax: 28, humidityMin: 60, humidityMax: 80, soilMoistureMin: 55, lightMin: 25000 },
    note: '坐果期保持昼夜温差 8–10℃，湿度高于 85% 易发灰霉病；转色期适当控水提糖。',
    varieties: [
      { name: '千禧', optimal: { tempMin: 23, tempMax: 29, soilMoistureMin: 58 } },
      { name: '釜山 88', threshold: { tempMin: 17, tempMax: 33 }, optimal: { tempMin: 22, tempMax: 29 } }
    ]
  },
  {
    cropType: '红颜草莓',
    category: '浆果类',
    threshold: { tempMin: 12, tempMax: 28, humidityMin: 50, humidityMax: 85, soilMoistureMin: 40, lightThreshold: 5000 },
    optimal: { tempMin: 18, tempMax: 24, humidityMin: 60, humidityMax: 80, soilMoistureMin: 55, lightMin: 20000 },
    note: '花期湿度高于 85% 影响授粉，易发白粉病；夜间温度低于 8℃ 需保温。',
    varieties: [
      { name: '红颜', optimal: { tempMin: 18, tempMax: 24, soilMoistureMin: 58 } },
      { name: '章姬', threshold: { tempMin: 13, tempMax: 27 }, optimal: { tempMin: 17, tempMax: 23 } }
    ]
  },
  {
    cropType: '奶油生菜',
    category: '叶菜类',
    threshold: { tempMin: 8, tempMax: 25, humidityMin: 55, humidityMax: 90, soilMoistureMin: 45, lightThreshold: 2500 },
    optimal: { tempMin: 15, tempMax: 22, humidityMin: 65, humidityMax: 85, soilMoistureMin: 60, lightMin: 12000 },
    note: '水培需保持营养液 EC 1.2–1.8；高温易抽薹，夏季需遮阳降温。',
    varieties: [
      { name: '奶油生菜', optimal: { tempMin: 15, tempMax: 22, soilMoistureMin: 62 } },
      { name: '罗马生菜', threshold: { tempMin: 9, tempMax: 26 }, optimal: { tempMin: 16, tempMax: 23 } }
    ]
  }
];

function findCrop(cropType) {
  return CROP_CATALOG.find((item) => item.cropType === cropType) || null;
}

function findVariety(crop, variety) {
  if (!crop || !variety) return null;
  return (crop.varieties || []).find((item) => item.name === variety) || null;
}

/** 解析作物 + 品种的生效阈值（品种覆盖作物默认值） */
function resolveThresholds(cropType, variety) {
  const crop = findCrop(cropType);
  if (!crop) return null;
  const item = findVariety(crop, variety);
  return {
    cropType: crop.cropType,
    variety: item ? item.name : null,
    ...crop.threshold,
    ...(item?.threshold || {})
  };
}

/** 解析作物 + 品种的最佳参数（品种覆盖作物默认值） */
function resolveOptimal(cropType, variety) {
  const crop = findCrop(cropType);
  if (!crop) return null;
  const item = findVariety(crop, variety);
  return {
    ...crop.optimal,
    ...(item?.optimal || {})
  };
}

const THRESHOLD_SEEDS = CROP_CATALOG.map((crop) => ({
  crop: crop.cropType,
  tempMax: crop.threshold.tempMax,
  tempMin: crop.threshold.tempMin,
  humidityMin: crop.threshold.humidityMin,
  humidityMax: crop.threshold.humidityMax,
  soilMin: crop.threshold.soilMoistureMin,
  light: crop.threshold.lightThreshold
}));

const VARIETY_THRESHOLD_SEEDS = [];
for (const crop of CROP_CATALOG) {
  for (const item of crop.varieties || []) {
    const merged = resolveThresholds(crop.cropType, item.name);
    VARIETY_THRESHOLD_SEEDS.push({
      crop: crop.cropType,
      variety: item.name,
      tempMax: merged.tempMax,
      tempMin: merged.tempMin,
      humidityMin: merged.humidityMin,
      humidityMax: merged.humidityMax,
      soilMin: merged.soilMoistureMin,
      light: merged.lightThreshold,
      // pinned=1 表示品种在参数库中单独定义了阈值，不随作物级修改联动
      pinned: item.threshold ? 1 : 0
    });
  }
}

/** 对外序列化：varieties 保留品种名数组，varietyDetails 提供品种级最佳参数 */
function listCrops() {
  return CROP_CATALOG.map((crop) => ({
    cropType: crop.cropType,
    category: crop.category,
    note: crop.note,
    threshold: { ...crop.threshold },
    optimal: { ...crop.optimal },
    varieties: (crop.varieties || []).map((item) => item.name),
    varietyDetails: (crop.varieties || []).map((item) => ({
      name: item.name,
      threshold: resolveThresholds(crop.cropType, item.name),
      optimal: resolveOptimal(crop.cropType, item.name)
    }))
  }));
}

function getCrop(cropType) {
  return findCrop(cropType);
}

/** 从问题文本中匹配作物或品种，用于问答时注入最佳参数 */
function matchCrops(text, limit = 2) {
  const value = String(text || '');
  if (!value) return [];
  const matched = CROP_CATALOG.filter(
    (crop) => value.includes(crop.cropType)
      || (crop.varieties || []).some((item) => value.includes(item.name))
  );
  return matched.slice(0, limit);
}

module.exports = {
  CROP_CATALOG,
  THRESHOLD_SEEDS,
  VARIETY_THRESHOLD_SEEDS,
  listCrops,
  getCrop,
  resolveThresholds,
  resolveOptimal,
  matchCrops
};
