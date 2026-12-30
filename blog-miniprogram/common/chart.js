/**
 * common/chart.js · 轻量 Canvas 2D 图表
 * 目前用于后台的「七日阅读趋势」折线面积图，动画从底线升起。
 */
function easeOut(t) {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * @param canvas  canvas 节点（非组件实例）
 * @param ctx     CanvasRenderingContext2D（已按 dpr 缩放过）
 * @param w,h     逻辑宽高（px）
 * @param points  [{ label, value }]
 * @returns stop() 取消动画
 */
function trend(canvas, ctx, w, h, points) {
  var pad = { l: 6, r: 6, t: 16, b: 24 };
  var iw = w - pad.l - pad.r;
  var ih = h - pad.t - pad.b;
  var max = 1;
  points.forEach(function (p) { if (p.value > max) max = p.value; });
  max = max * 1.25;

  var raf = null;
  var stopped = false;
  var start = Date.now();
  var DUR = 760;

  var xs = points.map(function (p, i) {
    return pad.l + (points.length === 1 ? iw / 2 : (iw * i) / (points.length - 1));
  });

  function xOf(i) { return xs[i]; }

  function yOf(i, prog) {
    var v = points[i].value * prog;
    return pad.t + ih - (v / max) * ih;
  }

  function smooth(pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) {
      var midX = (pts[i - 1].x + pts[i].x) / 2;
      ctx.bezierCurveTo(midX, pts[i - 1].y, midX, pts[i].y, pts[i].x, pts[i].y);
    }
  }

  function frame() {
    if (stopped) return;
    var t = Math.min(1, (Date.now() - start) / DUR);
    var prog = easeOut(t);

    ctx.clearRect(0, 0, w, h);

    // 网格
    ctx.save();
    ctx.strokeStyle = 'rgba(110, 200, 255, 0.10)';
    ctx.lineWidth = 1;
    for (var g = 0; g <= 3; g++) {
      var gy = pad.t + (ih * g) / 3;
      ctx.beginPath();
      ctx.moveTo(pad.l, gy);
      ctx.lineTo(pad.l + iw, gy);
      ctx.stroke();
    }
    ctx.restore();

    var pts = points.map(function (p, i) {
      return { x: xOf(i), y: yOf(i, prog) };
    });

    // 面积
    var grad = ctx.createLinearGradient(0, pad.t, 0, pad.t + ih);
    grad.addColorStop(0, 'rgba(58, 217, 245, 0.34)');
    grad.addColorStop(1, 'rgba(58, 217, 245, 0.01)');
    smooth(pts);
    ctx.lineTo(pts[pts.length - 1].x, pad.t + ih);
    ctx.lineTo(pts[0].x, pad.t + ih);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // 折线
    smooth(pts);
    ctx.strokeStyle = '#3AD9F5';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(58, 217, 245, 0.55)';
    ctx.shadowBlur = 8;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 末端光点
    var last = pts[pts.length - 1];
    ctx.beginPath();
    ctx.arc(last.x, last.y, 8, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(58, 217, 245, 0.16)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(last.x, last.y, 3.3, 0, Math.PI * 2);
    ctx.fillStyle = '#EAFBFF';
    ctx.fill();

    // 标签
    ctx.fillStyle = 'rgba(124, 141, 166, 0.9)';
    ctx.font = '10px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (var k = 0; k < points.length; k++) {
      ctx.fillText(points[k].label, xs[k], pad.t + ih + 8);
    }

    if (t < 1) {
      raf = nextFrame(frame);
    }
  }

  function nextFrame(fn) {
    if (canvas && typeof canvas.requestAnimationFrame === 'function') {
      return canvas.requestAnimationFrame(fn);
    }
    return setTimeout(fn, 16);
  }

  frame();

  return function stop() {
    stopped = true;
    if (raf) {
      if (canvas && typeof canvas.cancelAnimationFrame === 'function') {
        canvas.cancelAnimationFrame(raf);
      } else {
        clearTimeout(raf);
      }
    }
  };
}

module.exports = { trend: trend };
