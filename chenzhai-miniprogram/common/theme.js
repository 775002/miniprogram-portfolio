/**
 * 统一导航栏、背景色与自定义 tabBar 选中态
 * tabIndex 传 -1 表示二级页（不进 tabBar）
 */
var BG = '#F4F1E4';

function apply(ctx, tabIndex, cartCount) {
  if (wx.setNavigationBarColor) {
    wx.setNavigationBarColor({
      frontColor: '#000000',
      backgroundColor: BG,
      animation: { duration: 0, timingFunc: 'linear' }
    });
  }
  if (wx.setBackgroundColor) {
    wx.setBackgroundColor({ backgroundColor: BG, backgroundColorTop: BG, backgroundColorBottom: BG });
  }
  if (typeof tabIndex === 'number' && tabIndex >= 0 && typeof ctx.getTabBar === 'function') {
    var bar = ctx.getTabBar();
    if (bar) {
      var patch = { selected: tabIndex, hidden: false };
      if (typeof cartCount === 'number') patch.cartCount = cartCount;
      bar.setData(patch);
    }
  }
  if (typeof tabIndex === 'number' && tabIndex < 0 && typeof ctx.getTabBar === 'function') {
    var bar2 = ctx.getTabBar();
    if (bar2) bar2.setData({ hidden: true });
  }
}

module.exports = { BG: BG, apply: apply };
