# 智慧农业大棚管理平台 · Agri Platform

面向热带大棚种植的「生产—控制—认养—商城—农事—权限」全生命周期管理平台。一条数据链路从传感器进入：**环境监测 → 本地规则研判 → AI 辅助（可选）→ 可信度校验 → 告警闭环 → 设备联动 → 认养 / 商城 / 农事 → 操作审计**。全部页面与接口均可直接打开使用，不依赖外部数据库或云服务。

- **纯 Node.js 标准库 HTTP 服务**（`server.js`，无 Express / Koa）
- **原生 Vue 3（浏览器 ESM，零构建）+ ECharts 5**，已全部本地化到 `public/vendor/`
- **SQLite 开箱即用**（Node 内置 `node:sqlite`），`db/schema.mysql.sql` 提供 MySQL 对照结构
- **7 个业务视图 + AI 助手 / 课堂演示台 / 审计 / 通知**，66 个 REST 接口
- **无 Key 也能演示**：未配置大模型时走「模拟大模型 + 本地规则」；配置 `AI_*` 后走 DeepSeek 兼容接口，调用失败自动降级
- 在线演示：<http://39.108.160.49:3000/>（登录页提供三个演示账号一键填充）

## 界面

| 平台总览 | 大棚环境监测 |
|---|---|
| ![平台总览](docs/screenshots/01-overview.png) | ![环境监测](docs/screenshots/02-env.png) |
| **智能设备控制** | **农产品认养** |
| ![智能设备控制](docs/screenshots/03-iot.png) | ![农产品认养](docs/screenshots/04-adopt.png) |
| **有机商城** | **农事管理** |
| ![有机商城](docs/screenshots/05-mall.png) | ![农事管理](docs/screenshots/06-farm.png) |
| **用户与权限** | **AI 农业助手** |
| ![用户与权限](docs/screenshots/07-users.png) | ![AI 农业助手](docs/screenshots/08-ai.png) |

## 业务视图

| 视图 | 主要能力 |
|---|---|
| 平台总览 | 温室均值、告警数、在线设备、24h 趋势图、待处理告警、五大业务中心入口、快捷演示 |
| 大棚环境监测 | 多设备切换（4 个监测点）、实时曲线、仪表盘、光照柱状、当前阈值与最佳区间、趋势预测（未来 6h）、告警列表（采纳 / 修正 / 驳回）、阈值编辑、新增 / 编辑监测点 |
| 智能设备控制 | 9 台执行设备（风机 / 湿帘 / 遮阳网 / 补光灯 / 水肥泵 / 通风窗…）、开关与百分比下发、批量下发、全部关闭、IF-THEN 自动化联动规则、指令审计与 45 s 防抖 |
| 农产品认养 | 8 块认养地块（A–D 区、蕉 / 番茄 / 草莓 / 生菜）、可用 / 已认养 / 维护状态、认养下单、生长时间线、收获方式（自提 / 冷链寄送）、订单状态流转 |
| 有机商城 | 6 款商品（香蕉、番茄、草莓、生菜、茶、礼盒）、库存与上下架、购物车、下单、订单发货 / 完成、一物一码溯源查询（`/api/trace/:code`，公开） |
| 农事管理 | 农事日志（配图、地块、作业类型）、农事任务（优先级、负责人、状态、开始 / 完成）、地块概况与认养进度 |
| 用户与权限 | 三级 RBAC（管理员 / 农户 / 认养用户）、用户增删改、角色权限矩阵、操作审计日志（登录、阈值修改、告警反馈、备份等） |
| AI 农业助手 | 抽屉式对话：知识库检索 + 实时环境数据 + 多轮上下文，按设备节流，未配置 Key 时给出离线答复 |
| 课堂演示台 | 拖动滑杆或选预设场景，对比「本地规则」与「AI 研判」的差异，不写库；可一键填入 17 种热带作物的最佳环境值 |

## 特色机制

- **规则兜底 + AI 增强**：`src/rules.js` 先按当前作物（及品种）阈值给出确定性等级与建议；`AI` 仅作为增强层，任何异常都会被记录并降级为 `LOCAL_RULE_MODE`，支持顶部一键「断网演练」。
- **防幻觉三道闸门**：`src/knowledge.js` 提供本地权威片段做轻量 RAG；`src/confidence.js` 六项扣分（逻辑矛盾、物理常识、建议过简、无图诊断病害、等级与实测不符等）；`src/consistency.js` 校验建议中温度 / 湿度 / 墒情数值是否落在阈值附近，越界只做校正说明、不篡改原文。
- **告警闭环**：自动去重 + 10 分钟 TTL；人工反馈（采纳 / 修正 / 驳回）写回 `ai_feedback_log`；严重告警同步触发站内通知与提示音，声音可一键静音。
- **设备控制安全**：同类指令 45 s 防抖、自动化规则 120 s 冷却、所有下发写审计；MQTT 未配置时走本地模拟总线，连接失败自动回退。
- **业务闭环**：认养地块 → 生长时间线 → 收获方式 → 商城现货 / 预售 → 订单履约 → 溯源查询；农事日志与任务关联地块，形成全周期档案。
- **展示友好**：高对比黑白模式、大屏模式（放大字号与图表）、PWA manifest + Service Worker、告警提示音可一键静音。
- **数据运维**：健康检查与系统状态、手动 / 定时备份（SQLite 一致性备份）、按保留期清理历史读数、维护窗口开关。

## 快速开始

要求 **Node.js ≥ 22.5**（使用内置 `node:sqlite`）。

```bash
cd agri-platform
npm install            # 仅 mqtt 与 ws 两个依赖
npm start              # 默认 http://0.0.0.0:3000
# 或：PORT=3000 HOST=127.0.0.1 node server.js
```

首次启动会自动建表并写入种子数据（4 个账号、4 个大棚、8 块地、9 台设备、24 小时历史读数、商品与订单样例），无需手工导入数据库。`data/` 目录在运行后生成，已加入 `.gitignore`，不随仓库提交。

| 演示账号 | 密码 | 角色 | 可见范围 |
|---|---|---|---|
| `admin` | `123456` | ADMIN | 全部视图 + 用户权限 + 审计 + 系统维护 |
| `farmer` | `123456` | FARMER | 总览 / 环境 / 设备控制 / 认养管理 / 商城管理 / 农事 |
| `user` | `123456` | USER | 总览 / 环境 / 认养（下单与时间线）/ 商城（购买与订单） |

> 演示密码仅用于本地与课堂演示，部署到公网前请修改种子账号密码或接入统一认证。

## 环境变量

| 变量 | 默认 | 说明 |
|---|---|---|
| `PORT` / `HOST` | `3000` / `0.0.0.0` | 监听端口与地址 |
| `AI_BASE_URL` | 空 | OpenAI 兼容接口地址（如 `https://api.deepseek.com`） |
| `AI_API_KEY` | 空 | 为空时不发起外部请求，使用模拟大模型 |
| `AI_MODEL` | `deepseek-chat` | 模型名 |
| `AI_TIMEOUT_MS` | `15000` | 单次调用超时，超时自动降级 |
| `MQTT_URL` | 空 | MQTT Broker；为空时使用本地模拟总线 |

## 目录结构

```text
agri-platform/
├── server.js                  HTTP 服务：静态资源、66 个接口、会话鉴权、AI 调用与降级、审计
├── src/
│   ├── db.js                  SQLite 建表、种子数据、备份与清理
│   ├── auth.js                scrypt 密码哈希、会话、Cookie 解析
│   ├── crops.js               17 种热带作物目录：品种、阈值、最佳区间
│   ├── rules.js               本地规则引擎（阈值判断与建议生成）
│   ├── confidence.js          AI 可信度评分（六项扣分）
│   ├── consistency.js         建议数值与阈值一致性校验
│   ├── knowledge.js           本地知识片段与轻量检索（RAG 源）
│   ├── simulator.js           传感器模拟：周期采集、告警生成、阈值联动
│   ├── iot.js                 设备控制：指令下发、防抖、自动化规则、MQTT
│   └── realtime.js            WebSocket 广播（告警、设备、环境更新）
├── public/
│   ├── index.html             单页应用（7 个视图 + 抽屉 / 弹层模板）
│   ├── login.html             登录页（演示账号一键填充）
│   ├── js/app.js              视图状态、接口封装、交互逻辑
│   ├── js/charts.js           ECharts 封装（趋势、仪表盘、柱状）
│   ├── css/app.css / login.css
│   ├── images/plots/          8 张地块图
│   ├── images/products/       6 张商品图
│   ├── vendor/                Vue 3 ESM、ECharts 5（本地化，无外链）
│   ├── manifest.webmanifest / sw.js / icon.svg   PWA
├── db/schema.mysql.sql        MySQL 对照表结构（当前运行使用 SQLite）
├── docs/screenshots/          8 个页面的运行截图
├── package.json / package-lock.json
└── README.md
```

## 接口概览（66 个）

| 分组 | 代表接口 |
|---|---|
| 认证 | `POST /api/auth/login`、`POST /api/auth/logout`、`GET /api/auth/me` |
| 总览与环境 | `GET /api/overview`、`GET /api/devices`、`GET /api/sensors/latest`、`/history`、`/forecast`、`GET/PUT /api/thresholds` |
| 设备与物联 | `GET /api/iot/devices`、`POST /api/iot/devices/:id/command`、`POST /api/iot/batch`、`GET/POST/PUT/DELETE /api/iot/rules`、`GET /api/iot/logs` |
| 告警 | `GET /api/alerts`、`POST /api/alerts/:id/feedback`、`POST /api/ai/feedback`、`POST /api/ai/judge` |
| 认养 | `GET/POST /api/adoptions`、`POST /api/adoptions/:id/status`、`/harvest`、`GET /api/adoptions/:id/timeline`、`GET/POST/PUT/DELETE /api/plots` |
| 商城 | `GET/POST/PUT/DELETE /api/products`、`GET/POST /api/cart`、`POST /api/orders`、`POST /api/orders/:id/status`、`GET /api/trace/:code` |
| 农事 | `GET/POST /api/farm/logs`、`GET/POST/PUT /api/farm/tasks` |
| 用户与审计 | `GET/POST/PUT /api/users`、`GET /api/audit` |
| 智能与运维 | `POST /api/agent/chat`、`GET /api/agent/messages`、`POST /api/demo/simulate`、`GET /api/system/status`、`POST /api/system/backup`、`/cleanup`、`GET/PUT /api/system/maintenance`、`POST /api/system/ai-offline` |
| 通知 | `GET /api/notifications`、`POST /api/notifications/:id/read`、`POST /api/notifications/read-all` |

所有接口返回 JSON（`{ ok, ... }` 或错误对象），非公开接口需登录 Cookie `agri_session`，按角色校验权限。

## 说明

- 传感器读数、设备状态、订单、认养与告警均为**模拟数据**，用于教学演示与课程设计；种植建议不构成农业生产指导。
- AI 功能为可选增强，未配置 `AI_API_KEY` 时不会发出任何外部请求。
- 仓库已排除 `node_modules/`、`data/`（SQLite 数据库与备份）和运行日志；首次 `npm start` 会自动初始化。
- 演示账号密码与登录页提示仅用于课程演示，公网部署请替换。
