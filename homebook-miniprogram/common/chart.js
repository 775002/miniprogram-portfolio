/**
 * 画布图表：环形饼图 / 迷你柱 / 折线（全部用 Canvas 2D 手绘，不引第三方图表库）
 * 纯计算函数单独导出，便于在 Node 里自测。
 */
const TAU = Math.PI * 2;
const START = -Math.PI / 2; // 12 点方向起画

/** 把数值切成角度区间，返回 [{start,end,ratio}] */
function segments(values) {
  let total = 0;
  for (let i = 0; i < values.length; i++) total += Math.max(0, values[i]);
  const out = [];
  let acc = 0;
  for (let i = 0; i < values.length; i++) {
    const v = Math.max(0, values[i]);
    const ratio = total > 0 ? v / total : 0;
    const start = START + acc * TAU;
    const end = start + ratio * TAU;
    out.push({ start: start, end: end, ratio: ratio });
    acc += ratio;
  }
  return out;
}

/** 触点反查扇区：x/y 相对画布左上，cx/cy 圆心 */
function pick(segs, x, y, cx, cy) {
  const dx = x - cx;
  const dy = y - cy;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist < 1) return -1;
  let a = Math.atan2(dy, dx) - START;
  while (a < 0) a += TAU;
  while (a >= TAU) a -= TAU;
  if (a > TAU - 0.015) a = 0; // 触点正好落在 12 点分界线时归到第一段
  for (let i = 0; i < segs.length; i++) {
    if (a >= segs[i].start - START && a < segs[i].end - START) return i;
  }
  return segs.length ? segs.length - 1 : -1;
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

/**
 * 环形图
 * opts: {data:[{value,color}], active, progress(0~1 入场动画), r, inner}
 */
function donut(ctx, w, h, opts) {
  const cx = w / 2;
  const cy = h / 2;
  const R = opts.r || Math.min(w, h) / 2 - 6;
  const inner = opts.inner || R * 0.62;
  const data = opts.data || [];
  const prog = opts.progress === undefined ? 1 : opts.progress;
  const total = data.reduce(function (a, b) { return a + b.value; }, 0);

  // 底环
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, TAU);
  ctx.arc(cx, cy, inner, 0, TAU, true);
  ctx.closePath();
  ctx.fillStyle = 'rgba(140,150,150,0.10)';
  ctx.fill();

  const segs = segments(data.map(function (d) { return d.value; }));
  let acc = 0;
  for (let i = 0; i < data.length; i++) {
    const frac = total > 0 ? data[i].value / total : 0;
    const a0 = START + acc * TAU * prog;
    const a1 = START + (acc + frac) * TAU * prog;
    const isOn = opts.active === i;
    const r0 = isOn ? R + 5 : R;
    const r1 = isOn ? inner - 2 : inner;
    ctx.beginPath();
    ctx.arc(cx, cy, r0, a0, a1);
    ctx.arc(cx, cy, r1, a1, a0, true);
    ctx.closePath();
    ctx.fillStyle = data[i].color;
    ctx.globalAlpha = opts.active === -1 || isOn ? 1 : 0.32;
    ctx.fill();
    ctx.globalAlpha = 1;
    acc += frac;
  }
  // 内圈留白
  ctx.beginPath();
  ctx.arc(cx, cy, inner - 3, 0, TAU);
  ctx.fillStyle = opts.hole || '#FFFCF7';
  ctx.fill();
}

/** 迷你柱状：近 7 日 */
function spark(ctx, w, h, values, opts) {
  const o = opts || {};
  const n = values.length || 1;
  const gap = o.gap === undefined ? 6 : o.gap;
  const bw = (w - gap * (n - 1)) / n;
  let max = 0;
  for (let i = 0; i < values.length; i++) max = Math.max(max, values[i]);
  if (max <= 0) max = 1;
  for (let i = 0; i < n; i++) {
    const v = values[i] || 0;
    const bh = Math.max(3, (v / max) * (h - 4));
    const x = i * (bw + gap);
    const y = h - bh;
    roundRect(ctx, x, y, bw, bh, Math.min(bw / 2, 5));
    ctx.fillStyle = o.tint || 'rgba(255,255,255,0.55)';
    ctx.fill();
    if (o.hi === i) {
      roundRect(ctx, x, y, bw, bh, Math.min(bw / 2, 5));
      ctx.fillStyle = o.hiColor || '#FFFFFF';
      ctx.fill();
    }
  }
}

/** 折线 + 渐变面积：净资产 / 趋势 */
function line(ctx, w, h, values, opts) {
  const o = opts || {};
  const padL = o.padL || 0;
  const padR = o.padR || 0;
  const padT = o.padT || 10;
  const padB = o.padB || 10;
  const n = values.length;
  if (n < 2) return;
  let max = -Infinity;
  let min = Infinity;
  for (let i = 0; i < n; i++) { max = Math.max(max, values[i]); min = Math.min(min, values[i]); }
  if (max === min) { max += 1; min -= 1; }
  const span = max - min;
  const xOf = function (i) { return padL + (i / (n - 1)) * (w - padL - padR); };
  const yOf = function (v) { return padT + (1 - (v - min) / span) * (h - padT - padB); };

  // 面积
  const grad = ctx.createLinearGradient(0, padT, 0, h);
  grad.addColorStop(0, o.fill1 || 'rgba(111,156,142,0.28)');
  grad.addColorStop(1, o.fill2 || 'rgba(111,156,142,0.02)');
  ctx.beginPath();
  ctx.moveTo(xOf(0), yOf(values[0]));
  for (let i = 1; i < n; i++) {
    const px = xOf(i - 1);
    const cx2 = (xOf(i - 1) + xOf(i)) / 2;
    ctx.bezierCurveTo(cx2, yOf(values[i - 1]), cx2, yOf(values[i]), xOf(i), yOf(values[i]));
  }
  ctx.lineTo(xOf(n - 1), h - padB + 2);
  ctx.lineTo(xOf(0), h - padB + 2);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // 线
  ctx.beginPath();
  ctx.moveTo(xOf(0), yOf(values[0]));
  for (let i = 1; i < n; i++) {
    const cx2 = (xOf(i - 1) + xOf(i)) / 2;
    ctx.bezierCurveTo(cx2, yOf(values[i - 1]), cx2, yOf(values[i]), xOf(i), yOf(values[i]));
  }
  ctx.strokeStyle = o.color || '#6F9C8E';
  ctx.lineWidth = o.width || 2;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // 点
  if (o.dots !== false) {
    for (let i = 0; i < n; i++) {
      const on = o.hi === i;
      ctx.beginPath();
      ctx.arc(xOf(i), yOf(values[i]), on ? 5 : 3, 0, TAU);
      ctx.fillStyle = on ? (o.color || '#6F9C8E') : '#FFFCF7';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = o.color || '#6F9C8E';
      ctx.stroke();
    }
  }
  return { xOf: xOf, yOf: yOf };
}

module.exports = {
  TAU: TAU,
  segments: segments,
  pick: pick,
  donut: donut,
  spark: spark,
  line: line,
  roundRect: roundRect
};
