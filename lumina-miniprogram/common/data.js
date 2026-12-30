/**
 * common/data.js · 内容源（场景 / 笔刷 / 色板 / 心情 / 示例画作）
 * 全部为静态演示内容，页面只从这里取，不直接写死文案。
 */

/* 四个沉浸场景：决定画布底色、氛围粒子与背景音 */
var SCENES = [
  {
    id: 'paper',
    name: '宣纸 · 晴',
    en: 'SUNLIT PAPER',
    sub: '日光落在纸上，尘埃慢慢落',
    bg: '#FBF7EF',
    ink: '#2B3A46',
    accent: '#3E9DAE',
    soft: '#E7F1EF',
    audio: '',
    spark: '光尘',
    desc: '适合淡彩、水墨与轻线条。笔触半透明，像水彩在湿纸上慢慢洇开。'
  },
  {
    id: 'rain',
    name: '雨夜 · 听雨',
    en: 'RAINY NIGHT',
    sub: '雨声敲窗，屋里只留一盏灯',
    bg: '#101C2E',
    ink: '#EAF2FB',
    accent: '#7FB6D9',
    soft: '#1B2C44',
    audio: '/images/audio/rain.mp3',
    spark: '雨丝',
    desc: '深蓝底配冷光笔触，适合记录安静下来的那一刻。雨声会一直陪着你画完。'
  },
  {
    id: 'dusk',
    name: '黄昏 · 夕照',
    en: 'GOLDEN HOUR',
    sub: '太阳把最后一勺蜜倒进云里',
    bg: '#2C1E25',
    ink: '#FBEFE2',
    accent: '#F0B36A',
    soft: '#3E2B31',
    audio: '/images/audio/bell.mp3',
    spark: '金尘',
    desc: '暖金与藕粉的舞台，光绘笔触在这里最亮。风铃一响，画面就暖了。'
  },
  {
    id: 'night',
    name: '星夜 · 萤火',
    en: 'FIREFLY NIGHT',
    sub: '萤火从草丛里升起，像会飞的字',
    bg: '#0C1526',
    ink: '#E9F3F4',
    accent: '#9BD9C0',
    soft: '#18263C',
    audio: '/images/audio/piano.mp3',
    spark: '萤火',
    desc: '薄荷色的星屑与萤火，适合画下想念的人和暂时到不了的远方。'
  }
];

/* 五种笔刷 */
var BRUSHES = [
  { id: 'flow', name: '流云', sub: '水彩晕染，半透着走', size: 26 },
  { id: 'glow', name: '光绘', sub: '带光晕的细线，夜里最亮', size: 14 },
  { id: 'ink', name: '水墨', sub: '边缘化开，像宣纸吃墨', size: 34 },
  { id: 'star', name: '星屑', sub: '一路落下十字星点', size: 12 },
  { id: 'petal', name: '落花', sub: '指尖滑过，花瓣跟着走', size: 18 }
];

/* 莫兰迪色系 */
var MORANDI = [
  { name: '雾蓝', hex: '#A9BCCB' },
  { name: '豆沙', hex: '#C9A9A6' },
  { name: '鼠尾草', hex: '#A8BFA5' },
  { name: '燕麦', hex: '#E0D3BF' },
  { name: '藕粉', hex: '#D8B7C0' },
  { name: '雾紫', hex: '#B4A9C4' },
  { name: '苔绿', hex: '#93A98F' },
  { name: '陶土', hex: '#C99A82' }
];

/* 中国传统色 */
var CHINA = [
  { name: '天青', hex: '#A8D3DC' },
  { name: '月白', hex: '#DCEBEF' },
  { name: '藕荷', hex: '#E4C3CF' },
  { name: '杏黄', hex: '#F0D49A' },
  { name: '竹青', hex: '#A9C7A2' },
  { name: '黛蓝', hex: '#5D7FA6' },
  { name: '胭脂', hex: '#D4798A' },
  { name: '藤黄', hex: '#E8BE5A' },
  { name: '青碧', hex: '#6FB3B8' },
  { name: '远山灰', hex: '#98A6AE' }
];

/* 五张情绪画签 */
var MOODS = [
  {
    id: 'calm', name: '平静', en: 'CALM', color: '#A8D3DC',
    sub: '像一口深呼吸',
    quote: '水面无风，也自有它的纹路。',
    palette: ['#DCEBEF', '#A8D3DC', '#6FB3B8'],
    brush: 'flow', scene: 'paper'
  },
  {
    id: 'joy', name: '雀跃', en: 'JOY', color: '#F0C080',
    sub: '心里有只小鸟在跳',
    quote: '开心是会飘起来的，像花瓣认得风。',
    palette: ['#F0D49A', '#E8BE5A', '#E4C3CF'],
    brush: 'petal', scene: 'dusk'
  },
  {
    id: 'tired', name: '疲惫', en: 'TIRED', color: '#A8BFA5',
    sub: '今天已经够努力了',
    quote: '今天不必发光，先把自己泡进雨声里。',
    palette: ['#A9C7A2', '#98A6AE', '#E0D3BF'],
    brush: 'ink', scene: 'rain'
  },
  {
    id: 'miss', name: '想念', en: 'MISS', color: '#D8B7C0',
    sub: '有个人忽然浮上来',
    quote: '想念是一盏小灯，照不到远处，却一直亮着。',
    palette: ['#E4C3CF', '#B4A9C4', '#DCEBEF'],
    brush: 'glow', scene: 'night'
  },
  {
    id: 'hope', name: '期待', en: 'HOPE', color: '#7FAE8B',
    sub: '有什么正在往这边来',
    quote: '种子不说话，但它已经在往春天走了。',
    palette: ['#6FB3B8', '#A9C7A2', '#E8BE5A'],
    brush: 'star', scene: 'paper'
  }
];

/* 画廊示例作品（g1 ~ g8） */
var GALLERY = [
  {
    id: 'g1', title: '雨后山青', author: '林溪', tag: '风景', scene: 'rain',
    mood: 'calm', quote: '雨停之后，山自己把颜色又洗了一遍。',
    key: '听雨', likes: 1286, date: '2026-12-09', img: '/images/art/g1.jpg',
    colors: ['#7FB6D9', '#A8BFA5', '#EAF2FB'], warm: false, hero: true
  },
  {
    id: 'g2', title: '月白风清', author: '苏晚', tag: '抽象', scene: 'paper',
    mood: 'calm', quote: '把月亮折起来，收进白色的口袋里。',
    key: '月光', likes: 964, date: '2026-12-10', img: '/images/art/g2.jpg',
    colors: ['#DCEBEF', '#E4C3CF', '#5D7FA6'], warm: false, hero: true
  },
  {
    id: 'g3', title: '杏花疏影', author: '阿栀', tag: '花卉', scene: 'paper',
    mood: 'joy', quote: '花不急着开完，它知道春天很长。',
    key: '花开', likes: 1520, date: '2026-12-11', img: '/images/art/g3.jpg',
    colors: ['#F0D49A', '#E4C3CF', '#FBF7EF'], warm: true, hero: true
  },
  {
    id: 'g4', title: '夜航船', author: '木白', tag: '夜色', scene: 'night',
    mood: 'miss', quote: '船在夜里走，星星替它记着路。',
    key: '星河', likes: 738, date: '2026-12-12', img: '/images/art/g4.jpg',
    colors: ['#18263C', '#6FB3B8', '#E8BE5A'], warm: false, hero: false
  },
  {
    id: 'g5', title: '黄昏的信', author: '南乔', tag: '静物', scene: 'dusk',
    mood: 'miss', quote: '写完没有寄出的信，黄昏替你读了一遍。',
    key: '晚风', likes: 612, date: '2026-12-13', img: '/images/art/g5.jpg',
    colors: ['#F0B36A', '#D8B7C0', '#3E2B31'], warm: true, hero: false
  },
  {
    id: 'g6', title: '竹林小憩', author: '竹间', tag: '风景', scene: 'paper',
    mood: 'tired', quote: '风穿过竹林的时候，也顺便穿过你。',
    key: '清风', likes: 845, date: '2026-12-14', img: '/images/art/g6.jpg',
    colors: ['#A9C7A2', '#E0D3BF', '#93A98F'], warm: false, hero: false
  },
  {
    id: 'g7', title: '摘星星的人', author: '小满', tag: '人物', scene: 'night',
    mood: 'hope', quote: '踮起脚的那一下，宇宙就听见了。',
    key: '萤火', likes: 1103, date: '2026-12-15', img: '/images/art/g7.jpg',
    colors: ['#18263C', '#9BD9C0', '#F0D49A'], warm: false, hero: false
  },
  {
    id: 'g8', title: '潮汐', author: '一澜', tag: '抽象', scene: 'dusk',
    mood: 'hope', quote: '潮水退下去的地方，会留下一整片天。',
    key: '潮声', likes: 587, date: '2026-12-16', img: '/images/art/g8.jpg',
    colors: ['#6FB3B8', '#DCEBEF', '#F0B36A'], warm: false, hero: false
  }
];

var TAGS = ['全部', '我的', '风景', '花卉', '人物', '夜色', '静物', '抽象'];

/* 成画页的寄语池 */
var COMFORT = {
  warm: [
    '这幅画里有阳光晒过棉布的味道，把它留给某个需要被抱一下的傍晚。',
    '你用了很暖的颜色，像把一小块黄昏收进了口袋里。',
    '暖色在纸上慢慢化开，看得出你此刻是松弛的。'
  ],
  cool: [
    '你的笔触很安静，像雨落进湖里，不吵，却在扩散。',
    '冷色没有让你变冷，反而让画面有了呼吸的地方。',
    '这片颜色像清晨还没醒透的天，干净又体贴。'
  ],
  neutral: [
    '不冷不暖，刚刚好——像一杯放在手边、温度正合适的茶。',
    '你把颜色调得很轻，像怕吵到谁，这份体贴画里看得见。',
    '中间色的画面最耐看，它不急着表达，却一直在。'
  ],
  bright: '画面很轻，像刚晾干的云。',
  dark: '夜色被你收进了画里，它其实很温柔。'
};

module.exports = {
  SCENES: SCENES,
  BRUSHES: BRUSHES,
  MORANDI: MORANDI,
  CHINA: CHINA,
  MOODS: MOODS,
  GALLERY: GALLERY,
  TAGS: TAGS,
  COMFORT: COMFORT
};
