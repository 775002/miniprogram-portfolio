/**
 * Canvas 2D 适配：取节点、按像素比放大、回调 ctx
 */
function fit(page, selector, cb) {
  var q = wx.createSelectorQuery().in(page);
  q.select(selector).fields({ node: true, size: true }).exec(function (res) {
    if (!res || !res[0] || !res[0].node) return;
    var canvas = res[0].node;
    var ctx = canvas.getContext('2d');
    var dpr = 2;
    try {
      var info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      dpr = Math.min(info.pixelRatio || 2, 3);
    } catch (e) {}
    canvas.width = res[0].width * dpr;
    canvas.height = res[0].height * dpr;
    ctx.scale(dpr, dpr);
    cb(ctx, res[0].width, res[0].height, canvas);
  });
}

module.exports = { fit: fit };
