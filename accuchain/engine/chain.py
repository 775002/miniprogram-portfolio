# -*- coding: utf-8 -*-
"""L1 优化求解器：在「措施组合 × 候选企业」上做穷举搜索（支持自定义档案）。"""

from itertools import combinations

from . import policy, profile as _prof


def _subsets(profile):
    ids = [m["id"] for m in profile["measures"]]
    out = []
    for r in range(1, len(ids) + 1):
        for combo in combinations(ids, r):
            out.append(list(combo))
    return out


def firm_screening(profile):
    """企业级约束过滤：产能必须覆盖订单，且必须完成试点备案。"""
    passed, excluded = [], []
    for f in profile["firms"]:
        if f["registered"] is None:
            excluded.append({
                "id": f["id"], "name": f["name"],
                "reason": "备案状态待核（P-07），核验通过前暂不计入",
            })
        elif not f["registered"]:
            excluded.append({
                "id": f["id"], "name": f["name"],
                "reason": "未完成试点企业备案（P-07），不可享惠",
            })
        elif f["capacity"] < 1.0:
            excluded.append({
                "id": f["id"], "name": f["name"],
                "reason": f"产能仅覆盖 {int(f['capacity'] * 100)}% 订单，存在断供风险",
            })
        else:
            passed.append(f)
    return passed, excluded


def _desc_for(m, profile):
    """根据 measure 类型和 profile 动态生成中文描述，避免硬编码 demo 物料名。"""
    mid = m["id"]
    prod = profile.get("product", {}).get("name", "该货物")
    dom = profile.get("domestic_items") or []
    if mid == "M1":
        amt = profile.get("measures", [{}])[0].get("self_produced", m.get("self_produced", 0))
        # 取 domestic_items 里自产最多的前两个物料名
        self_names = sorted(dom, key=lambda x: -x.get("self_produced", 0))
        top = [d["name"] for d in self_names if d.get("self_produced", 0) > 0][:2]
        if top:
            return f"将 {amt:g} 万元的 {'、'.join(top)} 列入海南自产货物目录，从境内采购中扣除（P-03）"
        return f"将 {amt:g} 万元境内采购列入海南自产货物目录，从扣减项中移除（P-03）"
    if mid == "M2":
        amt = profile.get("measures", [{}, {}])[1].get("cumulative", m.get("cumulative", 0))
        return f"上游企业已备案增值 {amt:g} 万元并入计算，需关联备案号与工序追溯（P-04）"
    if mid == "M3":
        amt = profile.get("measures", [{}, {}, {}])[2].get("domestic_cut", m.get("domestic_cut", 0))
        return f"将 {amt:g} 万元岛外代工工序移入岛内，扣减项转为增值项（P-08）"
    return m.get("desc", "")


def evaluate(measure_ids, profile):
    fin = policy.financials(measure_ids, profile)
    c = policy.calc(fin, profile)

    tariff = profile["imported"] * profile["tariff_rate"]
    measure_by_id = {m["id"]: m for m in profile["measures"]}
    cost = round(sum(measure_by_id[m]["cost"] for m in measure_ids), 2)
    coord = round(sum(measure_by_id[m]["coord"] for m in measure_ids), 2)
    logistics = round(sum(measure_by_id[m]["logistics"] for m in measure_ids), 2)

    batches = int(profile.get("annual_batches") or 30)
    upfront = round(cost + coord + logistics, 2)
    # 成本口径：认定、备案、产线改造是“一次性投入”，按年摊销而不是摊进每一批；
    # 因此净收益按“全年减免 − 一次性投入”计算，避免出现“每批净亏”的荒唐结论。
    annual_saving = round(tariff * batches, 2) if c["qualified"] else 0.0
    net_year = round(annual_saving - upfront, 2)
    payback = round(upfront / tariff, 2) if (c["qualified"] and tariff) else None

    w = profile["weights"]
    margin = min(max(c["gap_pp"], 0.0), 8.0) if c["qualified"] else c["gap_pp"]
    utility = round(
        w["alpha"] * margin
        + w["beta"] * (tariff if c["qualified"] else 0.0)
        - w["gamma"] * coord
        - w["delta"] * logistics
        - cost,
        2,
    )

    measures = [measure_by_id[m] for m in measure_ids]
    constraints = [{
        "name": m["name"], "owner": m["owner"],
        "lead": m["lead"], "clause": m["clause"], "ok": True,
    } for m in measures]

    # 动态生成 desc：用 profile 里的真实物料名和数值，不用硬编码 demo 文案
    dynamic_descs = [_desc_for(m, profile) for m in measures]

    return {
        "key": "+".join(measure_ids),
        "measure_ids": measure_ids,
        "name": " ＋ ".join(m["short"] for m in measures),
        "title": " ＋ ".join(m["name"] for m in measures),
        "desc": "；".join(dynamic_descs),
        "calc": c,
        "net_saving": net_year,
        "annual_saving": annual_saving,
        "upfront": upfront,
        "payback_batches": payback,
        "batches": batches,
        "saving": round(tariff, 2) if c["qualified"] else 0.0,
        "cost": cost,
        "coord": coord,
        "logistics": logistics,
        "utility": utility,
        "lead": max((m["lead"] for m in measures), key=_lead_rank) if measures else "—",
        "constraints": constraints,
        "clauses": sorted({m["clause"] for m in measures}),
    }


def _lead_rank(s):
    return {"30 天": 1, "6 周": 2, "90 天": 3}.get(s, 0)


def _suggestion_items(plan, profile=None):
    """未达标时反解：只改一个变量，要调到多少才能到 30%。

    返回结构化条目，供页面直接渲染成“改数达标方案”卡片。
    """
    c = (plan or {}).get("calc") or {}
    A = float(c.get("value") or 0)
    B = float(c.get("denominator") or 0)
    if c.get("qualified") or B <= 0 or A / B >= 0.3:
        return []
    rows = {r.get("key"): float(r.get("amount") or 0) for r in (c.get("rows") or [])}
    imported = rows.get("imported", 0.0)
    domestic = rows.get("domestic", 0.0)
    selfp = rows.get("self_produced", 0.0)
    price = rows.get("price", 0.0)
    cum = rows.get("cumulative", 0.0)
    need = max(0.0, 0.30 * B - A)
    x = need / 1.3
    u = need / 0.7

    items = []

    def add(key, title, current, target, direction, note):
        delta = target - current
        verb = "降低" if direction == "down" else "提高"
        items.append({
            "id": key, "title": title, "current": round(current, 2),
            "target": round(target, 2), "delta": round(delta, 2),
            "direction": direction, "note": note, "result_rate": 30.0,
            "text": f"{title}：{current:.2f} → {target:.2f} 万元（{verb} {abs(delta):.2f} 万元）",
        })

    if imported >= x > 0:
        add("imported", "压降进口料件", imported, imported - x, "down",
            "与供应商重谈价格，或替换为更低价的合规料件；成交价不能低于海关审价")
    dom_other = domestic - selfp
    if dom_other >= x > 0:
        plan_ids = set((plan or {}).get("measure_ids") or [])
        cut = 0.0
        for m in (profile or {}).get("measures") or []:
            if m.get("id") == "M3" and "M3" in plan_ids:
                cut = float(m.get("domestic_cut") or 0)
        raw_other = dom_other + cut
        delta_buf = (0.31 * B - A) / 1.31 if B > 0 else 0.0
        buf_target = raw_other - delta_buf if delta_buf > 0 else raw_other - x
        buf_tip = (f"；注意 {raw_other - x:.2f} 只是刚好 30.00% 的临界值、没有余量，"
                   f"建议留一点做到 {buf_target:.2f} 左右（约 31%），避免四舍五入或材料微调后掉线")
        if cut > 0:
            note = (f"你填的其他境内采购 {raw_other:.2f} 不用改就能被组合抵扣 {cut:.2f}；"
                    f"若还要再压降，把 BOM 改成 {raw_other - x:.2f}（组合口径合计 {raw_other - x + selfp - cut:.2f}，含自产 {selfp:.2f}）"
                    f"{buf_tip}")
        else:
            note = (f"你在 BOM 填的其他境内采购 {raw_other:.2f}；"
                    f"目标 {raw_other - x:.2f}，届时境内合计 {raw_other - x + selfp:.2f}（含自产 {selfp:.2f}）"
                    f"{buf_tip}")
        add("domestic", "压降境内采购", raw_other, raw_other - x, "down", note)
    if price > 0:
        add("price", "提高内销价", price, price + need, "up",
            "通过产品升级或定价调整实现；内销价受海关审价约束")
    if selfp > 0 and selfp + x <= domestic + 1e-9:
        add("self", "提高海南自产", selfp, selfp + x, "up",
            f"已填 {selfp:.2f} 万元，需列入自产货物目录并取得园区认定；上限为境内采购 {domestic:.2f} 万元")
    elif selfp > 0:
        note = f"已填 {selfp:.2f} 万元，接近境内采购上限 {domestic:.2f} 万元；单独靠自产难以达标，建议同时压降进口料件"
        items.append({"id": "self", "title": "海南自产已接近上限", "current": round(selfp, 2),
                      "target": round(domestic, 2), "delta": 0, "direction": "up",
                      "note": note, "result_rate": None, "text": note})
    elif domestic > 0:
        add("self", "新增海南自产", 0.0, x, "up",
            f"在境内采购中新增自产认定，上限 {domestic:.2f} 万元")
    if cum > 0:
        add("upstream", "提高上游累计增值", cum, cum + u, "up",
            "需上游企业备案并留存工序追溯；可与自产、工序内移叠加")
    return items


def _suggestions(plan, profile=None):
    return [x["text"] for x in _suggestion_items(plan, profile)]


def suggestions_for(plan, profile=None):
    """按当前所选方案（含组合）反解：只改一项时各数值应调到多少。"""
    c = (plan or {}).get("calc") or {}
    return {
        "base": {"key": plan.get("key") if plan else "", "name": plan.get("name") if plan else "",
                 "rate_pct": c.get("rate_pct")},
        "suggestions": _suggestions(plan, profile),
        "plans": _suggestion_items(plan, profile),
    }


def search(profile=None):
    profile = profile or _prof.default()
    passed, excluded = firm_screening(profile)
    base = evaluate((), profile)
    base_rate = base["calc"]["rate_pct"]
    results = [evaluate(s, profile) for s in _subsets(profile)]
    for r in results:
        r["delta_pp"] = round(r["calc"]["rate_pct"] - base_rate, 2)

    # 只保留真正改善增值率的组合；无效（0 增益）或负向组合不展示，避免“推荐一个不达标方案”
    usable = [r for r in results if r["measure_ids"] and r["delta_pp"] > 0.005]
    qualified = [r for r in usable if r["calc"]["qualified"]]
    if qualified:
        ranked = sorted(qualified, key=lambda r: (-r["utility"], -r["net_saving"]))
    elif usable:
        ranked = sorted(usable, key=lambda r: (-r["calc"]["rate_pct"], r["calc"]["gap_pp"]))
    else:
        ranked = []
    for i, r in enumerate(ranked):
        r["rank"] = i + 1

    shown = [r for r in ranked if len(r["measure_ids"]) == 1][:3]
    shown_kind = "single"
    # 某些企业没有任何单项措施能达标，此时改展示最优组合，避免空列表。
    if not shown and ranked:
        shown = ranked[:3]
        shown_kind = "combination"
    if not ranked:
        # 三项措施对当前数据都没有增益：仍然展示三张卡，但全部标“不适用”，不标推荐
        shown = [r for r in results if len(r["measure_ids"]) == 1][:3]
        shown_kind = "none"
    best_key = ranked[0]["key"] if qualified and ranked else None
    _sug = max(shown, key=lambda r: r["calc"]["rate_pct"]) if shown else (ranked[0] if ranked else base)
    for r in shown:
        r["recommended"] = r["key"] == best_key
    others = [r for r in ranked if r not in shown]

    return {
        "all": results,
        "shown": sorted(shown, key=lambda r: -r["utility"]),
        "others": others,
        "stats": {
            "combos_total": len(results),
            "combos_qualified": len(qualified),
            "combos_usable": len(usable),
            "firms_total": len(profile["firms"]),
            "firms_passed": len(passed),
            "shown": len(shown),
            "shown_kind": shown_kind,
            # 未达标时前端要如实提示，不能把“差距最小”当成“推荐”
            "any_qualified": len(qualified) > 0,
            "base_qualified": base["calc"]["qualified"],
            "base_rate_pct": base_rate,
            "best_rate_pct": ranked[0]["calc"]["rate_pct"] if ranked else base_rate,
            "best_gap_pp": ranked[0]["calc"]["gap_pp"] if ranked else base["calc"]["gap_pp"],
            "shown_best_rate_pct": max((r["calc"]["rate_pct"] for r in shown), default=base_rate),
            "shown_best_gap_pp": max((r["calc"]["gap_pp"] for r in shown), default=base["calc"]["gap_pp"]),
            "suggest_base": {"key": _sug["key"], "name": _sug["name"],
                             "rate_pct": _sug["calc"]["rate_pct"]},
            "suggestions": _suggestions(_sug, profile),
            "suggest_plans": _suggestion_items(_sug, profile),
        },
        "excluded_firms": excluded,
        "weights": profile["weights"],
    }


def by_key(key, profile=None):
    profile = profile or _prof.default()
    for r in search(profile)["all"]:
        if r["key"] == key:
            return r
    raise KeyError(key)


def graph(measure_ids=(), profile=None):
    profile = profile or _prof.default()
    fin = policy.financials(measure_ids, profile)
    firms = profile["firms"]
    processes = profile["processes"]
    base_map = profile["base_firm_of_process"]

    nodes = [{
        "id": "IN", "type": "material", "name": "进口料件",
        "sub": f"{fin['imported']:g} 万元", "value": 0.0, "firm": None,
    }]
    max_v = max((p["value_add"] for p in processes), default=1)
    for p in processes:
        firm_id = base_map.get(p["id"])
        firm = next((f for f in firms if f["id"] == firm_id), firms[0] if firms else None)
        nodes.append({
            "id": p["id"], "type": "process", "name": p["name"],
            "sub": f"{firm['name'] if firm else ''} · +{p['value_add']:g} 万",
            "value": p["value_add"], "firm": firm_id, "days": p["days"],
            "clause": p["clause"], "heat": round(p["value_add"] / max_v, 3),
        })
    nodes.append({
        "id": "OUT", "type": "sale", "name": "内销内地",
        "sub": f"{fin['price']:g} 万元", "value": 0.0, "firm": None,
    })
    edges = [{"from": a["id"], "to": b["id"]} for a, b in zip(nodes, nodes[1:])]

    return {
        "nodes": nodes, "edges": edges,
        "domestic_items": profile["domestic_items"],
        "self_produced": fin["self_produced"],
        "cumulative": fin["cumulative"],
        "firms": firms,
        "excluded_firms": firm_screening(profile)[1],
    }
