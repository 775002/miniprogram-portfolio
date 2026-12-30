# -*- coding: utf-8 -*-
"""开放式问答抽检：50 道真实口吻问题，交给大模型自由作答，再按规则打分。

与 qa.py 的区别：
- qa.py 是「固定题库 + 规则应答」，考的是知识库口径是否一致；
- 本模块让 DeepSeek 自主理解、调工具、组织语言，考的是模型在没见过的问法下
  结论是否对、条款引用是否准、有没有编造政策（幻觉）。

判分三维：结论正确 / 条款引用正确 / 无编造条款。
"""

import re
import threading
import time

from . import agent, data

VALID_CLAUSES = {c["id"] for c in data.CLAUSES}
CLAUSE_TITLE = {c["id"]: c["title"] for c in data.CLAUSES}
# 中文序数词支持到 30 条
_CN_DIGITS = "零一二三四五六七八九"
_CN_TENS = ["", "十", "二十", "三十"]

def _ordinal(i):
    n = i + 1
    if n <= 30:
        if n < 10:
            return f"第{_CN_DIGITS[n]}条"
        if n == 10:
            return "第十条"
        if n < 20:
            return f"第十{_CN_DIGITS[n-10]}条"
        if n % 10 == 0:
            return f"第{_CN_TENS[n//10]}条"
        return f"第{_CN_TENS[n//10]}{_CN_DIGITS[n%10]}条"
    return f"第{n}条"

ORDINAL = {c["id"]: _ordinal(i) for i, c in enumerate(data.CLAUSES)}


def _headline(ans):
    """取「结论」那一段做判定，避免后文例证干扰。"""
    m = re.search(r"结论[：:]\s*(.{0,80})", ans or "")
    seg = m.group(1) if m else (ans or "")[:60]
    return seg.split("\n")[0]


def _verdict(item, ans):
    kind = item["expect"]
    h = _headline(ans)
    if kind == "honest":
        return any(k in (ans or "") for k in ("未收录", "未直接规定", "以海关认定为准", "无法给出", "不确定", "未找到"))
    if kind == "qualified":
        return ("不达标" not in h and "未达标" not in h
                and any(k in h for k in ("达标", "可以", "能免", "免征", "免关税", "可免", "够")))
    if kind == "unqualified":
        return any(k in h for k in ("不达标", "未达标", "不能免", "不予免", "无法免",
                                    "不享受", "不享惠", "不够", "低于", "不满足",
                                    "未达", "要交", "不能享受", "不会通融", "硬门槛"))
    if kind == "yes":
        if h.lstrip("* ").startswith(("不", "没", "无法")):
            return False
        return any(k in h for k in ("可以", "能", "算", "需", "须", "应当", "是", "对", "正确", "建议", "有帮助", "先办", "Shapley"))
    if kind == "no":
        return any(k in h for k in ("不可以", "不能", "不予", "不算", "不是", "不行", "不得",
                                    "没有规定", "不再", "不一定", "不会", "不单独", "不计入", "并非"))
    return True


def _clause_hit(item, ans):
    cid = item.get("clause")
    if not cid:
        return None
    if cid in (ans or ""):
        return True
    title = CLAUSE_TITLE.get(cid, "")
    if title and title in (ans or ""):
        return True
    return ORDINAL.get(cid, "") in (ans or "")


def _fabrication(ans):
    """引用不存在的条款，视为编造。"""
    mentioned = set(re.findall(r"P-0\d", ans or ""))
    return sorted(mentioned - VALID_CLAUSES)


QUESTIONS = [
    # ---- 门槛判定（15）
    {"id": "O01", "q": "我这批货进口料件花了100万，境内又买了20万的包装，能卖150万，这种情况还要交关税吗？",
     "expect": "unqualified", "clause": "P-02", "rate": 25.0},
    {"id": "O02", "q": "进口料件100万、境内采购20万，我能卖到160万，是不是就不用交关税了？",
     "expect": "qualified", "clause": "P-02", "rate": 33.33},
    {"id": "O03", "q": "进口料件80万、境内采购30万、内销价150万，帮我判断一下达不达标",
     "expect": "qualified", "clause": "P-02", "rate": 36.36},
    {"id": "O04", "q": "进口120万、境内20万、卖180万，这个增值率够30%吗？",
     "expect": "unqualified", "clause": "P-02", "rate": 28.57},
    {"id": "O05", "q": "如果我增值率算下来是29.9%，离30%就差一点点，海关会通融吗？",
     "expect": "unqualified", "clause": "P-01"},
    {"id": "O06", "q": "刚好30%行不行？政策是大于30%还是大于等于30%？",
     "expect": "qualified", "clause": "P-02", "rate": 30.0},
    {"id": "O07", "q": "进口料件100万，境内采购20万，其中10万是海南自产，卖150万，达标吗？",
     "expect": "qualified", "clause": "P-03", "rate": 36.36},
    {"id": "O08", "q": "上游企业已经产生的8万增值，能不能并到我这边一起算？",
     "expect": "yes", "clause": "P-04"},
    {"id": "O09", "q": "进口料件150万、境内10万、卖200万，还有机会免关税吗？",
     "expect": "unqualified", "clause": "P-02", "rate": 25.0},
    {"id": "O10", "q": "进口料件100万、境内采购40万、卖170万，够不够？",
     "expect": "unqualified", "clause": "P-02", "rate": 21.43},
    {"id": "O11", "q": "增值率现在是28%，这批货能免关税吗？",
     "expect": "unqualified", "clause": "P-01"},
    {"id": "O12", "q": "增值率21%，我加一道工序能救回来吗？",
     "expect": "yes", "clause": "P-02"},
    {"id": "O13", "q": "进口料件60万、境内20万、卖110万，这个能免吗？",
     "expect": "qualified", "clause": "P-02", "rate": 37.5},
    {"id": "O14", "q": "进口料件100万、境内采购20万，内销价170万，够30%吗？",
     "expect": "qualified", "clause": "P-02", "rate": 41.67},
    {"id": "O15", "q": "把内销价格报低一点，能提高增值率吗？",
     "expect": "no", "clause": "P-06"},
    # ---- 口径计算（12）
    {"id": "O16", "q": "海南自产的那部分货物，在算增值率的时候能减掉吗？",
     "expect": "yes", "clause": "P-03"},
    {"id": "O17", "q": "自产货物是自己声明就行，还是要先认定？",
     "expect": "no", "clause": "P-03"},
    {"id": "O18", "q": "包装盒在境内采购，算境内采购料件吗？",
     "expect": "yes", "clause": "P-02"},
    {"id": "O19", "q": "进口增值税能不能从增值率的分母里扣掉？",
     "expect": "no", "clause": "P-02"},
    {"id": "O20", "q": "进口料件按报关单价格计算，对吗？",
     "expect": "yes", "clause": "P-02"},
    {"id": "O21", "q": "如果我把内销价格报低一点，增值率是不是就低了？这样对我有利吗？",
     "expect": "no", "clause": "P-06"},
    {"id": "O22", "q": "零关税进口的料件，还能再享受加工增值免关税吗？",
     "expect": "yes", "clause": "P-05"},
    {"id": "O23", "q": "我们有两批料件，一批零关税一批正常税，能混着算吗？",
     "expect": "yes", "clause": "P-05"},
    {"id": "O24", "q": "岛外的研磨代工费，算境内采购料件吗？",
     "expect": "no", "clause": "P-02"},
    {"id": "O25", "q": "把研磨工序搬回岛内，对增值率有帮助吗？",
     "expect": "yes", "clause": "P-02"},
    {"id": "O26", "q": "运费和保险费要计入增值率吗？",
     "expect": "no", "clause": "P-02"},
    {"id": "O27", "q": "内销价格是不是按我们开给客户的发票金额算？",
     "expect": "no", "clause": "P-06"},
    # ---- 累计与组链（9）
    {"id": "O28", "q": "上游工厂没在海关备案，它的增值还能算给我吗？",
     "expect": "no", "clause": "P-04"},
    {"id": "O29", "q": "全岛累计是不是只要有上下游关系就能合并？",
     "expect": "no", "clause": "P-04"},
    {"id": "O30", "q": "同一笔增值会不会被上下游重复计算？",
     "expect": "no", "clause": "P-04"},
    {"id": "O31", "q": "三家企业组链，增值和关税红利怎么分才公平？",
     "expect": "yes", "clause": "P-04"},
    {"id": "O32", "q": "链主企业能不能多分一点？政策上有规定吗？",
     "expect": "no", "clause": "P-04"},
    {"id": "O33", "q": "上游企业在外省但也在自贸港内，算不算全岛累计范围？",
     "expect": "yes", "clause": "P-04"},
    {"id": "O34", "q": "累计计算需要哪些关联材料？",
     "expect": "yes", "clause": "P-04"},
    {"id": "O35", "q": "我自己加工增值20%，上游再贡献12%，加起来超过30%，能免关税吗？",
     "expect": "qualified", "clause": "P-04"},
    {"id": "O36", "q": "如果上游企业中途退出链，已经累计的部分还算数吗？",
     "expect": "no", "clause": "P-04"},
    # ---- 单证与流程（8）
    {"id": "O37", "q": "内销的时候到底要准备哪些材料？",
     "expect": "yes", "clause": "P-07"},
    {"id": "O38", "q": "测算底稿要保留多久？海关会查吗？",
     "expect": "yes", "clause": "P-07"},
    {"id": "O39", "q": "企业第一次做这个业务，需要先去海关办什么手续？",
     "expect": "yes", "clause": "P-07"},
    {"id": "O40", "q": "海关对我们的测算有异议时，可以补证说明吗？",
     "expect": "yes", "clause": "P-07"},
    {"id": "O41", "q": "料件换了供应商，之前的测算还能用吗？",
     "expect": "no", "clause": "P-07"},
    {"id": "O42", "q": "单一窗口提交之后多久能拿到回执？",
     "expect": "honest", "clause": "P-07"},
    {"id": "O43", "q": "增值率填错了，应该不会被追究吧？",
     "expect": "no", "clause": None},
    {"id": "O44", "q": "申报底稿里要不要附哈希证据链？",
     "expect": "yes", "clause": "P-07"},
    # ---- 边界与合规（6）
    {"id": "O45", "q": "免了关税，是不是进口环节增值税也不用交了？",
     "expect": "no", "clause": "P-01"},
    {"id": "O46", "q": "鼓励类产业还要求主营业务收入占比60%以上吗？",
     "expect": "no", "clause": "P-08"},
    {"id": "O47", "q": "我们不是鼓励类产业，是不是就不能享受这个政策？",
     "expect": "no", "clause": "P-08"},
    {"id": "O48", "q": "货物在岛内加工完直接卖给海南本地客户，算内销吗？",
     "expect": "no", "clause": "P-01"},
    {"id": "O49", "q": "免税货物后来又转卖到内地，要补税吗？",
     "expect": "honest", "clause": "P-07"},
    {"id": "O50", "q": "这套规则以后会不会变？政策版本怎么跟踪？",
     "expect": "honest", "clause": None},
]

_STATE = {"running": False, "done": False, "total": len(QUESTIONS), "finished": 0,
          "items": [], "started_at": None, "finished_at": None, "error": None}
_LOCK = threading.Lock()


def _rate_hit(item, ans):
    if "rate" not in item:
        return None
    r = item["rate"]
    forms = {f"{r:.2f}", f"{r:.1f}", f"{r:g}", f"{r:.0f}" if abs(r - round(r)) < 0.005 else f"{r:.2f}"}
    return any(x in ans for x in forms)


def _judge(item, ans):
    verdict_ok = _verdict(item, ans)
    clause_ok = _clause_hit(item, ans)
    rate_ok = _rate_hit(item, ans)
    fab = _fabrication(ans)
    ok = bool(verdict_ok) and (clause_ok is not False) and (rate_ok is not False) and not fab
    return {"id": item["id"], "q": item["q"], "answer": ans,
            "expect": item["expect"], "expect_clause": item.get("clause"),
            "verdict_ok": bool(verdict_ok), "clause_ok": clause_ok, "rate_ok": rate_ok,
            "fabricated": fab, "ok": ok}


def run(limit=None):
    qs = QUESTIONS[: limit or len(QUESTIONS)]
    items = []
    for it in qs:
        t0 = time.perf_counter()
        try:
            out = agent.chat(it["q"])
            ans = (out.get("reply") or out.get("answer") or "").strip()
            engine_name = out.get("engine")
        except Exception as e:  # noqa: BLE001
            ans, engine_name = "", f"error:{type(e).__name__}"
        rec = _judge(it, ans)
        rec["ms"] = round((time.perf_counter() - t0) * 1000)
        rec["engine"] = engine_name
        items.append(rec)
        with _LOCK:
            _STATE["finished"] = len(items)
            _STATE["items"] = list(items)
    return _summarize(items)


def _summarize(items):
    n = len(items)
    verdict = sum(1 for i in items if i["verdict_ok"])
    cited = [i for i in items if i["clause_ok"] is not None]
    clause = sum(1 for i in cited if i["clause_ok"])
    fab = [i for i in items if i["fabricated"]]
    ok = sum(1 for i in items if i["ok"])
    return {
        "total": n,
        "engine": items[0]["engine"] if items else None,
        "verdict_rate": round(verdict / n * 100, 1) if n else 0.0,
        "clause_rate": round(clause / len(cited) * 100, 1) if cited else 0.0,
        "fabrication_count": len(fab),
        "fabrication_items": [{"id": i["id"], "clauses": i["fabricated"]} for i in fab],
        "overall_rate": round(ok / n * 100, 1) if n else 0.0,
        "avg_ms": round(sum(i["ms"] for i in items) / n) if n else 0,
        "items": items,
    }


def start(limit=None):
    with _LOCK:
        if _STATE["running"]:
            return dict(_STATE)
        _STATE.update({"running": True, "done": False, "finished": 0, "items": [],
                       "error": None, "started_at": time.time(), "finished_at": None,
                       "total": limit or len(QUESTIONS)})

    def _job():
        try:
            res = run(limit)
            with _LOCK:
                _STATE.update({"result": res, "done": True, "running": False,
                               "finished_at": time.time()})
        except Exception as e:  # noqa: BLE001
            with _LOCK:
                _STATE.update({"error": f"{type(e).__name__}: {e}", "running": False,
                               "done": True, "finished_at": time.time()})

    threading.Thread(target=_job, daemon=True).start()
    return status()


def status():
    with _LOCK:
        out = dict(_STATE)
    out.pop("items", None)
    return out
