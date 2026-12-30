# 晨摘 CHENZHAI · 鲜果蔬商城小程序

> 天亮前摘，晚饭前到。纸感底、墨绿字、柑橘黄点睛；玻璃只挡在前景——搜索、底栏、弹层与操作栏。新鲜度会呼吸，卡片会翻转，支付与成团有光爆彩带。

---

## 1. 导入就能用

1. 打开微信开发者工具 → 导入项目 → 目录选 `chenzhai-miniprogram`；
2. AppID 已填 `touristappid`（测试号），基础库 3.5.5 及以上；
3. 直接编译。**不需要 npm、不需要构建、不需要后端**：`common/api.js` 默认走本地存储模拟后端，改 `CONFIG.apiBase` 即可切到真实接口；
4. 全部图片（图标 / 分类 / 商品 / 横幅 / 头像）都在 `images/`，没有外链和本机绝对路径，换设备解压导入就能跑。

想直接看效果，先打开 `鲜果蔬商城-界面预览.png`（十二屏，由真实 WXML / WXSS 与演示数据渲染）。

---

## 2. 十个页面

| 页面 | 路径 | 做什么 |
| --- | --- | --- |
| 首页 | `pages/index/index` | 「晨摘」刊头与问候、会发光的搜索入口、今日主推大卡、六类时令圆标、拼团横滑、**下拉刷新喷出 12 片叶子与果实粒子**、今日鲜选双列卡（组件）、新鲜度倒计时与加购 |
| 分类 · 搜索 | `pages/category/category` | 左侧时令分类栏、右侧商品流；**输入 300ms 防抖联想**（高亮命中字、过期请求丢弃）、热门搜索、最近搜索、今日摘 / 特惠 / 价低 / 新鲜度筛选排序、空态 |
| 商品详情 | `pages/detail/detail` | 双指缩放与双击放大、左右滑切图、**3D 翻转溯源卡**（产地 / 采摘 / 冷链 / 检测）、Canvas 2D 手绘临安→西湖溯源轨迹、**新鲜度倒计时与呼吸标签**（最佳赏味 / 尽快食用 / 限时特惠三档）、最佳赏味、收藏、加购、立即购买、AI 搭配推荐 |
| 菜篮 | `pages/cart/cart` | 勾选 / 全选、数量 1~20 与拨动即滚动的金额数字、**满 49 减 8 / 满 99 减 20 进度条**、凑单推荐、管理态批量删除、空态、玻璃结算栏 |
| 确认订单 | `pages/checkout/checkout` | 地址弹层（2 个地址可切）、**配送时段时间轴**（4 个时段，约满置灰并拦截）、优惠券选择、菜品清单、备注（40 字）、金额明细、**支付三态**（转圈不可关 → 光爆 26 片彩带 + 三圈光环 → 成功页 + 积分） |
| 订单与物流 | `pages/orders/orders` | 全部 / 待配送 / 配送中 / 已完成四态、**Canvas 自绘骑手配送路线**（流光路径 + 骑手圆点 + 定时推进）、配送时间轴、确认收货 +20 积分、再来一单回菜篮 |
| 拼团 | `pages/group/group` | 三张团卡（砂糖橘 / 草莓 / 贝贝南瓜），头像槽位与「还差 N 人」、倒计时、参团 / 开团 82 折、**成团光爆 + 音效反馈**、开团后生成自己的团 |
| 厨房窍门 | `pages/kitchen/kitchen` | 主推视频卡（玻璃播放钮、**4 秒四步跟做进度**、当前步骤提示、完成态）、5 张食谱卡折叠展开步骤、街坊晒单三条（可跳商品）、右下角玻璃菜篮 |
| 消息中心 | `pages/messages/messages` | 全部 / 物流 / 拼团 / 优惠 / 系统 / 订单分类筛选、未读红点与左侧金条、**点击扫描高光**、按类型跳转（订单 / 拼团 / 商品）、全部已读、空态 |
| 我的 | `pages/profile/profile` | **3D 翻转会员卡**（正面头像 / 等级 / 积分进度；背面四项青叶权益 + 18 根近 18 天省钱柱）、订单四格跳转、券包 / 地址 / 拼团 / 厨房 / 消息入口、重置演示数据 |

公共组件 `components/fresh-card`：双列商品卡，带 3D 翻转（正面图 + 鲜度标签，背面产地 / 甜度 / 售后）与「+」轻跳加购；自定义底栏 `custom-tab-bar`：玻璃 dock 四项 + 菜篮角标，选中项上浮。

---

## 3. 核心能力

- **去 AI 味的设计系统**：先定方向「清晨菜场玻璃上的光」，所有页面共用一个 token（`app.wxss`）——纸感底 `#F4F1E4`、纸面卡 `#FCFAF0`、墨绿 `#1F4636 / #3C7658`、柑橘黄 `#E5A23A`、柿红 `#D2553B`；标题用思源宋体，价格数字用等宽数字；细光边 `rim` 替代大面积投影；不使用紫色渐变与居中大标题三件套。
- **玻璃只用于前景**：`.glass / .glass-strong` 只出现在搜索条、底栏、底部结算栏、弹层与悬浮菜篮，内容卡一律纸面；这样滚动时层次稳定，也不会整页糊成毛玻璃。
- **新鲜度引擎**：`api.freshInfo(product, now, base)` 以每款商品的 `seededAt` 与 `shelfHours` 为锚，实时换算剩余小时、百分比与 good / warn / urgent 三档；详情页每秒刷新倒计时，剩余比例降到两成转「限时特惠」，商品卡与菜篮共用同一口径。
- **交易闭环**：购物车勾选 → 满减（59-8 / 99-20）与运费（满 49 免，否则 6） → 优惠券（满 59 减 8、满 39 减 10、满 29 减 5） → 时段与地址 → 下单扣库存、记已用券、送消息、加积分；确认收货再 +20 并写时间轴。
- **拼团**：三人团与两人团、倒计时（演示数据保活 45 分钟）、参团占位、开团 82 折；成团时触发全屏光爆与 `wx.vibrateShort`，弹层期间遮罩拦截穿透点击。
- **Canvas 2D 自绘**：详情溯源轨迹（等高线 + 点阵 + 渐变三次贝塞尔流光）与订单骑手路线（Catmull-Rom 平滑 + 流光 + 骑手圆点）都在 `common/canvas.js` 里按 dpr 绘制，无地图 SDK、无图片底图。
- **搜索体验**：`category.js` 内置 300ms 防抖与请求序号，旧结果回来直接丢弃；联想词按命中位置高亮，空输入回到最近搜索与热词。
- **厨房跟做**：`kitchen.js` 不依赖真实视频文件，用 50ms 定时器推进进度条，按 25% 一档切换 `activeStep`，4 秒走完四步；切页自动暂停，播完显示完成态。
- **演示数据可复位**：`api.resetDemo()` 清掉订单、消息已读、券使用、收藏与搜索历史，回到初始 2 笔订单 / 4 条消息 / 未读红点的状态。

---

## 4. 目录结构

```
chenzhai-miniprogram/
├─ app.js / app.json / app.wxss          全局配置、纸感底与设计 token、通用动画
├─ project.config.json / sitemap.json
├─ common/
│   ├─ data.js        分类 6、商品 18、拼团 3、食谱 5、优惠券 3、配送时段 4、消息 4、订单 2
│   ├─ store.js       本地缓存 chenzhai:state:v1（唯一读写入口）
│   ├─ api.js         getHome / getCategory / suggest / getProduct / getCart /
│   │                 addToCart / buyNow / setQty / toggleItem / toggleAll / removeItems /
│   │                 getCheckout / selectSlot / selectCoupon / selectAddress / placeOrder /
│   │                 getOrders / getOrder / confirmOrder / getGroup / joinGroup / startGroup /
│   │                 getKitchen / getProfile / getMessages / readMessage / readAll /
│   │                 toggleFav / addRecent / clearRecent / resetDemo
│   ├─ canvas.js      Canvas 2D 取节点、dpr 适配、溯源与骑手路线绘制
│   ├─ theme.js       导航栏颜色与自定义底栏选中态
│   └─ util.js        金额、时间、倒计时、防抖、随机
├─ components/fresh-card/    双列商品卡（3D 翻转 + 加购）
├─ custom-tab-bar/           玻璃底栏（首页 / 分类 / 菜篮 / 我的）
├─ pages/                    十个页面，各 json / js / wxml / wxss 四件套
└─ images/                   45 个资源（tab 8 / 分类 6 / 商品 24 / 横幅 3 / 头像 4，约 349KB）
```

---

## 5. 接真实后端

`common/api.js` 顶部：

```js
var CONFIG = { apiBase: '', tokenKey: 'chenzhai:token', latency: 55 };
```

把 `apiBase` 写成 `https://your-host`（并在小程序后台配好 request 合法域名），`call()` 就会走 `wx.request`，失败自动回落到本地 mock，页面不白屏。请求体统一 `{ code, data, msg }`，接口与 `api.js` 的导出函数一一对应：

`GET /api/home`、`GET /api/products`、`GET /api/products/suggest?q=`、`GET /api/products/:id`、`GET /api/cart`、`POST /api/cart/add|buy|qty|toggle|toggleAll|remove`、`GET /api/checkout`、`POST /api/checkout/slot|coupon|address`、`POST /api/orders`、`GET /api/orders`、`GET /api/orders/:id`、`POST /api/orders/:id/confirm`、`GET /api/groups`、`POST /api/groups/:id/join`、`POST /api/groups`、`GET /api/kitchen`、`GET /api/profile`、`GET /api/messages`、`POST /api/messages/:id/read`、`POST /api/messages/readAll`、`POST /api/favs/:id`、`POST /api/search/recent`、`POST /api/search/recent/clear`、`POST /api/reset`。

压缩包里的 `生鲜商城后端参考(Node)/` 是一份可对照的 Express 参考：`server.js` 含商品与新鲜度接口 `/api/products/:id/freshness`、搜索联想、下单事务（扣库存 + 券 + 积分，失败回滚）、拼团成团、祝福机会式接口；`schema.sql` 给 MySQL 表结构；README 说明 Redis 缓存与库存原子扣减的落点。它不参与小程序运行。

---

## 6. 资源清单

| 目录 | 数量 | 说明 |
| --- | --- | --- |
| `images/tab/` | 8 | 81×81 PNG RGBA，off 墨绿细线 / on 墨绿实心带柑橘光点 |
| `images/cat/` | 6 | 120×120 圆形色晕分类图（鲜果 / 柑橘 / 绿叶 / 根茎 / 菌菇 / 轻食） |
| `images/fruit` `mush` `veg` | 24 | 400×400 JPG，18 款主图 + 6 张 `_b` 第二角度（详情轮播 / 拼团） |
| `images/banner/` | 3 | 750×380 JPG，主推草莓 / 山货春笋 / 轻食周 |
| `images/art/` | 4 | 200×200 头像（周阿姨 / 刘子琳 / 阿哲 / 陈师奶） |

合计 45 个文件、约 349KB，单张商品图 8~12KB。全部由 Pillow 脚本自产（渐变底 + 几何果蔬 + 细描边），没有第三方素材；`鲜果蔬商城-资源清单.png` 是带文件名与用途的总览图。

---

## 7. 自测

```bash
cd 自测脚本8
python3 check.py ../chenzhai-miniprogram   # 静态检查：JSON、语法、四件套、WXML 闭合、事件方法、资源路径、体积
node test_api.js                            # 数据层 153 项
node test_pages.js                          # 页面层 216 项
```

- `check.py`：核对 10 个页面四件套、tabBar 图标 81×81 且 ≤40KB、WXML 标签白名单与闭合、绑定的方法存在、`require` 可解析、图片引用全部命中、无外链与本机绝对路径。
- `test_api.js`：首页聚合、新鲜度三档、分类筛选/排序/特惠、联想、商品详情与不存在 id、购物车增删改与上限、满减运费、选时段/券/地址、下单金额 69.8−8−8=53.8 与积分 53、确认收货 +20、拼团成团与开团 82 折、厨房、我的、消息已读、收藏/搜索历史、重置。
- `test_pages.js`：用假 `wx`、假 Canvas 实例化 10 个页面 + 商品卡 + 底栏，跑真实方法：下拉 12 粒子、300ms 联想与过期丢弃、双击缩放/双指 pinch/拖拽 clamp/滑切图、倒计时转特惠、360ms 数字滚动、时段约满拦截、支付三步与 26 片彩带、骑手路线定时、拼团光爆、厨房 4 秒四步、消息扫光不误跳、会员卡翻转与重置。

---

## 8. 与方案的对应与边界

- **技术栈**：原方案写 uni-app(Vue3) + Node/MySQL/Redis + Vue 组件；本交付按「导入即用、零构建」落成**原生微信小程序**（`Page / Component` 与 WXML / WXSS），Vue 的模板变量与 `<style>` 概念映射到 `app.wxss` 的 CSS 变量与页面样式；`ProductCard.vue` 对应 `components/fresh-card`；`SearchService.js` 对应 `category.js` 的防抖 + `api.suggest`；Node/MySQL/Redis 侧另附 `生鲜商城后端参考(Node)/`。
- **登录 / 支付 / 短信 / 地图**：均为前端演示。登录态为预置的演示用户刘子琳；支付是弹层三步 + 光爆彩带；配送路线与溯源轨迹为 Canvas 自绘，不调用腾讯地图 SDK；没有真实下单与扣款。
- **图片格式**：方案建议 WebP + 懒加载；考虑原生 `image` 组件在不同基础库对 WebP 的支持差异，改用 400×400 JPG（单张 8~12KB）并保留 `lazy-load`，总图片体积 349KB，首屏只加载首屏所需图片。
- **Redis 5 分钟缓存**：小程序端没有 Redis，`api.js` 用本地缓存 + `latency` 模拟；后端参考里给了 `GET /api/home` 的 Redis 缓存键与过期策略建议。
- **真机视觉差异**：预览板是用 Node 运行真实页面逻辑取得 data、再按真实 WXML/WXSS 渲染的静态还原（415 宽度、rpx 按 375 换算），字体以本机思源字体代替手机系统字体；实际真机以微信开发者工具为准。
- **数据只在本机**：没有云同步，重置演示数据即可回到初始状态。
