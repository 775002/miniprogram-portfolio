/**
 * 婚礼信息集中配置
 * 新人只需修改本文件，全部页面同步生效。
 */
const WEDDING = {
  // ---------- 新人 ----------
  groom: {
    name: '林深',
    pinyin: 'LIN SHEN',
    phone: '13800138000',
    role: '新郎',
    tag: '把喜欢说成一辈子'
  },
  bride: {
    name: '苏晚',
    pinyin: 'SU WAN',
    phone: '13900139000',
    role: '新娘',
    tag: '余生请多指教'
  },

  // ---------- 婚礼时间 ----------
  // ISO 时间，倒计时以此为准
  dateISO: '2026-05-20T15:00:00+08:00',
  dateText: '2026 年 5 月 20 日',
  weekday: '星期三',
  lunar: '农历四月初四',
  timeText: '15:00 仪式 · 18:00 晚宴',

  // ---------- 场地 ----------
  hotel: {
    name: '杭州西湖国宾馆 · 湖畔厅',
    short: '西湖国宾馆',
    address: '浙江省杭州市西湖区杨公堤 18 号',
    latitude: 30.241103,
    longitude: 120.135508,
    tel: '0571-87979889'
  },

  // ---------- 邀请文案 ----------
  inviteText: '我们要结婚啦',
  inviteSub: '谨定于 2026 年 5 月 20 日，于西子湖畔备下喜宴。\n愿与您共赴这场春日之约，见证我们的开始。',

  // ---------- 照片 ----------
  photos: [
    {
      src: '/images/cover.jpg',
      title: '花园里的誓言',
      cat: '婚纱',
      date: '2025.10.06',
      desc: '白玫瑰拱门下，你回头的那一刻，风都温柔了。'
    },
    {
      src: '/images/photo-1.jpg',
      title: '落日与海',
      cat: '旅拍',
      date: '2025.08.21',
      desc: '赤脚走在退潮的沙滩上，晚霞把两个人的影子拉得很长。'
    },
    {
      src: '/images/photo-2.jpg',
      title: '雾中的杉林',
      cat: '旅拍',
      date: '2025.04.12',
      desc: '清晨的雾还没散，你说这里像童话的开头。'
    },
    {
      src: '/images/photo-3.jpg',
      title: '指间的光',
      cat: '婚纱',
      date: '2025.10.06',
      desc: '一枚小小的环，套住了往后所有的清晨与黄昏。'
    },
    {
      src: '/images/photo-4.jpg',
      title: '老街的灯',
      cat: '生活',
      date: '2024.12.24',
      desc: '平安夜的巷子很挤，你笑得比灯还亮。'
    },
    {
      src: '/images/photo-5.jpg',
      title: '长桌与烛光',
      cat: '婚纱',
      date: '2025.11.02',
      desc: '蓝调时刻，为每个到来的人留了一盏灯。'
    }
  ],

  // ---------- 美好时光：视频章节（time 单位为秒） ----------
  videoSrc: '/video/wedding.mp4',
  videoDuration: 21.7,
  chapters: [
    { time: 0.2, year: '2019', title: '初见', desc: '九月，图书馆最后一排。你把伞落在了我桌上。' },
    { time: 3.7, year: '2020', title: '心动', desc: '跨年夜的人潮里，你忽然握住了我的手。' },
    { time: 7.2, year: '2022', title: '同行', desc: '一起搬进 38 平的小屋，学着把日子过成诗。' },
    { time: 10.7, year: '2024', title: '承诺', desc: '海边的那句「嫁给我」，我练习了整整一个月。' },
    { time: 14.2, year: '2025', title: '有你', desc: '试婚纱那天，你在镜子后面偷偷红了眼睛。' },
    { time: 17.7, year: '2026', title: '余生', desc: '五月二十日，我们把故事写成了请柬。' }
  ],

  // ---------- 婚礼流程 ----------
  schedule: [
    { time: '14:00', title: '宾客签到', desc: '湖畔厅前厅 · 领取席位卡与伴手礼', icon: 'ring' },
    { time: '15:00', title: '仪式开始', desc: '湖畔草坪 · 交换誓言与戒指', icon: 'heart' },
    { time: '15:40', title: '合影 · 茶歇', desc: '花园露台 · 甜点与香槟', icon: 'camera' },
    { time: '18:00', title: '晚宴开席', desc: '湖畔厅 · 六道式晚宴与祝酒', icon: 'cup' },
    { time: '20:00', title: '烛光告别', desc: '湖边台阶 · 放一盏河灯', icon: 'moon' }
  ],

  // ---------- 交通提示 ----------
  traffic: [
    {
      key: 'drive',
      label: '自驾',
      title: '导航至「西湖国宾馆」东门',
      lines: ['杨公堤沿线限行，建议走南山路绕行', '院内提供 120 个免费车位，凭请柬入场', '停车后沿湖边木栈道步行 3 分钟即到']
    },
    {
      key: 'metro',
      label: '地铁',
      title: '1 号线「龙翔桥」站 C 出口',
      lines: ['出站后步行约 900 米至南山路', '或换乘 4 路公交至「净寺」站', '全程约 25 分钟，沿途可看西湖']
    },
    {
      key: 'taxi',
      label: '打车',
      title: '目的地填「西湖国宾馆 3 号门」',
      lines: ['从市区打车约 20 分钟 / 35 元', '散场时段建议提前 15 分钟叫车', '门口有礼仪人员引导']
    }
  ],

  // ---------- 留言墙默认祝福 ----------
  defaultWishes: [
    { id: 'w1', name: '陈屿', text: '从校服到婚纱，你们是彼此的答案。新婚快乐！', time: '12-01 20:14', likes: 12, liked: false, avatar: '陈' },
    { id: 'w2', name: '小满', text: '愿你们的日子，像今天的晚霞一样温柔又漫长。', time: '12-02 09:30', likes: 9, liked: false, avatar: '满' },
    { id: 'w3', name: '周野', text: '兄弟，终于把你交出去了。要一直幸福啊！', time: '12-03 21:05', likes: 7, liked: false, avatar: '周' },
    { id: 'w4', name: '苏妈妈', text: '我的小姑娘长大了，愿你和林深岁岁平安。', time: '12-04 08:12', likes: 26, liked: false, avatar: '妈' }
  ],

  // ---------- 忌口选项 ----------
  dietOptions: ['无特殊要求', '素食', '不吃辣', '海鲜过敏', '清真', '不吃牛肉'],

  // ---------- 背景音乐 ----------
  bgm: '/audio/bgm.mp3'
};

module.exports = WEDDING;
