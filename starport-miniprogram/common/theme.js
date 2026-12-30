/**
 * common/theme.js · 全局外观同步
 * 星驿只有一套深色全息主题：进入页面时统一导航栏、窗口底色与自定义 tabBar 选中态。
 */

var BG = '#04060D';
var INK = '#EAF4FF';

function apply(ctx, tabIndex) {
  try {
    wx.setNavigationBarColor({ frontColor: '#ffffff', backgroundColor: BG, animation: { duration: 200 } });
  } catch (e) {}
  try {
    wx.setBackgroundColor({ backgroundColor: BG, backgroundColorTop: BG, backgroundColorBottom: BG });
  } catch (e) {}
  try {
    if (typeof ctx.getTabBar === 'function') {
      var bar = ctx.getTabBar();
      if (bar && typeof bar.setData === 'function' && typeof tabIndex === 'number') {
        bar.setData({ selected: tabIndex });
      }
    }
  } catch (e2) {}
}

module.exports = { BG: BG, INK: INK, apply: apply };
