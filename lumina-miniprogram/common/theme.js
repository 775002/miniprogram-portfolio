/**
 * common/theme.js · 全局外观同步
 * 灵画是浅色宣纸主题：进页面统一导航栏、窗口底色与自定义 tabBar 选中态。
 */

var BG = '#FBF7F1';

function apply(ctx, tabIndex) {
  try {
    wx.setNavigationBarColor({ frontColor: '#000000', backgroundColor: BG, animation: { duration: 200 } });
  } catch (e) {}
  try {
    wx.setBackgroundColor({ backgroundColor: BG, backgroundColorTop: BG, backgroundColorBottom: BG });
  } catch (e) {}
  try {
    if (typeof ctx.getTabBar === 'function') {
      var bar = ctx.getTabBar();
      if (bar && typeof bar.setData === 'function' && typeof tabIndex === 'number' && tabIndex >= 0) {
        bar.setData({ selected: tabIndex, hidden: false });
      }
    }
  } catch (e2) {}
}

module.exports = { BG: BG, apply: apply };
