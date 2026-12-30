/**
 * common/theme.js · 主题与外观
 * 页面 onShow 里调用 apply(this) 即可：同步 data.theme、导航栏颜色、页面底色。
 * 第二个参数传 'tech' 表示深空科技页（作品 / 作品详情 / 后台）。
 */
var store = require('./store.js');

var PAPER = { light: '#F5F0E5', dark: '#131110' };
var TECH = '#04060B';

function apply(ctx, mode) {
  var dark = store.getTheme() === 'dark';
  var tech = mode === 'tech';
  ctx.setData({ theme: dark ? 'dark' : 'light' });

  var bg = tech ? TECH : (dark ? PAPER.dark : PAPER.light);
  var front = (dark || tech) ? '#ffffff' : '#000000';

  wx.setNavigationBarColor({
    frontColor: front,
    backgroundColor: bg,
    animation: { duration: 0 },
    fail: function () {}
  });
  wx.setBackgroundColor({
    backgroundColor: bg,
    backgroundColorTop: bg,
    backgroundColorBottom: bg,
    fail: function () {}
  });

  // 自定义 tabBar 同步（若当前是 tab 页）
  if (typeof ctx.getTabBar === 'function') {
    var bar = ctx.getTabBar();
    if (bar && bar.sync) bar.sync(tech ? 'tech' : 'paper');
  }
}

/** 切换主题：翻转、持久化、并立即应用到当前页 */
function toggle(ctx, mode) {
  var next = store.getTheme() === 'dark' ? 'light' : 'dark';
  store.setTheme(next);
  apply(ctx, mode);
  return next;
}

function isDark() {
  return store.getTheme() === 'dark';
}

module.exports = { apply: apply, toggle: toggle, isDark: isDark };
