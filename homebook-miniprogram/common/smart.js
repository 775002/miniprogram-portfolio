/**
 * 智能录入的本地解析：
 * 1) parse(text) 把一句口语 / 一行文字拆成「金额 + 分类 + 日期 + 备注」；
 * 2) 语音与拍照走的是演示语料（真实项目里换成云端 ASR / OCR 的结果即可）。
 * 规则都在 KEYWORDS 里，可读可改。
 */
const util = require('./util.js');

const KEYWORDS = [
  ['market', ['买菜', '菜市场', '超市', '菜场', '生鲜', '水果', '肉', '鸡蛋', '蔬菜']],
  ['food', ['吃', '饭', '面', '午餐', '晚餐', '早餐', '外卖', '火锅', '烧烤', '聚餐', '食堂', '便当']],
  ['coffee', ['咖啡', '拿铁', '美式', '星巴克', '奶茶']],
  ['snack', ['零食', '薯片', '蛋糕', '面包', '甜点']],
  ['taxi', ['打车', '滴滴', '出租车', '网约车']],
  ['traffic', ['地铁', '公交', '加油', '停车', '高速', '车票']],
  ['home', ['房租', '物业', '房贷', '租金', '装修', '瓷砖', '橱柜']],
  ['utility', ['水电', '电费', '水费', '燃气', '煤气']],
  ['phone', ['话费', '宽带', '流量', '充话费']],
  ['shop', ['买东西', '购物', '买了', '衣服', '鞋', '四件套', '收纳']],
  ['cloth', ['服饰', '外套', '裤子', '裙子']],
  ['daily', ['纸巾', '洗衣液', '牙膏', '洗发水', '日用']],
  ['med', ['药', '医院', '挂号', '体检', '感冒']],
  ['study', ['学费', '兴趣班', '书', '绘本', '课程', '培训']],
  ['fun', ['电影', '游戏', '门票', 'KTV', '演出']],
  ['travel', ['机票', '酒店', '民宿', '旅行', '旅游', '景区']],
  ['pet', ['猫粮', '猫砂', '宠物', '狗粮']],
  ['gift', ['红包', '份子', '礼物', '随礼', '心意', '给爸妈']],
  ['beauty', ['美容', '美发', '剪头', '护肤', '化妆']],
  ['sport', ['健身', '跑步', '球馆', '运动', '瑜伽']],
  ['kid', ['孩子', '宝宝', '小满', '玩具', '奶粉']],
  ['insure', ['保险', '保费']],
  ['repay', ['还款', '信用卡', '花呗', '借呗']],
  ['bonus', ['奖金', '年终奖', '提成']],
  ['salary', ['工资', '月薪', '发薪', '薪水']],
  ['parttime', ['兼职', '外快', '接单']],
  ['invest', ['理财', '利息', '分红', '基金']],
  ['redpack', ['红包收到', '压岁钱', '收了红包']]
];

const IN_WORDS = ['工资', '奖金', '收到', '报销', '退款', '返现', '红包收到', '压岁钱', '月薪', '利息', '分红', '进账', '收入'];

function norm(text) {
  return String(text || '')
    .replace(/[，,。、!！?？]/g, ' ')
    .replace(/\.(?!\d)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parse(text) {
  const raw = norm(text);
  const s = raw;
  const res = { amount: 0, cat: '', catName: '', type: 'out', date: util.dateStr(new Date()), note: '', conf: 0, text: raw };
  if (!s) { res.cat = 'other'; return res; }

  // 金额：取句子里最大的数字（排除“X月X日”“X号”这类日期数字）
  const cleaned = s.replace(/\d+\s*月\s*\d+\s*[日号]?/g, ' ').replace(/\d+\s*[日号]/g, ' ');
  const nums = cleaned.match(/\d+(\.\d{1,2})?/g);
  if (nums && nums.length) {
    let max = 0;
    for (let i = 0; i < nums.length; i++) max = Math.max(max, parseFloat(nums[i]));
    res.amount = Math.round(max * 100) / 100;
    res.conf += 1;
  }

  // 日期词
  const d = new Date();
  let dateShift = 0;
  if (/大前天/.test(s)) dateShift = -3;
  else if (/前天/.test(s)) dateShift = -2;
  else if (/昨天|昨晚|昨儿/.test(s)) dateShift = -1;
  else if (/今天|今晚/.test(s)) dateShift = 0;
  if (dateShift) {
    const t = new Date(d.getTime() + dateShift * 86400000);
    res.date = util.dateStr(t);
    s.replace(/大前天|前天|昨天|昨晚|昨儿|今天|今晚/g, ' ');
  }

  // 收 / 支
  for (let i = 0; i < IN_WORDS.length; i++) {
    if (s.indexOf(IN_WORDS[i]) >= 0) { res.type = 'in'; break; }
  }
  // 明确说“花了 / 买了 / 付”时按支出
  if (/(花了|付了|支付|买了|充了)/.test(s)) res.type = 'out';

  // 分类：按关键词表顺序命中第一个
  for (let i = 0; i < KEYWORDS.length; i++) {
    const cat = KEYWORDS[i][0];
    const words = KEYWORDS[i][1];
    for (let j = 0; j < words.length; j++) {
      if (s.indexOf(words[j]) >= 0) { res.cat = cat; break; }
    }
    if (res.cat) break;
  }
  if (!res.cat) res.cat = res.type === 'in' ? 'other_in' : 'other';
  // 收支与分类要对得上：说“收到红包”却落到支出分类时，归到收入类
  const IN_CATS = ['salary', 'bonus', 'parttime', 'invest', 'redpack', 'other_in'];
  const isIn = IN_CATS.indexOf(res.cat) >= 0;
  if (res.type === 'in' && !isIn) res.cat = s.indexOf('红包') >= 0 ? 'redpack' : 'other_in';
  if (res.type === 'out' && isIn) res.cat = 'other';
  res.conf += res.cat && res.cat !== 'other' ? 1 : 0;

  // 备注：去掉金额与日期词后剩下的口语
  let note = s.replace(/\d+(\.\d{1,2})?\s*(元|块|钱|rmb)?/gi, ' ')
    .replace(/大前天|前天|昨天|昨晚|昨儿|今天|今晚/g, ' ')
    .replace(/\s+/g, '')
    .trim();
  if (note.length > 14) note = note.slice(0, 14);
  res.note = note || '语音记账';

  return res;
}

/* 语音识别的演示语料：真实项目里是 ASR 的转写文本 */
const VOICE = [
  '昨天晚上超市买菜 86.5 元',
  '打车回家 32 块',
  '今天下午楼下咖啡 36',
  '收到红包 500',
  '周末带小满看电影 78',
  '交了这个月水电 186',
  '同事聚餐 AA 128',
  '妈妈转了生活费 2000'
];

/* 小票 OCR 的演示结果：真实项目里是 OCR 返回的行项目 */
const RECEIPT = {
  shop: '永辉超市 · 中关村店',
  time: '12-18 19:42',
  items: [
    { name: '五花肉 500g', price: 38.6 },
    { name: '有机青菜', price: 12.8 },
    { name: '鲜牛奶 950ml', price: 22.5 },
    { name: '土鸡蛋 10 枚', price: 26.9 },
    { name: '厨房纸巾', price: 19.9 },
    { name: '当季砂糖橘', price: 36.1 }
  ],
  total: 156.8,
  cat: 'market'
};

module.exports = {
  KEYWORDS: KEYWORDS,
  VOICE: VOICE,
  RECEIPT: RECEIPT,
  norm: norm,
  parse: parse
};
