/**
 * 静态商品与运营数据（演示口径为 12 月下旬 · 杭州）
 * 真实环境由 Node 服务与 MySQL/Redis 返回，字段保持一致
 */
var CATS = [
  { id: 'fruit', name: '时令鲜果', en: 'FRUIT', note: '先熟先摘', icon: '/images/cat/fruit.png' },
  { id: 'citrus', name: '柑橘橙类', en: 'CITRUS', note: '霜后更甜', icon: '/images/cat/citrus.png' },
  { id: 'leafy', name: '绿叶菜', en: 'GREENS', note: '凌晨采收', icon: '/images/cat/leafy.png' },
  { id: 'root', name: '根茎瓜果', en: 'ROOT', note: '沙土慢长', icon: '/images/cat/root.png' },
  { id: 'mushroom', name: '菌菇芽苗', en: 'MUSHROOM', note: '当日鲜发', icon: '/images/cat/mushroom.png' },
  { id: 'light', name: '轻食搭配', en: 'LIGHT', note: '洗净即食', icon: '/images/cat/light.png' }
];

var PRODUCTS = [
  {
    id: 'strawberry', name: '丹东红颜草莓', en: 'DANDONG STRAWBERRY', cat: 'fruit',
    price: 39.9, orig: 49.9, unit: '盒', spec: '500g · 约 12 颗', origin: '辽宁 · 丹东',
    farm: '东港马家岗 3 号棚', farmer: '王春生', pickHoursAgo: 4, shelfHours: 36,
    sales: 2864, rating: 4.9, stock: 120, badge: '今晨 05:20 采摘',
    tags: ['今晨到店', '零农残检测'], img: '/images/fruit/strawberry.jpg', img2: '/images/fruit/strawberry_b.jpg',
    desc: '红颜品种，果肉到心都是红的，甜度 12.4°。摘的时候只留八成熟以上的果，当天发出。',
    tips: '吃前再冲水，不去蒂；冷藏别超过两天，摊在厨房纸上吸潮更耐放。',
    pair: ['blueberry', 'kiwi', 'cherry']
  },
  {
    id: 'orange', name: '赣南脐橙', en: 'GANAN NAVEL ORANGE', cat: 'citrus',
    price: 29.9, orig: 36.9, unit: '箱', spec: '5 斤 · 约 12 个', origin: '江西 · 赣州',
    farm: '信丰安西镇 11 号园', farmer: '钟有田', pickHoursAgo: 8, shelfHours: 120,
    sales: 4210, rating: 4.8, stock: 260, badge: '霜后头茬',
    tags: ['爆款', '不打蜡'], img: '/images/fruit/orange.jpg', img2: '/images/fruit/orange_b.jpg',
    desc: '脐橙只在霜降后采，皮薄、无籽，切开能闻到橙皮的辛香。不染色、不打蜡。',
    tips: '阴凉处能放一周，冷藏两周。表皮略青不代表不甜。',
    pair: ['mandarin', 'avocado', 'carrot']
  },
  {
    id: 'cherry', name: '智利车厘子', en: 'CHILEAN CHERRY', cat: 'fruit',
    price: 68, orig: 88, unit: '盒', spec: '500g · J 级', origin: '智利 · 中央山谷',
    farm: 'Curicó 果园 6 区', farmer: '空运理货组', pickHoursAgo: 20, shelfHours: 96,
    sales: 1320, rating: 4.7, stock: 48, badge: '空运 48 小时',
    tags: ['J 级果径', '冷链直飞'], img: '/images/fruit/cherry.jpg',
    desc: '果径 26–28mm，脆甜带一点酸，梗还是绿的。空运落地直接进冷库，不二次分装。',
    tips: '带梗冷藏，吃多少洗多少；表面有水容易烂蒂。',
    pair: ['strawberry', 'blueberry', 'kiwi']
  },
  {
    id: 'mandarin', name: '桂林砂糖橘', en: 'SHA TANG MANDARIN', cat: 'citrus',
    price: 19.9, orig: 24.9, unit: '袋', spec: '2 斤 · 约 16 个', origin: '广西 · 桂林',
    farm: '荔浦修仁镇 4 号园', farmer: '莫桂英', pickHoursAgo: 5, shelfHours: 72,
    sales: 3608, rating: 4.8, stock: 180, badge: '今晨 04:40 采摘',
    tags: ['皮薄好剥', '甜度 13°'], img: '/images/fruit/mandarin.jpg',
    desc: '个子小，皮薄到一捏就开。糖度 13 度，带籽少，适合追剧时一次剥一盘。',
    tips: '筐里别压重物；皮发软就尽快吃完，可冷藏。',
    pair: ['orange', 'blueberry', 'kiwi']
  },
  {
    id: 'tomato', name: '普罗旺斯水果番茄', en: 'PROVENCE TOMATO', cat: 'fruit',
    price: 16.9, orig: 21.9, unit: '盒', spec: '400g · 4 颗', origin: '山东 · 寿光',
    farm: '洛城街道 7 号温室', farmer: '刘建军', pickHoursAgo: 3, shelfHours: 30,
    sales: 1892, rating: 4.9, stock: 96, badge: '今晨 06:00 采摘',
    tags: ['生吃有沙瓤', '藤上熟'], img: '/images/fruit/tomato.jpg', img2: '/images/fruit/tomato_b.jpg',
    desc: '留到藤上转红才采，切开沙瓤、汁水能流到手背。生吃甜，炒蛋也不用加糖。',
    tips: '常温蒂朝下放，别先放冰箱；三天内吃完风味最好。',
    pair: ['spinach', 'babycabbage', 'pea']
  },
  {
    id: 'blueberry', name: '红河蓝莓', en: 'HONGHE BLUEBERRY', cat: 'fruit',
    price: 32.9, orig: 39.9, unit: '盒', spec: '125g · 无钉十四', origin: '云南 · 红河',
    farm: '建水李浩寨 2 号基地', farmer: '李美珍', pickHoursAgo: 6, shelfHours: 72,
    sales: 2216, rating: 4.8, stock: 88, badge: '果粉完整',
    tags: ['无钉十四', '带果粉'], img: '/images/fruit/blueberry.jpg', img2: '/images/fruit/blueberry_b.jpg',
    desc: '14mm 以上大果，表面那层白霜是果粉，越完整越新鲜。不酸，回口有花香。',
    tips: '别提前洗，果粉洗掉就不耐放；冷藏 5 天。',
    pair: ['strawberry', 'kiwi', 'avocado']
  },
  {
    id: 'kiwi', name: '苍溪红心猕猴桃', en: 'RED KIWI', cat: 'fruit',
    price: 24.9, orig: 29.9, unit: '盒', spec: '6 个 · 约 600g', origin: '四川 · 苍溪',
    farm: '歧坪镇 5 号园', farmer: '侯文清', pickHoursAgo: 18, shelfHours: 168,
    sales: 1547, rating: 4.8, stock: 140, badge: '后熟 2 天',
    tags: ['红心高甜', '无毛'], img: '/images/fruit/kiwi.jpg',
    desc: '红心品种，切开中间一圈红晕。到手偏硬，和苹果放一起两天，按着微软最甜。',
    tips: '捏着像耳垂就吃；切半用勺挖，别削皮折腾。',
    pair: ['strawberry', 'blueberry', 'orange']
  },
  {
    id: 'avocado', name: '孟连牛油果', en: 'Menglian Avocado', cat: 'light',
    price: 15.9, orig: 19.9, unit: '份', spec: '2 个 · 中果', origin: '云南 · 孟连',
    farm: '勐马镇 9 号坡地', farmer: '岩温', pickHoursAgo: 22, shelfHours: 120,
    sales: 1186, rating: 4.7, stock: 74, badge: '树上熟 8 成',
    tags: ['国产鲜果', '绵密'], img: '/images/fruit/avocado.jpg',
    desc: '云南干热河谷的哈斯，干物质高。切开果核不贴壁，勺子一挖就下来。',
    tips: '表皮深褐、按着软再切；切开挤柠檬汁防氧化。',
    pair: ['blueberry', 'tomato', 'cucumber']
  },
  {
    id: 'cucumber', name: '水果黄瓜', en: 'SNACK CUCUMBER', cat: 'light',
    price: 9.9, orig: 12.9, unit: '袋', spec: '500g · 约 5 根', origin: '山东 · 潍坊',
    farm: '田柳镇 6 号棚', farmer: '张桂兰', pickHoursAgo: 4, shelfHours: 48,
    sales: 2743, rating: 4.8, stock: 150, badge: '今晨 05:50 采摘',
    tags: ['生吃脆甜', '无刺'], img: '/images/veg/cucumber.jpg',
    desc: '当水果吃的小黄瓜，皮薄无刺，咬开有清脆的断口声，芯不空。',
    tips: '装袋冷藏，别贴着冰箱后壁；三天内吃完。',
    pair: ['lettuce', 'tomato', 'avocado']
  },
  {
    id: 'babycabbage', name: '高山娃娃菜', en: 'MOUNTAIN BABY CABBAGE', cat: 'leafy',
    price: 6.9, orig: 8.9, unit: '份', spec: '3 颗 · 约 450g', origin: '云南 · 曲靖',
    farm: '会泽待补镇高山基地', farmer: '宁德富', pickHoursAgo: 8, shelfHours: 96,
    sales: 3120, rating: 4.9, stock: 200, badge: '海拔 2100m',
    tags: ['高山温差大', '清甜'], img: '/images/veg/babycabbage.jpg',
    desc: '海拔 2100 米，昼夜温差让叶片更甜。一锅上汤娃娃菜不用放味精。',
    tips: '整颗冷藏，吃前剥外叶；切开后尽快用掉。',
    pair: ['shiitake', 'tomato', 'whitebush']
  },
  {
    id: 'lettuce', name: '奶油生菜', en: 'BUTTER LETTUCE', cat: 'light',
    price: 7.9, orig: 9.9, unit: '颗', spec: '约 300g', origin: '云南 · 昆明',
    farm: '呈贡斗南 4 号大棚', farmer: '马丽', pickHoursAgo: 6, shelfHours: 24,
    sales: 1650, rating: 4.7, stock: 110, badge: '今晨 05:10 采摘',
    tags: ['叶片软嫩', '洗净即食'], img: '/images/veg/lettuce.jpg',
    desc: '叶片厚而软，边缘带一点甜。做沙拉或包烤肉都不苦。',
    tips: '根朝下包厨房纸冷藏；蔫了泡冰水 10 分钟会脆回来。',
    pair: ['cucumber', 'avocado', 'tomato']
  },
  {
    id: 'spinach', name: '越冬菠菜', en: 'WINTER SPINACH', cat: 'leafy',
    price: 8.9, orig: 11.9, unit: '把', spec: '400g · 带根', origin: '山东 · 寿光',
    farm: '古城街道 2 号棚', farmer: '孙秀荣', pickHoursAgo: 5, shelfHours: 36,
    sales: 2088, rating: 4.8, stock: 130, badge: '霜打过更甜',
    tags: ['红根', '少涩味'], img: '/images/veg/spinach.jpg',
    desc: '露地越冬，红根，叶片深绿。焯水 20 秒就能去掉草酸，凉拌或下面都行。',
    tips: '带根放阴凉，别洗了再存；两天内吃完。',
    pair: ['tomato', 'shiitake', 'carrot']
  },
  {
    id: 'bamboo', name: '临安冬笋', en: 'WINTER BAMBOO SHOOT', cat: 'root',
    price: 22.9, orig: 28.9, unit: '份', spec: '500g · 带壳', origin: '浙江 · 临安',
    farm: '天目山横路村竹林', farmer: '程长根', pickHoursAgo: 10, shelfHours: 96,
    sales: 1437, rating: 4.9, stock: 70, badge: '今晨 06:40 出土',
    tags: ['带壳鲜笋', '天目山'], img: '/images/veg/bamboo.jpg', img2: '/images/veg/bamboo_b.jpg',
    desc: '挖笋人天没亮就上山，找土里裂开的缝下锄。壳黄、根白、切面细密，不带涩麻。',
    tips: '带壳能放三天；剥壳后冷水下锅煮 3 分钟去涩，再炒。',
    pair: ['babycabbage', 'shiitake', 'pumpkin']
  },
  {
    id: 'carrot', name: '沙地胡萝卜', en: 'SANDY CARROT', cat: 'root',
    price: 4.9, orig: 6.9, unit: '袋', spec: '500g · 约 4 根', origin: '内蒙古 · 乌兰察布',
    farm: '察右前旗沙地基地', farmer: '赵福海', pickHoursAgo: 14, shelfHours: 240,
    sales: 3902, rating: 4.8, stock: 300, badge: '沙土慢长',
    tags: ['甜度高', '脆'], img: '/images/veg/carrot.jpg',
    desc: '沙地种出来的胡萝卜，芯小、水多，生啃没有土腥味。炖牛腩也容易烂。',
    tips: '切掉叶子再冷藏，不切也能放一周；表皮擦伤不影响。',
    pair: ['spinach', 'orange', 'shiitake']
  },
  {
    id: 'pumpkin', name: '贝贝南瓜', en: 'BEIBEI SQUASH', cat: 'root',
    price: 12.9, orig: 16.9, unit: '个', spec: '约 400g', origin: '山东 · 寿光',
    farm: '稻田镇 3 号棚', farmer: '李桂芳', pickHoursAgo: 7, shelfHours: 168,
    sales: 2675, rating: 4.9, stock: 160, badge: '板栗口感',
    tags: ['粉糯', '微波可熟'], img: '/images/veg/pumpkin.jpg', img2: '/images/veg/pumpkin_b.jpg',
    desc: '小个头的贝贝，蒸熟是板栗香，皮薄到不用削。一个正好一顿早饭。',
    tips: '阴凉通风放两周；切开后保鲜膜包好，两天内吃完。',
    pair: ['bamboo', 'shiitake', 'lettuce']
  },
  {
    id: 'shiitake', name: '椴木香菇', en: 'LOG SHIITAKE', cat: 'mushroom',
    price: 9.9, orig: 12.9, unit: '盒', spec: '200g · 鲜菇', origin: '浙江 · 庆元',
    farm: '百山祖 5 号椴木棚', farmer: '吴启明', pickHoursAgo: 5, shelfHours: 48,
    sales: 1794, rating: 4.8, stock: 108, badge: '今晨 06:10 采摘',
    tags: ['厚肉', '有十字花'], img: '/images/mush/shiitake.jpg',
    desc: '椴木长出来的香菇，伞盖厚、背面白，煎着吃能出汁。',
    tips: '纸袋冷藏透气，别用塑料袋闷；两天内吃。',
    pair: ['babycabbage', 'bamboo', 'spinach']
  },
  {
    id: 'whitebush', name: '白玉菇', en: 'WHITE BEECH MUSHROOM', cat: 'mushroom',
    price: 5.9, orig: 7.9, unit: '包', spec: '200g', origin: '江苏 · 盐城',
    farm: '响水工厂化菇房', farmer: '陈晓东', pickHoursAgo: 14, shelfHours: 18,
    sales: 2450, rating: 4.7, stock: 90, badge: '今日鲜发',
    tags: ['脆嫩', '久煮不烂'], img: '/images/mush/whitebush.jpg',
    desc: '工厂菇房恒温发出来的白玉菇，根白、伞小，煮汤久一点也还是脆的。',
    tips: '这包已经接近最佳赏味期末，建议今天吃掉；开袋后尽快下锅。',
    pair: ['babycabbage', 'pea', 'tomato']
  },
  {
    id: 'pea', name: '荷兰豆', en: 'SNOW PEA', cat: 'leafy',
    price: 12.9, orig: 15.9, unit: '盒', spec: '300g', origin: '云南 · 玉溪',
    farm: '通海河西镇 2 号田', farmer: '普学明', pickHoursAgo: 7, shelfHours: 72,
    sales: 1338, rating: 4.8, stock: 76, badge: '今晨 05:30 采摘',
    tags: ['荚薄脆甜', '嫩'], img: '/images/veg/pea.jpg',
    desc: '豆荚薄得透光，掐断两头去筋，大火 40 秒就够，颜色还是翠的。',
    tips: '装袋冷藏，别和苹果放一起；三天内吃完。',
    pair: ['tomato', 'whitebush', 'carrot']
  }
];

var BANNERS = [
  {
    id: 'b1', img: '/images/banner/b1.jpg', kicker: '当季主打', tone: 'light',
    titleA: '丹东草莓', titleB: '凌晨四点的大棚',
    sub: '今日到店 120 盒 · 采下不到 6 小时',
    go: { type: 'product', id: 'strawberry' }
  },
  {
    id: 'b2', img: '/images/banner/b2.jpg', kicker: '山货进城', tone: 'dark',
    titleA: '临安冬笋', titleB: '趁土还没冻硬',
    sub: '带壳鲜笋 70 份 · 06:40 出土',
    go: { type: 'product', id: 'bamboo' }
  },
  {
    id: 'b3', img: '/images/banner/b3.jpg', kicker: '轻食周', tone: 'dark',
    titleA: '洗干净', titleB: '就能端上桌',
    sub: '生菜 · 黄瓜 · 牛油果 三件 9 折',
    go: { type: 'category', id: 'light' }
  }
];

var GROUPS = [
  { id: 'g1', pid: 'orange', price: 22.9, size: 3, joined: [{ name: '周阿姨', avatar: '/images/art/av1.jpg' }], endsMin: 48 },
  { id: 'g2', pid: 'strawberry', price: 32.9, size: 3, joined: [{ name: '林小满', avatar: '/images/art/av2.jpg' }, { name: '阿哲', avatar: '/images/art/av3.jpg' }], endsMin: 96 },
  { id: 'g3', pid: 'pumpkin', price: 9.9, size: 2, joined: [{ name: '陈师奶', avatar: '/images/art/av4.jpg' }], endsMin: 25 }
];

var RECIPES = [
  {
    id: 'r1', title: '草莓别急着洗', type: '图文', duration: '2 分钟', tag: '保存',
    cover: '/images/fruit/strawberry.jpg', author: '林小满', likes: 864,
    intro: '洗过的草莓放一晚就出水发软。正确顺序是：吃多少、洗多少。',
    steps: [
      '先别去蒂。蒂破了水会进果肉，甜味被冲淡。',
      '用流动的凉水冲 15 秒，别泡；泡着会把果香洗掉。',
      '吃之前再摘蒂，用厨房纸轻轻按干。',
      '剩下的连盒放冷藏，盒子下面垫一张纸吸潮。'
    ]
  },
  {
    id: 'r2', title: '冬笋去涩，只要一锅冷水', type: '视频', duration: '3:20', tag: '处理',
    cover: '/images/veg/bamboo.jpg', author: '陈师傅', likes: 1280,
    intro: '冬笋涩味在草酸里，冷水下锅煮三分钟，什么苦都走了。',
    steps: [
      '剥壳：从笋尖往下划一刀，两手一掰壳就开。',
      '切掉根部发硬的圈，剩下的切滚刀块。',
      '冷水没过笋，加一小撮盐，水开后煮 3 分钟。',
      '捞出来过凉水，接着炒腊肉、炖汤都行。'
    ]
  },
  {
    id: 'r3', title: '番茄炒蛋，蛋里先别放盐', type: '图文', duration: '4 分钟', tag: '家常',
    cover: '/images/fruit/tomato.jpg', author: '刘阿姨', likes: 932,
    intro: '盐会让蛋液出水，炒出来发老。先把蛋炒到半凝固盛出，最后再合。',
    steps: [
      '两个番茄烫皮切块，不愿意烫就切小块也行。',
      '蛋液加一勺清水打散，不加盐。',
      '热锅热油，蛋液下锅 8 秒后划散，半凝固立刻盛出。',
      '番茄炒出汁，回锅蛋块，关火后再放盐。'
    ]
  },
  {
    id: 'r4', title: '生菜脆回来的一盆冰水', type: '视频', duration: '1:40', tag: '急救',
    cover: '/images/veg/lettuce.jpg', author: '林小满', likes: 706,
    intro: '蔫了半天的生菜别扔。切掉根部，整颗泡冰水 10 分钟，叶片会重新撑起来。',
    steps: [
      '切掉底部发黄的根，叶片掰开但别撕碎。',
      '一盆凉水加几块冰，叶片完全浸进去。',
      '放冷藏 10 分钟，沥干水再用沙拉甩干篮甩两下。',
      '当天吃不完的，用湿厨房纸包着放冷藏。'
    ]
  },
  {
    id: 'r5', title: '微波炉 8 分钟，贝贝南瓜当早饭', type: '图文', duration: '8 分钟', tag: '早饭',
    cover: '/images/veg/pumpkin.jpg', author: '陈师奶', likes: 1124,
    intro: '不用开火、不用削皮，一个贝贝南瓜洗干净就能上桌。',
    steps: [
      '南瓜冲干净，整颗用叉子扎七八个孔。',
      '厨房纸打湿包住，微波炉高火 5 分钟。',
      '翻个面再高火 3 分钟，筷子能轻松扎透就好。',
      '切开挖掉籽，直接拿勺子吃，皮也能吃。'
    ]
  }
];

var COUPONS = [
  { id: 'c1', title: '时令鲜果券', amount: 8, threshold: 59, expire: '12 月 31 日', scope: '全场可用' },
  { id: 'c2', title: '新客见面券', amount: 10, threshold: 39, expire: '12 月 31 日', scope: '首单可用' },
  { id: 'c3', title: '轻食周券', amount: 5, threshold: 29, expire: '12 月 27 日', scope: '轻食搭配' }
];

var ADDRESSES = [
  { id: 'a1', name: '刘子琳', phone: '138****6621', tag: '家', detail: '杭州市西湖区文三路 168 号 晨光公寓 3 幢 502', isDefault: true },
  { id: 'a2', name: '刘子琳', phone: '138****6621', tag: '公司', detail: '杭州市西湖区华星路 99 号 华星时代广场 B 座 9 楼', isDefault: false }
];

var SLOTS = [
  { id: 's1', day: '今天', date: '12 月 24 日', time: '18:00–20:00', note: '下班到家刚好', remain: 6 },
  { id: 's2', day: '明天', date: '12 月 25 日', time: '08:00–10:00', note: '晨摘直达', remain: 20 },
  { id: 's3', day: '明天', date: '12 月 25 日', time: '14:00–16:00', note: '午后在家', remain: 15 },
  { id: 's4', day: '后天', date: '12 月 26 日', time: '08:00–10:00', note: '周末慢送', remain: 20 }
];

var HOT_WORDS = ['草莓', '冬笋', '车厘子', '脐橙', '牛油果', '砂糖橘'];

var MESSAGES_SEED = [
  { id: 'm1', kind: 'logistics', title: '配送员已取货', desc: '陈师傅正在路上，预计 18:42 送到晨光公寓 3 幢。', time: '10 分钟前', unread: true },
  { id: 'm2', kind: 'group', title: '你的拼团还差 1 人', desc: '赣南脐橙 3 人团 ¥22.9，48 分钟后结束，喊一声家人。', time: '32 分钟前', unread: true },
  { id: 'm3', kind: 'promo', title: '丹东草莓今日到店 120 盒', desc: '05:20 采下，06:40 装车，上午十点前下单当天送。', time: '1 小时前', unread: true },
  { id: 'm4', kind: 'system', title: '明早 4℃，叶菜会盖草帘', desc: '气温低，绿叶菜出棚会晚半小时，配送时间不受影响。', time: '昨天 21:10', unread: false }
];

var SEED_ORDERS = [
  {
    id: 'CZ2601021831', status: 'delivering', createdAt: '2026-12-24 16:20', slot: '今天 18:00–20:00',
    addressId: 'a1', note: '放门口鞋柜上就行，谢谢',
    items: [{ id: 'orange', qty: 1, price: 29.9, name: '赣南脐橙', spec: '5 斤 · 约 12 个', img: '/images/fruit/orange.jpg' },
            { id: 'spinach', qty: 1, price: 8.9, name: '越冬菠菜', spec: '400g · 带根', img: '/images/veg/spinach.jpg' }],
    goods: 38.8, promo: 0, coupon: 0, delivery: 6, total: 44.8,
    courier: '陈师傅', courierPhone: '138****0912', eta: '18:42',
    steps: [
      { t: '16:20', label: '订单已确认', note: '西湖前置仓接单' },
      { t: '17:05', label: '已分拣打包', note: '2 件 · 保温袋 + 冰袋' },
      { t: '18:10', label: '配送中', note: '陈师傅已取货，距你 1.8 公里' },
      { t: '预计 18:42', label: '送达', note: '送到门口后拍照通知' }
    ],
    route: [[0.10, 0.80], [0.28, 0.66], [0.42, 0.70], [0.58, 0.52], [0.72, 0.36], [0.86, 0.22]]
  },
  {
    id: 'CZ2601021730', status: 'done', createdAt: '2026-12-23 10:12', slot: '昨天 14:00–16:00',
    addressId: 'a1', note: '',
    items: [{ id: 'strawberry', qty: 1, price: 39.9, name: '丹东红颜草莓', spec: '500g · 约 12 颗', img: '/images/fruit/strawberry.jpg' },
            { id: 'blueberry', qty: 1, price: 32.9, name: '红河蓝莓', spec: '125g', img: '/images/fruit/blueberry.jpg' }],
    goods: 72.8, promo: 8, coupon: 0, delivery: 0, total: 64.8,
    courier: '陈师傅', courierPhone: '138****0912', eta: '15:26',
    steps: [
      { t: '10:12', label: '订单已确认', note: '西湖前置仓接单' },
      { t: '13:40', label: '已分拣打包', note: '2 件 · 保温袋 + 冰袋' },
      { t: '14:35', label: '配送中', note: '陈师傅已取货' },
      { t: '15:26', label: '已送达', note: '门口签收 · 已拍照' }
    ],
    route: [[0.10, 0.80], [0.30, 0.62], [0.50, 0.66], [0.68, 0.44], [0.86, 0.22]]
  }
];

var SEED_MESSAGES = MESSAGES_SEED;

var PRODUCT_MAP = {};
PRODUCTS.forEach(function (p) { PRODUCT_MAP[p.id] = p; });
var CAT_MAP = {};
CATS.forEach(function (c) { CAT_MAP[c.id] = c; });
var RECIPE_MAP = {};
RECIPES.forEach(function (r) { RECIPE_MAP[r.id] = r; });

module.exports = {
  CATS: CATS,
  PRODUCTS: PRODUCTS,
  PRODUCT_MAP: PRODUCT_MAP,
  CAT_MAP: CAT_MAP,
  BANNERS: BANNERS,
  GROUPS: GROUPS,
  RECIPES: RECIPES,
  RECIPE_MAP: RECIPE_MAP,
  COUPONS: COUPONS,
  ADDRESSES: ADDRESSES,
  SLOTS: SLOTS,
  HOT_WORDS: HOT_WORDS,
  SEED_ORDERS: SEED_ORDERS,
  SEED_MESSAGES: SEED_MESSAGES
};
