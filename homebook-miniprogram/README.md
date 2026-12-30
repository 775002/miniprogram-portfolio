# 合记 HOMEBOOK · 家庭账本小程序

> 一家人的钱，一起记得轻。莫兰迪暖纸底、手绘图表、语音与小票智能录入、多人协同与预算呼吸灯。

---

## 1. 导入就能用

1. 打开微信开发者工具 → 导入项目 → 目录选 `homebook-miniprogram`；
2. AppID 已填 `touristappid`（测试号），基础库 3.5.5 及以上；
3. 直接编译。**不需要 npm、不需要构建、不需要后端**：`common/api.js` 默认走本地存储模拟后端，改 `CONFIG.apiBase` 即可切到真实接口；
4. 全部图片（图标 / 头像 / 小票）都在 `images/`，没有外链和本机绝对路径，换设备解压导入就能跑。

---

## 2. 八个页面

| 页面 | 路径 | 做什么 |
| --- | --- | --- |
| 首页 | `pages/index/index` | 本月结余卡（近 7 日支出柱图）、预算进度与「快到了 / 已超支」呼吸提醒、账本横滑、今日速览（组件样式）、最近流水 |
| 流水 | `pages/ledger/ledger` | 按月查看，按日分组；全部 / 支出 / 收入筛选，按时间 / 金额排序；**左滑删除、右滑编辑**，长按唤出菜单 |
| 统计 | `pages/stats/stats` | 手绘环形图（按住看分类数字）、分类排行、净资产曲线（滑动看每月）、一句洞察；周 / 月 / 年切换 |
| 我们家 | `pages/family/family` | 家庭财务驾驶舱（成员贡献条）、成员与权限（管理员 / 可编辑 / 只读）、邀请、导出 CSV、重置与关于 |
| 记一笔 | `pages/record/record` | 自绘数字键盘、收支切换、30 个分类、日期 / 账本 / 备注；**按住说话**与**扫小票**自动填表；保存金币掉落 |
| 账本与周期账 | `pages/books/books` | 多账本卡片（进度 / 归档 / 成员数）、新建账本弹层、周期规则开关、补记本月周期账 |
| 账单详情 | `pages/detail/detail` | 大金额与分类、日期 / 星期 / 账本 / 记录人 / 来源、改一笔、删除、空态 |
| 月度预算 | `pages/budget/budget` | 预算总览与超标呼吸灯、分类额度、近三个月柱状对比、改预算底部弹层（含 5000 / 6000 / 8000 档） |

悬浮记账按钮（`components/fast-add`）挂在四个主页面，可拖动、松手吸附，轻点进入记一笔。

---

## 3. 核心能力

- **多账本**：家庭日常（预算 5500）、装修预算（80000）、旅行基金（15000）、已归档的 2025 夏日露营；账本各有额度与进度，归档后不计入总览，记录仍保留。
- **周期账**：房租、两笔工资、宽带默认开启，兴趣班默认关闭。开关打开后点「补记本月周期账」，会按规则补生成（对应服务端 `@Scheduled` 每天 1 点的定时任务），生成的账单在流水里带「周期」角标。
- **智能录入**：`common/smart.js` 是本地规则解析——先取句子里最大的数字当金额，再按关键词表判断分类，识别「昨天 / 前天 / 今晚」和「收到 / 花了」，最后把剩余口语当备注。语音与小票走内置语料（`VOICE`、`RECEIPT`），真实项目里替换成云端 ASR / OCR 的返回即可。
- **协同共享**：成员有管理员 / 可编辑 / 只读三种角色，点角色可改；我们家页面每 6 秒轮询一次修订号（`store.rev`），有变化就刷新并提示——演示环境里用轮询代替 WebSocket。
- **预算预警**：首页与预算页在 ≥80% 显示「快到了」，超支后卡片边缘出现红色呼吸灯（`warnBreathe` / `bdBreathe`）。
- **图表**：`common/chart.js` 全是 Canvas 2D 手绘（环形图分段、迷你柱、折线 + 渐变面积、触点反查扇区），没有引 ECharts / F2；纯计算函数（`segments`、`pick`）可单独测试。
- **导出**：`api.csvText(month)` 生成 CSV，家里页面一键复制到剪贴板，粘进 Excel / WPS 即按列展开。

---

## 4. 目录结构

```
homebook-miniprogram/
├─ app.js / app.json / app.wxss          全局配置、暖纸底与设计 token
├─ project.config.json / sitemap.json
├─ common/
│   ├─ data.js       分类 30、账本 4、成员 4、规则 5、种子流水（近 6 个月）
│   ├─ store.js      本地缓存 homebook:state:v1（唯一读写入口）
│   ├─ api.js        getHome / getBills / addBill / updateBill / deleteBill /
│   │                getStats / getBooks / addBook / setArchive / getRules /
│   │                toggleRule / runRecurring / getFamily / setRole /
│   │                getBudget / setBudget / csvText / resetDemo
│   ├─ smart.js      语音与小票文本解析、关键词表
│   ├─ chart.js      环形 / 柱 / 折线 + pick
│   ├─ canvas.js     Canvas 2D 取节点与 dpr 适配
│   ├─ theme.js      导航栏与 tabBar 选中态
│   └─ util.js       金额、日期、颜色、防抖
├─ components/fast-add/      可拖动悬浮按钮
├─ custom-tab-bar/           四项底部 dock（首页 / 流水 / 统计 / 我们家）
├─ pages/                    八个页面，各四件套
└─ images/                   43 个资源（tab 8 / cat 30 / art 5）
```

---

## 5. 接真实后端

`common/api.js` 顶部：

```js
const CONFIG = { apiBase: '', tokenKey: 'homebook:token', latency: 90 };
```

把 `apiBase` 写成 `https://your-host/api`（并在小程序后台配好 request 合法域名），`request()` 就会走 `wx.request`，失败的请求会回落到本地 mock，页面不白屏。接口与 `api.js` 里的函数一一对应：`GET /home`、`GET /bills?month=&type=&sort=`、`POST /bills`、`PUT /bills/{id}`、`DELETE /bills/{id}`、`GET /stats?range=`、`GET/POST /books`、`PATCH /books/{id}/archive`、`GET /rules`、`PATCH /rules/{id}`、`POST /recurring/run`、`GET /family`、`PATCH /family/{id}/role`、`GET/PUT /budget`。

压缩包里的 `账本后端参考(SpringBoot)/` 是一份可对照的 Java 参考：`RecurringBillService`（定时生成周期账）、`BillController`（账单 CRUD 与聚合）、`FamilyController`（成员权限校验）、`schema.sql`（表结构）。它不参与小程序运行，只是为了把「接口怎么落到 SpringBoot」讲清楚。

---

## 6. 资源清单

| 目录 | 数量 | 说明 |
| --- | --- | --- |
| `images/tab/` | 8 | 81×81 PNG，off 灰绿 / on 深青带柔光 |
| `images/cat/` | 30 | 144×144 分类字标，24 支出 + 6 收入，圆角 + 单字 + 莫兰迪底色 |
| `images/art/` | 5 | 4 张 240×240 成员头像、1 张 440×620 演示小票 |

合计 43 个文件、约 183KB，工程共 97 个文件、约 378KB。全部由 `Pillow` 脚本自产（灰度蒙版 + 纯色贴图 + 圆角裁切；小票为绘字 + 条码），没有第三方素材。

---

## 7. 自测

```bash
cd 自测脚本
node test_api.js      # 数据层 83 项
node test_pages.js    # 页面层 79 项
python3 check.py ../homebook-miniprogram   # 静态检查
```

- `test_api.js`：首页聚合、流水筛选排序、增改删、统计口径（分类占比、6 个月净资产）、多账本、周期账补记不重复、成员权限、预算超支与恢复、CSV、`smart.parse` 七种句式、图表纯函数、格式化。
- `test_pages.js`：八个页面各跑一遍真实方法（滑动手势含方向判定、圆环触点、折线气泡、键盘输入、语音 / 小票识别、金币动画、归档、预算弹层、悬浮按钮拖拽），全部用桩替换 `wx`，不需要开发者工具。

---

## 8. 边界说明

- **无系统桌面小组件**：微信小程序没有桌面小组件 API，首页用「今日速览」卡片还原了那种一眼看完再点「记一笔」的体验。
- **图表自绘**：没有引 ECharts / F2，环形图、柱图、折线都是 `chart.js` 里 Canvas 2D 画的，换来零依赖与更统一的观感。
- **语音 / OCR 是演示**：`smart.js` 解析的是内置语料（`VOICE` 8 条、`RECEIPT` 6 行），不是真录音与真拍照识别；接入时把云端返回的文本交给同一个 `parse()` 即可。
- **情绪 / 智能分类是关键词规则**：不是云端 NLP 模型，规则表在 `smart.js` 顶部，可读可改。
- **实时同步是轮询**：每 6 秒比对修订号，没有 WebSocket；后端参考里有对应的接口位置说明。
- **周期账手动触发**：小程序端没有定时任务，进入账本页点「补记本月周期账」模拟服务端 Cron。
- **导出是 CSV**：写成 CSV 文本复制到剪贴板，不生成 xlsx 文件流。
- **数据只在本机**：没有登录、没有云同步，重置演示数据即可回到初始状态。
