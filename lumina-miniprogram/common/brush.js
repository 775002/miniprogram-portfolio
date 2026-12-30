/**
 * common/brush.js · 灵动笔触绘制引擎（纯 Canvas 2D 绘制函数）
 * 一笔 = 点序列 + 笔刷类型 + 颜色；同一笔在任何时刻重绘结果一致。
 */
var util = require('./util.js');

var TAU = Math.PI * 2;

function createStroke(brush, hex, width) {
  return { brush: brush || 'flow', hex: hex || '#3E9DAE', w: width || 20, pts: [] };
}

function pushPt(s, x, y) {
  s.pts.push({
    x: x,
    y: y,
    r: s.w * (0.72 + Math.random() * 0.5),
    a: 0.55 + Math.random() * 0.45,
    j: Math.random() * TAU,
    o: Math.random()
  });
}

/** 向笔画追加一个点（自动按间距插值），返回是否真的落了笔 */
function addPoint(s, x, y, pressure) {
  pressure = pressure || 1;
  var pts = s.pts;
  var last = pts[pts.length - 1];
  var step = Math.max(3.2, s.w * 0.3);
  if (last) {
    var dx = x - last.x, dy = y - last.y;
    var dist = Math.sqrt(dx * dx + dy * dy) * 1.4;
    if (dist < step) return false;
    var n = Math.min(8, Math.floor(dist / step));
    for (var i = 1; i <= n; i++) {
      pushPt(s, last.x + dx * i / (n + 1), last.y + dy * i / (n + 1));
    }
  }
  pushPt(s, x, y);
  return true;
}

function drawStroke(ctx, s, alphaMul) {
  if (!s || !s.pts || !s.pts.length) return;
  alphaMul = alphaMul == null ? 1 : alphaMul;
  var c = util.hexToRgb(s.hex);
  var rgb = c.r + ',' + c.g + ',' + c.b;
  var pts = s.pts, i, p, a;

  ctx.save();
  if (s.brush === 'glow' || s.brush === 'star') ctx.globalCompositeOperation = 'lighter';
  else ctx.globalCompositeOperation = 'source-over';

  if (s.brush === 'flow') {
    for (i = 0; i < pts.length; i++) {
      p = pts[i];
      a = p.a * alphaMul;
      ctx.fillStyle = 'rgba(' + rgb + ',' + (0.07 * a).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 1.55, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(' + rgb + ',' + (0.17 * a).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.78, 0, TAU); ctx.fill();
    }
  } else if (s.brush === 'glow') {
    for (i = 0; i < pts.length; i++) {
      p = pts[i];
      a = p.a * alphaMul;
      ctx.fillStyle = 'rgba(' + rgb + ',' + (0.05 * a).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 3.2, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(' + rgb + ',' + (0.13 * a).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 1.7, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(' + rgb + ',' + (0.4 * a).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.72, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,' + (0.48 * a).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.3, 0, TAU); ctx.fill();
    }
  } else if (s.brush === 'ink') {
    for (i = 0; i < pts.length; i++) {
      p = pts[i];
      a = p.a * alphaMul;
      ctx.fillStyle = 'rgba(' + rgb + ',' + (0.042 * a).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 2.7, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(' + rgb + ',' + (0.09 * a).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 1.35, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(' + rgb + ',' + (0.13 * a).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.55, 0, TAU); ctx.fill();
    }
  } else if (s.brush === 'star') {
    for (i = 0; i < pts.length; i++) {
      p = pts[i];
      a = p.a * alphaMul;
      var r = p.r * 0.3 + p.o * p.r * 0.55;
      var len = r * (2.4 + p.o * 1.6);
      ctx.fillStyle = 'rgba(' + rgb + ',' + (0.26 * a).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.4, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(' + rgb + ',' + (0.55 * a).toFixed(3) + ')';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(p.x - len, p.y); ctx.lineTo(p.x + len, p.y);
      ctx.moveTo(p.x, p.y - len); ctx.lineTo(p.x, p.y + len);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,' + (0.7 * a).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.56, 0, TAU); ctx.fill();
    }
  } else if (s.brush === 'petal') {
    for (i = 0; i < pts.length; i++) {
      p = pts[i];
      a = p.a * alphaMul;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.j + p.o * 3.14);
      ctx.scale(1, 0.54);
      ctx.fillStyle = 'rgba(' + rgb + ',' + (0.44 * a).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(0, 0, p.r * 0.92, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

/** 飞溅粒子：落笔时按笔刷生成一颗飘散的小点 */
function sparkOf(s, x, y, vx, vy) {
  return {
    x: x, y: y,
    vx: vx, vy: vy,
    r: Math.max(1.4, s.w * (0.14 + Math.random() * 0.20)),
    life: 1,
    decay: 0.018 + Math.random() * 0.02,
    hex: s.hex,
    brush: s.brush,
    j: Math.random() * TAU
  };
}

/** 推进并绘制飞溅粒子（原地更新数组） */
function drawSparks(ctx, sparks, alphaMul) {
  if (!sparks || !sparks.length) return;
  alphaMul = alphaMul == null ? 1 : alphaMul;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (var i = sparks.length - 1; i >= 0; i--) {
    var p = sparks[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vx *= 0.975;
    p.vy = p.vy * 0.975 - 0.012;
    p.life -= p.decay * (alphaMul > 0.5 ? 1 : 1.6);
    if (p.life <= 0) {
      sparks.splice(i, 1);
      continue;
    }
    ctx.fillStyle = util.rgba(p.hex, (p.life * 0.6).toFixed(3));
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * (0.6 + p.life * 0.7), 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

module.exports = {
  createStroke: createStroke,
  addPoint: addPoint,
  drawStroke: drawStroke,
  sparkOf: sparkOf,
  drawSparks: drawSparks
};
