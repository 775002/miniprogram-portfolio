/**
 * 潮间 TIDELINE · 潮汐曲线（原生 Canvas 2D）
 * 只画网格、曲线、填充和高低潮圆点；坐标轴文字与游标用 WXML 叠在上面，保证清晰。
 * 画布内边距 10px，与页面里的 .curve-plot 对齐。
 */
var PAD = 10;
var MAX_H = 4.0;

function pointX(hour, w) {
  return PAD + (hour / 24) * (w - PAD * 2);
}

function pointY(h, height) {
  return PAD + (1 - Math.max(0, Math.min(1, height / MAX_H))) * (h - PAD * 2);
}

function drawTide(ctx, w, h, points, events) {
  if (!ctx || !points || !points.length) return;
  ctx.clearRect(0, 0, w, h);

  // 横向网格（1m 一档）
  ctx.lineWidth = 1;
  for (var m = 0; m <= 4; m++) {
    var y = pointY(null, h, m);
    ctx.strokeStyle = m === 0 ? 'rgba(6,38,46,0.16)' : 'rgba(6,38,46,0.07)';
    ctx.beginPath();
    ctx.moveTo(PAD, y);
    ctx.lineTo(w - PAD, y);
    ctx.stroke();
  }
  // 纵向网格（6 小时一档）
  for (var hh = 0; hh <= 24; hh += 6) {
    var x = pointX(hh, w);
    ctx.strokeStyle = 'rgba(6,38,46,0.055)';
    ctx.beginPath();
    ctx.moveTo(x, PAD);
    ctx.lineTo(x, h - PAD);
    ctx.stroke();
  }

  // 曲线路径（Catmull-Rom 风格的中点二次曲线）
  var pts = points.map(function (p) { return { x: pointX(p.h, w), y: pointY(h, p.v) }; });
  function trace() {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length - 1; i++) {
      var mx = (pts[i].x + pts[i + 1].x) / 2;
      var my = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    var last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
  }

  // 填充
  trace();
  ctx.lineTo(pts[pts.length - 1].x, h - PAD);
  ctx.lineTo(pts[0].x, h - PAD);
  ctx.closePath();
  var g = ctx.createLinearGradient(0, PAD, 0, h - PAD);
  g.addColorStop(0, 'rgba(14,124,134,0.26)');
  g.addColorStop(0.55, 'rgba(95,208,200,0.14)');
  g.addColorStop(1, 'rgba(95,208,200,0)');
  ctx.fillStyle = g;
  ctx.fill();

  // 曲线
  trace();
  ctx.strokeStyle = '#0E7C86';
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();

  // 高低潮点
  (events || []).forEach(function (e) {
    var p = (function () {
      var hour = 0;
      var parts = e.time.split(':');
      hour = parseInt(parts[0], 10) + parseInt(parts[1], 10) / 60;
      return { x: pointX(hour, w), y: pointY(h, e.height) };
    })();
    ctx.beginPath();
    ctx.arc(p.x, p.y, e.type === 'low' ? 4.2 : 3.4, 0, Math.PI * 2);
    ctx.fillStyle = e.type === 'low' ? '#F26B4F' : '#062A33';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.stroke();
  });
}

module.exports = { drawTide: drawTide, PAD: PAD };
