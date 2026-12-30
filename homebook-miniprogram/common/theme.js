/**
 * 每个页面进入时统一导航栏与 tabBar 选中态
 * tabIndex 传 -1 表示当前页不在 tabBar 里（如记一笔、详情）
 */
const BG = '#F7F2EC';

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
    const bar = ctx.getTabBar();
    if (bar) bar.setData({ selected: tabIndex, hidden: false });
  }
  if (typeof tabIndex === 'number' && tabIndex < 0 && typeof ctx.getTabBar === 'function') {
    const bar = ctx.getTabBar();
    if (bar) bar.setData({ hidden: true });
  }
}

/** 第二层页面（记一笔/详情/账本/预算）走 navigateTo，不需要底部 dock，直接把选中态留空 */
module.exports = { BG: BG, apply: apply };
