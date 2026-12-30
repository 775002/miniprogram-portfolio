/**
 * pages/index/my-index.js · 首页私有逻辑
 * 只被首页引用：抬头问候、统计文案压缩、置顶筛选，放在同目录里避免污染公共工具。
 */
const util = require('../../common/util.js');

/** 抬头：问候语 + 日期 + 周几 */
function hero(now) {
  return {
    greet: util.greeting(now.getHours()),
    dateLine: util.formatDate(now, 'MM 月 DD 日') + ' · ' + util.weekday(now)
  };
}

/** 统计文案：过万压成「x.x 万」 */
function statText(stats) {
  var words = stats.totalWords >= 10000 ? (stats.totalWords / 10000).toFixed(1) + ' 万' : stats.totalWords;
  var views = stats.totalViews >= 10000 ? (stats.totalViews / 10000).toFixed(1) + ' 万' : stats.totalViews;
  return { posts: stats.published, words: words, views: views };
}

/** 置顶轮播：优先标了 featured 的，不足则用最新补齐 */
function pickFeatured(list) {
  var f = list.filter(function (a) { return a.featured; });
  return f.length ? f.slice(0, 3) : list.slice(0, 3);
}

module.exports = {
  hero: hero,
  statText: statText,
  pickFeatured: pickFeatured
};
