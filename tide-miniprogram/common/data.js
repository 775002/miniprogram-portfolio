/**
 * 潮间 TIDELINE · 预置内容
 * 地点限定在厦门岛周边；图鉴 24 种均为潮间带常见或需要认识的物种。
 * 所有“可食 / 观察 / 不采集 / 保护”只是图鉴提示，采捕请以当地最新规定为准。
 */
var CATS = [
  { id: 'all', name: '全部' },
  { id: 'shell', name: '贝类', tint: '#F6E7D8' },
  { id: 'crab', name: '蟹类', tint: '#F7E9CF' },
  { id: 'fish', name: '鱼类', tint: '#DFF0EC' },
  { id: 'algae', name: '藻类', tint: '#E3F0DC' },
  { id: 'echino', name: '棘皮', tint: '#F3E8D2' },
  { id: 'other', name: '其他', tint: '#E5EEEE' }
];

var ZONES = ['高潮带', '中潮带', '低潮带'];

var SPECIES = [
  {
    id: 'scallop', name: '扇贝', alias: '海扇', latin: 'Chlamys farreri', cat: 'shell', zone: '低潮带',
    habitat: '沙砾、碎壳底', season: '11 月–次年 4 月', use: '可食', protect: false,
    points: ['壳面有十几条放射肋，像一把打开的折扇', '两壳颜色常不一样，铰合处有耳状突起', '退潮后只露壳缘在沙面，拨开沙才见全貌'],
    note: '壳面颜色从乳白到橘红都有。活体两壳微张时能看到外套膜边缘的小触手，拍照后放回。',
    img: '/images/species/scallop.png'
  },
  {
    id: 'clam', name: '文蛤', alias: '粉蛤', latin: 'Meretrix meretrix', cat: 'shell', zone: '中潮带',
    habitat: '沙质滩涂', season: '全年可见', use: '可食', protect: false,
    points: ['壳近三角卵形，厚实，表面有瓷光', '同心生长纹细密，壳顶偏向前方', '斧足有力，受惊后十几秒就能钻进沙里'],
    note: '沙面上常有一对相距不远的小孔，那是它的水管口。小个体请留在滩上。',
    img: '/images/species/clam.png'
  },
  {
    id: 'oyster', name: '牡蛎', alias: '海蛎', latin: 'Magallana gigas', cat: 'shell', zone: '中潮带',
    habitat: '礁石、堤岸', season: '全年可见', use: '可食', protect: false,
    points: ['壳不规则、层叠成片，牢牢固着在礁石上', '壳表粗糙像千层纸，颜色灰白带紫褐', '退潮时紧闭双壳，涨潮后张开滤食'],
    note: '牡蛎礁是潮间带的“公寓”，壳缝里常藏着平背蜞、海葵和小鱼。',
    img: '/images/species/oyster.png'
  },
  {
    id: 'abalone', name: '鲍鱼', alias: '九孔螺', latin: 'Haliotis diversicolor', cat: 'shell', zone: '低潮带',
    habitat: '礁石缝、岩洞', season: '春末至秋初', use: '可食', protect: false,
    points: ['壳扁而耳状，壳缘有一列呼吸孔', '腹面是肥厚的足，紧紧吸在礁石上', '白天躲在石缝里，夜间才出来啃食藻类'],
    note: '野生鲍鱼对礁石环境依赖高，遇到小个体请不要采。',
    img: '/images/species/abalone.png'
  },
  {
    id: 'whelk', name: '花螺', alias: '东风螺', latin: 'Babylonia areolata', cat: 'shell', zone: '中潮带',
    habitat: '沙泥底', season: '全年可见', use: '可食', protect: false,
    points: ['螺壳纺锤形，螺层上有褐色斑块', '壳口前方有一条明显的水管沟', '喜欢埋沙，退潮时在沙面缓慢爬行'],
    note: '活体螺口有厣片，爬行时会伸出两根触角。空壳可以捡，活体按需。',
    img: '/images/species/whelk.png'
  },
  {
    id: 'hermit', name: '寄居蟹', alias: '寄居虾', latin: 'Pagurus sp.', cat: 'crab', zone: '中潮带',
    habitat: '潮池、礁石缝', season: '4 月–10 月', use: '观察', protect: false,
    points: ['腹部柔软，借住空螺壳里', '只露出头胸部和大小不一的螯', '长大要换壳，换壳时行动特别慢'],
    note: '看到背着“不合适”螺壳的寄居蟹，多半是在等下一个空壳。观察后放回原处。',
    img: '/images/species/hermit.png'
  },
  {
    id: 'fiddler', name: '招潮蟹', alias: '招潮', latin: 'Tubuca arcuata', cat: 'crab', zone: '高潮带',
    habitat: '泥滩、红树林边', season: '5 月–10 月', use: '观察', protect: false,
    points: ['雄蟹一只螯特别大，常举在身前挥动', '眼柄细长，像两根小潜望镜', '洞口周围有一粒粒小沙球，是它的“饭团”'],
    note: '走得太近它会瞬间钻进洞。停在两步外等半分钟，它又会举螯出来。',
    img: '/images/species/fiddler.png'
  },
  {
    id: 'flatcrab', name: '平背蜞', alias: '岩蟹', latin: 'Gaetice depressus', cat: 'crab', zone: '中潮带',
    habitat: '礁石缝、牡蛎壳下', season: '全年可见', use: '观察', protect: false,
    points: ['背甲近方形，扁平，边缘有细齿', '两只螯对称，颜色与礁石很接近', '受惊时侧身挤进石缝，很难拉出来'],
    note: '翻石头看它时，记得把石头按原样放回，石下的潮湿环境才是它们的家。',
    img: '/images/species/flatcrab.png'
  },
  {
    id: 'swimcrab', name: '梭子蟹', alias: '白蟹', latin: 'Portunus trituberculatus', cat: 'crab', zone: '低潮带',
    habitat: '沙泥底、浅海', season: '秋冬季最肥', use: '可食', protect: false,
    points: ['背甲梭形，两侧各有一根长刺', '最后一对足扁平像船桨，会游泳', '幼蟹常被潮水带到低潮线附近'],
    note: '沙滩上快速横移的多半是幼蟹。抱卵的雌蟹请放回海里。',
    img: '/images/species/swimcrab.png'
  },
  {
    id: 'mudskipper', name: '弹涂鱼', alias: '跳跳鱼', latin: 'Periophthalmus modestus', cat: 'fish', zone: '高潮带',
    habitat: '泥滩、河口', season: '5 月–10 月', use: '可食', protect: false,
    points: ['两只眼突出头顶，像潜望镜', '胸鳍有力，能撑在泥上“走路”和蹦跳', '受惊就钻进泥洞，洞口常有两个'],
    note: '它用皮肤也能辅助呼吸。看它在泥滩上跳，比抓它有意思。',
    img: '/images/species/mudskipper.png'
  },
  {
    id: 'goby', name: '虾虎鱼', alias: '石贴', latin: 'Gymnogobius sp.', cat: 'fish', zone: '中潮带',
    habitat: '潮池、礁石缝', season: '全年可见', use: '观察', protect: false,
    points: ['体型小，背上有两个背鳍', '腹鳍常愈合成小吸盘，能贴在石面上', '体色随礁石变化，静止时很难发现'],
    note: '潮池里最常见的小鱼。俯身静止几秒，它会从石缝里探头。',
    img: '/images/species/goby.png'
  },
  {
    id: 'mullet', name: '鲻鱼', alias: '乌鱼', latin: 'Mugil cephalus', cat: 'fish', zone: '中潮带',
    habitat: '河口、港池、浅海', season: '全年可见', use: '可食', protect: false,
    points: ['背青灰、腹银白，体侧有隐约纵纹', '吻短，吃泥表有机碎屑', '常成群在浅水表层游动，会跳出水面'],
    note: '在港边常能看到一群鱼背划开水面。它们不进潮池，用眼睛看就好。',
    img: '/images/species/mullet.png'
  },
  {
    id: 'seahorse', name: '海马', alias: '龙落子', latin: 'Hippocampus sp.', cat: 'fish', zone: '低潮带',
    habitat: '海草床、网箱边', season: '偶见', use: '保护', protect: true,
    points: ['头似马，吻呈管状，尾能卷住海草', '由雄鱼育儿，腹部有育儿袋', '游得很慢，靠拟态躲在水草里'],
    note: '海马属所有种均为国家二级保护野生动物，遇到请只拍照记录，绝不采集。',
    img: '/images/species/seahorse.png'
  },
  {
    id: 'ulva', name: '石莼', alias: '海白菜', latin: 'Ulva lactuca', cat: 'algae', zone: '中潮带',
    habitat: '礁石、潮池', season: '冬春最盛', use: '可食', protect: false,
    points: ['鲜绿色薄片，边缘波状，像玻璃纸', '只有两层细胞厚，迎着光能看透', '退潮后贴在礁石上，涨潮时随水漂起'],
    note: '本地叫“海白菜”，可做汤。采时留下基部，它还会再长。',
    img: '/images/species/ulva.png'
  },
  {
    id: 'kelp', name: '海带', alias: '昆布', latin: 'Saccharina japonica', cat: 'algae', zone: '低潮带',
    habitat: '低潮线下的礁石', season: '冬春', use: '可食', protect: false,
    points: ['长带形褐色叶片，革质有韧性', '基部有固着器，像小树根抓住礁石', '只在低潮线附近或水下，大潮才露出来'],
    note: '野生海带不多，看到成片请别整丛拔起。',
    img: '/images/species/kelp.png'
  },
  {
    id: 'wakame', name: '裙带菜', alias: '海芥菜', latin: 'Undaria pinnatifida', cat: 'algae', zone: '低潮带',
    habitat: '低潮带岩礁', season: '冬春', use: '可食', protect: false,
    points: ['叶片羽状分裂，中部有明显中肋', '边缘薄而柔软，随水流摆动', '基部有木耳状孢子叶'],
    note: '和海带的区别是叶子分叉、中间有一条“筋”。',
    img: '/images/species/wakame.png'
  },
  {
    id: 'sargassum', name: '马尾藻', alias: '羊栖菜', latin: 'Sargassum sp.', cat: 'algae', zone: '中潮带',
    habitat: '礁石、潮池', season: '春夏', use: '观察', protect: false,
    points: ['分枝像马尾，叶状体边缘有细齿', '枝叶间挂着一个个小气囊', '成片漂浮时能给小鱼小虾当庇护所'],
    note: '捏破气囊会听到轻微“啪”声，最好别捏，留给它浮起来。',
    img: '/images/species/sargassum.png'
  },
  {
    id: 'starfish', name: '海星', alias: '海盘车', latin: 'Asterias amurensis', cat: 'echino', zone: '低潮带',
    habitat: '礁石、沙砾底', season: '全年可见', use: '观察', protect: false,
    points: ['五条腕从中央辐射，背面有细密骨板', '腕下有成排管足，靠它们缓慢移动', '被浪冲上岸后，翻面看能找到口'],
    note: '不要把它拿出水面太久，也别翻过来“看嘴”。拍照后放回潮湿礁石。',
    img: '/images/species/starfish.png'
  },
  {
    id: 'urchin', name: '海胆', alias: '海胆', latin: 'Hemicentrotus pulcherrimus', cat: 'echino', zone: '低潮带',
    habitat: '礁石洞、石缝', season: '全年可见', use: '观察', protect: false,
    points: ['半球形壳体密布可动的细刺', '刺尖带毒，扎手后容易红肿', '常把海藻碎片盖在身上伪装'],
    note: '绝对不要徒手抓。想看清楚，用手电从侧面照，看刺尖慢慢转向光源。',
    img: '/images/species/urchin.png'
  },
  {
    id: 'cucumber', name: '海参', alias: '海鼠', latin: 'Apostichopus japonicus', cat: 'echino', zone: '低潮带',
    habitat: '礁石下、石缝', season: '春夏', use: '不采集', protect: false,
    points: ['身体圆筒形，背面有肉刺状疣足', '受惊后身体收缩变硬，或排出内脏自保', '白天躲在石下，夜间出来啃食沉积物'],
    note: '野生海参生长慢，多数产区有采捕限制。看到请别翻动石头，让它留在原地。',
    img: '/images/species/cucumber.png'
  },
  {
    id: 'anemone', name: '海葵', alias: '海菊花', latin: 'Actinia sp.', cat: 'other', zone: '中潮带',
    habitat: '礁石、潮池', season: '全年可见', use: '观察', protect: false,
    points: ['圆柱形身体，顶部一圈触手像菊花', '触手有刺细胞，用来捕食和防御', '退潮时缩成一团，涨潮后展开'],
    note: '不要用手指去碰触手，敏感的人会刺痛。等水淹没它几分钟，就开了。',
    img: '/images/species/anemone.png'
  },
  {
    id: 'barnacle', name: '藤壶', alias: '触', latin: 'Balanus sp.', cat: 'other', zone: '高潮带',
    habitat: '礁石、船体、堤岸', season: '全年可见', use: '观察', protect: false,
    points: ['外壳像小火山，由多块壳板拼成', '退潮时紧闭壳板防止失水', '涨潮时伸出羽状蔓足滤食'],
    note: '壳缘锋利，别赤手去掰。它们分泌的黏液是天然强力胶，船底最怕它。',
    img: '/images/species/barnacle.png'
  },
  {
    id: 'horseshoe', name: '中国鲎', alias: '夫妻鱼', latin: 'Tachypleus tridentatus', cat: 'other', zone: '低潮带',
    habitat: '沙泥底、红树林边', season: '夏秋繁殖季', use: '保护', protect: true,
    points: ['头胸甲马蹄形，后接剑状尾节', '血液含铜离子，呈蓝色', '繁殖期雌雄常一前一后同行'],
    note: '国家二级保护野生动物。它们的蓝色血液被用于检测细菌内毒素，遇到请立即报护。',
    img: '/images/species/horseshoe.png'
  },
  {
    id: 'sandworm', name: '沙蚕', alias: '海蜈蚣', latin: 'Perinereis sp.', cat: 'other', zone: '中潮带',
    habitat: '泥滩、沙泥底', season: '全年可见', use: '不采集', protect: false,
    points: ['身体扁长分节，每节两侧有疣足', '受惊会收缩并钻沙，动作很快', '是鱼类和涉禽的重要食物'],
    note: '钓鱼人常挖它作饵，但翻滩会破坏泥滩结构。看看就好，别把滩挖成筛子。',
    img: '/images/species/sandworm.png'
  }
];

var SPOTS = [
  {
    id: 'huandao', name: '环岛路 · 礁石滩', short: '环岛路', area: '思明区', type: '礁石',
    distance: '1.8 km', travel: '步行 12 分钟', transit: '步行', pos: { x: 73, y: 55 }, base: 88,
    tideExposure: '礁石带',
    species: ['oyster', 'flatcrab', 'starfish', 'anemone', 'abalone', 'urchin'],
    risk: '礁石湿滑，涨潮回流快',
    note: '退潮后第一排礁石最好翻；翻过的石头请原样放回。',
    best: '低潮前 1 小时到'
  },
  {
    id: 'wuyuan', name: '五缘湾 · 泥滩', short: '五缘湾', area: '湖里区', type: '泥滩',
    distance: '6.4 km', travel: '车程 18 分钟', transit: '打车', pos: { x: 82, y: 36 }, base: 92,
    tideExposure: '泥滩带',
    species: ['fiddler', 'mudskipper', 'sandworm', 'hermit', 'clam'],
    risk: '淤泥深，不要越过警戒线',
    note: '招潮蟹最多，退潮后半小时开始出洞；穿旧鞋，别穿白鞋。',
    best: '低潮后 20 分钟'
  },
  {
    id: 'zengcuo', name: '曾厝垵 · 沙砾滩', short: '曾厝垵', area: '思明区', type: '沙砾',
    distance: '3.1 km', travel: '车程 10 分钟', transit: '打车', pos: { x: 64, y: 78 }, base: 79,
    tideExposure: '沙砾带',
    species: ['clam', 'whelk', 'hermit', 'mullet', 'ulva'],
    risk: '游客多，留意脚下与潮沟',
    note: '适合看潮线、捡空壳；沙面小孔是文蛤的水管口。',
    best: '傍晚退潮'
  },
  {
    id: 'gulang', name: '鼓浪屿 · 鼓声洞', short: '鼓浪屿', area: '思明区', type: '礁石',
    distance: '2.4 km', travel: '轮渡 + 步行', transit: '轮渡', pos: { x: 45, y: 64 }, base: 84,
    tideExposure: '礁石带',
    species: ['starfish', 'anemone', 'oyster', 'goby', 'seahorse'],
    risk: '需轮渡，留意返程末班',
    note: '游客多，只看不拿；礁石洞里的海葵退潮时缩成一团。',
    best: '上午第一班船'
  },
  {
    id: 'jimei', name: '集美 · 大桥下', short: '集美大桥', area: '集美区', type: '泥滩',
    distance: '11.2 km', travel: '车程 25 分钟', transit: '打车', pos: { x: 67, y: 15 }, base: 74,
    tideExposure: '泥滩带',
    species: ['mudskipper', 'fiddler', 'ulva', 'mullet', 'sandworm'],
    risk: '桥墩附近水流急，不要下水',
    note: '滩面开阔，适合观鸟与看弹涂鱼，别追着它们跑。',
    best: '低潮前后 1 小时'
  }
];

var GEAR = [
  { id: 'shoes', name: '防滑鞋', hint: '包脚、抓地，别穿拖鞋' },
  { id: 'glove', name: '手套', hint: '翻石、防藤壶割手' },
  { id: 'bucket', name: '小桶', hint: '装观察盒，不装一堆战利品' },
  { id: 'tongs', name: '长夹', hint: '夹取观察，不徒手抓海胆' },
  { id: 'light', name: '头灯 / 手电', hint: '夜观与看石缝' },
  { id: 'water', name: '饮用水', hint: '海风吹着也容易渴' },
  { id: 'kit', name: '创可贴', hint: '礁石划伤先冲洗再贴' }
];

var BADGES = [
  { id: 'first', name: '初遇潮间', desc: '写下第一篇潮间手账', need: 1, img: '/images/badge/first.png' },
  { id: 'picker', name: '拾贝人', desc: '遇见 8 种潮间生物', need: 8, img: '/images/badge/picker.png' },
  { id: 'night', name: '夜观者', desc: '写下 1 篇夜观手账', need: 1, img: '/images/badge/night.png' },
  { id: 'keeper', name: '守潮人', desc: '累计 12 篇手账', need: 12, img: '/images/badge/keeper.png' }
];

var SCENES = [
  { id: 'reef-morning', name: '晨雾礁石', img: '/images/scene/reef-morning.jpg' },
  { id: 'sunset-flat', name: '落日泥滩', img: '/images/scene/sunset-flat.jpg' },
  { id: 'night-tide', name: '夜潮', img: '/images/scene/night-tide.jpg' },
  { id: 'pier-wind', name: '港边风起', img: '/images/scene/pier-wind.jpg' }
];

var PROFILE = {
  name: '林知潮',
  en: 'LIN ZHICHAO',
  code: 'TIDE-027',
  city: '厦门',
  joined: '2026-11-28',
  avatar: '/images/avatar/lin.png',
  bio: '住在环岛路附近，退潮就去看看。'
};

var FEATURED = ['seahorse', 'horseshoe', 'urchin', 'starfish', 'fiddler', 'abalone'];

/** 预置手账（12 月中下旬） */
var SEED_LOGS = [
  {
    id: 'L20261221', date: '2026-12-21', type: 'forage', spotId: 'huandao', weather: '晴', mood: '松',
    duration: 95, species: ['oyster', 'flatcrab', 'starfish'],
    title: '第一排礁石下面',
    note: '退潮后的第一排礁石最好翻。石下有两只小海星，拍完照放回去了。牡蛎壳缝里还卡着一只平背蜞，颜色和礁石一模一样。',
    scene: 'reef-morning'
  },
  {
    id: 'L20261218', date: '2026-12-18', type: 'watch', spotId: 'zengcuo', weather: '多云', mood: '静',
    duration: 40, species: ['hermit'],
    title: '潮线退到第三道沙脊',
    note: '太阳落下去以后，潮线退到第三道沙脊。寄居蟹开始换壳，壳和壳碰在一起，声音很轻。',
    scene: 'sunset-flat'
  },
  {
    id: 'L20261214', date: '2026-12-14', type: 'night', spotId: 'wuyuan', weather: '晴', mood: '惊',
    duration: 60, species: ['fiddler', 'mudskipper'],
    title: '头灯扫到一面小旗',
    note: '头灯扫到招潮蟹，大螯像一面小旗。关灯站了两分钟，泥滩上全是沙沙声，原来它们一直在动。',
    scene: 'night-tide'
  },
  {
    id: 'L20261207', date: '2026-12-07', type: 'forage', spotId: 'gulang', weather: '微雨', mood: '静',
    duration: 70, species: ['anemone', 'goby', 'oyster'],
    title: '雨里的鼓声洞',
    note: '雨点落在礁石缝里，海葵张开触手。没带走任何东西，只记了三种。潮水比预报早了十分钟漫上来。',
    scene: 'pier-wind'
  },
  {
    id: 'L20261130', date: '2026-11-30', type: 'forage', spotId: 'huandao', weather: '晴', mood: '松',
    duration: 55, species: ['scallop', 'whelk'],
    title: '一枚完整的扇贝',
    note: '在碎壳带捡到一枚完整的扇贝，壳面有十四道肋。带回家做了标本，其余的都留在原地。',
    scene: 'reef-morning'
  },
  {
    id: 'L20261129', date: '2026-11-29', type: 'watch', spotId: 'zengcuo', weather: '雾', mood: '静',
    duration: 25, species: [],
    title: '雾里的海只有一条白线',
    note: '早雾里的海只剩一条白线。没有赶海，坐了一会儿，听见远处船笛。',
    scene: 'pier-wind'
  },
  {
    id: 'L20261128', date: '2026-11-28', type: 'forage', spotId: 'wuyuan', weather: '晴', mood: '惊',
    duration: 80, species: ['mudskipper', 'sandworm', 'clam'],
    title: '第一次看弹涂鱼走路',
    note: '第一次认真看弹涂鱼，胸鳍撑着泥地走，像两只小手。沙蚕是翻泥时碰到的，挖坏的地方又填回去了。',
    scene: 'sunset-flat'
  }
];

var TYPES = [
  { id: 'forage', name: '赶海', verb: '去赶海', scene: 'reef-morning' },
  { id: 'watch', name: '观潮', verb: '去看潮', scene: 'sunset-flat' },
  { id: 'night', name: '夜观', verb: '夜里去', scene: 'night-tide' }
];

var WEATHERS = ['晴', '多云', '微雨', '雾', '风起'];
var MOODS = [
  { id: '松', name: '松', desc: '整个人松下来' },
  { id: '静', name: '静', desc: '只想安静看着' },
  { id: '惊', name: '惊', desc: '被什么吓了一跳' },
  { id: '倦', name: '倦', desc: '走累了但值得' }
];

var TAGS = {
  days: ['今天', '明天', '后天']
};

module.exports = {
  CATS: CATS, ZONES: ZONES, SPECIES: SPECIES, SPOTS: SPOTS, GEAR: GEAR,
  BADGES: BADGES, SCENES: SCENES, PROFILE: PROFILE, SEED_LOGS: SEED_LOGS,
  FEATURED: FEATURED, TYPES: TYPES, WEATHERS: WEATHERS, MOODS: MOODS
};
