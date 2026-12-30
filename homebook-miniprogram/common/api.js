/**
 * 数据层：本演示用本地存储模拟后端，接口形状与真实 RESTful 接口一致。
 * 接真实 SpringBoot 服务时，把 CONFIG.apiBase 填上，request() 就会走 wx.request。
 */
const util = require('./util.js');
const data = require('./data.js');
const store = require('./store.js');

const CONFIG = {
  apiBase: '',
  tokenKey: 'homebook:token',
  latency: 90
};

function moneySmart(v) {
  return Math.round(v * 100) % 100 === 0 ? util.money(v, 0) : util.money(v, 2);
}

function request(opt) {
  const o = opt || {};
  return new Promise(function (resolve) {
    const done = function (payload) { resolve(payload); };
    const fire = function () {
      if (CONFIG.apiBase) {
        wx.request({
          url: CONFIG.apiBase + o.path,
          method: o.method || 'GET',
          data: o.data || {},
          header: { 'content-type': 'application/json' },
          success: function (r) { resolve(r.data); },
          fail: function () { resolve(o.mock); }
        });
        return;
      }
      if (typeof o.mock === 'function') done(o.mock());
      else done(o.mock);
    };
    const wait = o.wait === undefined ? CONFIG.latency : o.wait;
    if (wait > 0) setTimeout(fire, wait); else fire();
  });
}

/* ---------------- 装饰 ---------------- */
function decorate(bill, st) {
  const cat = data.catOf(bill.cat) || { name: '其他', ch: '他', color: '#A7ADB2' };
  const mem = data.memberOf(st.members, bill.by);
  const bk = data.bookOf(st.books, bill.book);
  return {
    id: bill.id,
    date: bill.date,
    time: bill.time || '',
    cat: bill.cat,
    catName: cat.name,
    catCh: cat.ch,
    catColor: cat.color,
    icon: '/images/cat/' + bill.cat + '.png',
    type: bill.type,
    amount: bill.amount,
    amountText: moneySmart(bill.amount),
    sign: bill.type === 'in' ? '+' : '-',
    note: bill.note || cat.name,
    by: bill.by,
    byName: mem ? mem.name : '成员',
    book: bill.book,
    bookName: bk ? bk.name : '账本',
    auto: !!bill.auto,
    rule: bill.rule || '',
    dateLabel: util.dayLabel(bill.date)
  };
}

function sortByTime(a, b) {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  return a.id < b.id ? 1 : -1;
}

function billsIn(st, month) {
  return st.bills.filter(function (b) { return month ? b.date.slice(0, 7) === month : true; });
}

function sumOf(list, type) {
  let s = 0;
  for (let i = 0; i < list.length; i++) if (!type || list[i].type === type) s += list[i].amount;
  return Math.round(s * 100) / 100;
}

function bookSpent(st, id) {
  return sumOf(st.bills.filter(function (b) { return b.book === id && b.type === 'out'; }));
}

/* ---------------- 首页 ---------------- */
async function getHome() {
  return request({
    path: '/home', mock: function () {
      const st = store.state();
      const now = new Date();
      const month = util.monthStr(now);
      const today = util.dateStr(now);
      const active = st.books.filter(function (b) { return !b.archived; });
      const activeIds = active.map(function (b) { return b.id; });
      const monthAll = billsIn(st, month).filter(function (b) { return activeIds.indexOf(b.book) >= 0; });
      const income = sumOf(monthAll, 'in');
      const expense = sumOf(monthAll, 'out');
      const b1 = monthAll.filter(function (b) { return b.book === 'b1'; });
      const budgetTotal = st.budget.total;
      const spentB1 = sumOf(b1, 'out');
      const left = Math.round((budgetTotal - spentB1) * 100) / 100;
      const pct = Math.min(100, Math.round((spentB1 / budgetTotal) * 100));
      const over = spentB1 > budgetTotal;

      const books = st.books.map(function (b) {
        const sp = bookSpent(st, b.id);
        return {
          id: b.id, name: b.name, en: b.en, c1: b.c1, c2: b.c2, archived: !!b.archived,
          budgetText: moneySmart(b.budget), spentText: moneySmart(sp),
          pct: Math.min(100, Math.round((sp / b.budget) * 100)),
          over: sp > b.budget
        };
      });

      const week = [];
      for (let i = 6; i >= 0; i--) {
        const d = util.dateStr(new Date(now.getTime() - i * 86400000));
        let v = 0;
        st.bills.forEach(function (b) {
          if (b.date === d && b.type === 'out' && activeIds.indexOf(b.book) >= 0) v += b.amount;
        });
        week.push({ date: d, value: Math.round(v * 100) / 100, label: i === 0 ? '今天' : util.weekday(d).slice(1) });
      }
      const weekMax = Math.max.apply(null, week.map(function (w) { return w.value; }).concat([1]));

      const todayList = st.bills.filter(function (b) { return b.date === today && b.type === 'out'; });
      const recent = monthAll.slice().sort(sortByTime).slice(0, 5).map(function (b) { return decorate(b, st); });

      return {
        month: month,
        monthTitle: util.monthTitle(month),
        greeting: util.greeting(now.getHours()),
        dateLine: (now.getMonth() + 1) + ' 月 ' + now.getDate() + ' 日 · ' + util.weekday(today),
        summary: {
          income: income, expense: expense, balance: Math.round((income - expense) * 100) / 100,
          incomeText: moneySmart(income), expenseText: moneySmart(expense),
          balanceText: moneySmart(income - expense),
          balanceParts: util.splitMoney(income - expense),
          count: monthAll.length
        },
        budget: {
          total: budgetTotal, totalText: moneySmart(budgetTotal), spent: spentB1, spentText: moneySmart(spentB1),
          left: Math.abs(left), leftText: moneySmart(Math.abs(left)), pct: pct, over: over,
          near: !over && pct >= 80
        },
        books: books,
        week: week, weekMax: weekMax,
        today: { spent: Math.round(sumOf(todayList, 'out') * 100) / 100, count: todayList.length },
        recent: recent,
        members: st.members.length,
        sync: { rev: st.rev, at: st.syncAt }
      };
    }
  });
}

/* ---------------- 流水 ---------------- */
async function getBills(params) {
  const p = params || {};
  return request({
    path: '/bills', mock: function () {
      const st = store.state();
      const month = p.month || util.monthStr(new Date());
      let list = billsIn(st, month).slice();
      const total = { income: sumOf(list, 'in'), expense: sumOf(list, 'out') };
      if (p.type === 'out' || p.type === 'in') list = list.filter(function (b) { return b.type === p.type; });
      if (p.cat) list = list.filter(function (b) { return b.cat === p.cat; });
      list.sort(p.sort === 'amount'
        ? function (a, b) { return b.amount - a.amount; }
        : sortByTime);
      const groups = [];
      const index = {};
      list.forEach(function (b) {
        const key = b.date;
        if (index[key] === undefined) {
          index[key] = groups.length;
          groups.push({ date: key, label: util.dayLabel(key), weekday: util.weekday(key), total: 0, out: 0, in: 0, items: [] });
        }
        const g = groups[index[key]];
        const d = decorate(b, st);
        g.items.push(d);
        if (d.type === 'in') { g.in += d.amount; g.total += d.amount; } else { g.out += d.amount; g.total -= d.amount; }
      });
      groups.forEach(function (g) {
        g.outText = moneySmart(g.out);
        g.inText = moneySmart(g.in);
        g.totalText = (g.total < 0 ? '-' : '') + moneySmart(Math.abs(g.total));
        g.totalLabel = g.in > 0 && g.out > 0 ? ('收 ' + g.inText + ' · 支 ' + g.outText) : (g.in > 0 ? '收入 ' + g.inText : '支出 ' + g.outText);
      });
      return {
        month: month, monthTitle: util.monthTitle(month),
        groups: groups, count: list.length,
        summary: {
          income: total.income, expense: total.expense,
          balance: Math.round((total.income - total.expense) * 100) / 100,
          incomeText: moneySmart(total.income), expenseText: moneySmart(total.expense),
          balanceText: moneySmart(total.income - total.expense)
        }
      };
    }
  });
}

async function getBill(id) {
  return request({
    path: '/bills/' + id, mock: function () {
      const st = store.state();
      const b = st.bills.filter(function (x) { return x.id === id; })[0];
      return { bill: b ? decorate(b, st) : null };
    }
  });
}

function addBill(input) {
  const p = input || {};
  return request({
    path: '/bills', method: 'POST', mock: function () {
      const st = store.state();
      const cat = data.catOf(p.cat) || data.catOf('other');
      const amount = Math.round(Number(p.amount) * 100) / 100;
      if (!(amount > 0)) return { ok: false, msg: '金额要大于 0' };
      const now = new Date();
      const bill = {
        id: store.newId(),
        date: p.date || util.dateStr(now),
        time: util.pad(now.getHours()) + ':' + util.pad(now.getMinutes()),
        cat: cat.id,
        type: cat.kind === 'in' ? 'in' : 'out',
        amount: amount,
        note: (p.note || '').slice(0, 24) || cat.name,
        by: p.by || 'u1',
        book: p.book || 'b1',
        auto: 0,
        rule: ''
      };
      st.bills.unshift(bill);
      store.touch();
      return { ok: true, bill: decorate(bill, st) };
    }
  });
}

function updateBill(id, patch) {
  return request({
    path: '/bills/' + id, method: 'PUT', mock: function () {
      const st = store.state();
      const b = st.bills.filter(function (x) { return x.id === id; })[0];
      if (!b) return { ok: false, msg: '这笔账已经不在了' };
      if (patch.amount !== undefined) b.amount = Math.round(Number(patch.amount) * 100) / 100;
      if (patch.cat) {
        const cat = data.catOf(patch.cat);
        if (cat) { b.cat = cat.id; b.type = cat.kind === 'in' ? 'in' : 'out'; }
      }
      if (patch.date) b.date = patch.date;
      if (patch.note !== undefined) b.note = String(patch.note).slice(0, 24);
      if (patch.book) b.book = patch.book;
      b.auto = 0;
      store.touch();
      return { ok: true, bill: decorate(b, st) };
    }
  });
}

function deleteBill(id) {
  return request({
    path: '/bills/' + id, method: 'DELETE', mock: function () {
      const st = store.state();
      const before = st.bills.length;
      st.bills = st.bills.filter(function (b) { return b.id !== id; });
      if (st.bills.length === before) return { ok: false, msg: '这笔账已经不在了' };
      store.touch();
      return { ok: true };
    }
  });
}

/* ---------------- 统计 ---------------- */
async function getStats(range) {
  const r = range || 'month';
  return request({
    path: '/stats?range=' + r, mock: function () {
      const st = store.state();
      const now = new Date();
      const today = util.dateStr(now);
      let from;
      if (r === 'week') from = util.dateStr(new Date(now.getTime() - 6 * 86400000));
      else if (r === 'year') from = util.dateStr(new Date(now.getFullYear(), now.getMonth() - 5, 1));
      else from = util.monthStr(now) + '-01';

      const scoped = st.bills.filter(function (b) {
        return b.book === 'b1' && b.type === 'out' && b.date >= from && b.date <= today;
      });
      const total = sumOf(scoped, 'out');
      const map = {};
      let count = 0;
      scoped.forEach(function (b) {
        if (!map[b.cat]) map[b.cat] = { id: b.cat, amount: 0, count: 0 };
        map[b.cat].amount += b.amount;
        map[b.cat].count += 1;
        count += 1;
      });
      const cats = Object.keys(map).map(function (k) {
        const cat = data.catOf(k) || { name: '其他', color: '#A7ADB2' };
        return {
          id: k, name: cat.name, color: cat.color, amount: Math.round(map[k].amount * 100) / 100,
          count: map[k].count, pct: total > 0 ? Math.round((map[k].amount / total) * 1000) / 10 : 0,
          amountText: moneySmart(map[k].amount)
        };
      }).sort(function (a, b) { return b.amount - a.amount; });

      // 近 6 个月：收支、净结余、累计净资产
      const months = [];
      let base = 86000;
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = util.monthStr(d);
        const list = billsIn(st, key).filter(function (b) {
          const bk = data.bookOf(st.books, b.book);
          return !bk || !bk.archived;
        });
        const inc = sumOf(list, 'in');
        const exp = sumOf(list, 'out');
        base += inc - exp;
        months.push({
          key: key, label: (d.getMonth() + 1) + ' 月',
          income: inc, expense: exp, net: Math.round((inc - exp) * 100) / 100,
          asset: Math.round(base * 100) / 100
        });
      }

      // 一句洞察：最大支出分类与环比
      let insight = '';
      if (cats.length) {
        const top = cats[0];
        const prevKey = util.monthStr(new Date(now.getFullYear(), now.getMonth() - 1, 1));
        const prev = st.bills.filter(function (b) {
          return b.book === 'b1' && b.cat === top.id && b.type === 'out' && b.date.slice(0, 7) === prevKey;
        });
        const prevSum = sumOf(prev, 'out');
        const diff = prevSum > 0 ? Math.round(((top.amount - (r === 'month' ? prevSum : top.amount * 0.9)) / Math.max(prevSum, 1)) * 100) : 0;
        insight = r === 'month' && prevSum > 0
          ? (top.name + '占了 ' + top.pct + '%，' + (diff >= 0 ? '比上月多 ' : '比上月少 ') + Math.abs(diff) + '%。')
          : (top.name + '是这段时间最大的一笔流向，共 ' + top.amountText + ' 元。');
      }
      return {
        range: r, from: from, to: today, total: total, totalText: moneySmart(total), count: count,
        cats: cats, months: months, insight: insight,
        topAmountText: cats.length ? cats[0].amountText : '0'
      };
    }
  });
}

/* ---------------- 账本 / 周期账 ---------------- */
async function getBooks() {
  return request({
    path: '/books', mock: function () {
      const st = store.state();
      const list = st.books.map(function (b) {
        const sp = bookSpent(st, b.id);
        const cnt = st.bills.filter(function (x) { return x.book === b.id; }).length;
        return {
          id: b.id, name: b.name, en: b.en, kind: b.kind, desc: b.desc, c1: b.c1, c2: b.c2,
          archived: !!b.archived, members: b.members || 2, count: cnt,
          budget: b.budget, budgetText: moneySmart(b.budget), spent: sp, spentText: moneySmart(sp),
          left: Math.max(0, b.budget - sp), leftText: moneySmart(Math.max(0, b.budget - sp)),
          pct: Math.min(100, Math.round((sp / b.budget) * 100)), over: sp > b.budget
        };
      });
      return { list: list, active: list.filter(function (x) { return !x.archived; }).length };
    }
  });
}

function addBook(input) {
  const p = input || {};
  return request({
    path: '/books', method: 'POST', mock: function () {
      const st = store.state();
      const name = String(p.name || '').trim();
      if (!name) return { ok: false, msg: '先给账本起个名字' };
      if (st.books.some(function (b) { return b.name === name; })) return { ok: false, msg: '已经有一个同名账本了' };
      const budget = Math.round(Number(p.budget || 0) * 100) / 100;
      const palettes = [['#A8B5A0', '#7E8F78'], ['#C7A38F', '#A07F6B'], ['#97A8BF', '#71839A'], ['#C0A6B8', '#9A7E94']];
      const pal = palettes[st.books.length % palettes.length];
      const book = {
        id: 'b' + (st.books.length + 1) + 'x' + (st.seq % 1000),
        name: name, en: 'CUSTOM', kind: 'project', desc: p.desc || '自己新建的临时账本',
        budget: budget || 3000, c1: pal[0], c2: pal[1], archived: false, members: 1
      };
      st.books.push(book);
      store.touch();
      return { ok: true, book: book };
    }
  });
}

function setArchive(id, flag) {
  return request({
    path: '/books/' + id + '/archive', method: 'PATCH', mock: function () {
      const st = store.state();
      const b = data.bookOf(st.books, id);
      if (!b) return { ok: false, msg: '账本不存在' };
      b.archived = !!flag;
      store.touch();
      return { ok: true };
    }
  });
}

async function getRules() {
  return request({
    path: '/rules', mock: function () {
      const st = store.state();
      const month = util.monthStr(new Date());
      return {
        rules: st.rules.map(function (r) {
          const cat = data.catOf(r.cat) || { name: '其他', color: '#A7ADB2', ch: '他' };
          const made = st.bills.some(function (b) { return b.rule === r.id && b.date.slice(0, 7) === month; });
          return {
            id: r.id, name: r.name, amount: r.amount, amountText: moneySmart(r.amount), kind: r.kind,
            cat: r.cat, catName: cat.name, catColor: cat.color, icon: '/images/cat/' + r.cat + '.png',
            day: r.day, book: r.book, on: !!r.on, note: r.note, made: made
          };
        }),
        month: month, monthTitle: util.monthTitle(month)
      };
    }
  });
}

function toggleRule(id, on) {
  return request({
    path: '/rules/' + id, method: 'PATCH', mock: function () {
      const st = store.state();
      const r = st.rules.filter(function (x) { return x.id === id; })[0];
      if (!r) return { ok: false, msg: '规则不存在' };
      r.on = !!on;
      store.touch();
      return { ok: true };
    }
  });
}

/** 模拟服务端每日 01:00 的定时任务：把本月已到日期、尚未生成的周期账补上 */
function runRecurring() {
  return request({
    path: '/recurring/run', method: 'POST', mock: function () {
      const st = store.state();
      const now = new Date();
      const month = util.monthStr(now);
      const made = [];
      st.rules.forEach(function (r) {
        if (!r.on) return;
        if (r.day > now.getDate()) return;
        const exists = st.bills.some(function (b) { return b.rule === r.id && b.date.slice(0, 7) === month; });
        if (exists) return;
        const cat = data.catOf(r.cat);
        const d = new Date(now.getFullYear(), now.getMonth(), r.day);
        st.bills.unshift({
          id: store.newId(),
          date: util.dateStr(d), time: '01:00', cat: r.cat, type: cat && cat.kind === 'in' ? 'in' : 'out',
          amount: r.amount, note: '系统自动生成：' + r.name, by: 'u1', book: r.book, auto: 1, rule: r.id
        });
        made.push(r.name);
      });
      if (made.length) store.touch();
      return { ok: true, count: made.length, names: made };
    }
  });
}

/* ---------------- 我们家 ---------------- */
async function getFamily() {
  return request({
    path: '/family', mock: function () {
      const st = store.state();
      const month = util.monthStr(new Date());
      const list = billsIn(st, month).filter(function (b) { return b.book === 'b1' && b.type === 'out'; });
      const total = sumOf(list, 'out');
      const rows = st.members.map(function (m) {
        const mine = list.filter(function (b) { return b.by === m.id; });
        const sp = sumOf(mine, 'out');
        return {
          id: m.id, name: m.name, role: m.role, tag: m.tag, avatar: m.avatar, initial: m.initial, isMe: m.id === 'u1',
          spent: sp, spentText: moneySmart(sp), count: mine.length,
          pct: total > 0 ? Math.round((sp / total) * 100) : 0
        };
      }).sort(function (a, b) { return b.spent - a.spent; });
      const roleText = { owner: '管理员', edit: '可编辑', read: '只读' };
      rows.forEach(function (r) { r.roleText = roleText[r.role] || '可编辑'; });
      return {
        name: '刘子琳的家', en: 'OUR HOME', members: rows, total: total, totalText: moneySmart(total),
        month: month, monthTitle: util.monthTitle(month), count: list.length,
        sync: { rev: st.rev, at: st.syncAt }, owner: 'u1'
      };
    }
  });
}

function setRole(id, role) {
  return request({
    path: '/family/' + id + '/role', method: 'PATCH', mock: function () {
      const st = store.state();
      const m = data.memberOf(st.members, id);
      if (!m) return { ok: false, msg: '成员不存在' };
      if (m.role === 'owner') return { ok: false, msg: '管理员不能改自己的权限' };
      const tag = { edit: '可编辑', read: '只读' };
      m.role = role === 'read' ? 'read' : 'edit';
      m.tag = tag[m.role];
      store.touch();
      return { ok: true, role: m.role };
    }
  });
}

/* ---------------- 预算 ---------------- */
async function getBudget() {
  return request({
    path: '/budget', mock: function () {
      const st = store.state();
      const now = new Date();
      const month = util.monthStr(now);
      const list = billsIn(st, month).filter(function (b) { return b.book === 'b1' && b.type === 'out'; });
      const spent = sumOf(list, 'out');
      const cats = Object.keys(st.budget.cats).map(function (k) {
        const cat = data.catOf(k) || { name: '其他', color: '#A7ADB2' };
        const sp = sumOf(list.filter(function (b) { return b.cat === k; }), 'out');
        const bg = st.budget.cats[k];
        return {
          id: k, name: cat.name, color: cat.color, icon: '/images/cat/' + k + '.png',
          budget: bg, budgetText: moneySmart(bg), spent: sp, spentText: moneySmart(sp),
          pct: bg > 0 ? Math.min(100, Math.round((sp / bg) * 100)) : 0,
          over: sp > bg, leftText: moneySmart(Math.max(0, bg - sp))
        };
      }).sort(function (a, b) { return b.pct - a.pct; });
      const history = [];
      for (let i = 2; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = util.monthStr(d);
        const v = sumOf(billsIn(st, key).filter(function (b) { return b.book === 'b1' && b.type === 'out'; }), 'out');
        history.push({
          key: key, label: (d.getMonth() + 1) + ' 月', spent: v, spentText: moneySmart(v),
          pct: Math.min(100, Math.round((v / st.budget.total) * 100)), over: v > st.budget.total
        });
      }
      const left = Math.round((st.budget.total - spent) * 100) / 100;
      return {
        total: st.budget.total, totalText: moneySmart(st.budget.total),
        spent: spent, spentText: moneySmart(spent),
        left: Math.abs(left), leftText: moneySmart(Math.abs(left)),
        pct: Math.min(100, Math.round((spent / st.budget.total) * 100)), over: spent > st.budget.total,
        near: spent <= st.budget.total && spent / st.budget.total >= 0.8,
        cats: cats, history: history, monthTitle: util.monthTitle(month)
      };
    }
  });
}

function setBudget(patch) {
  return request({
    path: '/budget', method: 'PUT', mock: function () {
      const st = store.state();
      if (patch && patch.total !== undefined) {
        const v = Math.round(Number(patch.total) * 100) / 100;
        if (!(v > 0)) return { ok: false, msg: '预算要大于 0' };
        st.budget.total = v;
      }
      if (patch && patch.cats) {
        Object.keys(patch.cats).forEach(function (k) {
          const v = Math.round(Number(patch.cats[k]) * 100) / 100;
          if (v >= 0) st.budget.cats[k] = v;
        });
      }
      store.touch();
      return { ok: true };
    }
  });
}

/* ---------------- 导出 ---------------- */
function csvText(month) {
  const st = store.state();
  const m = month || util.monthStr(new Date());
  const rows = ['日期,时间,类型,分类,金额,账本,记录人,备注,来源'];
  billsIn(st, m).slice().sort(sortByTime).forEach(function (b) {
    const d = decorate(b, st);
    rows.push([
      d.date, d.time, d.type === 'in' ? '收入' : '支出', d.catName, d.amount.toFixed(2),
      d.bookName, d.byName, '"' + String(d.note).replace(/"/g, '""') + '"', d.auto ? '周期账' : '手动'
    ].join(','));
  });
  return rows.join('\n');
}

function resetDemo() {
  return request({
    path: '/demo/reset', method: 'POST', wait: 60, mock: function () {
      store.reset();
      return { ok: true };
    }
  });
}

module.exports = {
  CONFIG: CONFIG,
  moneySmart: moneySmart,
  request: request,
  getHome: getHome,
  getBills: getBills,
  getBill: getBill,
  addBill: addBill,
  updateBill: updateBill,
  deleteBill: deleteBill,
  getStats: getStats,
  getBooks: getBooks,
  addBook: addBook,
  setArchive: setArchive,
  getRules: getRules,
  toggleRule: toggleRule,
  runRecurring: runRecurring,
  getFamily: getFamily,
  setRole: setRole,
  getBudget: getBudget,
  setBudget: setBudget,
  csvText: csvText,
  resetDemo: resetDemo
};
