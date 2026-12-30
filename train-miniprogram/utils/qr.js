/**
 * 二维码绘制（演示用图形，非真实二维码）
 * 由订单号决定图案，同一订单每次绘制一致。
 */
const util = require('./util');

function draw(canvas, size, seedStr) {
  const ctx = canvas.getContext('2d');
  const dpr = 3;
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  ctx.scale(dpr, dpr);

  const N = 29;                 // 模块数
  const cell = size / N;
  const seed = util.hash(seedStr || 'demo');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#0F1B2D';

  function finder(ox, oy) {
    ctx.fillStyle = '#0F1B2D';
    ctx.fillRect(ox * cell, oy * cell, 7 * cell, 7 * cell);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect((ox + 1) * cell, (oy + 1) * cell, 5 * cell, 5 * cell);
    ctx.fillStyle = '#0F1B2D';
    ctx.fillRect((ox + 2) * cell, (oy + 2) * cell, 3 * cell, 3 * cell);
  }

  finder(0, 0);
  finder(N - 7, 0);
  finder(0, N - 7);

  function inFinder(x, y) {
    if (x < 8 && y < 8) return true;
    if (x > N - 9 && y < 8) return true;
    if (x < 8 && y > N - 9) return true;
    return false;
  }

  ctx.fillStyle = '#0F1B2D';
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (inFinder(x, y)) continue;
      // 定位角外侧留白
      if (x === 7 || y === 7) continue;
      const h = util.hash(seed + ':' + x + ':' + y);
      if (h % 3 !== 0) {
        ctx.fillRect(x * cell, y * cell, cell * 0.94, cell * 0.94);
      }
    }
  }
}

module.exports = { draw: draw };
