# -*- coding: utf-8 -*-
"""企业档案（profile）：所有计算的唯一输入源。

默认值与 data.py 里的演示链完全一致，保证不传 profile 时旧页面照样跑。
前端发来的 JSON 经 build() 校验后变成 profile，整条计算链实时跑。
"""

from . import data


def default():
    """返回一条完整的默认 profile（咖啡演示链）。"""
    base = data.BASE
    return {
        "product": dict(data.PRODUCT),
        "policy_version": data.POLICY_VERSION,
        "imported": float(base["imported"]),
        "price": float(base["price"]),
        "tariff_rate": float(base.get("tariff_rate", 0.08)),
        "annual_batches": int(base.get("annual_batches", 30)),
        "domestic_items": [dict(x) for x in base["domestic_items"]],
        "firms": [dict(f) for f in data.FIRMS],
        "processes": [dict(p) for p in data.PROCESSES],
        "base_firm_of_process": dict(data.BASE_FIRM_OF_PROCESS),
        "measures": [dict(m) for m in data.MEASURES],
        "clauses": [dict(c) for c in data.CLAUSES],
        "checklist": [dict(c) for c in data.CHECKLIST],
        "weights": dict(data.WEIGHTS),
    }


def build(raw):
    """从前端 JSON 构造 profile；缺失字段回退到默认。"""
    p = default()
    if not isinstance(raw, dict):
        return p

    # --- 财务三要素（最核心，必须有）
    for k in ("imported", "price", "tariff_rate", "annual_batches"):
        v = raw.get(k)
        if v not in (None, ""):
            try:
                p[k] = float(v) if k != "annual_batches" else int(v)
            except (TypeError, ValueError):
                pass

    # --- 企业名 / 商品名（展示用）
    for k in ("company", "product_name", "scene", "region"):
        v = raw.get(k)
        if v:
            if k == "company":
                p["product"]["name"] = str(v)
                if not raw.get("product_name"):
                    p["product"]["scene"] = f"{v} 加工链 → {raw.get('region') or '内销内地'}"
            elif k == "product_name":
                p["product"]["name"] = str(v)
            elif k == "scene":
                p["product"]["scene"] = str(v)
            elif k == "region":
                p["region"] = str(v)

    # 未显式给出场景时，不能沿用默认的咖啡演示场景（否则椰子等档案会带上咖啡字样）
    if not raw.get("scene") and (raw.get("company") or raw.get("product_name")):
        p["product"]["scene"] = (f"{raw.get('product_name') or raw.get('company')} 加工链 → "
                                 f"{raw.get('region') or '内销内地'}")

    # --- 自定义工序：名称 / 增值额直接进图谱、分配与方案说明
    procs = raw.get("processes")
    if isinstance(procs, list) and procs:
        new_procs = []
        for i, pr in enumerate(procs):
            if not isinstance(pr, dict) or not str(pr.get("name") or "").strip():
                continue
            try:
                va = float(pr.get("value_add") or 0)
            except (TypeError, ValueError):
                va = 0.0
            new_procs.append({"id": f"P{i+1}", "name": str(pr["name"]).strip(),
                              "value_add": va, "days": int(pr.get("days") or 1),
                              "clause": "P-01"})
        if new_procs:
            p["processes"] = new_procs
            first = p["firms"][0]["id"] if p["firms"] else "A"
            p["base_firm_of_process"] = {
                pr["id"]: p["base_firm_of_process"].get(pr["id"], first) for pr in new_procs}

    # --- 境内采购料件（含自产）
    items = raw.get("domestic_items")
    if isinstance(items, list) and ("imported" in raw or "price" in raw):
        new_items = []
        for i, it in enumerate(items):
            if not isinstance(it, dict):
                continue
            amt = float(it.get("amount") or 0)
            self_p = float(it.get("self_produced") or 0)
            if amt <= 0:
                continue
            new_items.append({
                "id": str(it.get("id") or f"D{i+1}"),
                "name": str(it.get("name") or f"境内料件{i+1}"),
                "amount": amt,
                "self_produced": min(self_p, amt),
                "outsourced": bool(it.get("outsourced")),
            })
        if new_items:
            p["domestic_items"] = new_items
        elif not items:
            p["domestic_items"] = []   # 明确录入没有境内料件时，清空默认演示料件

    # --- 自定义企业名单（至少 1 家；Shapley 会按实际人数算）
    firms = raw.get("firms")
    if isinstance(firms, list) and firms:
        new_firms = []
        for i, f in enumerate(firms):
            if not isinstance(f, dict):
                continue
            fid = str(f.get("id") or chr(ord("A") + i))
            new_firms.append({
                "id": fid,
                "name": str(f.get("name") or f"企业{fid}"),
                "role": str(f.get("role") or ("链主" if i == 0 else "配套")),
                "park": str(f.get("park") or "海南自贸港"),
                "registered": f["registered"] if "registered" in f else True,
                "encouraged": bool(f.get("encouraged", True)),
                "processes": list(f.get("processes") or []),
                "capacity": float(f.get("capacity") or 1.0),
                "cost_index": float(f.get("cost_index") or 1.0),
                "note": str(f.get("note") or ""),
            })
        if new_firms:
            p["firms"] = new_firms
            # 同步更新 BASE_FIRM_OF_PROCESS（首个企业默认链主）
            p["base_firm_of_process"] = {}
            for proc in p["processes"]:
                p["base_firm_of_process"][proc["id"]] = new_firms[0]["id"]

    # --- 措施：自产扣除 / 累计增值 / 工序内移
    # 允许前端指定每种措施的额度；没指定的沿用默认
    measures = raw.get("measures")
    if isinstance(measures, dict):
        for m in p["measures"]:
            cfg = measures.get(m["id"])
            if isinstance(cfg, dict):
                if "self_produced" in cfg:
                    m["self_produced"] = float(cfg["self_produced"])
                if "cumulative" in cfg:
                    m["cumulative"] = float(cfg["cumulative"])
                if "domestic_cut" in cfg:
                    m["domestic_cut"] = float(cfg["domestic_cut"])
                for k in ("cost", "coord", "logistics"):
                    if k in cfg:
                        m[k] = float(cfg[k])

    # --- 措施额度：按档案实际数据推导（未提供则保留演示默认）
    def _amount(key):
        v = raw.get(key)
        try:
            return None if v in (None, "") else max(float(v), 0.0)
        except (TypeError, ValueError):
            return None

    sp = _amount("self_produced_total")
    if sp is not None:
        p["measures"][0]["self_produced"] = sp
    uva = _amount("upstream_value_add")
    if uva is not None:
        p["measures"][1]["cumulative"] = uva
    cut = _amount("outsourced_amount")
    if cut is not None:
        p["measures"][2]["domestic_cut"] = cut

    # --- 单证责任人与原产地按档案替换（不再出现演示企业名 / 越南）
    names = [f["name"] for f in p["firms"]]
    if isinstance(raw.get("firms"), list) and names:
        def _own(s):
            out = []
            for x in [t.strip() for t in str(s).split("/")]:
                if x == "A":
                    out.append(names[0])
                elif x == "B":
                    out.append(names[1] if len(names) >= 2 else "上游企业")
                else:
                    out.append(x)
            return " / ".join(out)
        for it in p["checklist"]:
            it["owner"] = _own(it["owner"])
    # 原产地证对应的是“进口料件的原产国”，不是 01 页的目标市场，避免把两者混为一谈
    for it in p["checklist"]:
        if it["id"] == "E5":
            it["name"] = "原产地证（进口料件原产国）"
            it["owner"] = "境外供应商"

    return p
