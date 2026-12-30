# 增值链 AccuChain · 加工增值累计决策中枢

面向海南自贸港「加工增值内销免关税」政策的演示系统。它把一条咖啡生豆烘焙产业链（越南生豆 → 海南烘焙 → 内销挂耳）的政策条款、增值率测算、组链方案、贡献分配、申报底稿、条款溯源、智能体会审、申报流程与出口原产地串成一条**可复核、可追溯**的决策链。

- **纯 Python 标准库** HTTP 服务（`server.py`，无 Flask / FastAPI）+ **原生 JS** 前端（无 npm、无构建）
- 23 个计算 / 编排模块，11 个页签，约 30 个 JSON 接口
- **数字一律由确定性规则引擎计算**，大模型只负责选工具与解读；每一步输出带证明哈希，可链式复核
- 在线演示：<http://39.108.160.49:8765/>（登录页会显示演示账号与密码）

## 界面

| 产业链图谱 | 增值率仪表盘 |
|---|---|
| ![产业链图谱](docs/screenshots/01-graph.png) | ![增值率仪表盘](docs/screenshots/02-dashboard.png) |
| **组链方案** | **贡献分配（Shapley）** |
| ![组链方案](docs/screenshots/03-plans.png) | ![贡献分配](docs/screenshots/04-alloc.png) |
| **申报底稿与证据链** | **多智能体会审** |
| ![申报底稿](docs/screenshots/05-docs.png) | ![多智能体](docs/screenshots/08-orchestra.png) |

其余截图（条款溯源、申报智能体、申报流程、自进化、出口与原产地）见 [`docs/screenshots/`](docs/screenshots/)。

## 功能页签

| # | 页签 | 说明 |
|---|------|------|
| 01 | 产业链图谱 | 企业档案、上下游拓扑、原料 / 工序 / 市场；支持表单建档与 BOM 的 `.xlsx` 导入 |
| 02 | 增值率仪表盘 | 按公式拆解每一项（进口料件、境内采购净额、累计上游增值…），对照 30% 门槛与达标路径 |
| 03 | 组链方案 | 在「措施组合 × 候选企业」上穷举搜索，做资格筛查并给出推荐方案（如 36.36% / 31.67% / 30.43%） |
| 04 | 贡献分配 | Shapley 值精确计算（三家分 240 万元），含链主入盟约束与可复算过程 |
| 05 | 申报底稿 | 单证清单、计算过程、证据链哈希、一键 PDF 报告与 xlsx 导出 |
| 06 | 条款溯源 | 政策条款库；每个数字、每项结论都能回溯到条款编号与官方链接 |
| 07 | 申报智能体 | 11 个确定性工具的函数调用循环；有 API Key 走 DeepSeek，无 Key 自动切离线规划器 |
| 08 | 多智能体 | Planner / Clerk / Filer / Auditor 四方会审，动态派发角色，可临时创建只读专家、要求补充取证 |
| 09 | 申报流程 | 9 个状态、四道审批闸门、mock 单一窗口回执，逐节点可追踪 |
| 10 | 自进化 | 教训入库与召回、规则补丁提案（须人工批准）、知识库 QA 自评、金标准自评与影子评测 |
| 11 | 出口与原产地 | 出口退税（免抵退 / 免退税）与 RCEP / 中国—东盟原产地规则，自动给出更优路线 |

## 分层架构

| 层 | 模块 | 职责 |
|---|---|---|
| L1 确定性计算 | `policy.py` `chain.py` `shapley.py` `exporting.py` `profile.py` | 增值率公式、措施组合穷举、Shapley 精确分配、出口退税与原产地判定；企业档案（profile）是唯一输入源 |
| L2 Agent 层 | `agents.py` | 六个 Agent + 编排器，输出六步流水线；每一步的 `proof` 链接上一步 `prev_proof` |
| L3 智能体 | `agent.py` `tools.py` | DeepSeek function calling（或离线规划器）；工具注册表 11 项，LLM 只选工具、传参数、读结果 |
| L4 多智能体 | `orchestra.py` `taskflow.py` | Planner / Clerk / Filer / Auditor 协作会审、动态派发与补充取证；任务链持久化可回放 |
| L5 自我改进 | `selfimprove.py` `memory.py` `eval.py` `qa.py` `qa_open.py` | 教训库、人工审批的规则补丁、SQLite 案例记忆、30 题固定 + 50 题开放问答评测、金标准 15 条断言与影子评测 |
| 取证与流程 | `evidence.py` `verify.py` `workflow.py` `integration.py` `modeling.py` `bom.py` `exporting.py` | 单证与证据链、底稿扫码验真（`/v/<token>` 免登录）、9 状态申报流程、单一窗口 mock、建档与 BOM 解析 |

## 目录结构

```text
accuchain/
├── server.py                  # HTTP 服务：登录会话、约 30 个 JSON 接口、静态前端、PDF / xlsx / 上传
├── engine/                    # 23 个核心模块（见上表）
│   └── integration/           # 单一窗口等外部对接（Mock）
├── web/                       # index.html / app.js / style.css（原生 JS 单页，11 个页签）
├── tests/test_engine.py       # 引擎自测（10 个用例）
├── _vendor/                   # 离线依赖：openpyxl 3.1.5、segno 1.6.6（二维码）
├── docs/screenshots/          # 11 个页签运行截图
├── Dockerfile / run.sh        # 容器与本地启动
├── .env.example               # 环境变量样例（DeepSeek Key）
└── README.md
```

## 本地运行

要求 Python 3.9+。主流程零第三方依赖；OCR（扫描件识别）与 PDF 相关功能需要系统安装 `tesseract-ocr`、`tesseract-ocr-chi-sim`、`poppler-utils`（`Dockerfile` 已包含）。

```bash
python3 server.py --port 8765
# 打开 http://127.0.0.1:8765/
```

- **本地默认免登录**（不设 `ACCUCHAIN_USER` 时关闭认证）；需要登录时：

```bash
ACCUCHAIN_USER=demo ACCUCHAIN_PASSWORD='your-password' python3 server.py --host 0.0.0.0 --port 8765
```

- **DeepSeek（可选）**：`server.py` 不会自动读取 `.env`，需在启动前注入环境变量（`set -a; . ./.env; set +a`，或由 systemd / Docker 注入）：

```bash
set -a; . ./.env; set +a
python3 server.py --port 8765
```

| 变量 | 默认 | 说明 |
|---|---|---|
| `ACCUCHAIN_USER` | 空 | 登录账号；为空时本地免登录 |
| `ACCUCHAIN_PASSWORD` | 空 | 登录密码，同时作为会话签名密钥 |
| `DEEPSEEK_API_KEY` | 空 | 为空时智能体走离线规划器，其余功能不受影响 |
| `DEEPSEEK_MODEL` | `deepseek-chat` | 模型名 |
| `DEEPSEEK_BASE` | `https://api.deepseek.com` | API 地址 |

### Docker

```bash
docker build -t accuchain .
docker run --rm -p 8765:8765 \
  -e ACCUCHAIN_USER=demo -e ACCUCHAIN_PASSWORD='your-password' \
  accuchain
```

> `Dockerfile` 里的 `ACCUCHAIN_PASSWORD=change-me` 仅为占位，部署时请务必通过 `-e` 覆盖。

## 自测

```bash
PYTHONPATH=. python3 tests/test_engine.py
```

10 个用例全部通过，覆盖：增值率规则（25% / 36.36% / 31.67% / 30.43%）、组链搜索与资格筛查、Shapley 分配不变量、六步 Agent 流水线的证明链、三套方案逐一回放。

## 数据与安全

- **存储**：SQLite 在 `runtime/memory.db`（首次启动自动创建），上传件在 `runtime/uploads/`；`runtime/`、`.env` 已在 `.gitignore` / `.dockerignore` 中忽略，本仓库不包含运行库、上传样本与密钥。
- **认证**：HMAC 签名的 `HttpOnly` 会话 Cookie（12 小时、滑动续期），兼容 Basic Auth；登录失败限流（5 分钟 10 次）；前端提供只读模式与「重置演示」。
- **演示数据**：咖啡生豆产业链为仿真示例，不涉及真实企业数据；政策要点为摘录，**最终以海关总署、海南省政府官方原文为准，不构成申报依据**。
- **LLM 边界**：大模型只做编排、选工具与解读，所有数值来自确定性规则/工具；计算链每一步带证明哈希，任何静默修改都会导致链断裂。

## 说明

本目录是从部署环境整理的**作品集收录版**：已排除个人服务器运维脚本（公网隧道、保活、演示库清洗）、`.env` 与密钥、`runtime/` 数据库与上传文件，以及 `*.bak*` 历史备份；代码与前端为最后部署版本。
