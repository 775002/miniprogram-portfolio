/**
 * 潮间 TIDELINE · 导航栏与底栏同步
 */
var BG = '#E9F3EE';

function apply(ctx, tabIndex) {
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
    if (bar && bar.setData) bar.setData({ selected: tabIndex, hidden: false });
  }
}

module.exports = { BG: BG, apply: apply };
