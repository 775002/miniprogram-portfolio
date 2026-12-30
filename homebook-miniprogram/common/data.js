/**
 * 内置内容源：分类 / 账本 / 成员 / 周期规则 / 种子流水
 * 所有种子都按「相对当前月份」生成，首次打开或重置演示数据时写入本地存储。
 */
const pad = function (n) { return (n < 10 ? '0' : '') + n; };
const NOW = new Date();

/* ---------------- 分类：支 24 项 + 收 6 项 ---------------- */
const CATS = [
  { id: 'food', name: '餐饮', ch: '餐', color: '#C98B74', kind: 'out' },
  { id: 'market', name: '买菜', ch: '菜', color: '#7FA894', kind: 'out' },
  { id: 'snack', name: '零食', ch: '零', color: '#DFAF78', kind: 'out' },
  { id: 'coffee', name: '咖啡', ch: '啡', color: '#A98672', kind: 'out' },
  { id: 'traffic', name: '交通', ch: '行', color: '#8CA7BC', kind: 'out' },
  { id: 'taxi', name: '打车', ch: '车', color: '#9AAFC0', kind: 'out' },
  { id: 'home', name: '住房', ch: '房', color: '#B08A70', kind: 'out' },
  { id: 'utility', name: '水电', ch: '电', color: '#D6B06A', kind: 'out' },
  { id: 'phone', name: '通讯', ch: '话', color: '#93A9A0', kind: 'out' },
  { id: 'shop', name: '购物', ch: '购', color: '#C79AA3', kind: 'out' },
  { id: 'cloth', name: '服饰', ch: '衣', color: '#C4A0A4', kind: 'out' },
  { id: 'daily', name: '日用', ch: '日', color: '#A7B29E', kind: 'out' },
  { id: 'med', name: '医疗', ch: '医', color: '#C68C8C', kind: 'out' },
  { id: 'study', name: '教育', ch: '学', color: '#8B9FBD', kind: 'out' },
  { id: 'fun', name: '娱乐', ch: '娱', color: '#B49FC2', kind: 'out' },
  { id: 'travel', name: '旅行', ch: '游', color: '#7FADAE', kind: 'out' },
  { id: 'pet', name: '宠物', ch: '宠', color: '#D1AC89', kind: 'out' },
  { id: 'gift', name: '人情', ch: '礼', color: '#CD8F87', kind: 'out' },
  { id: 'beauty', name: '美容', ch: '美', color: '#D6A4AE', kind: 'out' },
  { id: 'sport', name: '运动', ch: '动', color: '#86AC9E', kind: 'out' },
  { id: 'kid', name: '孩子', ch: '娃', color: '#D8A88E', kind: 'out' },
  { id: 'insure', name: '保险', ch: '保', color: '#9EA7B6', kind: 'out' },
  { id: 'repay', name: '还款', ch: '还', color: '#B49D91', kind: 'out' },
  { id: 'other', name: '其他', ch: '他', color: '#A7ADB2', kind: 'out' },
  { id: 'salary', name: '工资', ch: '薪', color: '#6F9C8E', kind: 'in' },
  { id: 'bonus', name: '奖金', ch: '奖', color: '#D8A85C', kind: 'in' },
  { id: 'parttime', name: '兼职', ch: '兼', color: '#8CA7BC', kind: 'in' },
  { id: 'invest', name: '理财', ch: '财', color: '#B49FC2', kind: 'in' },
  { id: 'redpack', name: '红包', ch: '红', color: '#CC8B84', kind: 'in' },
  { id: 'other_in', name: '其他', ch: '他', color: '#A7ADB2', kind: 'in' }
];

/* ---------------- 多账本 ---------------- */
const BOOKS = [
  {
    id: 'b1', name: '家庭日常', en: 'DAILY', kind: 'daily',
    budget: 6000, c1: '#7C9C92', c2: '#4F7168', archived: false,
    desc: '房租、买菜、水电与日常零碎', members: 4
  },
  {
    id: 'b2', name: '装修预算', en: 'RENOVATION', kind: 'project',
    budget: 80000, c1: '#C08A73', c2: '#9C6350', archived: false,
    desc: '老房翻新，硬装到软装都在这里', members: 2
  },
  {
    id: 'b3', name: '旅行基金', en: 'TRAVEL FUND', kind: 'fund',
    budget: 15000, c1: '#8799B4', c2: '#657898', archived: false,
    desc: '明年春天，一家人去看海', members: 4
  },
  {
    id: 'b4', name: '2025 夏日露营', en: 'ARCHIVED', kind: 'project',
    budget: 8000, c1: '#B3A791', c2: '#8D826E', archived: true,
    desc: '已结束的临时账本，随时可以翻看', members: 3
  }
];

/* ---------------- 家庭成员 ---------------- */
const MEMBERS = [
  { id: 'u1', name: '刘子琳', role: 'owner', tag: '管理员', avatar: '/images/art/av1.jpg', initial: '琳' },
  { id: 'u2', name: '妈妈', role: 'edit', tag: '可编辑', avatar: '/images/art/av2.jpg', initial: '妈' },
  { id: 'u3', name: '爸爸', role: 'edit', tag: '可编辑', avatar: '/images/art/av3.jpg', initial: '爸' },
  { id: 'u4', name: '小满', role: 'read', tag: '只读', avatar: '/images/art/av4.jpg', initial: '满' }
];

/* ---------------- 周期账规则 ---------------- */
const RULES = [
  { id: 'r1', name: '房租', amount: 3200, cat: 'home', kind: 'out', day: 1, book: 'b1', on: true, note: '每月 1 日自动记' },
  { id: 'r2', name: '我的工资', amount: 12800, cat: 'salary', kind: 'in', day: 10, book: 'b1', on: true, note: '每月 10 日自动记' },
  { id: 'r3', name: '妈妈的工资', amount: 10500, cat: 'salary', kind: 'in', day: 12, book: 'b1', on: true, note: '每月 12 日自动记' },
  { id: 'r4', name: '家庭宽带', amount: 99, cat: 'phone', kind: 'out', day: 15, book: 'b1', on: true, note: '每月 15 日自动记' },
  { id: 'r5', name: '小满兴趣班', amount: 800, cat: 'study', kind: 'out', day: 9, book: 'b1', on: false, note: '开着才会自动生成' }
];

/* ---------------- 月度预算（家庭日常） ---------------- */
const BUDGET = {
  total: 6000,
  cats: { food: 1500, market: 1600, shop: 800, fun: 400, coffee: 200, traffic: 300, kid: 400, other: 800 }
};

/* ---------------- 种子流水：每月一套固定节奏 ---------------- */
// [日, 分类, 金额, 备注, 记录人, 账本, 是否系统自动, 规则id]
const PLAN = [
  [1, 'home', 3200, '本月房租', 'u1', 'b1', 1, 'r1'],
  [2, 'food', 68, '楼下小面馆', 'u1', 'b1'],
  [3, 'market', 92.5, '早市买菜', 'u2', 'b1'],
  [4, 'coffee', 32, '美式加奶', 'u1', 'b1'],
  [5, 'fun', 78, '周末电影两张', 'u3', 'b1'],
  [6, 'traffic', 24, '地铁充值', 'u1', 'b1'],
  [7, 'market', 78, '青菜与鸡蛋', 'u2', 'b1'],
  [8, 'shop', 268, '换季四件套', 'u2', 'b1'],
  [9, 'kid', 96, '绘本两本', 'u2', 'b1'],
  [10, 'salary', 12800, '月薪到账', 'u1', 'b1', 1, 'r2'],
  [11, 'market', 86, '鱼与水果', 'u2', 'b1'],
  [12, 'salary', 10500, '月薪到账', 'u2', 'b1', 1, 'r3'],
  [13, 'food', 56, '工作日午餐', 'u1', 'b1'],
  [14, 'utility', 186, '水电燃气', 'u1', 'b1'],
  [15, 'phone', 99, '家庭宽带', 'u1', 'b1', 1, 'r4'],
  [16, 'coffee', 36, '燕麦拿铁', 'u2', 'b1'],
  [17, 'gift', 200, '给爸妈的心意', 'u1', 'b1'],
  [18, 'market', 63, '周末买菜', 'u2', 'b1'],
  [19, 'food', 42, '早餐与豆浆', 'u3', 'b1'],
  [20, 'fun', 78, '电影两张', 'u3', 'b1'],
  [21, 'food', 188, '朋友聚餐', 'u3', 'b1'],
  [22, 'shop', 136, '厨房收纳盒', 'u2', 'b1'],
  [23, 'med', 58, '感冒药', 'u1', 'b1'],
  [24, 'market', 81, '一周菜钱', 'u2', 'b1'],
  [25, 'pet', 132, '猫粮与猫砂', 'u2', 'b1'],
  [26, 'food', 64, '加班外卖', 'u1', 'b1'],
  [27, 'market', 74, '当季水果', 'u2', 'b1'],
  [28, 'daily', 59, '纸巾与洗衣液', 'u2', 'b1'],
  [29, 'traffic', 6, '公交', 'u1', 'b1'],
  [30, 'food', 96, '月末小聚', 'u3', 'b1']
];

// 临时账本的大额支出：[月偏移, 日, 分类, 金额, 备注, 记录人, 账本]
const BIG = [
  [2, 6, 'home', 28000, '硬装首付款', 'u1', 'b2'],
  [1, 8, 'home', 12000, '瓷砖与地板', 'u1', 'b2'],
  [1, 20, 'home', 8600, '橱柜定金', 'u2', 'b2'],
  [0, 9, 'home', 4200, '乳胶漆与人工', 'u1', 'b2'],
  [1, 14, 'travel', 2360, '往返机票', 'u1', 'b3'],
  [1, 16, 'travel', 1280, '海边民宿两晚', 'u2', 'b3'],
  [0, 5, 'travel', 460, '景区门票', 'u1', 'b3'],
  [4, 12, 'travel', 1800, '露营地与烧烤', 'u1', 'b4'],
  [5, 3, 'travel', 1200, '帐篷租赁', 'u1', 'b4']
];

function catOf(id) {
  for (let i = 0; i < CATS.length; i++) if (CATS[i].id === id) return CATS[i];
  return null;
}

function bookOf(list, id) {
  for (let i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
  return null;
}

function memberOf(list, id) {
  for (let i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
  return null;
}

/** 生成种子流水（按当前月份往前推 6 个月） */
function seedBills() {
  const out = [];
  let n = 0;
  function push(offset, day, catId, amount, note, by, book, auto, rule) {
    const d = new Date(NOW.getFullYear(), NOW.getMonth() - offset, day);
    const start = new Date(NOW.getFullYear(), NOW.getMonth() - offset, 1);
    let date = d;
    if (offset === 0 && d.getTime() > NOW.getTime()) return;
    // 2 月、小月没有 30 / 31 日时落到月末
    if (date.getMonth() !== start.getMonth()) date = new Date(NOW.getFullYear(), NOW.getMonth() - offset + 1, 0);
    const cat = catOf(catId);
    n += 1;
    out.push({
      id: 's' + n,
      date: date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()),
      time: pad(8 + (n % 12)) + ':' + pad((n * 7) % 60),
      cat: catId,
      type: cat && cat.kind === 'in' ? 'in' : 'out',
      amount: amount,
      note: note,
      by: by,
      book: book,
      auto: auto ? 1 : 0,
      rule: rule || ''
    });
  }
  for (let m = 0; m < 6; m++) {
    for (let i = 0; i < PLAN.length; i++) {
      const p = PLAN[i];
      push(m, p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7]);
    }
  }
  for (let i = 0; i < BIG.length; i++) {
    const b = BIG[i];
    push(b[0], b[1], b[2], b[3], b[4], b[5], b[6]);
  }
  out.sort(function (a, b) {
    return a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
  });
  return out;
}

const TIPS = [
  '一周记满 5 天，月底才发现钱花在了哪里——不如从今天开始。',
  '外卖与咖啡是家庭账本里最容易长大的一项，先看清它。',
  '把房租、工资交给周期账，你只需要记那些“意外”。',
  '预算不是限制，是提前给想买的东西留好位置。',
  '一家人一起记，比一个人坚持更容易。',
  '临时账本用完就归档，家庭日常才不会被大额支出冲乱。'
];

module.exports = {
  NOW: NOW,
  CATS: CATS,
  BOOKS: BOOKS,
  MEMBERS: MEMBERS,
  RULES: RULES,
  BUDGET: BUDGET,
  TIPS: TIPS,
  catOf: catOf,
  bookOf: bookOf,
  memberOf: memberOf,
  seedBills: seedBills
};
