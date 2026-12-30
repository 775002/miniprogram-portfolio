/* 潮间 TIDELINE · 数据与接口自测（Node，无需微信开发者工具） */
var path = require('path');
var ROOT = path.resolve(__dirname, '..', 'tide-miniprogram');
var util = require(path.join(ROOT, 'common/util.js'));
var tide = require(path.join(ROOT, 'common/tide.js'));
var DATA = require(path.join(ROOT, 'common/data.js'));

var mem = {};
var FIXED = '2026-12-25T12:38:00+08:00';
global.wx = {
  getStorageSync: function (k) { return mem[k] === undefined ? '' : mem[k]; },
  setStorageSync: function (k, v) { mem[k] = JSON.parse(JSON.stringify(v)); },
  request: function () { throw new Error('测试中不应触发网络请求'); }
};
global.getApp = function () { return { globalData: { clockOffset: util.ts('2026-12-25', '12:38:00') - Date.now() } }; };
var api = require(path.join(ROOT, 'common/api.js'));

var pass = 0, fail = 0, lines = [];
function ok(cond, name, extra) {
  if (cond) { pass++; lines.push('  ok   ' + name + (extra !== undefined ? '  [' + extra + ']' : '')); }
  else { fail++; lines.push('  FAIL ' + name + (extra !== undefined ? '  [' + extra + ']' : '')); }
}
function near(a, b, eps) { return Math.abs(a - b) <= (eps === undefined ? 1e-6 : eps); }
function has(s, sub) { return String(s).indexOf(sub) >= 0; }

function section(t) { lines.push('\n== ' + t + ' =='); }

(async function () {
  section('1. 工具函数 common/util.js');
  ok(util.ts('2026-12-25', '12:52') === Date.parse('2026-12-25T12:52:00+08:00'), '北京时间解析');
  ok(util.fmtDate(util.ts('2026-12-25', '23:59')) === '2026-12-25', 'fmtDate 跨时区稳定');
  ok(util.fmtTime(util.ts('2026-12-25', '08:05')) === '08:05', 'fmtTime 补零');
  ok(util.weekday(util.ts('2026-12-25', '00:00')) === '周五', '2026-12-25 是周五');
  ok(util.monthDay('2026-12-05') === '12月5日', 'monthDay 去前导零');
  ok(util.addDays('2026-12-25', 6) === '2026-12-31', 'addDays +6');
  ok(util.addDays('2026-12-25', -6) === '2026-12-19', 'addDays -6');
  ok(util.dateList('2026-12-29', 5).join(',') === '2026-12-29,2026-12-30,2026-12-31,2027-01-01,2027-01-02', 'dateList 跨年');
  ok(util.daysBetween('2026-11-28', '2026-12-25') === 27, 'daysBetween 27 天');
  ok(util.clamp(120, 0, 100) === 100 && util.clamp(-3, 0, 100) === 0 && util.clamp(42, 0, 100) === 42, 'clamp');
  ok(util.countdownText(59 * 1000) === '00:00:59' && util.countdownText(3600 * 1000) === '01:00:00', 'countdownText');
  ok(util.durationText(95) === '1 小时 35 分' && util.durationText(40) === '40 分钟' && util.durationText(120) === '2 小时', 'durationText');
  ok(util.relDay('2026-12-25', '2026-12-25') === '今天' && util.relDay('2026-12-24', '2026-12-25') === '昨天' && util.relDay('2026-12-23', '2026-12-25') === '前天' && util.relDay('2026-12-14', '2026-12-25') === '12月14日', 'relDay');
  ok(/^L/.test(util.uid('L')) && util.uid('L') !== util.uid('L'), 'uid 唯一');
  var g1 = util.greeting(9), g2 = util.greeting(15), g3 = util.greeting(21, true);
  ok(!!g1 && !!g2 && !!g3 && g1 !== g3, 'greeting 分时段', g1 + '/' + g2 + '/' + g3);

  section('2. 数据完整性 common/data.js');
  ok(DATA.SPECIES.length === 24, '24 个物种', DATA.SPECIES.length);
  var ids = {}; DATA.SPECIES.forEach(function (s) { ids[s.id] = 1; });
  ok(Object.keys(ids).length === 24, '物种 id 唯一');
  var badSp = DATA.SPECIES.filter(function (s) { return !s.name || !s.alias || !s.latin || !s.zone || !s.habitat || !s.use || !s.img || (s.points || []).length !== 3 || !s.note; });
  ok(badSp.length === 0, '物种字段齐全（含 3 条认出要点）', badSp.map(function (s) { return s.id; }).join(','));
  ok(DATA.SPECIES.every(function (s) { return s.img === '/images/species/' + s.id + '.png'; }), '物种图路径规范');
  ok(DATA.SPECIES.filter(function (s) { return s.protect; }).length === 2, '2 个保护/不采集物种', DATA.SPECIES.filter(function (s) { return s.protect; }).map(function (s) { return s.name; }).join('、'));
  ok(DATA.SPOTS.length === 5, '5 个赶海地点');
  ok(DATA.SPOTS.every(function (sp) { return sp.species.length > 0 && sp.species.every(function (id) { return ids[id]; }); }), '地点物种引用均有效');
  ok(DATA.SPOTS.every(function (sp) { return sp.pos && sp.pos.x > 20 && sp.pos.x < 95 && sp.pos.y > 5 && sp.pos.y < 95; }), '地图 pin 坐标在图幅内');
  ok(DATA.GEAR.length === 7, '7 件行前清单');
  ok(DATA.SEED_LOGS.length === 7, '7 篇初始手账');
  ok(DATA.SEED_LOGS.every(function (l) { return l.species.every(function (id) { return ids[id]; }); }), '初始手账物种引用有效');
  ok(DATA.BADGES.length === 4 && DATA.SCENES.length === 4 && DATA.MOODS.length === 4 && DATA.WEATHERS.length === 5, '徽章/场景/心情/天气数量');
  ok(DATA.FEATURED.length === 6, '首页 6 个精选物种');
  ok(DATA.CATS[0].id === 'all' && DATA.CATS.length === 7, '图鉴 1+6 分类');

  section('3. 潮汐模型 common/tide.js');
  var d = tide.dayInfo('2026-12-25', util.ts('2026-12-25', '12:38'), '2026-12-25');
  var evs = d.events.map(function (e) { return e.name + ' ' + e.time + ' ' + e.height.toFixed(2); });
  ok(d.events.length === 4, '当天 4 个极值', evs.join(' | '));
  ok(d.events[0].name === '低潮' && d.events[0].time === '00:45', '第 1 个极值 低潮 00:45', d.events[0].time);
  ok(d.events[1].name === '高潮' && d.events[1].time === '06:49', '第 2 个极值 高潮 06:49', d.events[1].time);
  ok(d.events[2].name === '低潮' && d.events[2].time === '12:52', '第 3 个极值 低潮 12:52', d.events[2].time);
  ok(d.events[3].name === '高潮' && d.events[3].time === '19:14', '第 4 个极值 高潮 19:14', d.events[3].time);
  ok(near(d.events[2].height, 0.55, 0.03), '低潮潮高约 0.55m', d.events[2].height.toFixed(3));
  ok(d.window && d.window.start === '11:42' && d.window.end === '14:02', '退潮窗口 11:42–14:02', d.window && d.window.short);
  ok(d.window.durationMin === 140 && d.window.durationText === '2 小时 20 分', '窗口时长 140 分钟', d.window.durationText);
  ok(d.index === 86 && d.indexText === '很适合赶海', '12-25 赶海指数 86', d.index + ' ' + d.indexText);
  ok(has(d.indexReason, '低潮 12:52') && has(d.indexReason, '2 级'), '指数理由', d.indexReason);
  ok(d.moon.name === '满月' || d.moon.name === '盈凸月', '月相在满月前后', d.moon.name + ' ' + d.moon.age);
  ok(d.curve.length === 49, '当天曲线 49 个半小时点', d.curve.length);
  ok(d.curve[24].h === 12 && Math.abs(d.curve[24].v - tide.heightAt(util.ts('2026-12-25', '12:00'))) < 0.006, '曲线第 24 点为 12:00 且潮高与 heightAt 一致');
  var day2 = tide.dayInfo('2026-12-21', null, '2026-12-25');
  ok(day2.window && day2.window.lowTime === '09:31' && day2.index === 86, '12-21 低潮 09:31 · 指数 86', day2.index);
  ok(tide.dayInfo('2026-12-26', null, '2026-12-25').index === 89, '12-26 指数 89');
  ok(tide.dayInfo('2026-12-31', null, '2026-12-25').index === 78, '12-31 指数 78');
  ok(tide.dayInfo('2026-12-31', null, '2026-12-25').window.lowTime === '05:47', '12-31 低潮 05:47');
  var h0 = tide.heightAt(util.ts('2026-12-25', '12:52'));
  ok(h0 > 0.3 && h0 < 0.75, '低潮时刻潮高在 0.3–0.75m', h0.toFixed(3));
  ok(tide.heightAt(util.ts('2026-12-25', '06:49')) > 2.9, '高潮时刻潮高 > 2.9m', tide.heightAt(util.ts('2026-12-25', '06:49')).toFixed(2));
  var ns = tide.nowState(util.ts('2026-12-25', '12:38'));
  ok(ns.next.name === '低潮' && ns.next.time === '12:52', '12:38 下一次极值为低潮 12:52', ns.next.name + ' ' + ns.next.time);
  ok(ns.countdown === '00:14:00' || ns.countdown === '00:13:59' || ns.countdown === '00:14:01', '倒计时约 14 分钟', ns.countdown);
  ok(ns.status.active === '退潮' && ns.status.text === '正在退潮', '12:38 正在退潮', ns.status.text);
  ok(ns.levelPct > 8 && ns.levelPct < 22, '12:38 潮位管水位 8–22%', ns.levelPct);
  ok(has(ns.nowHeightText, '0.5') && ns.nowHeightText.indexOf('cm') < 0, '此刻潮高文本（米）', ns.nowHeightText);
  var st1 = tide.statusAt(util.ts('2026-12-25', '10:00')), st2 = tide.statusAt(util.ts('2026-12-25', '12:52')), st3 = tide.statusAt(util.ts('2026-12-25', '15:30'));
  ok(st1.active === '退潮' && st2.active === '平潮' && st3.active === '涨潮', '退潮→平潮→涨潮', st1.active + '/' + st2.active + '/' + st3.active);
  var pt = tide.pointAt('2026-12-25', 12.5);
  ok(pt.time === '12:30' && pt.height > 0 && pt.yPct >= 0 && pt.yPct <= 100, 'pointAt 12.5 时', pt.time + ' ' + pt.heightText);
  ok(tide.heightText(0.55) === '0.55 m' && tide.heightText(1.2) === '1.20 m', '以米显示', tide.heightText(0.55));
  ok(tide.curveY(0) === 0 && tide.curveY(tide.MODEL.rangeMax) === 1 && tide.curveY(2) === 0.5, 'curveY 0m→0、4m→1（页面再乘 100%）');
  var ev8 = tide.eventsAround('2026-12-25');
  ok(ev8.length === 6 && ev8[0].ts >= util.dayStart('2026-12-25') - 6 * util.HOUR && ev8[ev8.length - 1].ts <= util.dayStart('2026-12-25') + 30 * util.HOUR, 'eventsAround 覆盖 -6h~+30h 且含前后相邻极值', ev8.length);
  tide.resetCache();
  ok(tide.dayEvents('2026-12-25').length === 4, 'resetCache 后可重算');
  var m1 = tide.moonInfo(util.ts('2026-12-25', '12:00'));
  ok(m1.age > 14 && m1.age < 17, '12-25 月龄约 15.7 天', m1.age);
  for (var dd = 19; dd <= 31; dd++) {
    var ds = '2026-12-' + util.pad(dd);
    var di = tide.dayInfo(ds, null, '2026-12-25');
    if (!(di.curve.length === 49 && di.window && di.index >= 35 && di.index <= 96)) { ok(false, ds + ' 数据完整'); break; }
    if (dd === 31) ok(true, '12-19 至 12-31 共 13 天均生成窗口、指数与曲线');
  }

  section('4. 本地接口（首页 / 图鉴）');
  var home = await api.getHome();
  ok(home.date === '2026-12-25' && home.today === '2026-12-25', '首页日期 = 演示日', home.dateLine);
  ok(home.window && home.window.short === '11:42–14:02', '首页退潮窗口', home.window && home.window.short);
  ok(home.index === 86 && home.picks.length === 6 && home.days.length === 7, '首页指数 86 / 6 精选 / 7 天');
  ok(home.days[0].label === '今天' && home.days[1].label === '明天' && home.days[2].label === '周日', '未来 7 天标签', home.days.map(function (x) { return x.label; }).join(','));
  ok(home.days[0].events.some(function (e) { return e.active; }), '当天 next 事件被标记 active');
  ok(home.days[0].curveImg === '/images/tide/2026-12-25.png' && home.days[6].curveImg === '/images/tide/2026-12-31.png', '7 天曲线图路径');
  ok(home.logs.length === 2 && home.logs[0].id === 'L20261221', '首页最新 2 篇手账', home.logs.map(function (l) { return l.date; }).join(','));
  ok(home.afterName === '高潮' && home.afterTime === '19:14', '下一次之后为高潮 19:14', home.afterName + ' ' + home.afterTime);
  var atlas = await api.getAtlas();
  ok(atlas.total === 24 && atlas.cats[0].count === 24 && atlas.cats[0].id === 'all', '图鉴 24 种与分类计数');
  var catSum = 0; atlas.cats.forEach(function (c) { if (c.id !== 'all') catSum += c.count; });
  ok(catSum === 24, '各分类数量之和 = 24', catSum);
  var seenIds = atlas.species.filter(function (s) { return s.seen; }).map(function (s) { return s.id; });
  ok(seenIds.length === atlas.seenCount && seenIds.length === 12, '已遇见 12 种', seenIds.length + '：' + seenIds.join(','));
  ok(atlas.wishCount === 4, '初始想遇见 4 种');
  var sp = await api.getSpecies('fiddler');
  ok(sp.id === 'fiddler' && sp.catLabel === '蟹类' && sp.points.length === 3 && sp.records.length >= 1, '物种详情（招潮蟹）含遇见记录', sp.records.length);
  ok((await api.getSpecies('nope')) === null, '不存在的物种返回 null');
  var tw = await api.toggleWish('fiddler');
  ok(tw.wish === true && (await api.getSpecies('fiddler')).wish === true, '收藏想遇见');
  await api.toggleWish('fiddler');
  ok((await api.getSpecies('fiddler')).wish === false, '再点取消收藏');

  section('5. 本地接口（赶海 / 计时）');
  var shore = await api.getShore();
  ok(shore.spots.length === 5 && shore.gearTotal === 7 && shore.gearDone === 3, '5 个地点 / 清单 3/7');
  var idx = shore.spots.map(function (x) { return x.id + ':' + x.index; }).join(' ');
  ok(shore.spots[0].index === 88 && shore.spots[1].index === 92 && shore.spots[2].index === 79 && shore.spots[3].index === 84 && shore.spots[4].index === 74, '各地点指数按基准浮动', idx);
  ok(shore.spots[0].speciesObjs.length === 5, '地点常见物种 5 个');
  ok(Math.abs(shore.nowHour - 12.63) < 0.02, 'shore.nowHour ≈ 12.63', shore.nowHour);
  ok(shore.session === null && shore.calm === false, '初始无进行中的赶海');
  var tg = await api.toggleGear('water');
  ok(tg.on === true && (await api.getShore()).gearDone === 4, '勾选清单 +1');
  await api.toggleGear('water');
  var ss = await api.startSession('huandao');
  ok(ss.spotId === 'huandao' && ss.startAt > 0, '开始赶海写入会话');
  var sh2 = await api.getShore();
  ok(sh2.session && sh2.session.short === '环岛路' && sh2.session.elapsedSec >= 0 && sh2.session.elapsedSec < 5, '赶海页恢复会话与计时');
  var es = await api.endSession();
  ok(es.spotId === 'huandao' && es.durationMin === 5, '结束赶海返回地点与至少 5 分钟', es.durationMin);
  ok((await api.getShore()).session === null, '结束后清空会话');

  section('6. 本地接口（手账 / 写手账 / 我的）');
  var jn = await api.getJournal();
  ok(jn.logs.length === 7 && jn.filters[0].count === 7 && jn.filters[1].count === 4 && jn.filters[2].count === 2 && jn.filters[3].count === 1, '手账 7 篇（赶海4/观潮2/夜观1）', jn.filters.map(function (f) { return f.name + f.count; }).join(' '));
  ok(jn.logs[0].date >= jn.logs[1].date && jn.logs[0].id === 'L20261221', '手账按日期倒序');
  ok(jn.stats.seen === 12 && jn.stats.longest === 95 && jn.stats.minutes === 425, '统计：12 种 / 最长 95 / 共 425 分钟', jn.stats.seen + '/' + jn.stats.minutes);
  ok(jn.logs.every(function (l) { return l.day && / 月$/.test(l.monthShort) && l.durationText && l.sceneImg && l.tideText; }), '手账派生字段齐全');
  ok(jn.stats.tideDays === 28, '潮龄 28 天', jn.stats.tideDays);
  var ld = await api.getLog('L20261221');
  ok(ld && ld.log.title === '第一排礁石下面' && ld.day.hasCurve && ld.day.events.filter(function (e) { return e.active; }).length === 1, '手账详情含当天潮汐回放', ld && ld.log.title);
  ok(ld.day.curve.length === 49 && ld.related.length >= 1, '详情曲线与同地点相关手账');
  ok((await api.getLog('L20999999')) === null, '不存在的手账返回 null');
  var before = (await api.getJournal()).stats.total;
  var nl = await api.addLog({ date: '2026-12-25', type: 'forage', spotId: 'huandao', weather: '晴', mood: '惊', duration: 999, species: ['fiddler', 'fiddler', 'not_exist', 'clam'], note: '  在礁石缝里看到一只招潮蟹举着大螯，旁边还有一枚文蛤。  ', title: '   ' });
  ok(nl.id.indexOf('L2026') !== 0 && nl.isNew === true, '新日志 id 以 L+时间戳 生成', nl.id);
  ok(nl.title === '在环岛路翻石头' && nl.duration === 300 && nl.species.length === 2, '空标题自动生成 / 时长封顶 300 / 物种去重', nl.title + ' / ' + nl.duration + ' / ' + nl.species.join(','));
  ok(has(nl.note, '招潮蟹') && nl.dateLabel === '12月25日', '正文与日期标签');
  ok((await api.getJournal()).stats.total === before + 1, '新增后手账 +1');
  await api.addLog({ date: '2026-12-25', type: 'watch', spotId: 'zengcuo', duration: 40, note: '潮线退到第三道沙脊。', species: [] });
  var nl2 = (await api.getJournal()).logs[0];
  ok(nl2.title === '在曾厝垵看一会儿潮' && nl2.typeName === '观潮' && nl2.durationText === '40 分钟', '观潮自动标题', nl2.title);
  var prof = await api.getProfile();
  ok(prof.stats.total === 9 && prof.stats.seen === 12, '我的：9 篇 / 已见 12 种（新增均为已见物种）', prof.stats.seen);
  ok(prof.badges.length === 4 && prof.badges.filter(function (b) { return b.unlocked; }).length === 3, '徽章解锁 3/4（初遇+图鉴家+夜观）', prof.badges.map(function (b) { return b.id + b.progressText + (b.unlocked ? '✓' : ''); }).join(' '));
  ok(prof.calendar.cells.filter(function (c) { return !c.empty; }).length === 31, '12 月日历 31 天');
  ok(prof.calendar.cells.filter(function (c) { return c.empty; }).length === 2, '2026-12-01 是周二，前垫 2 格');
  var todayCell = prof.calendar.cells.filter(function (c) { return c.isToday; })[0];
  ok(todayCell && todayCell.hasLog === true && todayCell.logCount === 2 && todayCell.prime === true, '今天格有 2 篇手账且指数≥82', todayCell && todayCell.logCount);
  ok(prof.seenSpecies.length === 12 && prof.totalSpecies === 24 && prof.wishCount === 4, '我的海篓 12 种');
  var ns2 = await api.saveSettings({ calm: true, unit: 'cm' });
  ok(ns2.calm === true && ns2.unit === 'cm' && (await api.getHome()).calm === true, '保存舒缓动效与单位');
  var dd = await api.getDayDetail('2026-12-21');
  ok(dd.isToday === false && dd.window.lowTime === '09:31' && dd.logs.length === 1 && dd.logs[0].id === 'L20261221', '日历某天详情（12-21）');
  ok(dd.curveImg === '/images/tide/2026-12-21.png', '12-21 有曲线图');
  var ddFar = await api.getDayDetail('2026-12-10');
  ok(ddFar.curveImg === '' && ddFar.events.length >= 2, '超出 ±6 天的日期无曲线图但有潮时');
  var ab = await api.getAbout();
  ok(has(ab.name, '潮间') && ab.safety.length === 3 && has(ab.privacy, '本机'), '关于页文案');
  var rs = await api.resetDemo();
  ok(rs === true && (await api.getJournal()).stats.total === 7 && (await api.getProfile()).wishCount === 4, '重置演示数据恢复 7 篇 / 4 想遇见');
  ok((await api.getHome()).calm === false, '重置后舒缓动效关闭');

  console.log(lines.join('\n'));
  console.log('\n结果：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error('异常：', e); process.exit(2); });
