# 奶茶点单小程序（云开发）

仿「古茗」茶饮点单流程的微信小程序课程练习项目。主色茶绿 `#00A862`，共 **11 个页面**，覆盖从选店、点单、选规格、加购物车、结算到订单与外卖、拼单、优惠券、周边好物的完整链路。

> 仅用于课程学习与演示，与品牌方无关；品牌名称与商品图片版权归原权利方所有。

## 页面地图

| # | 页面 | 路径 | 说明 |
|---|------|------|------|
| 1 | 点餐首页 | `pages/index` | 门店条、搜索、会员横幅、到店取 / 外卖送 / 周边好物 / 优惠购四大入口、多人拼单、新品与爆款推荐 |
| 2 | 点单菜单 | `pages/menu` | 左侧分类、右侧商品、搜索；规格弹层（杯型 / 冰度 / 糖度 / 加料）与加购、悬浮购物车 |
| 3 | 订单结算 | `pages/order` | 取餐方式与时间、优惠券、备注、支付方式、金额明细、提交订单 |
| 4 | 订单详情 | `pages/orderDetail` | 订单状态、商品与规格、金额、再来一单 |
| 5 | 我的 | `pages/my` | 用户信息、订单入口、优惠券、常用功能 |
| 6 | 选择门店 | `pages/storeList` | 门店列表与按名称 / 地址搜索 |
| 7 | 外卖送 | `pages/delivery` | 收货地址与定位刷新、分类与商品、规格弹层、购物车、配送结算 |
| 8 | 周边好物 | `pages/peripheral` | 周边商品分类与列表（保温杯、面包、Cookie、礼盒等） |
| 9 | 优惠购 | `pages/coupon` | 优惠券领取、我的券与使用 |
| 10 | 多人拼单 | `pages/groupBuy` | 拼单列表、人数进度、参与拼单 |
| 11 | 测试页 | `pages/test` | 开发调试用页面 |

## 目录结构

```text
milktea-miniprogram/
├── miniprogram/
│   ├── app.js / app.json / app.wxss    # 入口、全局购物车与订单 API（app.cart / app.order）
│   ├── pages/                          # 11 个页面
│   ├── components/cloudTipModal/       # 云开发提示弹层
│   ├── images/                         # 56 张本地图片（商品图、图标）
│   └── utils/mockData.js               # 门店、分类、商品、优惠券等模拟数据
├── cloudfunctions/
│   ├── createOrder/                    # 下单云函数（预留）
│   └── quickstartFunctions/            # 云开发 quickstart 示例函数
├── 截图/                               # 13 张运行截图
├── project.config.json                 # 项目配置（appid / 基础库）
└── README-quickstart.md                # 原始云开发 quickstart 说明
```

## 数据与云开发说明

- **默认本地可跑**：商品、门店、分类来自 `utils/mockData.js`；购物车与订单存本机缓存（`cart`、`orders`），由 `app.cart`、`app.order` 统一读写，首次启动会写入两条演示历史订单。**不配置云环境也能完整浏览与下单**。
- **云开发为预留通道**：`app.js` 启动时尝试 `wx.cloud.init({ env: 'cloud1-d3gcbi7q86604b5ea' })`；`cloudfunctions/` 内有 `createOrder` 与 `quickstartFunctions` 两个云函数。若要启用云函数，请把 `project.config.json` 的 `appid` 和 `app.js` 的 `env` 换成自己的小程序 / 云环境，并在微信开发者工具中上传云函数。
- **资源**：`miniprogram/images/` 下 56 张图片约 92.6 MB，另有 `截图/` 13 张界面截图；图片均已随仓库提交，无需联网。

## 导入运行

1. 微信开发者工具 → 导入项目 → 选择本目录（含 `project.config.json` 的那一层）；
2. AppID 可填自己的测试号或直接沿用配置（云功能需真实 AppID）；基础库建议 2.25.4 及以上；
3. 编译即可运行，无需 `npm install`。
