/**
 * 潮间 TIDELINE · 应用入口
 * 演示日期固定在 2026-12-25，时间-of-day 跟随真实时钟，所有倒计时仍然按秒走。
 */
var util = require('./common/util.js');

App({
  globalData: {
    demoDate: '2026-12-25',
    clockOffset: 0
  },
  onLaunch: function () {
    var real = Date.now();
    var p = util.parts(real);
    var time = util.pad(p.hh) + ':' + util.pad(p.mm) + ':' + util.pad(p.ss);
    var target = util.ts('2026-12-25', time);
    this.globalData.clockOffset = target - real;
  }
});
