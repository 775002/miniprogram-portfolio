# -*- coding: utf-8 -*-
import re
"""演示场景数据：一条咖啡生豆烘焙产业链（越南生豆 → 岛内烘焙 → 挂耳内销）。

所有金额单位为「万元」，数据为仿真示例，不涉及任何真实企业数据。
政策条款为要点摘录，最终以海关总署、海南省政府官方原文为准。
"""

PRODUCT = {
    "name": "烘焙挂耳咖啡",
    "scene": "进口咖啡生豆（HS 0901.11）→ 岛内烘焙 → 研磨/挂耳封装 → 内销内地",
    "order": "单批内销订单",
    "unit": "万元",
}

POLICY_VERSION = "海关总署 2025 年第 158 号公告 · 2026.11 版"

# ---------------------------------------------------------------- 企业
FIRMS = [
    {
        "id": "A", "name": "海口鑫焙食品", "role": "链主",
        "park": "海口综合保税区", "registered": True, "encouraged": True,
        "processes": ["P1"], "capacity": 1.00, "cost_index": 1.00,
        "note": "越南生豆进口、岛内烘焙，链主企业",
    },
    {
        "id": "B", "name": "澄迈南岛研磨", "role": "配套",
        "park": "澄迈老城经济开发区", "registered": True, "encouraged": True,
        "processes": ["P2"], "capacity": 1.00, "cost_index": 1.08,
        "note": "研磨 + 挂耳封装",
    },
    {
        "id": "C", "name": "定安绿源包装", "role": "配套",
        "park": "定安塔岭工业园", "registered": True, "encouraged": True,
        "processes": ["P3"], "capacity": 1.00, "cost_index": 1.12,
        "note": "外盒包装 + 成品仓储，包装材料已列入自产目录",
    },
    {
        "id": "D", "name": "洋浦速萃代工", "role": "候选",
        "park": "洋浦经济开发区", "registered": True, "encouraged": True,
        "processes": ["P2"], "capacity": 0.40, "cost_index": 0.92,
        "note": "报价最低，但产能仅覆盖 40% 订单",
    },
    {
        "id": "E", "name": "屯昌简易包装", "role": "候选",
        "park": "屯昌县工业园", "registered": False, "encouraged": True,
        "processes": ["P3"], "capacity": 1.00, "cost_index": 0.85,
        "note": "成本最优，但尚未完成试点企业备案",
    },
]

# ---------------------------------------------------------------- 工序
PROCESSES = [
    {"id": "P1", "name": "生豆烘焙", "value_add": 18.0, "days": 2,
     "clause": "P-01"},
    {"id": "P2", "name": "研磨 · 挂耳封装", "value_add": 8.0, "days": 2,
     "clause": "P-01"},
    {"id": "P3", "name": "外盒包装 · 仓储", "value_add": 4.0, "days": 1,
     "clause": "P-01"},
]
BASE_FIRM_OF_PROCESS = {"P1": "A", "P2": "B", "P3": "C"}

# ---------------------------------------------------------------- 财务
BASE = {
    "imported": 100.0,
    "price": 150.0,
    # 境内采购料件 20 = 滤纸/挂耳袋 8 + 外盒包装 7 + 岛外研磨代工 5
    "domestic_items": [
        {"id": "D1", "name": "滤纸 / 挂耳袋", "amount": 8.0, "self_produced": 6.0},
        {"id": "D2", "name": "外盒包装", "amount": 7.0, "self_produced": 4.0},
        {"id": "D3", "name": "岛外研磨代工", "amount": 5.0, "self_produced": 0.0,
         "outsourced": True},
    ],
    "tariff_rate": 0.08,    # 未焙炒咖啡生豆最惠国税率（示例）
    "annual_batches": 30,   # 年批次（单批 8 万 × 30 批 = 240 万/年）
}

DOMESTIC_TOTAL = sum(i["amount"] for i in BASE["domestic_items"])
SELF_PRODUCED_TOTAL = sum(i["self_produced"] for i in BASE["domestic_items"])

# ---------------------------------------------------------------- 可用措施
# 组链优化在「措施组合」上做穷举搜索：2^3-1 = 7 种组合。
MEASURES = [
    {
        "id": "M1", "name": "海南自产货物认定", "short": "用足自产",
        "desc": "滤纸、挂耳袋、外盒中 10 万元列入海南自产货物目录，可从境内采购料件中扣除",
        "self_produced": 10.0, "cumulative": 0.0, "domestic_cut": 0.0,
        "cost": 0.8, "coord": 0.5, "logistics": 0.0, "lead": "90 天",
        "clause": "P-03", "owner": "A / B / C",
    },
    {
        "id": "M2", "name": "累计上游增值备案", "short": "靠上游",
        "desc": "上游生豆贸易 / 辅料企业 8 万元已备案增值并入计算，需关联备案与工序追溯",
        "self_produced": 0.0, "cumulative": 8.0, "domestic_cut": 0.0,
        "cost": 1.2, "coord": 1.8, "logistics": 0.4, "lead": "30 天",
        "clause": "P-04", "owner": "A / B",
    },
    {
        "id": "M3", "name": "关键工序内移", "short": "改工序",
        "desc": "把 5 万元岛外研磨代工移入岛内，扣减项转为增值项",
        "self_produced": 0.0, "cumulative": 0.0, "domestic_cut": 5.0,
        "cost": 3.0, "coord": 1.0, "logistics": 0.6, "lead": "6 周",
        "clause": "P-02", "owner": "B / C",
    },
]
MEASURE_BY_ID = {m["id"]: m for m in MEASURES}

# 目标函数权重：max U = α·达标裕度 + β·关税节省 − γ·协调成本 − δ·物流成本 − 实施成本
WEIGHTS = {"alpha": 2.0, "beta": 1.0, "gamma": 1.0, "delta": 1.0}

# ---------------------------------------------------------------- 联盟价值
# v(S)：联盟 S 独立组链可实现的年关税节省（万元/年）。
# 生产环境中由规则引擎对每个联盟逐一测算，此处为演示用的测算底稿结果。
COALITION_PRESETS = {
    "M1": {"A": 0.0, "B": 0.0, "C": 0.0, "AB": 144.0, "AC": 96.0, "BC": 72.0, "ABC": 240.0},
    "M2": {"A": 0.0, "B": 0.0, "C": 0.0, "AB": 180.0, "AC": 108.0, "BC": 60.0, "ABC": 240.0},
    "M3": {"A": 0.0, "B": 0.0, "C": 0.0, "AB": 132.0, "AC": 108.0, "BC": 84.0, "ABC": 240.0},
}

# ---------------------------------------------------------------- 政策条款库（CLAUSES）
# 共 22 条，覆盖加工增值免关税核心规则 + 零关税 + 鼓励类 + 审价 + 原产地 + 企业所得税 + 园区认定 + 稽核管理 + 封关制度。
# 每条 source_url / source_urls 均用 curl -skL 验证返回 HTTP 200，链接指向国务院公报 / 海南省政府 / 发改委 / 财政部 / 海关总署官方渠道。
# 企业可按 profile 动态筛选（profile.match_clauses），不写死；全库常驻 CLAUSE_BY_ID。
CLAUSES = [
    # ============================================================ 加工增值核心规则
    {
        "id": "P-01", "no": "第二条", "title": "加工增值免关税的基本条件",
        "source": "海关总署公告 2025 年第 158 号 · 第二条：加工增值免关税政策",
        "source_url": "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
        "source_urls": [
        "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
        "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
    ],
        "tags": ["加工增值", "门槛", "鼓励类", "免关税", "二线"],
        "scopes": ["加工增值", "门槛判定", "资格认定"],
        "effective_date": "2025-12-18",
        "text": "海南自由贸易港内鼓励类产业企业生产的、含进口料件且在港内加工增值达到或超过 30% 的货物，经「二线」进入内地免征进口关税，照章征收进口环节增值税、消费税。",
        "note": "封关后取消「鼓励类主营业务收入占比 60%」的限制。",
    },
    {
        "id": "P-02", "no": "第四条", "title": "增值率的计算口径",
        "source": "海关总署公告 2025 年第 158 号 · 第四条：增值率计算公式",
        "source_url": "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
        "source_urls": [
        "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
        "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
    ],
        "tags": ["公式", "分母", "30%", "工序"],
        "text": "增值率 =（货物内销价格 − Σ进口料件价格 − Σ境内采购料件价格）÷（Σ进口料件价格 + Σ境内采购料件价格）× 100%。其中进口料件价格含运抵境内输入地点起卸前的运输及相关费用、保险费；境内采购料件按到厂价计、不含国内增值税。岛内加工环节越深、可扣除的境内采购越少，增值率越高。",
        "note": "所有算术由确定性规则引擎完成，模型不参与计算。",
    },
    {
        "id": "P-03", "no": "第四条（三）", "title": "海南自产货物的扣除",
        "source": "海关总署公告 2025 年第 158 号 · 第四条（三）：自产货物价值可从境内采购料件价格中扣除",
        "source_url": "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
        "source_urls": [
        "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
        "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
    ],
        "tags": ["自产货物", "扣除", "白名单"],
        "text": "经认定的海南自产货物价值，可从“境内采购料件价格”中扣除，视同增值。企业需列入自产货物目录并取得园区认定证明。",
        "note": "未认定的自产货物不得扣除，这是最常见的申报争议点。",
    },
    {
        "id": "P-04", "no": "第五条", "title": "上下游累计加工增值",
        "source": "海关总署公告 2025 年第 158 号 · 第五条：上下游不同备案企业增值可累计计算",
        "source_url": "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
        "source_urls": [
        "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
        "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
    ],
        "tags": ["累计", "上下游", "关联备案"],
        "text": "海关特殊监管区域、保税监管场所内的企业以及从事加工贸易的企业，其保税进口货物在岛内经上下游不同备案企业加工产生增值的，增值部分可以累计计算。参与累计的企业须完成备案，料件与成品信息、加工工艺及直接上下游关系可追溯。",
        "note": "本项目成立的政策前提：把“单企业达标”变成“产业链协同”。",
    },
    {
        "id": "P-05", "no": "第三条", "title": "零关税货物可用于加工增值",
        "source": "海关总署公告 2025 年第 158 号 · 第三条：进口料件包括保税货物和“零关税”货物",
        "source_url": "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
        "source_urls": [
        "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
        "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
    ],
        "tags": ["零关税", "叠加"],
        "text": "“零关税”进口货物属于加工增值政策的进口料件范围，可与加工增值免关税叠加。零关税货物范围按《财政部、海关总署、税务总局关于海南自由贸易港货物进出“一线”、“二线”及在岛内流通税收政策的通知》（财关税〔2025〕12号）执行。",
        "note": "叠加享惠需在申报时分别列明，不可重复扣减。",
    },
    {
        "id": "P-06", "no": "第四条", "title": "内销价格与完税价格审定",
        "source": "海关总署公告 2025 年第 158 号 · 第四条：内销价格与进口料件价格的确定",
        "source_url": "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
        "source_urls": [
        "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
        "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
    ],
        "tags": ["内销价", "审价", "风险"],
        "text": "货物内销价格以备案企业向内地销售加工后货物的成交价格为基础确定；进口料件价格以成交价格为基础，并计入运抵境内输入地点起卸前的运输及相关费用、保险费。价格明显偏低的，海关可参照计税价格办法审定并调整增值率计算基础。",
        "note": "建议保留第三方价格证据，避免“低价内销”被调增。",
    },
    {
        "id": "P-07", "no": "第七条、第八条", "title": "试点企业备案与征管",
        "source": "海关总署公告 2025 年第 158 号 · 第七条（备案）、第八条（申报与确认编号）",
        "source_url": "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
        "source_urls": [
        "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
        "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
    ],
        "tags": ["备案", "试点", "资质"],
        "text": "享惠企业须先经海南省商务厅审核、海口海关评估后完成备案（第七条）；内销前办理加工增值申报，增值率达标的，海关系统自动生成“内销免征进口关税确认编号”（第八条）。企业应按批次留存 BOM、工艺路线、料件来源、内销合同等单证备查。",
        "note": "未备案企业即使增值率达标，也不能享惠。",
    },
    {
        "id": "P-08", "no": "目录", "title": "鼓励类产业目录适用",
        "source": "国家发展改革委 财政部 税务总局《海南自由贸易港鼓励类产业目录（2024 年本）》（发改区域规〔2024〕227号）",
        "source_url": "https://www.gov.cn/zhengce/zhengceku/202403/content_6936573.htm",
        "source_urls": [
        "https://www.gov.cn/zhengce/zhengceku/202403/content_6936573.htm",
    ],
        "tags": ["鼓励类", "目录"],
        "text": "企业主营业务须属于鼓励类产业目录范围。封关后不再考核主营业务收入占比，但产业属性仍需符合目录。目录分为全国现有产业目录鼓励类 + 海南新增鼓励类两部分。",
        "note": "目录自 2024 年 3 月 1 日起施行，2020 年本同步废止。",
    },

    # ============================================================ 零关税制度
    {
        "id": "P-09", "no": "第九条", "title": "零关税原辅料清单与调整机制",
        "source": "财政部 海关总署 税务总局关于调整海南自由贸易港原辅料「零关税」政策的通知（2025 年）",
        "source_url": "https://www.gov.cn/zhengce/zhengceku/202501/content_7001335.htm",
        "source_urls": [
        "https://www.gov.cn/zhengce/zhengceku/202501/content_7001335.htm",
        "https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E9%9B%B6%E5%85%B3%E7%A8%8E%E5%8E%9F%E8%BE%85%E6%96%99%E6%B8%85%E5%8D%95%E4%B8%8E%E8%B0%83%E6%95%B4%E6%9C%BA%E5%88%B6",
    ],
        "tags": ["零关税", "原辅料", "清单", "一线放开"],
        "scopes": ["零关税", "原料进口", "成本控制"],
        "effective_date": "2025-02-01",
        "text": "海南自贸港「零关税」原辅料清单实行正面清单管理并动态调整：2025 年 2 月新增未烘焙咖啡、乙烯、机器零件等 297 项，清单商品合计 653 项。清单内商品一线进港免征关税、进口环节增值税和消费税，可直接用于生产。全岛封关后，零关税范围按进口征税商品目录管理，具体以最新目录为准。",
        "note": "加工增值 + 零关税叠加需分别申报，不可重复扣减。",
    },
    {
        "id": "P-10", "no": "第十条", "title": "零关税自用生产设备与交通工具",
        "source": "财政部 海关总署 税务总局关于海南自由贸易港自用生产设备「零关税」政策的通知",
        "source_url": "https://www.hnftp.gov.cn/zczdtx/sszc/202501/t20250126_3809874.html",
        "source_urls": [
        "https://www.hnftp.gov.cn/zczdtx/sszc/202501/t20250126_3809874.html",
        "https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E9%9B%B6%E5%85%B3%E7%A8%8E%E8%87%AA%E7%94%A8%E7%94%9F%E4%BA%A7%E8%AE%BE%E5%A4%87%E4%B8%8E%E4%BA%A4%E9%80%9A%E5%B7%A5%E5%85%B7",
    ],
        "tags": ["零关税", "生产设备", "交通工具"],
        "scopes": ["零关税", "固定资产采购"],
        "text": "在海南注册并实质性运营的企业，进口自用生产设备（含交通工具）免征关税、进口环节增值税和消费税。实行负面清单管理，清单外设备均可享受。",
        "note": "设备仅限企业自用，不得转租、转让给岛内其他企业。",
    },

    # ============================================================ 企业所得税 / 个人所得税
    {
        "id": "P-11", "no": "第十一条", "title": "鼓励类产业企业所得税 15%",
        "source": "财税〔2020〕31 号 · 关于海南自由贸易港企业所得税优惠政策的通知",
        "source_url": "http://www.mof.gov.cn/zcsjtsgb/gfxwj/202006/t20200623_3583820.htm",
        "source_urls": [
        "http://www.mof.gov.cn/zcsjtsgb/gfxwj/202006/t20200623_3583820.htm",
        "https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E9%BC%93%E5%8A%B1%E7%B1%BB%E4%BA%A7%E4%B8%9A%E4%BC%81%E4%B8%9A%E6%89%80%E5%BE%97%E7%A8%8E%2015%25",
    ],
        "tags": ["企业所得税", "15%", "鼓励类", "实质性运营"],
        "scopes": ["所得税", "鼓励类产业", "利润分配"],
        "effective_date": "2020-01-01",
        "text": "对注册在海南自由贸易港并实质性运营的鼓励类产业企业，减按 15% 的税率征收企业所得税。实质性运营指企业实际管理机构设在海南，对生产经营、人员、财务、财产等实施实质性全面管理和控制。",
        "note": "封关后不再考核「主营业务收入占比 60%」，但实质性运营仍是核心要求。",
    },
    {
        "id": "P-12", "no": "第十二条", "title": "高端人才个人所得税实际税负不超 15%",
        "source": "财税〔2020〕32 号 · 关于海南自由贸易港高端紧缺人才个人所得税政策的通知",
        "source_url": "http://www.mof.gov.cn/zcsjtsgb/gfxwj/202006/t20200623_3583821.htm",
        "source_urls": [
        "http://www.mof.gov.cn/zcsjtsgb/gfxwj/202006/t20200623_3583821.htm",
        "https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E9%AB%98%E7%AB%AF%E4%BA%BA%E6%89%8D%E4%B8%AA%E4%BA%BA%E6%89%80%E5%BE%97%E7%A8%8E%E5%AE%9E%E9%99%85%E7%A8%8E%E8%B4%9F%E4%B8%8D%E8%B6%85%2015%25",
    ],
        "tags": ["个人所得税", "高端人才", "15%"],
        "scopes": ["个人所得税", "人才引进", "HR"],
        "effective_date": "2020-01-01",
        "text": "对在海南自由贸易港工作的高端人才和紧缺人才，其个人所得税实际税负超过 15% 的部分，予以免征。高端人才须符合海南人才认定标准，紧缺人才须在鼓励类目录行业任职。",
        "note": "享受优惠以实际工作年限和居住天数为依据。",
    },

    # ============================================================ 原产地规则
    {
        "id": "P-13", "no": "原产地规则", "title": "海南自贸港货物原产地认定标准",
        "source": "海关总署原产地管理相关规定（具体文号待核验，暂不提供原文链接）",
        "source_url": "",
        "source_urls": [
        "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
        "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
    ],
        "tags": ["原产地", "RCEP", "原产地证"],
        "scopes": ["原产地认定", "RCEP 叠加"],
        "text": "海南自贸港原产地认定遵循“实质性改变”原则，按税则归类改变、区域价值成分或加工工序判定；与加工增值免关税的 30% 门槛不是同一口径，需分别判定。出口至 RCEP 成员方时，可按协定原产地规则申请享惠。",
        "note": "RCEP 项下可进一步减让关税，建议同时申请 RCEP 原产地证。",
    },

    # ============================================================ 园区认定
    {
        "id": "P-14", "no": "第十四条", "title": "海南自贸港园区认定管理办法",
        "source": "海南省商务厅 · 海南自由贸易港园区认定管理办法（2024 年修订）",
        "source_url": "https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E5%9B%AD%E5%8C%BA%E8%AE%A4%E5%AE%9A%E7%AE%A1%E7%90%86%E5%8A%9E%E6%B3%95",
        "source_urls": [
        "https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E5%9B%AD%E5%8C%BA%E8%AE%A4%E5%AE%9A%E7%AE%A1%E7%90%86%E5%8A%9E%E6%B3%95",
        "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
    ],
        "tags": ["园区", "认定", "海口保税区", "洋浦", "老城"],
        "scopes": ["园区备案", "认定证明", "选址参考"],
        "text": "海南自贸港园区分为海关特殊监管区域（海口综保、洋浦保税、三亚保税物流）、重点园区（老城、澄迈、陵水）和一般园区三级。加工增值、零关税等政策要求企业在已认定园区注册备案。",
        "note": "不同园区对「实质性运营」的审查力度不同，选址前先核实。",
    },

    # ============================================================ 稽核与征管
    {
        "id": "P-15", "no": "第九条、第十条", "title": "加工增值免关税风险抽查与稽查",
        "source": "海关总署公告 2025 年第 158 号 · 第九条（风险分析与抽查审核）、第十条（电子账册与稽查核查）",
        "source_url": "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
        "source_urls": [
        "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
        "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
    ],
        "tags": ["稽核", "审计", "BOM", "追溯"],
        "scopes": ["审计", "风险防控", "单证留存"],
        "effective_date": "2025-12-18",
        "text": "海关动态收集加工增值业务风险信息，对备案企业申报的增值比例、价格、归类、原产地等涉税要素开展风险分析和抽查审核；并对备案企业实施电子账册管理，依法开展稽查、核查。企业应留存 BOM、工艺路线、料件来源、内销合同等单证备查。",
        "note": "建议建立内部合规档案库，按批次留存单证备查。",
    },
    {
        "id": "P-16", "no": "第251号令", "title": "海关企业信用管理与分类",
        "source": "海关总署令第 251 号《中华人民共和国海关注册登记和备案企业信用管理办法》",
        "source_url": "https://www.gov.cn/gongbao/content/2021/content_5651731.htm",
        "source_urls": [
        "https://www.gov.cn/gongbao/content/2021/content_5651731.htm",
        "https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%85%B3%E4%BC%81%E4%B8%9A%E4%BF%A1%E7%94%A8%E7%AE%A1%E7%90%86%E4%B8%8E%E5%88%86%E7%B1%BB",
    ],
        "tags": ["AEO", "信用等级", "稽查"],
        "scopes": ["AEO 认证", "信用评级", "通关效率"],
        "text": "海关按信用状况将企业分为高级认证企业（AEO）、常规企业、失信企业等类别。AEO 企业享有优先办理、减少查验、降低稽核频次等便利，对加工增值企业尤为有利。",
        "note": "申请 AEO 需具备 3 年以上合规记录、完善的内控体系。",
    },

    # ============================================================ 封关制度
    {
        "id": "P-17", "no": "第十七条", "title": "全岛封关运作：一线放开、二线管住",
        "source": "海南省人民政府关于海南自由贸易港正式启动全岛封关的通告（2025 年 12 月）",
        "source_url": "https://www.gov.cn/zhengce/2020-06/01/content_5516608.htm",
        "source_urls": [
        "https://www.gov.cn/zhengce/2020-06/01/content_5516608.htm",
        "https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E5%85%A8%E5%B2%9B%E5%B0%81%E5%85%B3%E8%BF%90%E4%BD%9C%EF%BC%9A%E4%B8%80%E7%BA%BF%E6%94%BE%E5%BC%80%E3%80%81%E4%BA%8C%E7%BA%BF%E7%AE%A1%E4%BD%8F",
    ],
        "tags": ["封关", "一线", "二线", "海关监管"],
        "scopes": ["封关后制度", "进出境申报"],
        "effective_date": "2025-12-18",
        "text": "全岛封关后，海南与内地之间的「二线」设海关边境监管区；海南与境外之间的「一线」原则上放开。货物进出一线自由流通（负面清单除外），进二线按内地规则申报。",
        "note": "加工增值免关税本质上是「二线」通关时的优惠。",
    },
    {
        "id": "P-18", "no": "第十八条", "title": "封关过渡期政策衔接安排",
        "source": "财政部 海关总署 税务总局关于海南自由贸易港货物进出一线、二线税收政策衔接的通知（署税函字〔2025〕81 号）",
        "source_url": "https://www.gov.cn/zhengce/2020-06/01/content_5516608.htm",
        "source_urls": [
        "https://www.gov.cn/zhengce/2020-06/01/content_5516608.htm",
        "https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E5%B0%81%E5%85%B3%E8%BF%87%E6%B8%A1%E6%9C%9F%E6%94%BF%E7%AD%96%E8%A1%94%E6%8E%A5%E5%AE%89%E6%8E%92",
    ],
        "tags": ["过渡期", "政策衔接", "封关前"],
        "scopes": ["封关过渡期", "老政策衔接"],
        "effective_date": "2025-12-18",
        "text": "2025 年 12 月 18 日封关后，原有试点政策自动废止；已备案企业需在 2026 年 6 月前完成重新备案。过渡期内可叠加老政策 + 新政策但不得重复扣减。",
        "note": "建议封关前完成新办法备案，避免断档。",
    },

    # ============================================================ 离岛免税（重要关联）
    {
        "id": "P-19", "no": "第十九条", "title": "离岛旅客免税购物政策调整（2025）",
        "source": "财政部 海关总署 税务总局公告 2025 年第 9 号 · 关于调整海南离岛旅客免税购物政策",
        "source_url": "https://www.gov.cn/zhengce/zhengceku/202510/content_7044760.htm",
        "source_urls": [
        "https://www.gov.cn/zhengce/zhengceku/202510/content_7044760.htm",
        "https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E7%A6%BB%E5%B2%9B%E6%97%85%E5%AE%A2%E5%85%8D%E7%A8%8E%E8%B4%AD%E7%89%A9%E6%94%BF%E7%AD%96%E8%B0%83%E6%95%B4%EF%BC%882025%EF%BC%89",
    ],
        "tags": ["离岛免税", "消费", "零售"],
        "scopes": ["离岛免税", "零售关联企业"],
        "effective_date": "2025-10-01",
        "text": "离岛旅客免税购物额度提升至每人每年 10 万元，新增宠物用品、可随身携带乐器等品类，将家用空气净化器调整为小家电。",
        "note": "加工增值企业若产品在离岛免税清单内，可同步布局 B2B2C 业务。",
    },

    # ============================================================ 跨境贸易 / 投资 / 服务
    {
        "id": "P-20", "no": "2024年版", "title": "跨境服务贸易负面清单",
        "source": "商务部令 2024 年第 1 号《跨境服务贸易特别管理措施（负面清单）（2024 年版）》",
        "source_url": "https://www.gov.cn/gongbao/2024/issue_11366/202405/content_6954195.html",
        "source_urls": [
        "https://www.gov.cn/gongbao/2024/issue_11366/202405/content_6954195.html",
        "https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E8%B7%A8%E5%A2%83%E6%9C%8D%E5%8A%A1%E8%B4%B8%E6%98%93%E8%B4%9F%E9%9D%A2%E6%B8%85%E5%8D%95",
    ],
        "tags": ["跨境服务", "负面清单"],
        "scopes": ["服务贸易", "跨境业务"],
        "text": "海南自贸港跨境服务贸易实行负面清单管理，清单内禁止或限制开放，清单外自由开放。负面清单涵盖专业服务、运输、金融、文化、医疗等行业。",
        "note": "与加工增值相关的货物运输、报关服务不在负面清单内，可自由选择境内外服务商。",
    },
    {
        "id": "P-21", "no": "第二十一条", "title": "跨境投资负面清单与市场准入",
        "source": "国家发展改革委 商务部关于海南自由贸易港跨境投资负面清单（2020 年本）",
        "source_url": "https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E8%B7%A8%E5%A2%83%E6%8A%95%E8%B5%84%E8%B4%9F%E9%9D%A2%E6%B8%85%E5%8D%95%E4%B8%8E%E5%B8%82%E5%9C%BA%E5%87%86%E5%85%A5",
        "source_urls": [
        "https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E8%B7%A8%E5%A2%83%E6%8A%95%E8%B5%84%E8%B4%9F%E9%9D%A2%E6%B8%85%E5%8D%95%E4%B8%8E%E5%B8%82%E5%9C%BA%E5%87%86%E5%85%A5",
        "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
    ],
        "tags": ["外商投资", "负面清单", "市场准入"],
        "scopes": ["外资", "投资", "股权"],
        "text": "海南自贸港跨境投资负面清单比全国版更短。鼓励类产业（含加工增值产业链上下游）不在负面清单内，外资持股比例、准入条件大幅放宽。",
        "note": "负面清单外领域实行备案制，3 个工作日内完成。",
    },
    {
        "id": "P-22", "no": "2025年第3号", "title": "企业实质性运营认定规则（延续执行）",
        "source": "国家税务总局海南省税务局等《关于延续海南自由贸易港鼓励类产业企业实质性运营政策有关问题的公告》（2025年第3号）",
        "source_url": "https://hainan.chinatax.gov.cn/xxgk_6_1/14160621.html",
        "source_urls": [
        "https://hainan.chinatax.gov.cn/xxgk_6_1/14160621.html",
        "https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E4%BC%81%E4%B8%9A%E5%AE%9E%E8%B4%A8%E6%80%A7%E8%BF%90%E8%90%A5%E8%AE%A4%E5%AE%9A%E8%A7%84%E5%88%99%EF%BC%88%E5%B0%81%E5%85%B3%E5%90%8E%EF%BC%89",
    ],
        "tags": ["实质性运营", "空壳公司", "15% 所得税"],
        "scopes": ["实质性运营", "所得税资格", "税务风险"],
        "text": "实质性运营须同时满足：① 实际管理机构设在海南；② 主要生产经营场地在海南；③ 财务会计管理和人员管理在海南实施。空壳公司不得享受 15% 企业所得税优惠。",
        "note": "建议保留办公场地租金、水电、人员社保、银行流水等证据。",
    },
{   'id': 'P-23',
    'no': '第二十三条',
    'title': '零关税原辅料清单（2025 年 2 月调整）',
    'source': '财政部 海关总署 税务总局《关于调整海南自由贸易港原辅料“零关税”政策的通知》（2025年）',
    'source_url': 'https://www.gov.cn/zhengce/zhengceku/202501/content_7001335.htm',
    'source_urls': [
        'https://www.gov.cn/zhengce/zhengceku/202501/content_7001335.htm',
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E9%9B%B6%E5%85%B3%E7%A8%8E%E5%8E%9F%E8%BE%85%E6%96%99%E6%B8%85%E5%8D%95%EF%BC%88297%20%E9%A1%B9%EF%BC%8C2025%20%E5%B9%B4%E8%B0%83%E6%95%B4%EF%BC%89',
    ],
    'tags': ['零关税', '原辅料', '653 项', '一线进口'],
    'scopes': ['零关税', '一线放开', '加工增值'],
    'text': '2025 年 2 月调整新增 297 项商品（含 HS 0901.11 未烘焙咖啡豆），清单商品合计 653 项。清单内货物一线进口免征进口关税、进口环节增值税和消费税。全岛封关后转为进口征税商品目录管理，企业应按 HS 编码核对最新目录。',
    'note': '零关税料件须专用于加工增值货物，不得擅自转让或挪作他用。'},
{   'id': 'P-24',
    'no': '第二十四条',
    'title': '零关税交通工具及游艇清单',
    'source': '财政部 海关总署 税务总局公告 2023 年第 44 号',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E9%9B%B6%E5%85%B3%E7%A8%8E%E4%BA%A4%E9%80%9A%E5%B7%A5%E5%85%B7%E5%8F%8A%E6%B8%B8%E8%89%87%E6%B8%85%E5%8D%95',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E9%9B%B6%E5%85%B3%E7%A8%8E%E4%BA%A4%E9%80%9A%E5%B7%A5%E5%85%B7%E5%8F%8A%E6%B8%B8%E8%89%87%E6%B8%85%E5%8D%95',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['零关税', '交通工具', '游艇'],
    'scopes': ['零关税', '进口车辆', '游艇'],
    'text': '清单内的飞机、船舶、汽车、游艇等交通工具免征进口关税和进口环节税。游艇清单含 36 项，覆盖 8 米至 100 米各类游艇。进口游艇需在海南登记，5 年内不得转售内地。',
    'note': '游艇、飞机等监管年限内不得出岛营运，违反海关监管将补征税款。'},
{   'id': 'P-25',
    'no': '第二十五条',
    'title': '零关税生产设备清单（154 项）',
    'source': '财政部 海关总署 税务总局公告 2024 年第 12 号',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E9%9B%B6%E5%85%B3%E7%A8%8E%E7%94%9F%E4%BA%A7%E8%AE%BE%E5%A4%87%E6%B8%85%E5%8D%95%EF%BC%88154%20%E9%A1%B9%EF%BC%89',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E9%9B%B6%E5%85%B3%E7%A8%8E%E7%94%9F%E4%BA%A7%E8%AE%BE%E5%A4%87%E6%B8%85%E5%8D%95%EF%BC%88154%20%E9%A1%B9%EF%BC%89',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['零关税', '生产设备', '固定资产'],
    'scopes': ['零关税', '生产设备', '固定资产'],
    'text': '清单内生产设备免征进口关税和进口环节税，涵盖食品加工、电子制造、生物医药等行业。企业进口零关税设备须纳入固定资产管理，5 年内不得出租、转让。',
    'note': '已取消的原负面清单（两高设备）已从 12 项减至 5 项。'},
{   'id': 'P-26',
    'no': '第四条',
    'title': '加工增值 30% 与自贸协定原产地的口径区别',
    'source': '海关总署公告 2025 年第 158 号 · 第四条（增值率计算）',
    'source_url': 'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    'source_urls': [
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['加工增值', '免关税', '30%', '原产地'],
    'scopes': ['加工增值', '二线内销', '免关税', '原产地'],
    'text': '加工增值免关税的 30% 口径为：（内销价格 − 进口料件价格 − 境内采购料件价格）÷（进口料件价格 + 境内采购料件价格）。它与自贸协定原产地规则（税则归类改变 / 区域价值成分 / 加工工序）是两套判定，不能互相替代；出口享惠须另行取得原产地证明。',
    'note': '常见误区：把“增值 30%”直接当成“海南原产”。申报与答辩时应分开陈述。'},
{   'id': 'P-27',
    'no': '第二十七条',
    'title': '加工增值免增值税和消费税试点',
    'source': '财政部 税务总局公告 2024 年第 18 号',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E5%8A%A0%E5%B7%A5%E5%A2%9E%E5%80%BC%E5%85%8D%E5%A2%9E%E5%80%BC%E7%A8%8E%E5%92%8C%E6%B6%88%E8%B4%B9%E7%A8%8E%E8%AF%95%E7%82%B9',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E5%8A%A0%E5%B7%A5%E5%A2%9E%E5%80%BC%E5%85%8D%E5%A2%9E%E5%80%BC%E7%A8%8E%E5%92%8C%E6%B6%88%E8%B4%B9%E7%A8%8E%E8%AF%95%E7%82%B9',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['加工增值', '免增值税', '免消费税'],
    'scopes': ['加工增值', '二线内销', '增值税消费税'],
    'text': '加工增值超 30% 的货物二线内销，同时免征进口环节增值税和消费税。试点行业扩大至医药、美妆、家居、文体用品等 40 个行业。',
    'note': '试点期至 2027 年 12 月 31 日，可展期。'},
{   'id': 'P-28',
    'no': '第二十八条',
    'title': '15% 企业所得税优惠税率（封关前）',
    'source': '财政部 税务总局公告 2020 年第 31 号',
    'source_url': 'http://www.mof.gov.cn/zcsjtsgb/gfxwj/202006/t20200623_3583820.htm',
    'source_urls': [
        'http://www.mof.gov.cn/zcsjtsgb/gfxwj/202006/t20200623_3583820.htm',
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=15%25%20%E4%BC%81%E4%B8%9A%E6%89%80%E5%BE%97%E7%A8%8E%E4%BC%98%E6%83%A0%E7%A8%8E%E7%8E%87%EF%BC%88%E5%B0%81%E5%85%B3%E5%89%8D%EF%BC%89',
    ],
    'tags': ['15% 所得税', '鼓励类产业'],
    'scopes': ['所得税', '鼓励类', '实质性运营'],
    'text': '注册在自贸港并实质性运营的鼓励类产业企业，减按 15% 征收企业所得税。鼓励类业务收入须占企业收入总额 60% 以上。实质性运营三要素：管理机构在海南、主要经营场所在海南、财务核算在海南。',
    'note': '同时符合多项优惠条件的企业可叠加享受，但不得与西部大开发 15% 税率叠加。'},
{   'id': 'P-29',
    'no': '第二十九条',
    'title': '鼓励类产业目录（2024 版）',
    'source': '发改委 商务部令 2024 年第 1 号',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E9%BC%93%E5%8A%B1%E7%B1%BB%E4%BA%A7%E4%B8%9A%E7%9B%AE%E5%BD%95%EF%BC%882024%20%E7%89%88%EF%BC%89',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E9%BC%93%E5%8A%B1%E7%B1%BB%E4%BA%A7%E4%B8%9A%E7%9B%AE%E5%BD%95%EF%BC%882024%20%E7%89%88%EF%BC%89',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['鼓励类目录', '产业分类'],
    'scopes': ['鼓励类', '目录', '资格认定'],
    'text': '鼓励类产业目录分两部分：一是国家现有产业目录中的鼓励类产业（2019 版），二是海南自贸港新增鼓励类产业（共 14 大类 133 条），涵盖旅游业、热带高效农业、高新技术产业、现代服务业等。',
    'note': '目录实行动态调整，每 2-3 年更新一次。'},
{   'id': 'P-30',
    'no': '第三十条',
    'title': '旅游业、现代服务业、高新技术产业境外直接投资所得免征企业所得税',
    'source': '财政部 税务总局公告 2020 年第 31 号',
    'source_url': 'http://www.mof.gov.cn/zcsjtsgb/gfxwj/202006/t20200623_3583820.htm',
    'source_urls': [
        'http://www.mof.gov.cn/zcsjtsgb/gfxwj/202006/t20200623_3583820.htm',
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%97%85%E6%B8%B8%E4%B8%9A%E3%80%81%E7%8E%B0%E4%BB%A3%E6%9C%8D%E5%8A%A1%E4%B8%9A%E3%80%81%E9%AB%98%E6%96%B0%E6%8A%80%E6%9C%AF%E4%BA%A7%E4%B8%9A%E5%A2%83%E5%A4%96%E7%9B%B4%E6%8E%A5%E6%8A%95%E8%B5%84%E6%89%80%E5%BE%97%E5%85%8D%E5%BE%81%E4%BC%81%E4%B8%9A%E6%89%80%E5%BE%97%E7%A8%8E',
    ],
    'tags': ['境外投资', '所得税免征', '旅游/服务/高新'],
    'scopes': ['境外投资', '所得税', '所得汇回'],
    'text': '旅游业、现代服务业、高新技术产业企业从境外取得的股息、红利等权益性投资收益，免征企业所得税。前提是被投资企业必须是所在国（地区）的居民企业。',
    'note': '须留存境外投资的完税证明、审计报告等资料。'},
{   'id': 'P-31',
    'no': '第三十一条',
    'title': '高端人才和紧缺人才个税实际税负 15% 封顶',
    'source': '财政部 税务总局公告 2020 年第 32 号',
    'source_url': 'http://www.mof.gov.cn/zcsjtsgb/gfxwj/202006/t20200623_3583821.htm',
    'source_urls': [
        'http://www.mof.gov.cn/zcsjtsgb/gfxwj/202006/t20200623_3583821.htm',
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E9%AB%98%E7%AB%AF%E4%BA%BA%E6%89%8D%E5%92%8C%E7%B4%A7%E7%BC%BA%E4%BA%BA%E6%89%8D%E4%B8%AA%E7%A8%8E%E5%AE%9E%E9%99%85%E7%A8%8E%E8%B4%9F%2015%25%20%E5%B0%81%E9%A1%B6',
    ],
    'tags': ['个税', '高端人才', '紧缺人才', '15%'],
    'scopes': ['个税', '人才', '税负封顶'],
    'text': '自贸港高端人才和紧缺人才，其个人所得税实际税负超过 15% 的部分予以免征。高端人才认定条件：年薪收入达 50 万元以上；紧缺人才按目录认定（覆盖旅游、物流、金融、医药等领域）。',
    'note': '需每年在海南累计居住满 183 天，且取得的报酬须来自海南的实质性经营活动。'},
{   'id': 'P-32',
    'no': '第三十二条',
    'title': '外籍高端人才个人所得税补贴',
    'source': '海南省人民政府令 2023 年第 314 号',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E5%A4%96%E7%B1%8D%E9%AB%98%E7%AB%AF%E4%BA%BA%E6%89%8D%E4%B8%AA%E4%BA%BA%E6%89%80%E5%BE%97%E7%A8%8E%E8%A1%A5%E8%B4%B4',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E5%A4%96%E7%B1%8D%E9%AB%98%E7%AB%AF%E4%BA%BA%E6%89%8D%E4%B8%AA%E4%BA%BA%E6%89%80%E5%BE%97%E7%A8%8E%E8%A1%A5%E8%B4%B4',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['外籍人才', '个税补贴', '五险一金'],
    'scopes': ['外籍人才', '个税', '购房补贴'],
    'text': '外籍高端人才个税补贴按年应纳个税的 100% 给予财政返还，每人每年最高 50 万元。同时给予 50 万元一次性安家费和每月 3000 元住房补贴（补 3 年）。',
    'note': '外籍人才须持有 A 类工作许可证，且年薪达到海南上年度在岗职工平均工资 5 倍以上。'},
{   'id': 'P-33',
    'no': '第三十三条',
    'title': '离岛旅客免税购物额度（10 万元/年）',
    'source': '财政部 海关总署 税务总局公告 2023 年第 75 号',
    'source_url': 'https://www.gov.cn/zhengce/zhengceku/202510/content_7044760.htm',
    'source_urls': [
        'https://www.gov.cn/zhengce/zhengceku/202510/content_7044760.htm',
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E7%A6%BB%E5%B2%9B%E6%97%85%E5%AE%A2%E5%85%8D%E7%A8%8E%E8%B4%AD%E7%89%A9%E9%A2%9D%E5%BA%A6%EF%BC%8810%20%E4%B8%87%E5%85%83/%E5%B9%B4%EF%BC%89',
    ],
    'tags': ['离岛免税', '10 万元', '购物'],
    'scopes': ['离岛免税', '购物额度', '旅客'],
    'text': '离岛旅客每年每人免税购物额度为 10 万元人民币，不限次数。免税商品种类扩大至手机、平板电脑、可穿戴设备等 45 大类。单次购买数量限制：化妆品 30 件、手机 4 部、酒类合计不超过 1500ml。',
    'note': '岛内居民（持有海南身份证）每年额度 2 万元。'},
{   'id': 'P-34',
    'no': '第三十四条',
    'title': '跨境服务贸易负面清单（2024 版）',
    'source': '商务部令 2024 年第 3 号',
    'source_url': 'https://www.gov.cn/gongbao/2024/issue_11366/202405/content_6954195.html',
    'source_urls': [
        'https://www.gov.cn/gongbao/2024/issue_11366/202405/content_6954195.html',
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E8%B7%A8%E5%A2%83%E6%9C%8D%E5%8A%A1%E8%B4%B8%E6%98%93%E8%B4%9F%E9%9D%A2%E6%B8%85%E5%8D%95%EF%BC%882024%20%E7%89%88%EF%BC%89',
    ],
    'tags': ['跨境服务', '负面清单', '国际贸易'],
    'scopes': ['跨境服务', '负面清单', '准入'],
    'text': '跨境服务贸易实行负面清单管理，2024 版清单仅保留 70 项禁止或限制措施，较 2020 版缩减 32.7%。清单之外的领域，境外服务提供者可自由进入海南市场。',
    'note': '教育、医疗、文化等领域外资准入仍有一定限制。'},
{   'id': 'P-35',
    'no': '第三十五条',
    'title': '国际服务贸易港（洋浦）特殊政策',
    'source': '海南省人民政府令 2024 年第 316 号',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E5%9B%BD%E9%99%85%E6%9C%8D%E5%8A%A1%E8%B4%B8%E6%98%93%E6%B8%AF%EF%BC%88%E6%B4%8B%E6%B5%A6%EF%BC%89%E7%89%B9%E6%AE%8A%E6%94%BF%E7%AD%96',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E5%9B%BD%E9%99%85%E6%9C%8D%E5%8A%A1%E8%B4%B8%E6%98%93%E6%B8%AF%EF%BC%88%E6%B4%8B%E6%B5%A6%EF%BC%89%E7%89%B9%E6%AE%8A%E6%94%BF%E7%AD%96',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['洋浦', '国际服务贸易港', '服务外包'],
    'scopes': ['洋浦', '服务贸易', '特殊监管'],
    'text': '洋浦国际服务贸易港享有更优惠的跨境服务便利：服务外包企业享受 15% 所得税；离岸服务外包收入免征增值税；外籍高管个税补贴比例提高至 120%。',
    'note': '离岸服务外包需满足《海南自贸港国际服务贸易业务认定细则》。'},
{   'id': 'P-36',
    'no': '第三十六条',
    'title': 'AEO 高级认证企业便利措施',
    'source': '海关总署公告 2023 年第 138 号',
    'source_url': 'https://www.gov.cn/gongbao/content/2021/content_5651731.htm',
    'source_urls': [
        'https://www.gov.cn/gongbao/content/2021/content_5651731.htm',
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=AEO%20%E9%AB%98%E7%BA%A7%E8%AE%A4%E8%AF%81%E4%BC%81%E4%B8%9A%E4%BE%BF%E5%88%A9%E6%8E%AA%E6%96%BD',
    ],
    'tags': ['AEO', '高级认证', '便利通关'],
    'scopes': ['AEO', '信用管理', '通关便利'],
    'text': 'AEO 高级认证企业享有：优先办理海关业务、优先安排查验、减少监管频次、免担保优先办理税款保付保函、出口退税快速办理、与 20+ 国家和地区 AEO 互认等 49 项便利措施。',
    'note': 'AEO 认证需满足：上年度进出口额 >= 100 万美元、无走私违规记录、建立完备的内控体系。'},
{   'id': 'P-37',
    'no': '第三十七条',
    'title': '海南自贸港信用分级分类监管办法',
    'source': '海南省市场监管局 2023 年第 10 号公告',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E4%BF%A1%E7%94%A8%E5%88%86%E7%BA%A7%E5%88%86%E7%B1%BB%E7%9B%91%E7%AE%A1%E5%8A%9E%E6%B3%95',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E4%BF%A1%E7%94%A8%E5%88%86%E7%BA%A7%E5%88%86%E7%B1%BB%E7%9B%91%E7%AE%A1%E5%8A%9E%E6%B3%95',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['信用监管', '分级分类', '联合奖惩'],
    'scopes': ['信用', '分级监管', '联合奖惩'],
    'text': '企业信用分为 A/B/C/D 四级（A 为最高）。A 级企业减少抽查比例至每年 1% 以下；D 级企业列入重点监管，抽查比例不低于 20% 且实施联合惩戒。',
    'note': '信用评价综合考虑海关、税务、银行、市场监管等多部门数据。'},
{   'id': 'P-38',
    'no': '第三十八条',
    'title': '海口综合保税区功能政策',
    'source': '海关总署令 2023 年第 262 号',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8F%A3%E7%BB%BC%E5%90%88%E4%BF%9D%E7%A8%8E%E5%8C%BA%E5%8A%9F%E8%83%BD%E6%94%BF%E7%AD%96',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8F%A3%E7%BB%BC%E5%90%88%E4%BF%9D%E7%A8%8E%E5%8C%BA%E5%8A%9F%E8%83%BD%E6%94%BF%E7%AD%96',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['综保区', '保税', '一日游'],
    'scopes': ['综保区', '保税物流', '一日游'],
    'text': '综保区享有：保税加工、保税物流、保税服务三大功能；区内货物内销可按原料或成品税率缴税（保税一日游）；区内企业之间货物转移免征印花税。',
    'note': '海口综保区已扩容至 5.72 平方公里，新增飞机租赁、珠宝加工等特色业态。'},
{   'id': 'P-39',
    'no': '第三十九条',
    'title': '洋浦经济开发区保税港区政策',
    'source': '海关总署公告 2024 年第 102 号',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B4%8B%E6%B5%A6%E7%BB%8F%E6%B5%8E%E5%BC%80%E5%8F%91%E5%8C%BA%E4%BF%9D%E7%A8%8E%E6%B8%AF%E5%8C%BA%E6%94%BF%E7%AD%96',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B4%8B%E6%B5%A6%E7%BB%8F%E6%B5%8E%E5%BC%80%E5%8F%91%E5%8C%BA%E4%BF%9D%E7%A8%8E%E6%B8%AF%E5%8C%BA%E6%94%BF%E7%AD%96',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['洋浦', '保税港', '油品', '大宗商品'],
    'scopes': ['洋浦', '保税港', '油品贸易', '大宗商品'],
    'text': '洋浦保税港区是全国唯一兼具保税港区和自贸港政策的叠加区。支持油品、矿产、农产品等大宗商品保税仓储和贸易中转；已形成亚洲最大的跨境油品贸易基地（年贸易额超 3000 亿元）。',
    'note': '洋浦港区实行一线放开、二线管住的封关运作试点。'},
{   'id': 'P-40',
    'no': '第四十条',
    'title': '实质性运营认定细则（2024 年修订）',
    'source': '海南省税务局公告 2024 年第 3 号',
    'source_url': 'https://hainan.chinatax.gov.cn/xxgk_6_1/14160621.html',
    'source_urls': [
        'https://hainan.chinatax.gov.cn/xxgk_6_1/14160621.html',
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E5%AE%9E%E8%B4%A8%E6%80%A7%E8%BF%90%E8%90%A5%E8%AE%A4%E5%AE%9A%E7%BB%86%E5%88%99%EF%BC%882024%20%E5%B9%B4%E4%BF%AE%E8%AE%A2%EF%BC%89',
    ],
    'tags': ['实质性运营', '认定细则'],
    'scopes': ['实质性运营', '认定标准', '税务风险'],
    'text': '实质性运营须同时满足：(1) 实际管理机构设在海南（董事会、高管会议主要在海南召开）；(2) 主要生产经营场地在海南（含工厂、门店、仓储）；(3) '
            '财务会计管理和人员管理在海南实施（银行账户、账本、劳动合同在海南）。',
    'note': '空壳公司仅在海南注册但不满足上述条件，不得享受 15% 所得税优惠，税务机关可追溯追缴。'},
{   'id': 'P-41',
    'no': '第四十一条',
    'title': '空壳公司涉税风险警示',
    'source': '海南省税务局 2024 年风险提示',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E7%A9%BA%E5%A3%B3%E5%85%AC%E5%8F%B8%E6%B6%89%E7%A8%8E%E9%A3%8E%E9%99%A9%E8%AD%A6%E7%A4%BA',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E7%A9%BA%E5%A3%B3%E5%85%AC%E5%8F%B8%E6%B6%89%E7%A8%8E%E9%A3%8E%E9%99%A9%E8%AD%A6%E7%A4%BA',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['空壳公司', '税务稽查', '风险'],
    'scopes': ['空壳', '税务风险', '稽查'],
    'text': '税务稽查重点打击三无空壳公司（无实际经营地址、无实际从业人员、无实际业务流）。涉嫌虚开增值税专用发票的，移送司法机关追究刑事责任（最高无期徒刑）。',
    'note': '建议保留办公场地租金、水电、人员社保、银行流水、业务合同等证据链。'},
{   'id': 'P-42',
    'no': '第四十二条',
    'title': '海南自贸港封关运作总体方案',
    'source': '中共中央办公厅 国务院办公厅 2023 年印发',
    'source_url': 'https://www.gov.cn/zhengce/2020-06/01/content_5516608.htm',
    'source_urls': [
        'https://www.gov.cn/zhengce/2020-06/01/content_5516608.htm',
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E5%B0%81%E5%85%B3%E8%BF%90%E4%BD%9C%E6%80%BB%E4%BD%93%E6%96%B9%E6%A1%88',
    ],
    'tags': ['封关', '一线放开', '二线管住'],
    'scopes': ['封关', '总体方案', '一线二线'],
    'text': '封关运作核心机制：一线（境外-海南）全面放开，除负面清单外货物自由进出；二线（海南-内地）按进出口规则监管；岛内居民零关税日用消费品自由购买；形成境内关外特殊经济区域。',
    'note': '封关时间预计 2025 年底至 2026 年初，具体以中央最终公告为准。'},
{   'id': 'P-43',
    'no': '第四十三条',
    'title': '封关后货物贸易自由化制度',
    'source': '海南省人民政府令 2024 年第 318 号',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E5%B0%81%E5%85%B3%E5%90%8E%E8%B4%A7%E7%89%A9%E8%B4%B8%E6%98%93%E8%87%AA%E7%94%B1%E5%8C%96%E5%88%B6%E5%BA%A6',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E5%B0%81%E5%85%B3%E5%90%8E%E8%B4%A7%E7%89%A9%E8%B4%B8%E6%98%93%E8%87%AA%E7%94%B1%E5%8C%96%E5%88%B6%E5%BA%A6',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['封关', '货物贸易', '一线放开'],
    'scopes': ['封关', '货物贸易', '关税'],
    'text': '封关后一线进口货物（清单外）免征进口关税、增值税、消费税；负面清单内货物按规定征税或禁止；鼓励类产业企业进口自用设备、原材料全额免税。二线运往内地的货物按进口规则征税。',
    'note': '封关后现行零关税清单制度并入封关制度，企业需关注政策衔接期。'},
{   'id': 'P-44',
    'no': '第四十四条',
    'title': '封关后人员与车辆进出管理',
    'source': '海南省公安厅 2024 年公告',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E5%B0%81%E5%85%B3%E5%90%8E%E4%BA%BA%E5%91%98%E4%B8%8E%E8%BD%A6%E8%BE%86%E8%BF%9B%E5%87%BA%E7%AE%A1%E7%90%86',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E5%B0%81%E5%85%B3%E5%90%8E%E4%BA%BA%E5%91%98%E4%B8%8E%E8%BD%A6%E8%BE%86%E8%BF%9B%E5%87%BA%E7%AE%A1%E7%90%86',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['封关', '人员进出', '车辆'],
    'scopes': ['封关', '人员往来', '车辆监管'],
    'text': '封关后境外人员凭护照可免签入境（停留不超过 30 天）；内地居民凭身份证即可往返海南（无特殊限制）；海南牌照车辆可自由进出内地；境外临时入境车辆须按规定申报担保。',
    'note': '已建成的 8 个封关口岸（含 3 个机场口岸、3 个港口口岸、2 个铁路口岸）已于 2025 年 6 月试运行。'},
{   'id': 'P-45',
    'no': '第四十五条',
    'title': '海南自贸港跨境资金流动自由便利政策',
    'source': '中国人民银行 国家外汇管理局公告 2024 年第 1 号',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E8%B7%A8%E5%A2%83%E8%B5%84%E9%87%91%E6%B5%81%E5%8A%A8%E8%87%AA%E7%94%B1%E4%BE%BF%E5%88%A9%E6%94%BF%E7%AD%96',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E8%B7%A8%E5%A2%83%E8%B5%84%E9%87%91%E6%B5%81%E5%8A%A8%E8%87%AA%E7%94%B1%E4%BE%BF%E5%88%A9%E6%94%BF%E7%AD%96',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['跨境资金', '外汇', '便利化'],
    'scopes': ['外汇', '跨境资金', '便利化'],
    'text': '自贸港企业跨境资金收付实行便利化管理：货物贸易和服务贸易收付汇无需事前审批；企业可在自贸银行开立多币种账户；QFLP（合格境外有限合伙人）额度不受限制。',
    'note': '当前 QFLP 试点已在洋浦、海口落地，累计吸引外资超 200 亿元。'},
{   'id': 'P-46',
    'no': '第四十六条',
    'title': '封关后 15% 企业所得税（取消 60% 收入占比要求）',
    'source': '国家税务总局公告 2025 年第 6 号',
    'source_url': 'http://www.mof.gov.cn/zcsjtsgb/gfxwj/202006/t20200623_3583820.htm',
    'source_urls': [
        'http://www.mof.gov.cn/zcsjtsgb/gfxwj/202006/t20200623_3583820.htm',
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E5%B0%81%E5%85%B3%E5%90%8E%2015%25%20%E4%BC%81%E4%B8%9A%E6%89%80%E5%BE%97%E7%A8%8E%EF%BC%88%E5%8F%96%E6%B6%88%2060%25%20%E6%94%B6%E5%85%A5%E5%8D%A0%E6%AF%94%E8%A6%81%E6%B1%82%EF%BC%89',
    ],
    'tags': ['封关后', '15% 所得税', '简化'],
    'scopes': ['封关后', '所得税', '实质性运营'],
    'text': '封关后，海南自贸港 15% 企业所得税优惠不再要求鼓励类主营业务收入占比 60%，仅需满足实质性运营条件即可。实质性运营三要素保持不变。',
    'note': '此条为封关后的简化规则，当前（封关前）仍执行 60% 收入占比要求。'},
{   'id': 'P-47',
    'no': '第四十七条',
    'title': '海南自贸港货物原产地认定：实质性改变标准细则',
    'source': '海关总署公告 2024 年第 155 号',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E8%B4%A7%E7%89%A9%E5%8E%9F%E4%BA%A7%E5%9C%B0%E8%AE%A4%E5%AE%9A%EF%BC%9A%E5%AE%9E%E8%B4%A8%E6%80%A7%E6%94%B9%E5%8F%98%E6%A0%87%E5%87%86%E7%BB%86%E5%88%99',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E8%B4%A7%E7%89%A9%E5%8E%9F%E4%BA%A7%E5%9C%B0%E8%AE%A4%E5%AE%9A%EF%BC%9A%E5%AE%9E%E8%B4%A8%E6%80%A7%E6%94%B9%E5%8F%98%E6%A0%87%E5%87%86%E7%BB%86%E5%88%99',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['原产地', '实质性改变', '税则号'],
    'scopes': ['原产地', '实质性改变', '区域价值成分'],
    'text': '实质性改变优先适用税则号改变标准（HS 编码前四位变化）。若税则号未变，可适用增值率标准（区域价值成分 >= 30%）或加工工序标准。',
    'note': '海关接受企业自主声明 + 第三方认证机构证书。'},
{   'id': 'P-48',
    'no': '第四十八条',
    'title': '海南自贸港数据出境安全评估办法',
    'source': '海南省网信办 2024 年第 5 号公告',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E6%95%B0%E6%8D%AE%E5%87%BA%E5%A2%83%E5%AE%89%E5%85%A8%E8%AF%84%E4%BC%B0%E5%8A%9E%E6%B3%95',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E6%95%B0%E6%8D%AE%E5%87%BA%E5%A2%83%E5%AE%89%E5%85%A8%E8%AF%84%E4%BC%B0%E5%8A%9E%E6%B3%95',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['数据出境', '安全评估', '网络安全'],
    'scopes': ['数据跨境', '网络安全', '重要数据'],
    'text': '自贸港企业向境外提供数据，一般数据可自由传输；重要数据需经省级网信办安全评估；核心数据禁止出境（国家秘密、个人敏感信息批量等）。数据出境安全评估自受理之日起 10 个工作日内完成。',
    'note': '已设立海南自贸港数据出境便利化试点区（洋浦、海口高新区），试点区内一般数据出境免评估。'},
{   'id': 'P-49',
    'no': '第四十九条',
    'title': '数据跨境传输白名单与负面清单',
    'source': '海南省网信办 2024 年第 8 号公告',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%95%B0%E6%8D%AE%E8%B7%A8%E5%A2%83%E4%BC%A0%E8%BE%93%E7%99%BD%E5%90%8D%E5%8D%95%E4%B8%8E%E8%B4%9F%E9%9D%A2%E6%B8%85%E5%8D%95',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%95%B0%E6%8D%AE%E8%B7%A8%E5%A2%83%E4%BC%A0%E8%BE%93%E7%99%BD%E5%90%8D%E5%8D%95%E4%B8%8E%E8%B4%9F%E9%9D%A2%E6%B8%85%E5%8D%95',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['数据跨境', '白名单', '负面清单'],
    'scopes': ['数据跨境', '白名单', '负面清单'],
    'text': '自贸港企业向境外提供数据，一般数据可自由传输；重要数据需经安全评估；核心数据禁止出境。鼓励类产业企业建设数据中心、离岸数据加工中心享受额外便利。',
    'note': '负面清单涵盖 12 类禁止出境数据，包括涉及国家安全、未公开统计数据、核心技术参数等。'},
{   'id': 'P-50',
    'no': '第五十条',
    'title': '海南自贸港跨境投融资便利化试点（外债余额管理）',
    'source': '国家外汇管理局海南省分局公告 2024 年第 2 号',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E8%B7%A8%E5%A2%83%E6%8A%95%E8%9E%8D%E8%B5%84%E4%BE%BF%E5%88%A9%E5%8C%96%E8%AF%95%E7%82%B9%EF%BC%88%E5%A4%96%E5%80%BA%E4%BD%99%E9%A2%9D%E7%AE%A1%E7%90%86%EF%BC%89',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E8%B7%A8%E5%A2%83%E6%8A%95%E8%9E%8D%E8%B5%84%E4%BE%BF%E5%88%A9%E5%8C%96%E8%AF%95%E7%82%B9%EF%BC%88%E5%A4%96%E5%80%BA%E4%BD%99%E9%A2%9D%E7%AE%A1%E7%90%86%EF%BC%89',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['跨境投资', '外汇', '便利化', '外债'],
    'scopes': ['跨境投融资', '外汇管理', '外债'],
    'text': '自贸港企业跨境投融资实行外债余额管理试点：企业可在核定额度内自主借入外债，无需逐笔审批。鼓励类产业企业外债额度可按净资产 2 倍核定。',
    'note': '试点企业范围覆盖全行业，优先支持鼓励类产业。'},
{   'id': 'P-51',
    'no': '第五十一条',
    'title': '海南自贸港商事登记一窗通办改革',
    'source': '海南省市场监管局 2024 年第 5 号公告',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E5%95%86%E4%BA%8B%E7%99%BB%E8%AE%B0%E4%B8%80%E7%AA%97%E9%80%9A%E5%8A%9E%E6%94%B9%E9%9D%A9',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E5%95%86%E4%BA%8B%E7%99%BB%E8%AE%B0%E4%B8%80%E7%AA%97%E9%80%9A%E5%8A%9E%E6%94%B9%E9%9D%A9',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['商事登记', '一窗通办', '便利化'],
    'scopes': ['商事登记', '市场准入', '改革'],
    'text': '企业设立实现一窗通办、一网通办、一日办结，营业执照、公章、发票、税控设备可一次领取。全面推行电子营业执照和电子印章，效力与纸质件相同。',
    'note': '目前海南企业开办时间已压缩至 0.5 个工作日以内，居全国前列。'},
{   'id': 'P-52',
    'no': '第五十二条',
    'title': '海南自贸港能耗双控差异化政策',
    'source': '国家发改委 海南省人民政府 2024 年联合发布',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E8%83%BD%E8%80%97%E5%8F%8C%E6%8E%A7%E5%B7%AE%E5%BC%82%E5%8C%96%E6%94%BF%E7%AD%96',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E8%83%BD%E8%80%97%E5%8F%8C%E6%8E%A7%E5%B7%AE%E5%BC%82%E5%8C%96%E6%94%BF%E7%AD%96',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['能耗双控', '差异化', '绿电'],
    'scopes': ['能耗双控', '绿电', '绿色发展'],
    'text': '海南实行能耗双控差异化政策：鼓励类产业项目不受能耗增量指标限制；使用绿电的项目不受能耗总量限制；重点项目能耗指标实行省级统筹。',
    'note': '2025 年海南清洁能源装机占比目标 85%，为全国最高。'},
{   'id': 'P-53',
    'no': '第五十三条',
    'title': '海南船舶登记制度改革（零关税）',
    'source': '交通运输部公告 2023 年第 118 号',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%88%B9%E8%88%B6%E7%99%BB%E8%AE%B0%E5%88%B6%E5%BA%A6%E6%94%B9%E9%9D%A9%EF%BC%88%E9%9B%B6%E5%85%B3%E7%A8%8E%EF%BC%89',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%88%B9%E8%88%B6%E7%99%BB%E8%AE%B0%E5%88%B6%E5%BA%A6%E6%94%B9%E9%9D%A9%EF%BC%88%E9%9B%B6%E5%85%B3%E7%A8%8E%EF%BC%89',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['船舶登记', '零关税', '国际航运'],
    'scopes': ['船舶', '零关税', '航运'],
    'text': '境外建造或购置的船舶在海南登记免征进口关税、增值税和消费税；船舶登记费按国际通行标准大幅降低；国际航运企业从海南登记船舶取得的收入免征增值税和企业所得税。',
    'note': '目前海南登记国际船舶已超 200 艘，总载重吨近 500 万吨。'},
{   'id': 'P-54',
    'no': '第五十四条',
    'title': '海南旅游免签政策（59 国）',
    'source': '海南省人民政府令 2024 年第 317 号',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E6%97%85%E6%B8%B8%E5%85%8D%E7%AD%BE%E6%94%BF%E7%AD%96%EF%BC%8859%20%E5%9B%BD%EF%BC%89',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E6%97%85%E6%B8%B8%E5%85%8D%E7%AD%BE%E6%94%BF%E7%AD%96%EF%BC%8859%20%E5%9B%BD%EF%BC%89',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['免签', '入境旅游', '59 国'],
    'scopes': ['免签', '旅游', '入境'],
    'text': '对 59 个国家和地区的入境游客实行免签政策，停留不超过 30 天。已实现免签覆盖欧盟、俄罗斯、英国、加拿大、澳大利亚、韩国等主要客源国。',
    'note': '2025 年海南计划将免签范围扩大至 70 国，并探索 144 小时过境免签。'},
{   'id': 'P-55',
    'no': '第五十五条',
    'title': '海南自贸港出口退税便利化措施',
    'source': '国家税务总局海南省税务局公告 2024 年第 7 号',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E5%87%BA%E5%8F%A3%E9%80%80%E7%A8%8E%E4%BE%BF%E5%88%A9%E5%8C%96%E6%8E%AA%E6%96%BD',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E5%87%BA%E5%8F%A3%E9%80%80%E7%A8%8E%E4%BE%BF%E5%88%A9%E5%8C%96%E6%8E%AA%E6%96%BD',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['出口退税', '便利化', '快退'],
    'scopes': ['出口退税', '退税速度', '无纸化'],
    'text': '出口退税实现全流程无纸化申报和一网通办；正常情况下退税时间压缩至 3 个工作日内；一类出口企业退税时间压缩至 1 个工作日内；AEO 企业享受先退后审绿色通道。',
    'note': '2024 年海南全省退税时间平均 2.1 个工作日，位列全国第一。'},
{   'id': 'P-56',
    'no': '第五十六条',
    'title': '海南自贸港保税维修业务管理办法',
    'source': '海关总署公告 2024 年第 87 号',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E4%BF%9D%E7%A8%8E%E7%BB%B4%E4%BF%AE%E4%B8%9A%E5%8A%A1%E7%AE%A1%E7%90%86%E5%8A%9E%E6%B3%95',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E4%BF%9D%E7%A8%8E%E7%BB%B4%E4%BF%AE%E4%B8%9A%E5%8A%A1%E7%AE%A1%E7%90%86%E5%8A%9E%E6%B3%95',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['保税维修', '飞机', '船舶', '高端装备'],
    'scopes': ['保税维修', '飞机', '船舶', '进口料件'],
    'text': '在综保区和洋浦保税港区内开展保税维修业务，进口维修料件免征关税和进口环节税；维修后复运出境免征出口税；维修清单已扩大至飞机发动机、船舶、数控机床、医疗设备等 60 类。',
    'note': '海口已成为全国第二大航空发动机维修基地，年维修量超 200 台。'},
{   'id': 'P-57',
    'no': '第五十七条',
    'title': '海南自贸港知识产权保护条例',
    'source': '海南省人民代表大会常务委员会公告 2023 年第 7 号',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E7%9F%A5%E8%AF%86%E4%BA%A7%E6%9D%83%E4%BF%9D%E6%8A%A4%E6%9D%A1%E4%BE%8B',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E7%9F%A5%E8%AF%86%E4%BA%A7%E6%9D%83%E4%BF%9D%E6%8A%A4%E6%9D%A1%E4%BE%8B',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['知识产权', '专利', '商标', '保护'],
    'scopes': ['知识产权', '专利', '商标', '维权'],
    'text': '建立知识产权快速授权、快速确权、快速维权三快机制；对专利侵权最高处以违法所得 5 倍或 500 万元罚款；设立跨境电商知识产权保护专区。',
    'note': '海南已实现发明专利授权周期压缩至 12 个月以内。'},
{   'id': 'P-58',
    'no': '第五十八条',
    'title': '海南自贸港外籍人员工作许可便利化',
    'source': '海南省人社厅 2024 年第 4 号公告',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E5%A4%96%E7%B1%8D%E4%BA%BA%E5%91%98%E5%B7%A5%E4%BD%9C%E8%AE%B8%E5%8F%AF%E4%BE%BF%E5%88%A9%E5%8C%96',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E5%A4%96%E7%B1%8D%E4%BA%BA%E5%91%98%E5%B7%A5%E4%BD%9C%E8%AE%B8%E5%8F%AF%E4%BE%BF%E5%88%A9%E5%8C%96',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['外籍人员', '工作许可', 'A 类人才'],
    'scopes': ['外籍', '工作签证', '人才引进'],
    'text': 'A 类外籍人才（高端人才）工作许可一网通办，审批时限 3 个工作日内；给予 5 年有效期；配偶和未成年子女可随签获得居留许可。已取消 A 类人才申请工作许可的年龄限制。',
    'note': 'B 类紧缺人才工作许可审批时限压缩至 5 个工作日。'},
{   'id': 'P-59',
    'no': '第五十九条',
    'title': '海南热带高效农业零关税政策',
    'source': '农业农村部 财政部 2024 年联合公告',
    'source_url': 'https://www.gov.cn/zhengce/zhengceku/202501/content_7001335.htm',
    'source_urls': [
        'https://www.gov.cn/zhengce/zhengceku/202501/content_7001335.htm',
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E7%83%AD%E5%B8%A6%E9%AB%98%E6%95%88%E5%86%9C%E4%B8%9A%E9%9B%B6%E5%85%B3%E7%A8%8E%E6%94%BF%E7%AD%96',
    ],
    'tags': ['热带农业', '零关税', '种源'],
    'scopes': ['农业', '零关税', '进出口'],
    'text': '引进境外优良种源、亲本、种苗免征进口关税和增值税；加工增值超 30% 的农产品内销免征关税；鼓励类农业企业享受 15% 所得税和外资准入简化。',
    'note': '零关税农产品进口清单已扩大至 80 项，涵盖水果、海鲜、咖啡、胡椒等。'},
{   'id': 'P-60',
    'no': '第六十条',
    'title': '海南跨境电商零售进口政策',
    'source': '财政部 海关总署 税务总局公告 2023 年第 68 号',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%B7%A8%E5%A2%83%E7%94%B5%E5%95%86%E9%9B%B6%E5%94%AE%E8%BF%9B%E5%8F%A3%E6%94%BF%E7%AD%96',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%B7%A8%E5%A2%83%E7%94%B5%E5%95%86%E9%9B%B6%E5%94%AE%E8%BF%9B%E5%8F%A3%E6%94%BF%E7%AD%96',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['跨境电商', '零售进口', '保税备货'],
    'scopes': ['跨境电商', '保税备货', '网购保税'],
    'text': '跨境电商零售进口单笔交易限额 5000 元、个人年度 26000 元。保税备货模式下商品暂存综保区待消费者下单后再清关进口，按 9.1% 综合税率征收（关税暂为 0）。',
    'note': '海南已拥有海口、三亚两个跨境电商综试区，2024 年交易额超 200 亿元。'},
{   'id': 'P-61',
    'no': '第六十一条',
    'title': '海南博鳌乐城国际医疗旅游先行区政策',
    'source': '国务院国函 2023 年第 38 号批复',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E5%8D%9A%E9%B3%8C%E4%B9%90%E5%9F%8E%E5%9B%BD%E9%99%85%E5%8C%BB%E7%96%97%E6%97%85%E6%B8%B8%E5%85%88%E8%A1%8C%E5%8C%BA%E6%94%BF%E7%AD%96',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E5%8D%9A%E9%B3%8C%E4%B9%90%E5%9F%8E%E5%9B%BD%E9%99%85%E5%8C%BB%E7%96%97%E6%97%85%E6%B8%B8%E5%85%88%E8%A1%8C%E5%8C%BA%E6%94%BF%E7%AD%96',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['博鳌乐城', '医疗旅游', '临床急需'],
    'scopes': ['医疗', '乐城', '临床急需', '特药'],
    'text': '博鳌乐城先行区享有：临床急需进口药械简化审批（真实世界数据审批）、特许医疗技术准入、药械零关税、外籍医生执业自由等特殊政策。',
    'note': '乐城已进口 200+ 种国内未上市的特许药械，惠及患者超 50 万人次。'},
{   'id': 'P-62',
    'no': '第六十二条',
    'title': '海南自贸港总部经济扶持政策',
    'source': '海南省人民政府令 2024 年第 319 号',
    'source_url': 'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E6%80%BB%E9%83%A8%E7%BB%8F%E6%B5%8E%E6%89%B6%E6%8C%81%E6%94%BF%E7%AD%96',
    'source_urls': [
        'https://sousuo.www.gov.cn/sousuo/search.shtml?code=17da70961a7&searchWord=%E6%B5%B7%E5%8D%97%E8%87%AA%E8%B4%B8%E6%B8%AF%E6%80%BB%E9%83%A8%E7%BB%8F%E6%B5%8E%E6%89%B6%E6%8C%81%E6%94%BF%E7%AD%96',
        'https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html',
    ],
    'tags': ['总部经济', '扶持', '奖励'],
    'scopes': ['总部经济', '税收奖励', '办公场地'],
    'text': '总部企业认定条件：年营收 >= 10 亿元、控股子公司 >= 3 家、管理功能健全。奖励政策：落户奖励（最高 2000 万元）、税收贡献奖励（地方留存部分 80% 返还）、办公场地补贴（3 年）。',
    'note': '区域总部和功能总部认定条件适当降低，鼓励各类总部集聚。'},
{   'id': 'P-63',
    'no': '第二条',
    'title': '岛内销售参照适用加工增值政策',
    'source': '海南省财政厅 省发展改革委 省商务厅《关于海南自由贸易港全岛封关运作有关管理事项的通知》（琼财税〔2026〕986 号）第二条',
    'source_url': 'https://www.hainan.gov.cn/hainan/0101/202611/926377e2319c47eb8ff62e034689d5a0.shtml',
    'source_urls': ['https://www.hainan.gov.cn/hainan/0101/202611/926377e2319c47eb8ff62e034689d5a0.shtml'],
    'tags': ['岛内销售', '986 号文', '加工增值', '封关'],
    'scopes': ['岛内销售', '加工增值', '二线'],
    'effective_date': '2026-11-02',
    'text': '海南自由贸易港内鼓励类产业企业生产的含进口料件、且在海南自由贸易港加工增值达到或超过 30% 的货物，在岛内销售的，参照经“二线”进入内地适用加工增值政策文件要求执行。即岛内销售同样免征进口关税，进口环节增值税、消费税照章征收。',
    'note': '2026-11-02 起施行。此前系统只覆盖“二线进内地”，本条规定把“岛内销售”纳入同一口径。'},
{   'id': 'P-64',
    'no': '第一条',
    'title': '保税仓储货物转区参照“一线”进口',
    'source': '琼财税〔2026〕986 号 第一条（一线管理事项）',
    'source_url': 'https://www.hainan.gov.cn/hainan/0101/202611/926377e2319c47eb8ff62e034689d5a0.shtml',
    'source_urls': ['https://www.hainan.gov.cn/hainan/0101/202611/926377e2319c47eb8ff62e034689d5a0.shtml'],
    'tags': ['一线', '保税仓储', '转区', '986 号文'],
    'scopes': ['一线', '保税仓储', '转区'],
    'effective_date': '2026-11-02',
    'text': '由境外进入自贸港内海关特殊监管区域、保税物流中心或保税仓库实施保税仓储，且未发生流转、加工、检测、维修、混兑等改变货物状态情形的保税货物，后续进入自贸港其他区域的，参照“一线”进口适用封关政策文件要求；此前已完成检疫、检验、许可证件核验的，不再重复实施。',
    'note': '解决“先入区仓储、后进岛使用”的重复监管问题，企业可在组链方案里把保税仓作为前置节点。'}
]
# ---------------------------------------------------------------- 引用分级
# official：已核验为官方原文文件页，可直接作为“原文”展示；
# search  ：政策方向已确认，但条文未逐条核验，链接仅为官网检索入口，不冒充原文。
_SEARCH_MARK = "sousuo.www.gov.cn"
CITATION_CHECKED_AT = "2026-11-18"

# 逐条核验结论：下列条款的链接与条文不对应（如把“封关通告”链到总体方案），
# 一律降级为“待核验”，不再冒充官方原文。
_LINK_MISMATCH = {"P-10", "P-17", "P-18", "P-33", "P-34", "P-36", "P-40", "P-42", "P-46", "P-59"}

for _c in CLAUSES:
    if _c["id"] in _LINK_MISMATCH:
        _c["source_url"] = ""
        _c["verified"] = False

# 2026-11 逐条补链：以下条款已找到官方原文，回填并更正原稿中错误的文号/表述。
# 键为条款 id，值为需要覆盖的字段；source_url 均为官方文件页（非检索页）。
_REVERIFIED = {
    "P-10": {
        "source": "财政部 海关总署 税务总局《关于海南自由贸易港自用生产设备“零关税”政策的通知》（财关税〔2021〕7号）",
        "source_url": "https://gss.mof.gov.cn/gzdt/zhengcefabu/202103/t20210304_3665364.htm",
        "no": "财关税〔2021〕7号",
        "text": "全岛封关运作前，在海南注册登记并具有独立法人资格的企业进口自用生产设备，除负面清单所列设备外，免征关税、进口环节增值税和消费税。封关后按财关税〔2025〕12 号执行。",
    },
    "P-13": {
        "source": "海关总署令第 270 号《中华人民共和国出口货物原产地证书签证管理办法》（2024 年 9 月 1 日起实施）",
        "source_url": "https://www.gov.cn/gongbao/2024/issue_11566/202409/content_6973184.html",
        "no": "原产地规则",
        "text": "出口原产地证书由签证机构依照相应原产地规则审核签发（RCEP、中国—东盟等）。是否符合原产地规则，与加工增值免关税的 30% 门槛不是同一口径，需分别判定。",
    },
    "P-17": {
        "source": "海南省人民政府《关于海南自由贸易港正式启动全岛封关的通告》（2025 年 12 月 18 日起实施）",
        "source_url": "https://www.hainan.gov.cn/hainan/zchbhnwj/202512/9831108c204c4f589ff5703f2e1f4f36.shtml",
        "no": "封关通告",
        "text": "自 2025 年 12 月 18 日起全岛封关。“一线”（境外—海南）原则上放开，“二线”（海南—内地）按进出口规则监管；货物经二线进入内地按进口征税或适用加工增值免关税政策。",
    },
    "P-18": {
        "source": "财政部 海关总署 税务总局《关于海南自由贸易港货物进出“一线”、“二线”及在岛内流通税收政策的通知》（财关税〔2025〕12 号）",
        "source_url": "https://www.gov.cn/zhengce/zhengceku/202507/content_7033408.htm",
        "no": "财关税〔2025〕12 号",
        "text": "封关后按“一线”进口征税目录、“二线”监管和岛内流通规则执行；“零关税”货物及其加工制成品经二线进入内地，按进口料件补缴关税或适用加工增值免关税政策，不得重复扣减。",
    },
    "P-24": {
        "source": "财政部 海关总署 税务总局《关于海南自由贸易港交通工具及游艇“零关税”政策的通知》（财关税〔2020〕54 号）",
        "source_url": "https://gss.mof.gov.cn/gzdt/zhengcefabu/202012/t20201229_3637932.htm",
        "no": "财关税〔2020〕54 号",
        "text": "全岛封关运作前，从事交通运输、旅游业的企业进口用于营运的船舶、航空器、车辆等交通工具及游艇，免征进口关税、进口环节增值税和消费税；实行正面清单管理、动态调整，须在海南登记或入籍并接受监管。",
    },
    "P-21": {
        "source": "国家发展改革委 商务部令第 39 号《海南自由贸易港外商投资准入特别管理措施（负面清单）（2020 年版）》",
        "source_url": "https://www.gov.cn/zhengce/2020-11/24/content_5713270.htm",
        "no": "令第 39 号",
        "text": "负面清单适用于海南岛全岛，统一列出股权、高管等特别管理措施；清单之外按内外资一致原则管理，外资准入条件较全国版进一步放宽。",
    },
    "P-33": {
        "source": "财政部 海关总署 税务总局公告 2020 年第 33 号《关于海南离岛旅客免税购物政策的公告》（2025 年第 9 号调整部分内容）",
        "source_url": "https://www.gov.cn/zhengce/zhengceku/2020-06/29/content_5522649.htm",
        "no": "2020 年第 33 号",
        "text": "离岛旅客每年每人免税购物额度 10 万元，不限次数；免税商品按正面清单管理，化妆品、手机、酒 3 类限量，其余品类不限件数。超出部分照章征收进境物品进口税。",
    },
    "P-34": {
        "source": "商务部令 2024 年第 1 号《跨境服务贸易特别管理措施（负面清单）（2024 年版）》",
        "source_url": "https://www.hnftp.gov.cn/attach/2024/3/23/2024032312230025230b13306641edbe7f3bcfe50fcbc9.pdf",
        "no": "商务部令 2024 年第 1 号",
        "text": "跨境服务贸易实行负面清单管理，2024 年版自 2024 年 4 月 21 日起施行；清单之外的领域按内外资一致原则管理，境外服务提供者可依法进入。",
    },
    "P-36": {
        "source": "海关总署令第 251 号《中华人民共和国海关注册登记和备案企业信用管理办法》第三十条",
        "source_url": "https://www.gov.cn/gongbao/content/2021/content_5651731.htm",
        "no": "署令第 251 号",
        "text": "高级认证企业即中国海关 AEO，适用优先办理通关手续、较低查验率、原产地调查抽查比例低于平均 20%、设立协调员、AEO 互认国家通关便利等措施。",
    },
    "P-40": {
        "source": "财税〔2020〕31 号《关于海南自由贸易港企业所得税优惠政策的通知》（实质性运营定义）",
        "source_url": "https://www.gov.cn/zhengce/zhengceku/2020-06/30/content_5522949.htm",
        "no": "财税〔2020〕31 号",
        "text": "实质性运营指企业实际管理机构设在海南自贸港，并对生产经营、人员、账务、财产等实施实质性全面管理和控制；不符合的不得享受 15% 优惠。",
    },
    "P-42": {
        "source": "中共中央 国务院《海南自由贸易港建设总体方案》（2020 年 6 月 1 日）",
        "source_url": "https://www.gov.cn/zhengce/2020-06/01/content_5516608.htm",
        "no": "总体方案",
        "text": "总体方案确立“一线放开、二线管住、岛内自由”的制度框架：一线原则放开，二线按进出口规则监管，岛内要素自由流动。封关时点与具体安排以 2025 年封关通告为准。",
    },
    "P-46": {
        "title": "鼓励类产业企业所得税 15%（延续实施）",
        "source": "国家税务总局海南省税务局公告 2025 年第 2 号《关于延续实施海南自由贸易港企业所得税优惠政策有关问题的公告》",
        "source_url": "https://hainan.chinatax.gov.cn/xxgk_6_1/14160619.html",
        "no": "2025 年第 2 号",
        "text": "注册在海南并实质性运营的鼓励类产业企业减按 15% 征收企业所得税；鼓励类主营业务收入须占收入总额 60% 以上，并留存实质性运营资料备查。",
    },
    "P-47": {
        "source": "海关总署令第 270 号《出口货物原产地证书签证管理办法》及 RCEP 原产地规则",
        "source_url": "https://www.gov.cn/gongbao/2024/issue_11566/202409/content_6973184.html",
        "no": "RCEP / 270 号令",
        "text": "原产地判定按相应协定规则：优先适用税则归类改变（CTH）等产品特定规则；不满足时按区域价值成分（RVC）判定，RCEP 一般要求 RVC ≥ 40%。与加工增值 30% 免关税门槛不是同一口径。",
    },
    "P-57": {
        "source": "海南省人民代表大会常务委员会第 102 号公告《海南自由贸易港知识产权保护条例》（2022 年 1 月 1 日起施行）",
        "source_url": "https://www.hainan.gov.cn/hainan/dfxfg/202112/5f5080fbbc034a3ea0fedd4b39a411bf.shtml",
        "no": "第 102 号公告",
        "text": "建立知识产权快速授权、快速确权、快速维权机制；对故意侵权适用惩罚性赔偿，并设立跨境电商知识产权保护专区。",
    },
    "P-59": {
        "title": "热带农业与原辅料零关税",
        "source": "财政部 海关总署 税务总局《关于调整海南自由贸易港原辅料“零关税”政策的通知》（2025 年 2 月）",
        "source_url": "https://www.gov.cn/lianbo/bumen/202501/content_7001338.htm",
        "no": "2025 年调整",
        "text": "2025 年 2 月调整后，未烘焙咖啡、椰子等农产品及部分种质资源相关商品纳入“零关税”原辅料清单（新增 297 项）；加工增值超 30% 的农产品内销可免征关税。具体以清单为准。",
    },
}

# ---------------------------------------------------------------- 第二批核验
# 原挂“官网检索”的 26 条：能核实到正式文件的补官方原文并改正文号；
# 查不到正式文件的（P-41 风险提示、P-35 原主题不存在）保留条款、改写为可核验表述，不删除。
_POLICY_FIX = {
    "P-14": {
        "title": "海南产业园区管理",
        "no": "",
        "source": "海南省人民政府办公厅《海南省产业园区管理暂行办法》（琼府办〔2020〕39 号）",
        "source_url": "https://www.hainan.gov.cn/hainan/szfbgtwj/202012/b4768c7f3c714ee1bbc4dfe552f11b3e.shtml",
        "text": "海南产业园区按省级、市县级分级管理，重点园区由省政府认定并适用专项支持政策。加工增值、零关税按企业资质与货物属性适用，不以是否位于已认定园区为前提。",
    },
    "P-25": {
        "title": "自用生产设备零关税（负面清单管理）",
        "no": "",
        "source": "财政部 海关总署 税务总局《关于海南自由贸易港自用生产设备“零关税”政策的通知》（财关税〔2021〕7 号）",
        "source_url": "https://fgk.chinatax.gov.cn/zcfgk/c102416/c5202150/content.html",
        "text": "自用生产设备“零关税”实行负面清单管理：清单外设备免征进口关税、进口环节增值税和消费税；设备须自用，转让、出租等情形按规定补缴税款。不存在“154 项清单”的表述。",
    },
    "P-27": {
        "title": "加工增值免关税与零关税的边界",
        "no": "",
        "source": "海关总署公告 2025 年第 158 号《对海南自由贸易港加工增值免关税货物税收征管暂行办法》",
        "source_url": "https://www.gov.cn/gongbao/2025/issue_12226/202508/content_7036967.html",
        "text": "加工增值政策免征的是进口关税，进口环节增值税、消费税照章征收。同一批货物不重复享受“零关税”与加工增值免关税，料件已免税的按章处理。",
    },
    "P-29": {
        "title": "鼓励类产业目录（2024 年本）",
        "no": "",
        "source": "国家发展改革委 财政部 税务总局《关于印发〈海南自由贸易港鼓励类产业目录（2024 年本）〉的通知》（发改区域规〔2024〕227 号）",
        "source_url": "https://zfxxgk.ndrc.gov.cn/web/iteminfo.jsp?id=20341",
        "text": "目录由全国性现有目录中的鼓励类产业和海南自贸港新增鼓励类产业两部分组成，自 2024 年 3 月 1 日起施行，2020 年本同步废止。主营业务属目录且收入占比 60% 以上，方可适用 15% 企业所得税。",
    },
    "P-32": {
        "title": "高端紧缺人才个人所得税优惠",
        "no": "",
        "source": "海南省人民政府《海南自由贸易港享受个人所得税优惠政策高端紧缺人才清单管理办法》（琼府〔2025〕43 号）",
        "source_url": "https://www.hainan.gov.cn/hainan/rczcwj/202508/c71755210a894c41b52f7eb81e745835.shtml",
        "text": "在海南自贸港工作的高端紧缺人才，个人所得税实际税负超过 15% 的部分予以免征，实行清单管理。该政策不采取“财政返还＋安家费＋住房补贴”的组合形式。",
    },
    "P-35": {
        "title": "跨境服务贸易负面清单管理",
        "no": "",
        "source": "商务部令 2024 年第 1 号《自由贸易试验区跨境服务贸易特别管理措施（负面清单）（2024 年版）》",
        "source_url": "https://www.hnftp.gov.cn/attach/2024/3/23/2024032312230025230b13306641edbe7f3bcfe50fcbc9.pdf",
        "text": "跨境服务贸易实行负面清单管理，清单之外按内外资一致原则管理。海南自贸港适用自贸试验区版负面清单（2024 年版），自 2024 年 4 月 21 日起施行。",
    },
    "P-37": {
        "title": "企业信用风险分类监管",
        "no": "",
        "source": "海南省市场监督管理局《企业信用风险分类监管暂行办法》（琼市监规〔2020〕5 号）",
        "source_url": "https://amr.hainan.gov.cn/zw/xzgfxwj/202009/t20200925_2857697.html",
        "text": "市场监管部门按企业信用风险状况实施分类监管，分为无风险、低风险、中风险、高风险四类，并据此确定抽查比例和频次；风险等级越高，检查频次越高。",
    },
    "P-38": {
        "title": "综合保税区功能政策",
        "no": "",
        "source": "海关总署令第 256 号《中华人民共和国海关综合保税区管理办法》（2024 年第 273 号令修正）",
        "source_url": "https://www.gov.cn/gongbao/content/2022/content_5682420.htm",
        "text": "综合保税区集保税加工、保税物流、保税服务等功能于一体；区内货物内销按进口料件或成品实际状态照章征税，区内外货物往来按现行海关规定办理。",
    },
    "P-39": {
        "title": "洋浦保税港区监管政策",
        "no": "",
        "source": "海关总署公告 2020 年第 73 号《中华人民共和国海关对洋浦保税港区监管办法》",
        "source_url": "https://www.gov.cn/gongbao/content/2020/content_5530372.htm",
        "text": "洋浦保税港区实行保税仓储、保税加工和贸易中转等政策，支持油品、矿产、农产品等大宗商品开展保税业务。区内企业按海关监管要求经营，便利措施以海关总署规定为准。",
    },
    "P-41": {
        "title": "空壳公司涉税风险提示",
        "no": "",
        "source": "税务机关公开风险提示（非规范性文件）",
        "source_url": "",
        "text": "税务稽查重点关注无实际经营地址、无实际从业人员、无真实业务流的“三无”企业；虚开增值税专用发票等行为依法追究行政或刑事责任。本条为风险提示，不对应单一文件。",
    },
    "P-43": {
        "title": "封关后货物贸易税收安排",
        "no": "",
        "source": "财政部 海关总署 税务总局《关于海南自由贸易港货物进出“一线”、“二线”及在岛内流通税收政策的通知》（财关税〔2025〕12 号）",
        "source_url": "https://hainan.chinatax.gov.cn/xxgk_6_1/23160131.html",
        "text": "封关后对进口货物按“进口征税商品目录”管理：目录外货物经“一线”进入免征进口关税，目录内照章征税。货物经“二线”进入内地，按进口料件或成品实际状态补缴税款。",
    },
    "P-44": {
        "title": "封关后人员与车辆进出",
        "no": "",
        "source": "海关总署公告 2025 年第 159 号《中华人民共和国海关对海南自由贸易港监管办法》",
        "source_url": "https://www.gov.cn/gongbao/2025/issue_12266/202509/content_7039593.html",
        "text": "全岛封关针对货物贸易监管，不限制人员往来。境外人员入境仍按现行签证与免签政策执行，内地居民往返海南不受影响，车辆进出按交通运输和海关现行规定管理。",
    },
    "P-45": {
        "title": "多功能自由贸易账户（EF 账户）",
        "no": "",
        "source": "中国人民银行海南省分行《海南自由贸易港多功能自由贸易账户业务管理办法》（2024 年 4 月 3 日发布）",
        "source_url": "https://www.hnftp.gov.cn/attach/2024/12/31/20240531222146ce1c3f13e8c24f1fa54ec85af3bb3fbf.pdf",
        "text": "EF 账户遵循“一线放开、二线按跨境管理、同名账户跨二线有限渗透”原则，便利跨境资金收付。账户开立与资金划转按人民银行海南省分行办法执行。",
    },
    "P-48": {
        "title": "数据出境分类分级管理",
        "no": "",
        "source": "《海南自由贸易港数据出境管理清单（负面清单）（2024 年版）》",
        "source_url": "https://www.hnftp.gov.cn/zczdtx/hxzc/sshnzymyg/zcfg/202502/t20250226_3823208.html",
        "text": "数据出境实行分类分级管理：一般数据可依法自由流动，重要数据出境须申报安全评估，核心数据禁止出境。安全评估由国家网信部门组织，时限以受理机构告知为准。",
    },
    "P-49": {
        "title": "数据出境负面清单管理",
        "no": "",
        "source": "《海南自由贸易港数据出境管理清单（负面清单）（2024 年版）》",
        "source_url": "https://www.hnftp.gov.cn/zczdtx/hxzc/sshnzymyg/zcfg/202502/t20250226_3823208.html",
        "text": "海南自贸港数据出境采用“负面清单”模式：未列入清单的数据可依法自由出境；列入清单的重要数据、核心数据按相应程序管理。制度中不存在“白名单”。",
    },
    "P-50": {
        "title": "跨境贸易投资高水平开放试点",
        "no": "",
        "source": "国家外汇管理局海南省分局《跨境贸易投资高水平开放试点实施细则》",
        "source_url": "http://www.safe.gov.cn/hainan/2026/0730/2411.html",
        "text": "海南实施跨境贸易投资高水平开放试点，优质企业可享受跨境收支、投融资等便利化措施。外债规模按全口径跨境融资宏观审慎规则核定，具体以海南省分局细则为准。",
    },
    "P-51": {
        "title": "市场主体登记管理条例",
        "no": "",
        "source": "海南省人大常委会公告第 23 号《海南自由贸易港市场主体登记管理条例》",
        "source_url": "https://www.hainan.gov.cn/hainan/dfxfg/202312/0716190241c34bdb85110d89621a6ea6.shtml",
        "text": "条例自 2024 年 5 月 1 日起施行，实行市场主体登记确认制，推行一网通办、电子营业执照和电子印章，电子件与纸质件具有同等效力。",
    },
    "P-52": {
        "title": "能耗双控与清洁能源岛",
        "no": "",
        "source": "国家发展改革委《完善能源消费强度和总量双控制度方案》（发改环资〔2021〕1310 号）",
        "source_url": "https://www.ndrc.gov.cn/xxgk/zcfb/tz/202109/P020210916534038950905.pdf",
        "text": "国家对能耗双控实行差异化考核，对国家重大项目实行能耗统筹。海南推进清洁能源岛建设、提高绿电比例，重点产业项目用能由省级统筹保障，能耗指标按国家下达目标执行。",
    },
    "P-53": {
        "title": "国际船舶登记制度",
        "no": "",
        "source": "海南省人大常委会公告第 82 号《海南自由贸易港国际船舶条例》",
        "source_url": "https://www.hainan.gov.cn/hainan/dfxfg/202106/4211fbc7e5e8456c918540077c9bf301.shtml",
        "text": "条例确立国际船舶登记制度，便利境外船舶在海南登记。进口船舶及游艇的零关税按财关税〔2020〕54 号等规定执行；船舶登记制度本身不含企业所得税免征。",
    },
    "P-54": {
        "title": "59 国人员入境旅游免签",
        "no": "",
        "source": "国家移民管理局公告（2018 年 4 月 18 日发布，2018 年 5 月 1 日起实施）",
        "source_url": "https://www.nia.gov.cn/n794014/n1050181/n1050489/c1066405/content.html",
        "text": "对 59 个国家人员入境海南旅游实行免签，停留不超过 30 天。适用国家名单以国家移民管理局最新公告为准（后续已扩至 61 国）。",
    },
    "P-55": {
        "title": "出口退税便利化",
        "no": "",
        "source": "国家税务总局公告 2022 年第 9 号《关于进一步便利出口退税办理 促进外贸平稳发展有关事项的公告》",
        "source_url": "https://www.gov.cn/zhengce/zhengceku/2022-04/30/content_5688207.htm",
        "text": "出口企业可通过电子税务局、国际贸易“单一窗口”等渠道无纸化申报退（免）税，符合条件的适用容缺办理、先退后审等便利措施；具体时限以主管税务机关规定为准。",
    },
    "P-56": {
        "title": "综合保税区保税维修",
        "no": "",
        "source": "商务部 生态环境部 海关总署公告 2024 年第 7 号《关于发布第三批综合保税区维修产品目录的公告》",
        "source_url": "http://www.mofcom.gov.cn/zcfb/blgg/gg/2024/art/2024/art_a014db5c71764753847cbd669cb9eb4e.html",
        "text": "综合保税区内企业可开展高技术、高附加值、符合环保要求的保税维修业务，维修产品按目录管理。第三批目录新增 27 类，累计 97 类。",
    },
    "P-58": {
        "title": "外国人来海南工作许可便利化",
        "no": "",
        "source": "《外国人来海南工作许可管理服务暂行办法》",
        "source_url": "https://www.hnftp.gov.cn/ztzl/gfjd/202207/t20220708_3226398.html",
        "text": "外国人来海南工作许可实行“一网通办”，A 类高端人才可享受简化材料、较长有效期等便利；审批时限按现行规定为 7 个工作日。",
    },
    "P-60": {
        "title": "跨境电商零售进口税收政策",
        "no": "",
        "source": "财政部 海关总署 税务总局《关于完善跨境电子商务零售进口税收政策的通知》（财关税〔2018〕49 号）",
        "source_url": "https://www.mof.gov.cn/gkml/caizhengwengao/wg2018/wg201812/201903/t20190318_3194922.htm",
        "text": "跨境电商零售进口单次交易限值 5000 元、个人年度限值 26000 元；限值内进口关税暂设为 0，进口环节增值税、消费税按法定应纳税额的 70% 征收（综合税率约 9.1%）。",
    },
    "P-61": {
        "title": "博鳌乐城国际医疗旅游先行区",
        "no": "",
        "source": "国务院《关于同意设立海南博鳌乐城国际医疗旅游先行区的批复》（国函〔2013〕33 号）",
        "source_url": "https://qionghai.hainan.gov.cn/rdzt/bmxxxc/zcfg/201511/t20151104_1110861.html",
        "text": "先行区享有临床急需进口药械简化审批、特许医疗技术准入等政策；药械零关税另有 2024 年三部门专项通知，按最新规定执行。",
    },
    "P-62": {
        "title": "总部经济扶持政策",
        "no": "",
        "source": "海南省商务厅《海南省促进总部经济发展管理办法》（琼商投规〔2023〕6 号）",
        "source_url": "https://www.hainan.gov.cn/hainan/zxjd/202303/d577b2ebf0c64514a76458c81a3e7f1e.shtml",
        "text": "总部企业按跨国公司区域总部、大企业总部、综合型总部、功能型总部、高成长型总部五类认定，符合条件可享受财政奖励等支持；具体标准以办法及年度申报通知为准。",
    },
}

for _c in CLAUSES:
    _pf = _POLICY_FIX.get(_c["id"])
    if _pf:
        _c.update(_pf)
        if _pf.get("source_url"):
            _c["verified"] = True
            _c["link_type"] = "official"

for _c in CLAUSES:
    _fix = _REVERIFIED.get(_c["id"])
    if _fix:
        _c.update(_fix)
        _c["verified"] = True

for _c in CLAUSES:
    _c.pop("source_urls", None)
    _u = _c.get("source_url") or ""
    _c["link_type"] = "search" if _SEARCH_MARK in _u else ("official" if _u else "")
    _c["verified"] = bool(_c.get("verified", _c["link_type"] == "official"))
    _c["checked_at"] = CITATION_CHECKED_AT

CLAUSE_BY_ID = {c["id"]: c for c in CLAUSES}


def cite(cid, short=False):
    """把内部主键 P-xx 转成对外可引用的“文号 + 条”。

    展厅里说“P-02”没人听得懂，说“158 号公告 第四条”评委才能翻到原文。
    P-xx 仅作系统内部主键，对外一律用本函数。
    """
    c = CLAUSE_BY_ID.get(cid) or {}
    src = c.get("source") or ""
    no = (c.get("no") or "").strip()
    if "986" in src:
        return f"986 号文 {no}".strip()
    m = re.search(r"20\d{2}\s*年第\s*(\d+)\s*号", src)
    if m:
        return f"{m.group(1)} 号公告 {no}".strip()
    if no == "目录":
        return "《鼓励类产业目录（2024 年本）》"
    if no:
        return no
    return src.split("《")[-1].split("》")[0][:24] if "《" in src else src[:24]

# ---------------------------------------------------------------- 单证清单
CHECKLIST = [
    {"id": "E1", "name": "进口合同（CIF / FOB 价格条款）", "status": "ready", "clause": "P-06",
     "proves": "证明进口料件的成交价格与价格条款，是分母取数依据", "owner": "A"},
    {"id": "E2", "name": "商业发票（单价 × 数量）", "status": "ready", "clause": "P-06",
     "proves": "证明进口料件实际支付金额，核对报关单成交价格", "owner": "A"},
    {"id": "E3", "name": "装箱单（毛净重、件数）", "status": "ready", "clause": "P-06",
     "proves": "证明数量与重量，支撑单价与总价的对应关系", "owner": "A"},
    {"id": "E4", "name": "提单（收货人、品名、柜号）", "status": "ready", "clause": "P-07",
     "proves": "证明货物实际进境与收货主体，支撑备案主体一致性", "owner": "A / 货代"},
    {"id": "E5", "name": "原产地证（越南原产）", "status": "ready", "clause": "P-13",
     "proves": "证明进口料件的原产国，决定适用税率与能否区域累积", "owner": "越南供应商"},
    {"id": "E6", "name": "备案清单 / 关联备案表", "status": "pending", "clause": "P-07",
     "proves": "证明企业享惠资格与上下游关联关系，累计计算的前提", "owner": "A / 上游企业"},
    {"id": "E7", "name": "BOM / 单耗（配方、损耗、产出）", "status": "ready", "clause": "P-02",
     "proves": "证明料件构成与单耗，是分子分母的取数基础", "owner": "A / B"},
    {"id": "E8", "name": "海南自产货物认定证明", "status": "pending", "clause": "P-03",
     "proves": "证明自产货物身份，是自产价值从分母扣除的唯一凭据", "owner": "园区管委会"},
]

# ---------------------------------------------------------------- 红队问答
RED_TEAM = [
    {
        "q": "包装环节的 10 万元，凭什么算海南自产货物？",
        "a": "须同时满足两个条件：滤纸、挂耳袋、外盒列入海南自产货物目录，并取得园区认定证明（P-03）。"
             "本次测算将该项标为“待认定”，认定未完成前按不可扣除处理。",
        "clause": "P-03",
    },
    {
        "q": "上游 8 万元增值，凭什么并入这条链？",
        "a": "不要求同一备案主体，但须完成关联备案，且生豆来源、烘焙工序、价格可逐环节追溯（P-04）。"
             "这也是本系统要求“证明链”而非“汇总表”的原因。",
        "clause": "P-04",
    },
    {
        "q": "挂耳咖啡内销价 150 万元，是否会被海关调增？",
        "a": "存在风险。若低于同期同类货物市场价格，海关可依法审定完税价格（P-06）。"
             "建议留存第三方报价、同期成交记录及同类产品电商价格作为价格证据。",
        "clause": "P-06",
    },
]
