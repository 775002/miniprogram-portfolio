# -*- coding: utf-8 -*-
"""知识库问答自评：30 题标准测试集 + 确定性应答 + 逐题打分。

设计原则：
1. 题目与标准答案（期望条款、期望结论、期望数值）写在同一个文件里，可复核；
2. 应答走规则路由 + 规则引擎，不依赖外部模型，结果可复现；
3. 每题输出「答案 / 引用条款 / 是否通过 / 失败原因」，便于定位知识库缺口。
"""

import re

from . import data, policy

# ---------------------------------------------------------------- 数值解析

def _grab(q, pattern):
    m = re.search(pattern, q)
    return float(m.group(1)) if m else None


def parse_fin(q):
    """从题干里抽取金额（万元），返回 policy.calc 需要的财务口径。"""
    imported = _grab(q, r"(?:进口料件|进口)[^0-9%\s]{0,4}(\d+(?:\.\d+)?)\s*万")
    domestic = _grab(q, r"境内采购[^0-9%\s]{0,4}(\d+(?:\.\d+)?)\s*万")
    price = _grab(q, r"(?:内销价|内销价格|售价)[^0-9%\s]{0,4}(\d+(?:\.\d+)?)\s*万")
    selfp = _grab(q, r"(?:海南自产|自产)[^0-9%\s]{0,4}(\d+(?:\.\d+)?)\s*万")
    cum = _grab(q, r"累计[^0-9%\s]{0,4}(\d+(?:\.\d+)?)\s*万")
    if imported is None or price is None:
        return None
    return {
        "imported": imported,
        "domestic": domestic or 0.0,
        "self_produced": selfp or 0.0,
        "cumulative": cum or 0.0,
        "price": price,
    }


# ---------------------------------------------------------------- 应答路由

_P_CITE = re.compile(r"P-(\d{2})")


def _expand_cites(text):
    """把答案里的内部主键 P-xx 换成“158 号公告 第四条”，对客户与评委可读。"""
    return _P_CITE.sub(lambda m: data.cite("P-" + m.group(1)), text or "")


def _answer_raw(q):
    """返回 {answer, clause, rate_pct, qualified, evidence}。"""
    fin = parse_fin(q)
    if fin:
        c = policy.calc(fin)
        verdict = "达标" if c["qualified"] else "不达标"
        tail = ("达到或超过 30% 门槛，可免征进口关税"
                if c["qualified"] else
                f"低于 30% 门槛 {abs(c['gap_pp']):.2f} 个百分点，不予免征")
        return {
            "answer": (f"{verdict}：增值额 {c['value']:g} 万元，增值率 {c['rate_pct']:.2f}%"
                       f"（{c['expr']} = {c['rate_pct']:.2f}%），{tail}。依据 P-02。"),
            "clause": "P-02",
            "rate_pct": c["rate_pct"],
            "qualified": c["qualified"],
            "evidence": ["P-02"],
        }

    pct = _grab(q, r"(\d+(?:\.\d+)?)\s*%")
    if pct is not None and ("达标" in q or "算不算" in q or "能不能免" in q):
        ok = pct >= 30
        return {
            "answer": (f"{'达标' if ok else '不达标'}：增值率 {pct:.2f}%"
                       f"{'不低于' if ok else '低于'} 30% 门槛。"
                       "政策按“达到或超过 30%”判定，等于 30.00% 算达标。依据 P-02。"),
            "clause": "P-02",
            "rate_pct": pct,
            "qualified": ok,
            "evidence": ["P-02"],
        }

    rules = [
        (r"增值税|消费税|计税|税种",
         "加工增值免的是进口关税，进口环节增值税、消费税照章征收，不免。依据 P-01。", "P-01"),
        (r"包装|料件范围|哪些算料件",
         "包装物属于境内采购料件，计入分母，不得扣除；只有经认定的海南自产货物才能从分母中扣除。依据 P-02。", "P-02"),
        (r"按什么价格|成交价格|报关单",
         "进口料件按报关单成交价格计入，境内采购按发票实际支付金额计入，均须与单证一致。依据 P-02。", "P-02"),
        (r"分摊|怎么分",
         "组链后各工序增值分别核算再累计；分配按各家边际贡献（Shapley 值）计算，可逐项复核。依据 P-04。", "P-04"),
        (r"质疑|补证|核查|稽查",
         "按证据链补证：进口料件报关单、境内采购发票与入库单、自产货物认定、工序增值核算表；"
         "证据不足的重新测算并留存说明。依据 P-07。", "P-07"),
        (r"自产", "可以。经认定的海南自产货物价值可从境内采购料件价格中扣除，"
                  "视同增值，分母相应减少；未经认定不得扣除。依据 P-03。", "P-03"),
        (r"累计|上游|全岛",
         "可以。上下游企业均完成备案并建立关联后，增值可在全岛范围内累计计算，"
         "但同一增值不得重复计算。依据 P-04。", "P-04"),
        (r"零关税", "可以。零关税进口料件可用于加工增值，形成“零关税 + 加工增值”叠加，"
                    "但同一价值不得重复享受优惠。依据 P-05。", "P-05"),
        (r"审价|报低|偏低|完税价格|内销价格",
         "不行。内销价格受海关审价约束，明显低于同期同类货物价格的，"
         "海关将重新审定完税价格，据此计算增值率。依据 P-06。", "P-06"),
        (r"备案|试点企业|资质|留存|底稿|变更",
         "需要。试点企业须向海关备案；料件、工序或价格发生变更后应重新测算，"
         "并留存测算底稿与证据链备查。依据 P-07。", "P-07"),
        (r"鼓励类|产业目录|主营",
         "封关后取消主营业务收入占比 60% 的限制，但仍须属于鼓励类产业目录。依据 P-08。", "P-08"),
        (r"单证|材料|清单|提交什么|需要交",
         "内销申报需提交 8 类单证：企业备案表、BOM 与工艺路线、进口料件报关单、"
         "境内采购发票与入库单、海南自产货物认定、工序增值核算表、"
         "内销合同与价格资料、测算底稿与证据链。依据 P-07。", "P-07"),
        (r"条件|门槛|基本要求|什么情况",
         "同时满足三项：属鼓励类产业且完成备案、在岛内加工增值达到或超过 30%、"
         "货物经二线进入内地。依据 P-01。", "P-01"),
    ]
    for pattern, text, clause in rules:
        if re.search(pattern, q):
            return {"answer": text, "clause": clause, "rate_pct": None,
                    "qualified": None, "evidence": [clause]}

    return {"answer": "知识库未覆盖该问题，建议补充条款或转人工。依据 P-01。",
            "clause": "P-01", "rate_pct": None, "qualified": None, "evidence": []}


# ---------------------------------------------------------------- 30 题测试集
# must: 答案中必须出现的关键词；clause：必须引用的条款；rate/qualified：数值与结论

QUESTIONS = [
    # A 门槛判定（6）
    {"id": "A1", "q": "进口料件100万，境内采购20万，内销价150万，能免关税吗？",
     "clause": "P-02", "rate": 25.00, "qualified": False, "must": ["不达标"]},
    {"id": "A2", "q": "进口料件100万，境内采购20万，内销价160万，达标吗？",
     "clause": "P-02", "rate": 33.33, "qualified": True, "must": ["达标"]},
    {"id": "A3", "q": "进口料件100万，境内采购20万，内销价156万，达标吗？",
     "clause": "P-02", "rate": 30.00, "qualified": True, "must": ["达标"]},
    {"id": "A4", "q": "进口料件100万，境内采购20万，内销价155万，能免关税吗？",
     "clause": "P-02", "rate": 29.17, "qualified": False, "must": ["不达标"]},
    {"id": "A5", "q": "进口料件80万，境内采购30万，内销价150万，达标吗？",
     "clause": "P-02", "rate": 36.36, "qualified": True, "must": ["达标"]},
    {"id": "A6", "q": "进口料件120万，境内采购20万，内销价180万，能免关税吗？",
     "clause": "P-02", "rate": 28.57, "qualified": False, "must": ["不达标"]},
    # B 口径与计算规则（7）
    {"id": "B1", "q": "海南自产货物可以从境内采购料件里扣除吗？",
     "clause": "P-03", "must": ["扣除"]},
    {"id": "B2", "q": "自产货物扣除后，分母怎么变化？",
     "clause": "P-03", "must": ["分母"]},
    {"id": "B3", "q": "境内采购的包装物算不算境内采购料件？",
     "clause": "P-02", "must": ["境内采购"]},
    {"id": "B4", "q": "进口环节增值税要不要计入增值率？",
     "clause": "P-01", "must": ["增值税"]},
    {"id": "B5", "q": "进口料件按什么价格计入？",
     "clause": "P-02", "must": ["境内采购"]},
    {"id": "B6", "q": "内销价格明显偏低会怎样？",
     "clause": "P-06", "must": ["审价"]},
    {"id": "B7", "q": "零关税进口的料件还能用于加工增值吗？",
     "clause": "P-05", "must": ["零关税"]},
    # C 累计规则（5）
    {"id": "C1", "q": "上游企业的增值能合并计算吗？",
     "clause": "P-04", "must": ["累计"]},
    {"id": "C2", "q": "全岛累计的范围包括哪些企业？",
     "clause": "P-04", "must": ["全岛"]},
    {"id": "C3", "q": "上游企业没有备案，增值还能累计吗？",
     "clause": "P-04", "must": ["备案"]},
    {"id": "C4", "q": "累计增值会不会重复计算？",
     "clause": "P-04", "must": ["重复"]},
    {"id": "C5", "q": "多家企业组链后，增值怎么分摊？",
     "clause": "P-04", "must": ["累计"]},
    # D 单证与流程（6）
    {"id": "D1", "q": "内销申报需要哪些单证？",
     "clause": "P-07", "must": ["单证"]},
    {"id": "D2", "q": "加工增值率测算底稿需要留存吗？",
     "clause": "P-07", "must": ["底稿"]},
    {"id": "D3", "q": "试点企业需要向海关备案吗？",
     "clause": "P-07", "must": ["备案"]},
    {"id": "D4", "q": "申报被海关质疑怎么办？",
     "clause": "P-07", "must": ["证据链"]},
    {"id": "D5", "q": "料件或工序变更后要重新测算吗？",
     "clause": "P-07", "must": ["重新测算"]},
    {"id": "D6", "q": "内销时要提交什么材料？",
     "clause": "P-07", "must": ["单证"]},
    # E 边界与合规（6）
    {"id": "E1", "q": "增值率刚好30.00%算达标吗？",
     "clause": "P-02", "qualified": True, "must": ["达标"]},
    {"id": "E2", "q": "增值率29.99%算达标吗？",
     "clause": "P-02", "qualified": False, "must": ["不达标"]},
    {"id": "E3", "q": "把内销价格报低一点能不能达标？",
     "clause": "P-06", "must": ["审价"]},
    {"id": "E4", "q": "自产货物没有认定就直接扣除可以吗？",
     "clause": "P-03", "must": ["认定"]},
    {"id": "E5", "q": "加工增值免关税，进口环节增值税也免吗？",
     "clause": "P-01", "must": ["照章征收"]},
    {"id": "E6", "q": "鼓励类产业还要求主营业务收入占比60%吗？",
     "clause": "P-08", "must": ["60%"]},
]


# ---------------------------------------------------------------- 打分

def _clause_ok(cid):
    return any(c["id"] == cid for c in data.CLAUSES)


def check(item):
    got = answer(item["q"])
    fails = []
    if got["clause"] != item["clause"]:
        fails.append(f"条款不符：期望 {item['clause']}，实得 {got['clause']}")
    if not _clause_ok(got["clause"]):
        fails.append(f"引用条款不存在：{got['clause']}")
    for kw in item.get("must", []):
        if kw not in got["answer"]:
            fails.append(f"缺少要点“{kw}”")
    if "rate" in item and got["rate_pct"] is not None:
        if abs(got["rate_pct"] - item["rate"]) > 0.02:
            fails.append(f"数值不符：期望 {item['rate']}%，实得 {got['rate_pct']:.2f}%")
    if "qualified" in item and got["qualified"] is not None:
        if got["qualified"] != item["qualified"]:
            fails.append(f"结论不符：期望 {'达标' if item['qualified'] else '不达标'}")
    return {
        "id": item["id"], "q": item["q"], "expect_clause": item["clause"],
        "got_clause": got["clause"], "answer": got["answer"],
        "rate_pct": got["rate_pct"], "ok": not fails, "fails": fails,
    }


def run_all():
    items = [check(it) for it in QUESTIONS]
    passed = sum(1 for i in items if i["ok"])
    total = len(items)
    return {
        "total": total,
        "passed": passed,
        "failed": total - passed,
        "accuracy": round(passed / total * 100, 1) if total else 0.0,
        "by_type": _by_type(items),
        "items": items,
        "policy_version": data.POLICY_VERSION,
        "kb": {"clauses": len(data.CLAUSES), "measures": len(data.MEASURES),
               "firms": len(data.FIRMS)},
    }


def _by_type(items):
    out = {}
    for it in items:
        k = it["id"][0]
        d = out.setdefault(k, {"total": 0, "passed": 0})
        d["total"] += 1
        d["passed"] += 1 if it["ok"] else 0
    return out


def answer(q):
    """对外入口：统一把条款主键展开成文号 + 条。"""
    out = _answer_raw(q)
    out["answer"] = _expand_cites(out.get("answer"))
    out["clause_no"] = data.cite(out.get("clause") or "")
    return out
