# 星驿 STARPORT · 未来科技感快递单小程序

> 每一次寄件，都是一次时空签署。

原生微信小程序（WXML + WXSS + JS + Canvas 2D），9 个页面、3 个组件、1 套自定义悬浮导航，
深色玻璃拟态 + 霓虹光效 + 全息粒子背景，把「填单—识别—报价—签署—追踪」做成一条可交互的时空任务链。
全部图片、图标、音频都在 `images/` 内，换设备导入即可运行，不依赖任何外部资源。

## 一、怎么跑起来

1. 打开微信开发者工具 → 导入项目 → 目录选择 **`starport-miniprogram`**（`project.config.json` 所在目录）。
2. AppID 处选择「测试号」或使用自己的 AppID；基础库选 **3.5.5** 及以上。
3. 直接编译即可，无需 npm、无需构建、无需联网。
4. 想从干净的演示数据开始：**我的 → 其他 → 重置演示数据**。

> 调试基础库若低于 2.9.0，`type="2d"` 画布不可用，首页的全息粒子背景会不显示（其余功能不受影响）。

## 二、九个页面

| # | 页面 | 路径 | 这一屏在做什么 |
|---|------|------|----------------|
| 1 | 首页 | `pages/index/index` | 问候与日期、全息 hero 卡（AR 扫码 / 手动填单双入口）、四宫格快捷入口、在途包裹进度、累计数据、最近两张运单 |
| 2 | 智能寄件 | `pages/ship/ship` | 寄/收地址、物品分类、重量步进、包装与保价、**3D 透视时段选择**、实时费用明细 |
| 3 | AR 扫描 | `pages/scan/scan` | 取景框 + 扫描线 + 进度条，1.5s 模拟识别出置信度 / 尺寸 / 体积重 / 建议包装，可「采用并填单」 |
| 4 | 签署确认 | `pages/confirm/confirm` | 起止路线卡、包裹信息、费用明细、选券抵扣、支付；支付完成就地铺开**全屏达成层**（三圈光环 + 18 颗光点上浮 + 运单号与取件码） |
| 5 | 时空轨迹 | `pages/track/track` | Canvas 2D 轨迹地图（街区 / 河道 / 贝塞尔路线 / 行进光点）、取件码二维码、快递员、时间轴、模拟推进 |
| 6 | 我的订单 | `pages/orders/orders` | 搜索、五段状态 tab、订单卡片列表、下拉刷新、空状态 |
| 7 | 我的 | `pages/mine/mine` | 星际身份卡、三项统计、资产入口、粒子动效强度（高 / 标准 / 关闭）、震动开关、重置演示数据 |
| 8 | 地址簿 | `pages/address/address` | 地址增删改查、默认置顶、表单校验；`pick=1` 时为选择态，选中通过事件通道回传给寄件页 |
| 9 | 优惠券 | `pages/coupon/coupon` | 票券卡与满减可用性判定、已用/可用分段；`pick=1` 时为选择态，可点选抵扣 |

> 达成层不是独立页面，它是 `pages/confirm` 内的一个全屏覆盖层，所以仍是 9 个页面。

## 三、五个可交互的「哇点」

| 能力 | 位置 | 实现要点 |
|------|------|----------|
| 全息粒子背景 | `components/holo-bg` | Canvas 2D：`createSelectorQuery().select('#holo').fields({node:true,size:true})` 取到画布节点，粒子漂移 + 104px 内连线 + 两条竖向数据光柱；粒子数按 `setting('motion')` 折算（高 1 / 标准 0.6 / 关 0.22），页面 `hide` 停帧省电 |
| 3D 时段转盘 | `pages/ship` | `swiper` + `previous-margin / next-margin`，每张卡按 `index - slotIndex` 计算 `translateZ + rotateY + scale`，容器 `perspective:1400rpx`，切换时震动并重算报价 |
| AR 识别填单 | `pages/scan` | 快门 → `api.scanPackage`（`wait:1500` 模拟视觉服务）→ 置信度 >0.85 直接展示结果 → 「采用并填单」写 `globalData.tempOrder` 后 `switchTab`，寄件页 `onShow` 回填分类 / 重量 / 体积 / 包装 / 保价并重算报价；置信度不足时提示手动核对 |
| 轨迹地图 | `pages/track` | Canvas 2D：网格、8 个街区、河道、三次贝塞尔路线（虚线未走 + 发光已走）、起终点标记、行进光点脉冲、边角准星 HUD；`onHide / onUnload` 走 `cancelAnimationFrame` |
| 达成动画 + 感官反馈 | `pages/confirm` | `spark` 上浮 + 三圈 `ringOut` + `popIn` 对勾；`wx.vibrateShort` 受设置开关控制，`innerAudioContext` 播放 `images/audio/scan.mp3` 与 `success.mp3` |

## 四、目录结构

```
starport-miniprogram
├─ app.js / app.json / app.wxss        全局数据、页面注册、设计变量与通用类
├─ project.config.json / sitemap.json  工程配置（测试号 appid，基础库 3.5.5）
├─ common
│  ├─ data.js     城市分区、7 类物品、5 种包装、6 个时段、AR 样本、5 笔种子订单、4 张券
│  ├─ fee.js      计费引擎：分区首重 + 续重 + 包装 + 保价(0.5%,最低2) + 时段 − 券；体积重 长×宽×高/6000
│  ├─ api.js      唯一对外接口层：apiBase 为空走本地数据层（140ms 模拟延迟），填入后端地址即切 wx.request
│  ├─ store.js    唯一存储入口（wx.getStorageSync / setStorageSync），键 starport:state:v1
│  ├─ theme.js    导航栏配色与自定义 tabBar 选中态同步
│  └─ util.js     日期/问候、金额去零、脱敏、防抖、单号、点距
├─ components
│  ├─ holo-bg      全息粒子背景（density / tone 两个属性）
│  ├─ order-card   订单卡（状态徽标 + 城市进度条 + 收件人 + ETA）
│  └─ empty-tip    空状态（旋转能量球 + 引导按钮）
├─ custom-tab-bar  悬浮胶囊导航（4 项，含选中态光斑与底部渐变短线）
├─ pages           9 个页面，每个 4 件套（js / json / wxml / wxss）
└─ images
   ├─ tab/   8 枚 81×81 图标（home / ship / order / me × off / on）
   ├─ art/   hero-parcel.jpg 720×720 包裹全息图、avatar.jpg 400×400 宇航员头盔、qr-pickup.png 360×360 取件二维码
   └─ audio/ scan.mp3 扫描提示音、success.mp3 达成四音上行
```

## 五、假数据怎么换成真后端

`common/api.js` 顶部只改一行：

```js
var CONFIG = {
  apiBase: '',   // ← 填成 https://你的域名/api 即可切到真实请求
  tokenKey: 'starport:token',
  latency: 140
};
```

切过去后每个接口都会用 `wx.request` 带上 `Authorization: Bearer <token>`，状态码 200 才 resolve。
页面侧一共只用到 12 个 Promise 接口，对应关系如下：

| 数据来源 | 接口 |
|------|------|
| 首页 | `getHome()` → `{ active, recent, stats }` |
| 寄件 / 确认 | `getQuote({ fromCity, toCity, weight, dims, packaging, insuredValue, slotId, couponId })` |
| AR 扫描 | `scanPackage(sampleId)` → `{ kind, confidencePercent, dims, weight, value, packaging }` |
| 地址簿 | `getAddresses()` `saveAddress()` `removeAddress()` `setDefaultAddress()` |
| 优惠券 | `getCoupons(subtotal)` `useCoupon(id)` |
| 下单 | `createOrder({ from, to, item, slot, couponId, note })` → `{ id, no, pickupCode, timeline, fee… }` |
| 订单 / 轨迹 | `getOrders({ status, kw })` `getOrder(id)` `advanceOrder(id)` `cancelOrder(id)` |
| 我的 | `getMine()` `resetDemo()` |

订单状态机：`pending 待揽收 → transit 运输中 → delivering 派送中 → signed 已签收`，`canceled 已取消`（仅待揽收可取消）。
时间轴五段由 `buildTimeline()` 生成，`activeIndex` 取当前节点，`percent` 用于卡片进度条与地图已走段。

## 六、资源清单

| 文件 | 规格 | 用途 |
|------|------|------|
| `images/tab/home-on/off.png` 等 8 枚 | 81×81 RGBA PNG | 底部导航（尺寸、格式符合 tabBar 要求） |
| `images/art/hero-parcel.jpg` | 720×720 JPG | 首页与 AR 页的包裹全息主视觉 |
| `images/art/avatar.jpg` | 400×400 JPG | 「我的」身份头像 |
| `images/art/qr-pickup.png` | 360×360 PNG | 轨迹页取件码示意 |
| `images/audio/scan.mp3` | 22.05kHz 单声道 64kbps | 扫描启动音（0.22s 上滑） |
| `images/audio/success.mp3` | 22.05kHz 单声道 64kbps | 签署达成音（四音上行） |

以上共 13 个资源文件，全部随包提供，无外链、无网络字体、无 CDN 依赖。

## 七、自检与测试

- 工程自检：9 个页面四件套齐全、组件路径可解析、WXML 事件方法均存在、`require` 全部命中、13 个资源引用全部命中、无外链与机器绝对路径。**77 个文件 / 347KB**（图片 118KB、音频 9KB，含本说明）。
- 数据层测试（Node + wx 桩）：56 项断言全部通过——覆盖分区/续重/体积重/保价/时段/券的计费组合、报价与下单金额一致、券核销、状态机推进与越界、取消限制、搜索筛选、地址默认置顶与校验。
- 两份打桩脚本随包放在压缩包的 `自测脚本/` 目录，`node test_api.js` 与 `node test_pages.js` 可直接复跑。
- 页面冒烟测试（Node + 页面桩）：63 项断言全部通过——9 个页面的 `onLoad / onShow` 与主要交互（改重量、换包装、开保价、切时段、选券、支付、推进轨迹、新增地址、AR 回填、粒子分级）均无运行期报错。

## 八、已知边界

- 计费与物流数据为本地演示数据；`advanceOrder` 是手动「模拟推进一程」，接入后端后改为订阅推送。
- AR 识别为本地样本模拟（页面上已标注「演示取景 · 本地模拟识别」），接腾讯云视觉或自训模型时只需替换 `scanPackage`。
- 保价上限 50000 元、重量上限 30kg、保价最低 2 元等规则写在 `common/fee.js` 与 `pages/ship`，可按业务改。
- 音效受手机静音模式影响；「我的 → 震动」可单独关闭触感反馈。
