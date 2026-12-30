# 仓库结构说明 · Structure Map

> 作品集 `775002/miniprogram-portfolio` 的逐目录说明。根目录 [`README.md`](README.md) 讲「有哪些项目、怎么导入、怎么跑测试」，本文件讲「每个项目里有哪些目录和文件、各自做什么」。
>
> 统计口径：文件数包含 README 与配置；图片数只计 `.png / .jpg / .jpeg / .gif / .webp / .svg`；代码行包含 `.js / .wxml / .wxss / .json / .html / .css / .py`（增值链的 `_vendor/` 不计）。

## 总览

| # | 项目 | 目录 | 页面 | 文件 | 图片 | 结构说明 |
|---|---|---|---:|---:|---:|---|
| 1 | 婚礼请柬 | [`wedding-miniprogram/`](wedding-miniprogram/) | 5 | 52 | 17 | 本文 §1 · [项目 README](wedding-miniprogram/README.md) |
| 2 | 铁路出行 | [`train-miniprogram/`](train-miniprogram/) | 9 | 56 | 10 | 本文 §2 · [项目 README](train-miniprogram/README.md) |
| 3 | 佳事百科 | [`goodwiki-miniprogram/`](goodwiki-miniprogram/) | 8 | 63 | 14 | 本文 §3 · [项目 README](goodwiki-miniprogram/README.md) |
| 4 | 页间 · 个人博客 | [`blog-miniprogram/`](blog-miniprogram/) | 12 | 111 | 28 | 本文 §4 · [项目 README](blog-miniprogram/README.md) |
| 5 | 星驿 · 快递单 | [`starport-miniprogram/`](starport-miniprogram/) | 9 | 77 | 11 | 本文 §5 · [项目 README](starport-miniprogram/README.md) |
| 6 | 灵画 · 绘画 | [`lumina-miniprogram/`](lumina-miniprogram/) | 8 | 74 | 18 | 本文 §6 · [项目 README](lumina-miniprogram/README.md) |
| 7 | 合记 · 家庭账本 | [`homebook-miniprogram/`](homebook-miniprogram/) | 8 | 97 | 43 | 本文 §7 · [项目 README](homebook-miniprogram/README.md) |
| 8 | 晨摘 · 鲜果蔬商城 | [`chenzhai-miniprogram/`](chenzhai-miniprogram/) | 10 | 105 | 45 | 本文 §8 · [项目 README](chenzhai-miniprogram/README.md) |
| 9 | 潮间 TIDELINE | [`tide-miniprogram/`](tide-miniprogram/) | 9 | 115 | 58 | 本文 §9 · [项目 README](tide-miniprogram/README.md) |
| 10 | 奶茶点单（云开发） | [`milktea-miniprogram/`](milktea-miniprogram/) | 11 | 134 | 69 | 本文 §10 · [项目 README](milktea-miniprogram/README.md) |
| 11 | 增值链 AccuChain（Web） | [`accuchain/`](accuchain/) | 11 页签 | 267 | 11 | 本文 §11 · [项目 README](accuchain/README.md) |
| 12 | 智慧农业大棚管理平台（Web） | [`agri-platform/`](agri-platform/) | 7 视图 | 49 | 23 | 本文 §12 · [项目 README](agri-platform/README.md) |
| 13 | 潮间自测脚本 | [`tide-tests/`](tide-tests/) | — | 6 | 0 | 本文 §13 |
| — | 根说明 | `README.md` / `STRUCTURE.md` / `.gitignore` | — | 3 | 0 | 本级 |

合计：**10 个原生小程序（89 页）+ 2 个 Web 应用（11 个页签、7 个业务视图）+ 1 套自测脚本**，共 1206 个文件、约 9.7 万行代码。

## 阅读约定（小程序通用）

所有小程序都遵循同一套原生结构，后面不再重复解释：

```text
<project>/
├── app.js                 入口：全局状态、启动初始化、本机缓存挂载
├── app.json               路由表：pages 列表、window 样式、tabBar 配置
├── app.wxss               全局设计变量（颜色 / 圆角 / 阴影）与通用类
├── project.config.json    开发者工具配置（appid、基础库版本）
├── sitemap.json           搜索索引配置
├── pages/                 每个页面一个目录，内含 index.js / .json / .wxml / .wxss 四件套
├── custom-tab-bar/        自定义底栏组件（若使用自定义 tabBar）
├── components/            可复用业务组件（若有）
├── common/ | utils/       纯函数与数据层：store（缓存）、api（接口）、theme（主题）、util（工具）
└── images/                全部本地图片，按用途分子目录，页面以绝对路径引用
```

- **页面四件套**：`pages/<name>/<name>.js | .json | .wxml | .wxss`，页面路径在 `app.json` 的 `pages` 中注册。
- **数据层**：各项目的 `store.js` 是 `wx.getStorageSync / setStorageSync` 的唯一入口；`api.js`（或 `utils/store.js`）对外返回 Promise，可切换真实后端。
- **图片**：全部在项目内 `images/` 下，命名与业务 id 一致，无外链 CDN。

---

## 1. 婚礼请柬 · `wedding-miniprogram/`

5 页 · 52 文件 · 17 张图 + 1 段视频 + 1 段音乐

```text
wedding-miniprogram/
├── app.js / app.json / app.wxss    入口（状态栏高度、音乐恢复、留言初始化）/ 路由 / 设计变量
├── config.js                       ★ 婚礼信息集中配置：姓名、时间、地点、文案改这里
├── project.config.json / sitemap.json
├── pages/
│   ├── index/        请柬（封面、倒计时、信封开启）
│   ├── photos/       照片（相册滑动、预览）
│   ├── moments/      美好时光（时间线、留言墙）
│   ├── map/          婚礼地点（地图卡片、导航、联系）
│   └── guest/        宾客信息（席位、回执、祝福）
├── custom-tab-bar/   毛玻璃底栏（5 项，图标弹动）
├── utils/
│   ├── util.js       倒计时、距离计算、节流、本地存储
│   └── audio.js      背景音乐单例（跨页面播放）
├── audio/bgm.mp3     背景音乐
├── video/wedding.mp4 开场短片
└── images/           cover.jpg、photo-1..5.jpg、share.jpg、tab/（10 枚图标）
```

---

## 2. 铁路出行 · `train-miniprogram/`

9 页 · 56 文件 · 10 张图

```text
train-miniprogram/
├── app.js / app.json / app.wxss    入口（乘客 / 订单初始化）/ 路由 / 深空蓝设计变量
├── config.js                       ★ 车次、车站、席别系数、快捷入口等演示数据
├── project.config.json / sitemap.json
├── pages/
│   ├── index/        首页（搜索、快捷入口、推荐车次）
│   ├── list/         车次列表（筛选、排序、余票）
│   ├── detail/       车次详情（时刻、席别、票价）
│   ├── book/         确认订单（乘客、席别、联系）
│   ├── ticket/       电子客票（二维码、检票口）
│   ├── trips/        我的行程（日历、行程卡）
│   ├── orders/       我的订单（全部 / 待出行 / 已完成）
│   ├── mine/         我的（账户、常用乘客入口）
│   └── passengers/   常用乘客（增删改、证件脱敏）
├── utils/
│   ├── util.js       日期、时长、车次哈希、票价与余票计算
│   ├── store.js      本地存储（乘客 / 订单 / 搜索历史）
│   └── qr.js         二维码绘制（Canvas 2D）
└── images/           hero.jpg、empty.jpg、tab/（8 枚图标）
```

---

## 3. 佳事百科 · `goodwiki-miniprogram/`

8 页 · 63 文件 · 14 张图 + 3 段视频

```text
goodwiki-miniprogram/
├── app.js / app.json / app.wxss    入口（状态栏 / 胶囊高度、词条初始化）/ 路由 / 书页设计变量
├── config.js                       词条、分类、影像、预置回声、热词、心情标签
├── project.config.json / sitemap.json
├── pages/
│   ├── index/        佳事（首页：晨光插画、今日佳事、影像横条、六个抽屉）
│   ├── explore/      分类（抽屉筛选、最新 / 最暖排序）
│   ├── jar/          拾光罐（玻璃罐收藏、摇一摇随机翻一条）
│   ├── mine/         我的（个人简介、统计、投稿、清缓存）
│   ├── detail/       词条详情（正文、影像卡片、暖意、回声）
│   ├── search/       搜索（实时搜索、高亮、最近搜过）
│   ├── write/        写一条（抽屉、正文、心情、照片 / 视频）
│   └── feed/         影像流（全屏竖滑、自动播放、双击暖）
├── components/nav-bar/            自定义顶部导航（返回、标题、胶囊避让）
├── utils/
│   ├── util.js       日期、中文数字、哈希、格式化、轻提示
│   ├── fs.js         本地媒体文件：保存 / 存在性 / 删除 / 体积
│   └── store.js      词条合并、收藏、暖意、回声、投稿、影像流
└── images/           hero.jpg、empty.jpg、entry-1..3.jpg、film-1..3.mp4、share.jpg、tab/（8 枚图标）
```

---

## 4. 页间 · 个人博客 · `blog-miniprogram/`

12 页 · 111 文件 · 28 张图 + 1 段视频

```text
blog-miniprogram/
├── app.js / app.json / app.wxss    入口 / 路由 / 纸感 · 深色 · 科技三套外观变量
├── project.config.json / sitemap.json
├── pages/
│   ├── index/        页间（首页：问候、置顶、筛选）
│   ├── category/     分类
│   ├── projects/     作品集
│   ├── mine/         我的（统计、设置）
│   ├── detail/       文章（正文、评论、收藏）
│   ├── work/         作品（详情、技术栈）
│   ├── about/        关于我
│   ├── memory/       旧时光（时间线）
│   ├── search/       搜索（历史、热词、高亮）
│   ├── write/        写文章（Markdown 编辑、封面、草稿）
│   ├── manage/       后台（文章 / 作品 / 评论管理）
│   └── collection/   我的收藏
├── common/
│   ├── util.js       日期、字数、高亮分段、防抖、Markdown 解析
│   ├── api.js        统一接口层（Promise + 拦截器 + 离线数据源）
│   ├── store.js      本地持久化（wx.storage 只在这里被读写）
│   ├── posts.js      内容源：分类 / 文章 / 作品 / 回忆 / 初始评论
│   ├── theme.js      主题与导航栏 / tabBar 同步
│   ├── fs.js         选图后转存到 USER_DATA_PATH，判存与清理
│   └── chart.js      Canvas 2D 折线面积图
├── components/       post-card（文章卡）、post-body（正文）、comment-list（评论）、empty-tip（空态）
├── custom-tab-bar/   自定义底栏（跟随三套外观）
├── pages/index/my-index.js        首页私有模块：问候语、统计文案、置顶挑选
└── images/           art/（9，含 life-clip.mp4）、work/（4）、tab/（16）
```

---

## 5. 星驿 · 快递单 · `starport-miniprogram/`

9 页 · 77 文件 · 11 张图 + 2 段音效

```text
starport-miniprogram/
├── app.js / app.json / app.wxss    入口 / 路由 / 深空霓虹设计变量
├── project.config.json / sitemap.json
├── pages/
│   ├── index/        星驿（首页：寄件入口、进行中订单、权益）
│   ├── ship/         智能寄件（物品、包装、地址、保价、时段）
│   ├── orders/       我的订单（标签页、状态）
│   ├── mine/         我的（账户、优惠券、地址簿入口）
│   ├── scan/         AR 智能识别（相机 / 占位画布、识别结果）
│   ├── confirm/      确认订单（费用明细、支付）
│   ├── track/        时空轨迹（地图、节点时间线）
│   ├── address/      地址簿（增删改、默认地址）
│   └── coupon/       我的优惠券
├── common/
│   ├── data.js       城市分区、7 类物品、5 种包装、6 个时段、AR 样本、种子订单、4 张券
│   ├── fee.js        计费引擎：首重 + 续重 + 包装 + 保价 + 时段 − 券；体积重 长×宽×高/6000
│   ├── api.js        接口层：apiBase 为空走本地（140ms 延迟），填入后端地址即切 wx.request
│   ├── store.js      唯一存储入口，键 starport:state:v1
│   ├── theme.js      导航栏配色与底栏选中态同步
│   └── util.js       日期 / 问候、金额去零、脱敏、防抖、单号、点距
├── components/       holo-bg（全息粒子背景）、order-card（订单卡）、empty-tip（空态）
├── custom-tab-bar/   悬浮胶囊导航（4 项）
└── images/           art/（3）、audio/（2 段提示音）、tab/（8）
```

---

## 6. 灵画 · 绘画 · `lumina-miniprogram/`

8 页 · 74 文件 · 18 张图 + 3 段音效

```text
lumina-miniprogram/
├── app.js / app.json / app.wxss    入口 / 路由 / 宣纸与天青设计变量
├── project.config.json / sitemap.json
├── pages/
│   ├── index/        灵画（首页：今日一画、场景入口）
│   ├── studio/       画板（笔刷、颜色、撤销、保存）
│   ├── gallery/      画廊（作品墙、筛选）
│   ├── mine/         我的（作品、设置）
│   ├── art/          作品（详情、分享）
│   ├── review/       成画（装裱、题字、导出）
│   ├── scene/        沉浸场景（雨 / 夜 / 山音景）
│   └── emotion/      今日心情（色彩 → 情绪）
├── common/
│   ├── util.js       日期、问候、颜色换算、防抖
│   ├── data.js       4 场景 / 5 笔刷 / 18 色 / 5 画签 / 8 幅示例画作 / 寄语池
│   ├── brush.js      笔触绘制引擎
│   ├── emotion.js    色彩 → 情绪分析
│   ├── store.js      本地状态唯一入口（lumina:state:v1）
│   ├── api.js        接口层（apiBase 为空走本地数据层）
│   └── theme.js      导航栏 / 窗口底色 / 底栏选中态
├── components/       aura-bg（光尘与花瓣背景）
├── custom-tab-bar/   悬浮胶囊导航（画板页自动隐藏）
└── images/           art/（10）、audio/（3）、tab/（8）
```

---

## 7. 合记 · 家庭账本 · `homebook-miniprogram/`

8 页 · 97 文件 · 43 张图

```text
homebook-miniprogram/
├── app.js / app.json / app.wxss    入口 / 路由 / 暖纸底与莫兰迪设计 token
├── project.config.json / sitemap.json
├── pages/
│   ├── index/        合记（首页：本月支出、预算、最近流水）
│   ├── ledger/       流水（按日分组、筛选、搜索）
│   ├── stats/        统计（分类环形、趋势柱 / 折线）
│   ├── family/       我们家（成员、共同账本）
│   ├── record/       记一笔（分类、金额、账户、成员、备注）
│   ├── books/        账本与周期账
│   ├── detail/       这笔账（详情、编辑、删除）
│   └── budget/       月度预算（分类额度、进度）
├── common/
│   ├── data.js       分类 30、账本 4、成员 4、规则 5、近 6 个月种子流水
│   ├── store.js      本地缓存 homebook:state:v1（唯一读写入口）
│   ├── api.js        getHome / getBills / addBill / updateBill / deleteBill 等
│   ├── smart.js      语音与小票文本解析、关键词表
│   ├── chart.js      环形 / 柱 / 折线 + pick
│   ├── canvas.js     Canvas 2D 取节点与 dpr 适配
│   ├── theme.js      导航栏与底栏选中态
│   └── util.js       金额、日期、颜色、防抖
├── components/fast-add/           可拖动悬浮记账按钮（四主页吸附）
├── custom-tab-bar/                四项底部 dock
└── images/           art/（5）、cat/（30 个分类图标）、tab/（8）
```

---

## 8. 晨摘 · 鲜果蔬商城 · `chenzhai-miniprogram/`

10 页 · 105 文件 · 45 张图

```text
chenzhai-miniprogram/
├── app.js / app.json / app.wxss    入口 / 路由 / 纸感底与墨绿 · 柑橘黄设计 token
├── project.config.json / sitemap.json
├── pages/
│   ├── index/        晨摘鲜果（首页：时令推荐、分类、拼团）
│   ├── category/     分类与搜索（侧栏、排序、搜索）
│   ├── cart/         菜篮（勾选、凑单、结算）
│   ├── profile/      我的（订单入口、资产、设置）
│   ├── detail/       商品详情（图文、规格、溯源）
│   ├── checkout/     确认订单（地址、时段、优惠券）
│   ├── orders/       订单与配送（状态、骑手路线）
│   ├── group/        拼团（开团 / 参团、倒计时）
│   ├── kitchen/      厨房窍门（食谱、做法）
│   └── messages/     消息中心（订单、活动、系统）
├── common/
│   ├── data.js       分类 6、商品 18、拼团 3、食谱 5、优惠券 3、配送时段 4、消息 4、订单 2
│   ├── store.js      本地缓存 chenzhai:state:v1（唯一读写入口）
│   ├── api.js        getHome / getCategory / suggest / getProduct / getCart 等
│   ├── canvas.js     Canvas 2D 取节点、dpr 适配、溯源与骑手路线绘制
│   ├── theme.js      导航栏颜色与自定义底栏选中态
│   └── util.js       金额、时间、倒计时、防抖、随机
├── components/fresh-card/         双列商品卡（3D 翻转 + 加购）
├── custom-tab-bar/                玻璃底栏（首页 / 分类 / 菜篮 / 我的）
└── images/           art/（4）、banner/（3）、cat/（6）、fruit/（12）、mush/（2）、veg/（10）、tab/（8）
```

---

## 9. 潮间 TIDELINE · `tide-miniprogram/`

9 页 · 115 文件 · 58 张图（工程化程度最高，配独立自测 §12）

```text
tide-miniprogram/
├── app.js / app.json / app.wxss    入口（演示时钟 offset）/ 路由 / 浅水玻璃设计变量
├── project.config.json / sitemap.json
├── pages/
│   ├── index/        潮汐（首页：曲线拖动读潮、四极值、退潮窗口、赶海指数）
│   ├── atlas/        海错图鉴（24 种、6 分类、搜索高亮、长按偷看）
│   ├── shore/        赶海（5 个厦门点位、清单、行前确认、计时）
│   ├── journal/      潮间手账（时间线、筛选、写手账入口）
│   ├── profile/      我的潮间（潮人证、31 天日历、徽章、偏好、重置）
│   ├── species/      物种图鉴（详情、潮带、保护级别、想遇见）
│   ├── logEdit/      写手账（日期、类型、天气、心情、时长、物种多选、正文）
│   ├── logDetail/    手账详情（封面、正文、潮汐回放曲线）
│   └── about/        关于潮间（模型、分工、隐私与安全）
├── common/
│   ├── util.js       时间 / 日期工具（统一按北京时间解析）
│   ├── tide.js       双分潮模型：极值、窗口、指数、月相、曲线点
│   ├── chart.js      原生 Canvas 2D 画潮汐曲线
│   ├── data.js       24 物种、5 地点、7 清单、4 徽章、4 场景、7 篇初始手账
│   ├── store.js      本机缓存唯一入口（key: tide:state:v1）
│   ├── api.js        所有接口返回 Promise；默认走本地，可切后端（apiBase）
│   └── theme.js      导航栏 / 窗口底色与底栏选中态同步
├── components/tide-bg/            动态浅水流光背景（4 光斑 + 2 条焦散 + 颗粒）
├── custom-tab-bar/                玻璃胶囊底栏（5 项，弹性滑块 + 果冻挤压）
└── images/
    ├── tab/（10）      底栏图标（5 入口 × 常态 / 选中）
    ├── species/（24）  物种标本插画，文件名 = 物种 id
    ├── scene/（4）     手账场景：晨雾礁石 / 落日泥滩 / 夜潮满月 / 海边栈桥
    ├── tide/（13）     12-19 至 12-31 的潮汐曲线，660×300 透明 PNG
    ├── badge/（4）     初遇 / 图鉴家 / 夜观 / 守潮人
    ├── map/（1）       厦门岛潮间带示意海图
    ├── avatar/（1）    林知潮头像
    └── deco/（1）      纸面颗粒
```

---

## 10. 奶茶点单 · `milktea-miniprogram/`（云开发结构）

11 页 · 134 文件 · 56 张图 + 13 张运行截图

```text
milktea-miniprogram/
├── miniprogram/
│   ├── app.js / app.json / app.wxss    入口（购物车与订单 API：app.cart / app.order，cloud.init）/ 路由
│   ├── pages/
│   │   ├── index/        点餐首页（轮播、推荐、分类入口）
│   │   ├── menu/         点单菜单（分类锚点、规格弹层：杯型 / 冰度 / 糖度 / 加料）
│   │   ├── order/        订单结算（取餐方式、门店、优惠、支付）
│   │   ├── my/           我的（订单、券、会员码）
│   │   ├── orderDetail/  订单详情（状态、明细、取餐码）
│   │   ├── storeList/    选择门店（距离、营业状态）
│   │   ├── delivery/     外卖送（地址、配送费、时段）
│   │   ├── peripheral/   周边好物（杯、袋、礼盒）
│   │   ├── coupon/       优惠购（券包、领券、兑换）
│   │   ├── groupBuy/     多人拼单（分享、合并购物车）
│   │   └── test/         测试占位页
│   ├── components/cloudTipModal/      云开发提示弹层
│   ├── utils/mockData.js              门店、分类、商品、优惠券等模拟数据
│   ├── sitemap.json
│   └── images/           icons/（29 个功能图标）、奶茶 1–18.png、咖啡 1–3.png、甜点 1–3.png、轮播图 1–3.png
├── cloudfunctions/
│   ├── createOrder/        下单云函数（预留，本地 mock 可替代）
│   └── quickstartFunctions/  云开发 quickstart 示例函数
├── 截图/                   13 张运行截图（1.PNG – 13.PNG）
├── project.config.json / project.private.config.json
├── .eslintrc.js            ESLint 配置（云开发模板自带）
├── uploadCloudFunction.bat 云函数上传脚本（云开发模板自带）
├── README.md               项目说明（页面、数据、导入）
└── README-quickstart.md    原始云开发 quickstart 说明
```

---

## 11. 增值链 AccuChain · `accuchain/`（Python Web）

11 个页签 · 267 文件 · 11 张截图 · 纯 Python 标准库 + 原生 JS

```text
accuchain/
├── server.py               HTTP 服务：登录会话、约 30 个 JSON 接口、静态前端、PDF / xlsx / 上传
├── web/
│   ├── index.html          单页骨架（11 个页签）
│   ├── app.js              前端逻辑（视图切换、接口调用、状态管理）
│   └── style.css           墨绿 × 米白 × 金色设计体系
├── engine/                 23 个计算 / 编排模块（见下表）
│   └── integration/        单一窗口等外部对接（Mock）
├── tests/test_engine.py    引擎自测（10 个用例）
├── _vendor/                离线依赖：openpyxl 3.1.5、segno 1.6.6（二维码）
├── docs/screenshots/       11 个页签运行截图（01-graph … 11-export）
├── Dockerfile              容器构建
├── .dockerignore           构建忽略
├── run.sh                  本地启动脚本
├── .env.example            环境变量样例（登录账号、密码、DeepSeek Key）
└── README.md               项目说明（页签、架构、部署、安全）
```

`engine/` 按 README 的 L1–L5 分层：

| 层 | 模块 | 职责 |
|---|---|---|
| L1 确定性计算 | `policy.py` `chain.py` `shapley.py` `exporting.py` `profile.py` | 增值率公式、措施组合穷举、Shapley 精确分配、出口退税与原产地判定 |
| L2 Agent 层 | `agents.py` | 六个 Agent + 编排器，六步流水线，每步 `proof` 链上一步 |
| L3 智能体 | `agent.py` `tools.py` | DeepSeek function calling（无 Key 走离线规划器）；11 个确定性工具 |
| L4 多智能体 | `orchestra.py` `taskflow.py` | Planner / Clerk / Filer / Auditor 会审、动态派发、任务链持久化 |
| L5 自我改进 | `selfimprove.py` `memory.py` `eval.py` `qa.py` `qa_open.py` | 教训库、规则补丁、SQLite 记忆、QA 评测、影子评测 |
| 取证与流程 | `evidence.py` `verify.py` `workflow.py` `integration.py` `modeling.py` `bom.py` | 单证与证据链、扫码验真、9 状态申报流程、Mock 对接、建档与 BOM 解析 |
| 数据 | `data.py` | 政策条款、企业档案、种子案例等只读数据 |

---

## 12. 智慧农业大棚管理平台 · `agri-platform/`（Node.js Web）

7 个业务视图 + AI 助手 / 演示台 / 审计 / 通知 · 49 文件 · 23 张图 · 66 个接口

```text
agri-platform/
├── server.js                  标准库 HTTP 服务：静态资源、66 个接口、会话鉴权、AI 调用与降级、审计
├── src/
│   ├── db.js                  SQLite 建表（11 张业务表）、种子数据、备份与保留期清理
│   ├── auth.js                scrypt 密码哈希、会话 Map、Cookie 解析
│   ├── crops.js               17 种热带作物目录：品种、阈值、最佳区间
│   ├── rules.js               本地规则引擎：按作物 / 品种阈值判定等级并生成建议
│   ├── confidence.js          AI 可信度评分（六项扣分，防幻觉第二道闸门）
│   ├── consistency.js         建议中的温度 / 湿度 / 墒情数值与阈值一致性校验（第三道闸门）
│   ├── knowledge.js           本地权威知识片段 + 二元组检索（轻量 RAG 源）
│   ├── simulator.js           传感器模拟：周期采集、告警生成与去重、阈值联动
│   ├── iot.js                 设备控制：开关 / 百分比下发、45s 防抖、自动化规则、MQTT 模拟总线
│   ├── realtime.js            WebSocket 广播：环境、设备、告警实时推送
├── public/
│   ├── index.html             单页应用：7 个业务视图 + AI 抽屉 / 演示台 / 审计 / 通知模板
│   ├── login.html             登录页（三个演示账号一键填充）
│   ├── js/app.js              视图状态、接口封装、交互与表单逻辑
│   ├── js/charts.js           ECharts 封装：24h 趋势、仪表盘、光照柱状
│   ├── css/app.css / login.css
│   ├── images/plots/          8 张认养地块图
│   ├── images/products/       6 张商品图
│   ├── vendor/                Vue 3 ESM、ECharts 5（本地化，无外链）
│   ├── manifest.webmanifest / sw.js / icon.svg   PWA
│   └── （页面图标为内联 SVG，不单独存图）
├── db/schema.mysql.sql        MySQL 对照表结构（当前运行使用 SQLite）
├── docs/screenshots/          8 张运行截图（7 视图 + AI 助手）
├── package.json / package-lock.json
├── README.md
└── （运行时生成 data/agri.db 与备份，已在 .gitignore 中忽略）
```

业务视图：平台总览、大棚环境监测、智能设备控制、农产品认养、有机商城、农事管理、用户与权限；另含 AI 农业助手（知识库 + 实时数据 + 多轮）、课堂演示台（规则与 AI 对比、不写库）、操作审计与消息通知。

## 13. 潮间自测脚本 · `tide-tests/`

6 文件（由课程交付包的「自测脚本9」改名而来，路径已随仓库调整）

```text
tide-tests/
├── test_api.js      Node 接口与模型自测：9 节 113 项断言（工具、数据、潮汐模型、9 类本地接口）
├── test_pages.js    Node 页面交互自测：桩环境 + 146 项断言（9 页 + 2 组件）
├── check.py         Python 静态检查：JSON 合法性、JS 语法、页面四件套、WXML 标签闭合、事件处理器、WXSS 括号、图片规格与体积
├── render.js        可选的静态渲染器：把 WXML + WXSS 渲染成 HTML 预览长图
├── sheet.py         可选的资源清单生成器：把 images/ 拼成一张分类清单图
└── 说明.txt         用法说明与断言口径
```

运行方式（脚本按自身位置向上寻找 `tide-miniprogram/`，无需改路径）：

```bash
cd tide-tests
node test_api.js       # 结果：通过 113 / 失败 0
node test_pages.js     # 结果：通过 146 / 失败 0
python3 check.py       # 结果：0 错误 0 警告
```

`render.js`、`sheet.py` 依赖 Playwright 与 Pillow，属可选项，不影响三套核心检查。

> 说明：Git 不跟踪空目录。若某个本地目录为空（例如旧版遗留的占位目录），仓库里不会出现，也不影响任何项目运行。

---

## 附：如何核对本文件

```bash
git clone https://github.com/775002/miniprogram-portfolio.git
cd miniprogram-portfolio
find . -path ./.git -prune -o -type f -print | wc -l     # 1157（不含 .git）
find . -path ./.git -prune -o -type d -maxdepth 1 -print
```

如需新增页面或目录：页面目录放 `pages/` 并在 `app.json` 注册，公共逻辑放 `common/` 或 `utils/`，图片放 `images/<用途>/`，并同步更新本文件对应小节与项目 README。
