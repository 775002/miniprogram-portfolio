# -*- coding: utf-8 -*-
"""L1 规则引擎：加工增值率的确定性计算（支持自定义企业档案）。"""

from . import profile as _prof

THRESHOLD = 0.30


def financials(measure_ids, profile=None):
    prof = profile or _prof.default()
    domestic = sum(i["amount"] for i in prof["domestic_items"])
    ids = set(measure_ids or [])
    self_produced = 0.0
    cumulative = 0.0

    for mid in ids:
        m = next((x for x in prof["measures"] if x["id"] == mid), None)
        if m is None:
            continue
        domestic -= m.get("domestic_cut", 0.0)
        self_produced += m.get("self_produced", 0.0)
        cumulative += m.get("cumulative", 0.0)

    return {
        "imported": prof["imported"],
        "domestic": round(max(domestic, 0), 4),
        "domestic_raw": round(sum(i["amount"] for i in prof["domestic_items"]), 4),
        "domestic_cut": round(sum(m.get("domestic_cut", 0.0) for m in prof["measures"]
                                  if m["id"] in ids), 4),
        "self_produced": round(self_produced, 4),
        "cumulative": round(cumulative, 4),
        "price": prof["price"],
    }


def calc(fin, profile=None):
    prof = profile or _prof.default()
    imported = fin["imported"]
    domestic = fin["domestic"]
    self_produced = min(fin["self_produced"], domestic)
    cumulative = fin["cumulative"]
    price = fin["price"]

    deductible = round(domestic - self_produced, 4)
    denom = round(imported + deductible, 4)
    value = round(price - imported - deductible + cumulative, 4)
    rate = value / denom if denom else 0.0

    prod_name = prof["product"].get("name", "货物")
    from . import data as _data

    rows = [
        {"key": "imported", "name": "进口料件价格", "amount": imported,
         "sign": "−", "clause": "P-02",
         "note": f"{prod_name}的进口原料成本，按报关单成交价格"},
        {"key": "domestic", "name": "境内采购料件价格", "amount": domestic,
         "sign": "−", "clause": "P-02",
         "note": "境内采购的辅料、包装、代工等，需发票与入库单"},
        {"key": "self_produced", "name": "其中：海南自产货物（扣除）",
         "amount": self_produced, "sign": "＋", "clause": "P-03",
         "note": "经认定后可从境内采购中扣除，视同增值"},
        {"key": "cumulative", "name": "累计上游增值（并入）", "amount": cumulative,
         "sign": "＋", "clause": "P-04",
         "note": "上游已备案增值，需关联备案与工序追溯"},
        {"key": "price", "name": "货物内销价格", "amount": price,
         "sign": "+", "clause": "P-06",
         "note": "二线进入内地的成交价格，受海关审价约束"},
        {"key": "value", "name": "增值额", "amount": value,
         "sign": "=", "clause": "P-02",
         "note": "内销价 − 进口料件 − 可扣除境内采购 + 累计增值"},
    ]

    # 算式展开到最底层：把"扣减额"拆回「境内采购 − 工序内移 − 自产扣除」，评委可逐项对照
    raw = fin.get("domestic_raw", domestic)
    cut = fin.get("domestic_cut", 0.0)
    raw_other = raw - self_produced
    parts, steps_txt = [], []
    if cut:
        parts.append(f" − {cut:g}"); steps_txt.append(f" − 工序内移 {cut:g}")
    inner = f"{raw_other:g}" + "".join(parts)
    net_expr = f"({inner})" if parts else inner
    num_expr = f"{price:g} − {imported:g} − {net_expr}"
    if cumulative:
        num_expr += f" + {cumulative:g}"
    den_expr = f"{imported:g} + {net_expr}"
    expr = f"({num_expr}) ÷ ({den_expr})"
    expr_detail = [
        f"其他境内采购 = BOM 境内采购 {raw:g} − 海南自产 {self_produced:g} = {raw_other:g}",
        f"可扣除境内采购 = 其他境内采购 {raw_other:g}" + "".join(steps_txt) + f" = {deductible:g}",
        f"分子 = {price:g} − {imported:g} − {deductible:g}"
        + (f" + {cumulative:g}" if cumulative else "")
        + f" = {value:g}",
        f"分母 = {imported:g} + {deductible:g} = {denom:g}",
        f"增值率 = {value:g} ÷ {denom:g} = {rate * 100:.2f}%",
    ]

    for _r in rows:
        _r["clause_no"] = _data.cite(_r.get("clause", ""))

    rate_pct = round(rate * 100, 2)
    gap_pp = round(rate_pct - THRESHOLD * 100, 2)
    return {
        "rows": rows,
        "deductible": deductible,
        "denominator": denom,
        "value": value,
        "rate": rate,
        "rate_pct": rate_pct,
        "threshold_pct": THRESHOLD * 100,
        # 与页面展示的两位小数保持同一口径，避免出现 30.00% 却判未达标
        "qualified": rate_pct >= THRESHOLD * 100,
        "gap_pp": 0.0 if gap_pp == 0 else gap_pp,
        "expr": expr,
        "expr_detail": expr_detail,
        "clause": "P-02",
        "clause_no": _data.cite("P-02"),
        "version": prof.get("policy_version", ""),
    }
