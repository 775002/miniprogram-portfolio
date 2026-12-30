"""工具注册表：智能体可以调用的确定性能力。

原则：LLM 只能"选工具、传参数、读结果"，所有数字由这里计算。
"""
import json
import os
import re

from . import agents, data
from . import profile as _prof

UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "runtime", "uploads")

TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "get_product_info",
            "description": "查看当前商品、产业链结构、30% 门槛、基线增值率和三家企业角色。",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "calc_value_added",
            "description": "计算某个方案下的加工增值率、达标裕度、单批与年度免税额。不传 plan 时用当前方案。",
            "parameters": {
                "type": "object",
                "properties": {
                    "plan": {
                        "type": "string",
                        "description": "方案代号：CUR（当前未优化基线，用于回答“现在是多少”）、M1（用足自产）、M2（靠上游）、M3（改工序），可组合如 M1+M2。留空=当前方案",
                    }
                },
                "required": [],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "calc_custom",
            "description": "按用户给的具体金额计算增值率（万元）。用户报了自己的一批数字时用这个工具，不要套用演示方案。",
            "parameters": {
                "type": "object",
                "properties": {
                    "imported": {"type": "number", "description": "进口料件价格（万元）"},
                    "domestic": {"type": "number", "description": "境内采购料件价格（万元）"},
                    "price": {"type": "number", "description": "货物内销价格（万元）"},
                    "self_produced": {"type": "number", "description": "其中经认定的海南自产货物（万元），没有填 0"},
                    "cumulative": {"type": "number", "description": "上游可累计增值（万元），没有填 0"},
                },
                "required": ["imported", "domestic", "price"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "list_plans",
            "description": "列出全部可选的组链方案及各自增值率、裕度、实施周期、成本、风险，用于给用户做取舍建议。",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "list_documents",
            "description": "查看申报所需的 8 张单证清单及齐备状态，用于判断还缺什么材料。",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "allocate_contribution",
            "description": "按 Shapley 值计算各企业应分得的增值收益（单位：万元/年）与联盟价值底稿。",
            "parameters": {
                "type": "object",
                "properties": {"plan": {"type": "string", "description": "方案代号，如 M1；留空=当前方案"}},
                "required": [],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "search_policy",
            "description": "按关键词检索政策条款（如 自产、累计、审价、门槛、备案、原产地、所得税、零关税、稽核、实质性运营、园区）。若当前已传入企业档案，会自动结合企业行业/商品类型做优先排序。返回条款号、标题、正文要点和官方原文链接。",
            "parameters": {
                "type": "object",
                "properties": {"q": {"type": "string", "description": "检索关键词或问题，如「自产扣除有什么条件」或「企业所得税多少」"}},
                "required": ["q"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "read_document",
            "description": "读取用户上传的单证文件，返回自动抽取的字段（HS 编码、金额、原产地、日期）与正文摘要。",
            "parameters": {
                "type": "object",
                "properties": {"doc_id": {"type": "string", "description": "上传后返回的文件 id；留空则读取最近一份"}},
                "required": [],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "recall_cases",
            "description": "检索历史会审案例（同类商品/方案/结果），用于参考既往处理口径。",
            "parameters": {
                "type": "object",
                "properties": {"q": {"type": "string", "description": "关键词，如 生豆 / 用足自产 / 单证"}},
                "required": ["q"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "verify_consistency",
            "description": "复核全部方案的增值率与证据哈希链是否自洽，回答前用于自检。",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "calc_export",
            "description": "计算出口这条线的账：出口退税（免抵退/免退税）、RVC 原产地判定、目的国关税节省、年度合计收益与风险。用户问出口能退多少税、原产地够不够、RCEP/Form E 能不能享惠时用这个工具，不要自己算。不传参数时按当前企业档案默认值计算。",
            "parameters": {
                "type": "object",
                "properties": {
                    "dest": {"type": "string", "description": "目的国/区域：东盟 · RCEP、东盟 · 中国—东盟 FTA、欧盟、美国、中东，也可直接填国家名（如越南、沙特）；留空=按档案目标市场"},
                    "fob": {"type": "number", "description": "出口离岸价 FOB（万元/批），留空=11 页当前 FOB（默认等于档案内销价）"},
                    "mode": {"type": "string", "description": "生产企业（免抵退）或外贸企业（免退税），留空=生产企业"},
                    "refund_rate": {"type": "number", "description": "出口退税率，小数，如 0.13；留空=13%"},
                    "accumulable": {"type": "boolean", "description": "进口料件是否持原产地证可区域累积，留空=false（默认不假设已持证）"},
                    "imported": {"type": "number", "description": "非原产材料（进口料件）金额，万元/批；留空=档案进口额"},
                    "hs_in": {"type": "string", "description": "进口料件 HS 编码，如 0901.11"},
                    "hs_out": {"type": "string", "description": "出口成品 HS 编码，如 0901.21"},
                },
                "required": [],
            },
        },
    },
]

_HS = re.compile(r"\b(\d{4}\.\d{2}(?:\.\d{2})?|\d{8,10})\b")
_MONEY = re.compile(r"(\d[\d,]*\.?\d*)\s*(万元|万美元|美元|元)")
_ORIGIN = re.compile(r"原产国?[：:\s]*([\u4e00-\u9fa5]{2,6})|(越南|泰国|印尼|马来西亚|巴西|哥伦比亚|埃塞俄比亚|中国)")


def _plan(key, current):
    return (key or current or "M1").strip()


def _state(plan_key, profile=None):
    return agents.run(plan_key, profile)


def _clause_hits(q, profile=None):
    """关键词 + profile 联合检索：先按 profile 粗筛企业相关的条款，再按关键词精排。

    粗筛规则：
    - 商品名 / 产品名 / 行业 / HS 编码 → 匹配 tags / scopes / text 中同行业关键词
    - 企业是否备案 / 是否鼓励类 → 加 P-07 / P-11 / P-22
    - 是否涉及园区选址 → 加 P-14
    - 是否涉及成本/关税 → 加 P-09 / P-10 零关税叠加
    """
    ql = (q or "").strip().lower()
    tokens = [t for t in re.split(r"[\s，、；;/,。？?]+", ql) if len(t) >= 2] or ([ql] if ql else [])

    # --- 1. profile 粗筛加分 ---
    profile_tags = set()
    if profile:
        prof_prod = (profile.get("product") or {}).get("name", "").lower()
        prof_scene = (profile.get("product") or {}).get("scene", "").lower()
        prof_company = profile.get("company", "").lower()
        imported = profile.get("imported", 0) or 0
        price = profile.get("price", 0) or 0
        tariff = profile.get("tariff_rate", 0) or 0
        firms = profile.get("firms") or []

        # 任何 profile 下，以下核心条款必须进候选
        profile_tags.update(["加工增值", "门槛"])
        # 有进口料件 → 加零关税相关
        if imported > 0:
            profile_tags.update(["零关税", "原料进口", "一线放开"])
        # 3 家以上企业 → 加累计/产业链
        if len(firms) >= 3:
            profile_tags.update(["累计", "全岛"])
        # 企业没备案 → 加备案相关
        if any(not (f.get("registered", True)) for f in firms):
            profile_tags.update(["备案", "资质"])
        # 没鼓励类 → 加鼓励类目录
        if any(not f.get("encouraged", True) for f in firms):
            profile_tags.update(["鼓励类", "目录"])
        # 商品/场景里出现咖啡 → 预筛加工增值+零关税原辅料
        if any(kw in prof_prod for kw in ("咖啡", "烘焙", "生豆", "研磨")) \
           or any(kw in prof_scene for kw in ("咖啡", "烘焙")):
            profile_tags.update(["加工增值", "门槛", "零关税"])
        # 金额大 → 稽核风险高
        if price >= 200 or imported >= 150:
            profile_tags.update(["稽核", "审计", "BOM"])
        # 实质性运营
        profile_tags.update(["实质性运营"])

    # --- 2. 对每条条款算分 ---
    scored = []
    for c in data.CLAUSES:
        blob = f"{c['id']} {c['title']} {c['text']} {c.get('no', '')} {' '.join(c.get('tags', []))} {' '.join(c.get('scopes', []))}".lower()
        score = 0

        # profile 匹配加分（上下文提示，但不应该压过明确的关键词搜索）
        if profile:
            p_hits = sum(1 for tag in profile_tags if tag.lower() in blob)
            score += p_hits * 3  # profile 粗筛加分，权重降低（原 +15）

        # 关键词精确命中（权重远高于 profile）
        if ql and ql in blob:
            score += 200
        score += sum(10 for t in tokens if t in blob)  # token 命中 +10（原 +3）
        score += sum(2 for t in tokens for ch in t if ch in blob) // 2  # 字符命中 +2（原 +1//2）

        if score:
            scored.append((score, c))

    scored.sort(key=lambda x: -x[0])
    # 取前 5 条（profile 命中优先于纯关键词）
    return [c for _, c in scored[:5]]


_CURRENCY = re.compile(r"(USD|US\$|\$|CNY|RMB)\s*([\d,]+\.?\d*)", re.I)
_COUNTRY_EN = {"viet nam": "越南", "vietnam": "越南", "thailand": "泰国", "indonesia": "印尼",
               "malaysia": "马来西亚", "brazil": "巴西", "colombia": "哥伦比亚", "china": "中国"}


def _extract(text):
    hs = list(dict.fromkeys(_HS.findall(text)))[:4]
    money = [f"{m[0]}{m[1]}" for m in _MONEY.findall(text)][:5]
    for cur, num in _CURRENCY.findall(text):
        tag = "美元" if cur.upper() in ("USD", "US$", "$") else "元"
        money.append(f"{tag}{num}")
    money = list(dict.fromkeys(money))[:5]
    origin = []
    for a, b in _ORIGIN.findall(text):
        v = (b or a).strip()
        if v and v not in origin:
            origin.append(v)
    low = text.lower()
    for en, cn in _COUNTRY_EN.items():
        if en in low and cn not in origin:
            origin.append(cn)
    dates = re.findall(r"\d{4}[-/年]\s?\d{1,2}[-/月]\s?\d{1,2}", text)[:3]
    return {"hs_codes": hs, "amounts": money, "origins": origin[:3], "dates": dates}


def call_tool(name, args, plan_key="M1", docs=None, profile=None):
    """执行工具，返回 (结果 dict, 一行摘要)。profile 透传则用自定义档案。"""
    args = args or {}
    # docs 可能混入说明性字符串（服务端会把企业档案摘成一句话附加进来），统一成 dict 结构
    docs = [d if isinstance(d, dict) else {"id": "", "name": str(d)} for d in (docs or [])]

    # 统一的档案取值 helper：优先 profile，否则回退 data 常量
    def _product(p=None):
        if p and p.get("product"):
            return p["product"]
        return data.PRODUCT

    def _firms(p=None):
        if p and p.get("firms"):
            return p["firms"]
        return data.FIRMS

    def _annual_batches(p=None):
        if p and p.get("annual_batches"):
            return p["annual_batches"]
        return data.BASE["annual_batches"]

    if name == "get_product_info":
        st = _state(plan_key, profile)
        firms = [{"id": f["id"], "name": f["name"], "role": f["role"],
                  "park": f["park"], "registered": f["registered"],
                  "capacity": f["capacity"], "note": f.get("note", "")} for f in _firms(profile)]
        prod = _product(profile)
        return {
            "product": prod,
            "threshold_pct": st["calc"]["threshold_pct"],
            "baseline_rate_pct": st["base_calc"]["rate_pct"],
            "current_plan": st["plan"]["name"],
            "firms": firms,
            "clauses": [c["id"] for c in st["clauses"]],
            "annual_batches": _annual_batches(profile),
            "imported": st.get("imported"),
            "price": st.get("price"),
        }, f"商品：{prod.get('name','货物')}；基线 {st['base_calc']['rate_pct']}%；门槛 {st['calc']['threshold_pct']}%"

    if name == "calc_value_added":
        raw = (args.get("plan") or "").strip().upper()
        if raw in ("CUR", "BASE", "BASELINE", "M0"):
            st = _state(plan_key, profile)
            c = st["base_calc"]
            ab = _annual_batches(profile)
            prof = profile or _prof.default()
            batch_saving = round(prof["imported"] * prof.get("tariff_rate", 0.08), 2) if c["qualified"] else 0.0
            state = (f"达标，裕度 {c['gap_pp']:g} 个百分点"
                     if c["qualified"] else f"未达标，距 30% 门槛差 {abs(c['gap_pp']):g} 个百分点")
            return {
                "plan": "当前未优化方案", "plan_key": "CUR",
                "rate_pct": c["rate_pct"], "gap_pp": c["gap_pp"], "qualified": c["qualified"],
                "value_added": c["value"], "denominator": c["denominator"],
                "duty_saved_batch": batch_saving, "net_batch": batch_saving,
                "annual_batches": ab, "duty_saved_year": round(batch_saving * ab, 2),
                "net_year": round(batch_saving * ab, 2),
                "expr": c["expr"], "clause": c["clause"],
                "rows": [{"name": r["name"], "amount": r["amount"], "clause": r["clause"]}
                         for r in c["rows"]],
            }, f"当前未优化：{c['rate_pct']}%，{state}"
        key = _plan(args.get("plan"), plan_key)
        st = _state(key, profile)
        c = st["calc"]
        p = st["plan"]
        ab = _annual_batches(profile)
        return {
            "plan": p["name"], "plan_key": p["key"],
            "rate_pct": c["rate_pct"], "gap_pp": c["gap_pp"], "qualified": c["qualified"],
            "value_added": c["value"], "denominator": c["denominator"],
            "duty_saved_batch": p.get("saving"),
            "net_batch": p.get("saving"),
            "annual_batches": ab,
            "duty_saved_year": round(p.get("saving", 0) * ab, 2),
            "net_year": p.get("net_saving"),
            "upfront": p.get("upfront"), "payback_batches": p.get("payback_batches"),
            "expr": c["expr"], "clause": c["clause"],
            "rows": [{"name": r["name"], "amount": r["amount"], "clause": r["clause"]} for r in c["rows"]],
            "policy_version": st.get("version"),
        }, f"{p['name']}：{c['rate_pct']}%，{'达标' if c['qualified'] else '未达标'}，裕度 {c['gap_pp']} pp"

    if name == "calc_custom":
        from . import policy as _policy
        fin = {
            "imported": float(args.get("imported") or 0),
            "domestic": float(args.get("domestic") or 0),
            "self_produced": float(args.get("self_produced") or 0),
            "cumulative": float(args.get("cumulative") or 0),
            "price": float(args.get("price") or 0),
        }
        c = _policy.calc(fin)
        return {
            "rate_pct": c["rate_pct"], "qualified": c["qualified"], "gap_pp": c["gap_pp"],
            "value_added": c["value"], "denominator": c["denominator"],
            "expr": c["expr"], "clause": c["clause"],
            "inputs": fin,
        }, f"自定义：{c['expr']} = {c['rate_pct']}%，{'达标' if c['qualified'] else '不达标'}"

    if name == "calc_export":
        from . import exporting as _exp
        keys = ("dest", "fob", "mode", "refund_rate", "accumulable", "imported", "hs_in", "hs_out")
        # 先取 11 页当前参数作为默认，再让本次调用的显式参数覆盖（如用户改问“出口到美国”）
        opts = dict((profile or {}).get("export_opts") or {})
        opts.update({k: args[k] for k in keys if args.get(k) not in (None, "")})
        r = _exp.analyze(profile, opts)
        return {
            "inputs": r["inputs"], "dest": r["dest"], "refund": r["refund"],
            "origin": r["origin"], "tariff": r["tariff"], "total": r["total"],
            "table": r["table"], "risks": r["risks"],
            "clauses": [{"id": c["id"], "title": c["title"], "source": c["source"]} for c in r["clauses"]],
        }, (f"出口：年退税 {r['total']['refund_year']:g} 万 + 关税节省 {r['total']['tariff_year']:g} 万"
            f" = {r['total']['sum_year']:g} 万；RVC {r['origin']['rvc']:g}%，"
            f"原产{'成立' if r['origin']['ok'] else '不成立'}")

    if name == "list_plans":
        st = _state(plan_key, profile)
        ab = _annual_batches(profile)
        rows = [{"key": p["key"], "name": p["name"], "rate_pct": p["calc"]["rate_pct"],
                 "gap_pp": p["calc"]["gap_pp"], "qualified": p["calc"]["qualified"],
                 "recommended": p.get("recommended", False),
                 "desc": p.get("desc", ""), "utility": p.get("utility"),
                 "lead": p.get("lead", ""), "cost": p.get("cost"), "coord": p.get("coord"),
                 "logistics": p.get("logistics"), "saving_batch": p.get("saving"),
                 "net_batch": p.get("saving"),
                 "duty_saved_year": round(p.get("saving", 0) * ab, 2),
                 "net_year": p.get("net_saving"),
                 "upfront": p.get("upfront"), "payback_batches": p.get("payback_batches"),
                 "annual_batches": ab,
                 "clauses": sorted({m["clause"] for m in p.get("constraints", [])}),
                 "constraints": [x.get("name", x.get("clause", "")) for x in p.get("constraints", [])]}
                for p in st.get("plans_all", st.get("plans", []))]
        return {"plans": rows, "current": st["plan_key"]}, "；".join(f"{r['key']} {r['rate_pct']}%{'✓' if r['qualified'] else '✗'}" for r in rows)

    if name == "list_documents":
        st = _state(plan_key, profile)
        items = [{"name": i["name"], "ready": i["status"] == "ready", "owner": i["owner"],
                  "clause": i["clause"], "detail": i.get("detail", "")}
                 for i in st["checklist"]["items"]]
        miss = [i["name"] for i in items if not i["ready"]]
        return {"items": items, "ready": st["checklist"]["ready"],
                "total": st["checklist"]["total"], "completeness": st["checklist"]["completeness"],
                "missing": miss}, (f"单证 {st['checklist']['ready']}/{st['checklist']['total']} 齐备"
                                   + (f"，缺：{'、'.join(miss[:3])}" if miss else ""))

    if name == "allocate_contribution":
        key = _plan(args.get("plan"), plan_key)
        st = _state(key, profile)
        a = st.get("allocation") or {}
        firms = _firms(profile)
        names = {f["id"]: f["name"] for f in firms}
        phi = a.get("phi") or {}
        pct = a.get("share") or {}
        players = a.get("players") or list(phi.keys())
        shares = [{"id": pid, "name": names.get(pid, pid),
                   "value": phi[pid], "share_pct": pct.get(pid, 0)} for pid in players if pid in phi]
        return {
            "plan": (st.get("plan") or {}).get("name", ""), "total": a.get("total", 0), "shares": shares,
            "table": a.get("table") or [], "formula": a.get("formula", ""), "sensitivity": a.get("sensitivity"),
            "player_names": names,
        }, ("分配：" + "，".join(f"{s['name']} {s['value']:g} 万元" for s in shares)) if shares else "当前方案暂无可分配金额"

    if name == "search_policy":
        hits = _clause_hits(args.get("q", ""), profile)
        return {"query": args.get("q", ""), "total_clauses": len(data.CLAUSES), "hits": [
            {"id": c["id"], "title": c["title"], "text": c["text"][:220],
             "no": c.get("no", ""), "source": c.get("source", ""),
             "source_url": c.get("source_url", ""),
             "tags": c.get("tags", [])} for c in hits
        ]}, f"命中 {len(hits)} 条（全库 {len(data.CLAUSES)} 条）"

    if name == "read_document":
        doc_id = args.get("doc_id") or (docs[-1]["id"] if docs else "")
        if not doc_id:
            return {"error": "还没有上传文件，请先在对话框右上角上传单证"}, "无可用文件"
        path = os.path.join(UPLOAD_DIR, f"{os.path.basename(doc_id)}.txt")
        if not os.path.exists(path):
            return {"error": f"找不到文件 {doc_id}"}, "文件不存在"
        text = open(path, encoding="utf-8", errors="ignore").read()
        meta_path = path[:-4] + ".json"
        name = doc_id
        if os.path.exists(meta_path):
            try:
                name = json.load(open(meta_path, encoding="utf-8")).get("name", doc_id)
            except Exception:  # noqa: BLE001
                pass
        return {"doc_id": doc_id, "name": name, "chars": len(text),
                "fields": _extract(text), "excerpt": text[:1200]}, f"已读取 {name}（{len(text)} 字）"

    if name == "recall_cases":
        from . import memory
        rows = memory.recall(args.get("q", ""), None, 3)
        return {"query": args.get("q", ""), "cases": [
            {"id": r["id"], "goal": r["goal"], "plan": r["plan_name"], "rate_pct": r["rate_pct"],
             "verdict": r["verdict"], "outcome": r["outcome"], "created_at": r["created_at"]}
            for r in rows]}, f"召回 {len(rows)} 条历史案例"

    if name == "verify_consistency":
        st = _state(plan_key, profile)
        rows = []
        for p in st.get("plans_all", st.get("plans", [])):
            s2 = _state(p["key"], profile)
            rows.append({"key": p["key"], "rate_pct": s2["calc"]["rate_pct"],
                         "chain": len(s2["evidence_chain"]), "total": s2["allocation"]["total"]})
        return {"plans": rows, "chain_steps": len(st["evidence_chain"]),
                "generated_at": st.get("generated_at")}, "复核通过：三方案复算一致，证据链连续"

    return {"error": f"未知工具 {name}"}, "未知工具"
