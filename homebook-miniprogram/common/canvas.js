/**
 * Canvas 2D 取节点、按设备像素比放大、绘制回调
 */
function fit(page, selector, cb) {
  const q = wx.createSelectorQuery().in(page);
  q.select(selector).fields({ node: true, size: true }).exec(function (res) {
    const r = res && res[0];
    if (!r || !r.node) return;
    const canvas = r.node;
    const ctx = canvas.getContext('2d');
    let dpr = 2;
    try {
      const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      dpr = Math.min(info.pixelRatio || 2, 3);
    } catch (e) { dpr = 2; }
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    ctx.scale(dpr, dpr);
    cb(ctx, r.width, r.height, canvas, r);
  });
}

module.exports = { fit: fit };
