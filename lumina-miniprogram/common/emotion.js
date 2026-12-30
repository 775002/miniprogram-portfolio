/**
 * common/emotion.js · 色彩 → 情绪分析
 * 根据画面主色算出冷暖倾向与明度，给出治愈寄语、情绪画签与推荐场景。
 */
var util = require('./util.js');
var data = require('./data.js');

var ALL_COLORS = data.CHINA.concat(data.MORANDI);

function nearestName(hex) {
  var h = util.hexToHsl(hex);
  var best = null, bestD = 999;
  for (var i = 0; i < ALL_COLORS.length; i++) {
    var o = util.hexToHsl(ALL_COLORS[i].hex);
    var dh = Math.abs(h.h - o.h);
    if (dh > 180) dh = 360 - dh;
    var d = dh / 180 * 1.5 + Math.abs(h.l - o.l) * 1.2 + Math.abs(h.s - o.s) * 0.5;
    if (d < bestD) { bestD = d; best = ALL_COLORS[i]; }
  }
  return best ? best.name : '月白';
}

/** 单色冷暖：暖色 +1，冷色 -1，中间 0 */
function hueWarm(h) {
  if (h <= 70 || h >= 325) return 1;
  if (h >= 160 && h <= 290) return -1;
  return 0;
}

function warmthOf(colors) {
  if (!colors || !colors.length) return 0;
  var sum = 0, w = 0;
  for (var i = 0; i < colors.length; i++) {
    var c = util.hexToHsl(colors[i]);
    var sat = util.clamp(c.s * 1.8, 0.25, 1);
    sum += hueWarm(c.h) * sat;
    w += 1;
  }
  return sum / w;
}

function lightOf(colors) {
  if (!colors || !colors.length) return 0.6;
  var sum = 0;
  for (var i = 0; i < colors.length; i++) sum += util.hexToHsl(colors[i]).l;
  return sum / colors.length;
}

/**
 * @param {Object} input { colors: [hex...], warmth?: -1~1, light?: 0~1, seed?: number }
 */
function analyze(input) {
  input = input || {};
  var colors = input.colors || [];
  var warmth = typeof input.warmth === 'number' ? input.warmth : warmthOf(colors);
  var light = typeof input.light === 'number' ? input.light : lightOf(colors);
  var tone = warmth > 0.22 ? 'warm' : (warmth < -0.22 ? 'cool' : 'neutral');
  var pool = data.COMFORT[tone];
  var seed = Math.abs(Math.round(input.seed || (warmth * 100 + light * 50)));
  var quote = pool[seed % pool.length];
  var extra = light > 0.56 ? data.COMFORT.bright : data.COMFORT.dark;

  // 情绪画签按冷暖与明度落位
  var moodId = 'calm';
  if (tone === 'warm') moodId = light > 0.55 ? 'joy' : 'miss';
  else if (tone === 'cool') moodId = light > 0.5 ? 'calm' : 'tired';
  else moodId = light > 0.55 ? 'hope' : 'tired';

  var mood = null;
  for (var i = 0; i < data.MOODS.length; i++) if (data.MOODS[i].id === moodId) mood = data.MOODS[i];
  if (!mood) mood = data.MOODS[0];

  var names = [];
  for (var k = 0; k < colors.length && k < 3; k++) {
    var nm = nearestName(colors[k]);
    if (names.indexOf(nm) < 0) names.push(nm);
  }
  if (!names.length) names.push('月白');

  var toneText = tone === 'warm' ? '偏暖' : (tone === 'cool' ? '偏冷' : '温和');
  var toneColor = tone === 'warm' ? '#E3A45C' : (tone === 'cool' ? '#4C6E96' : '#7FAE8B');

  return {
    tone: tone,
    toneText: toneText,
    toneColor: toneColor,
    warmth: Math.round(warmth * 100) / 100,
    light: Math.round(light * 100) / 100,
    lightText: light > 0.56 ? '明亮' : '沉静',
    quote: quote,
    extra: extra,
    names: names,
    moodId: moodId,
    moodName: mood.name,
    moodColor: mood.color,
    scene: mood.scene,
    music: data.SCENES.filter(function (s) { return s.id === mood.scene; })[0] || data.SCENES[0]
  };
}

module.exports = { analyze: analyze, warmthOf: warmthOf, lightOf: lightOf, nearestName: nearestName };
