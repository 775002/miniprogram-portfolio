# -*- coding: utf-8 -*-
"""L1 合作博弈：Shapley 值的精确计算（支持自定义联盟，不读硬编码底稿）。

φᵢ = Σ_{S⊆N\\{i}} |S|!·(n−|S|−1)!/n! · [v(S∪{i}) − v(S)]

联盟价值 v(S) 不再从 COALITION_PRESETS 取，而是**实时为 S 跑一遍规则引擎**：
取 S 中各企业对应的措施组合 → policy.calc → 若达标则省关税 = imported × tariff_rate，否则 0。
这样任意企业名单 / 任意措施额度都能算出 Shapley，真正同步。
"""

from itertools import combinations
from math import factorial

from . import chain as _chain, policy, profile as _prof

MAX_PLAYERS = 12


def _firm_va(profile):
    """企业在链内的增值额（按其工序 value_add 求和），用于把联盟价值按贡献分摊。"""
    proc_va = {p["id"]: p.get("value_add", 0.0) for p in (profile.get("processes") or [])}
    out = {}
    for f in profile["firms"]:
        v = sum(proc_va.get(x, 0.0) for x in (f.get("processes") or []))
        out[f["id"]] = v or 1.0
    return out


def _measure_owner_map(profile, measure_ids=None):
    """措施 → 可执行它的企业集合（owner 字段形如 "A / B / C"）。

    联盟 S 能执行某措施，只要 S 与 owner 集合有交集；所以切换方案时
    可用措施不同，v(S) 与 Shapley 分配随之变化，而不是三个方案一个结果。
    """
    firms = profile["firms"]
    ids = {f["id"] for f in firms}
    if measure_ids is None:
        measures = list(profile["measures"])
    else:
        chosen = set(measure_ids)
        measures = [m for m in profile["measures"] if m["id"] in chosen]
    mapping = {}
    for m in measures:
        owners = {x.strip() for x in str(m.get("owner", "")).replace("/", ",").split(",") if x.strip()}
        mapping[m["id"]] = (owners & ids) or set(ids)
    return mapping


def _coalition_value(member_ids, profile, owner_map, passed_ids):
    """联盟 S 的年关税节省。只有 S 全由备案合格企业组成时，才用其措施算达标率。"""
    if not member_ids:
        return 0.0
    # 链主必须在联盟里：红利由链主组织内销才拿得到，缺了链主这条链不成立
    firms = profile["firms"]
    leader = next((f["id"] for f in firms if f.get("role") == "链主"), firms[0]["id"] if firms else None)
    if leader and leader not in member_ids:
        return 0.0
    # 联盟成员中只要有一家不在 passed 里，整个联盟就无效
    for fid in member_ids:
        if fid not in passed_ids:
            return 0.0
    members = set(member_ids)
    mids = sorted({mid for mid, owners in owner_map.items() if owners & members})
    if not mids:
        return 0.0
    fin = policy.financials(mids, profile)
    c = policy.calc(fin, profile)
    if not c["qualified"]:
        return 0.0
    # 年化：单批节省 × 年批次数，与政策口径、PPT 的 240 万/年一致
    batches = profile.get("annual_batches") or 30
    total = profile["imported"] * profile["tariff_rate"] * batches
    # 按联盟实际分摊到的增值额计价：v(S) = 年节省 × 该联盟在链内的增值占比。
    # 这样单家企业只拿到自己那段增值对应的份额，不会出现“一家独吞 240 万”。
    va = _firm_va(profile)
    all_va = sum(va[f["id"]] for f in firms
                 if any(f["id"] in owners for owners in owner_map.values()))
    if not all_va:
        return round(total, 2)
    member_va = sum(va.get(fid, 0.0) for fid in member_ids
                    if any(fid in owners for owners in owner_map.values()))
    return round(total * member_va / all_va, 2)


def value_table(profile, measure_ids=None):
    """为所有子集实时算 v(S)。只用备案合格企业。

    企业数超过 MAX_PLAYERS 时截断，避免 2^n 子集枚举把进程拖死。
    """
    firms = profile["firms"]
    passed, _ = _chain.firm_screening(profile)
    passed_ids = {f["id"] for f in passed}
    players = [f["id"] for f in firms if f["id"] in passed_ids]
    if not players:
        # 没有合格企业，退而用全部
        players = [f["id"] for f in firms]
        passed_ids = set(players)
    capped = len(players) > MAX_PLAYERS
    if capped:
        players = players[:MAX_PLAYERS]
    owner_map = _measure_owner_map(profile, measure_ids)
    table = {}
    for mask in range(1 << len(players)):
        members = frozenset(players[i] for i in range(len(players)) if mask & (1 << i))
        table[members] = _coalition_value(list(members), profile, owner_map, passed_ids)
    return table, players, capped


def compute(table, players):
    n = len(players)
    phi = {p: 0.0 for p in players}
    others = {p: [q for q in players if q != p] for p in players}

    for p in players:
        for r in range(n):
            for subset in combinations(others[p], r):
                s = frozenset(subset)
                weight = factorial(len(s)) * factorial(n - len(s) - 1) / factorial(n)
                phi[p] += weight * (table[s | {p}] - table[s])

    total = sum(phi.values())
    return {
        "players": players,
        "phi": {k: round(v, 2) for k, v in phi.items()},
        "total": round(total, 2),
        "share": {k: round(v / total * 100, 1) if total else 0.0 for k, v in phi.items()},
    }


def sensitivity(table, players, delta=0.10):
    """逐个扰动两两联盟价值，观察分配区间。"""
    ranges = {p: [None, None] for p in players}
    pair_keys = [frozenset(k) for k in combinations(players, 2)]
    for pair in pair_keys:
        if pair not in table or table[pair] == 0:
            continue
        for factor in (1 - delta, 1 + delta):
            t = dict(table)
            t[pair] = round(table[pair] * factor, 2)
            phi = compute(t, players)["phi"]
            for p in players:
                lo, hi = ranges[p]
                if lo is None:
                    ranges[p] = [phi[p], phi[p]]
                else:
                    ranges[p] = [min(lo, phi[p]), max(hi, phi[p])]
    for p, v in ranges.items():
        if v[0] is None:
            ranges[p] = [0.0, 0.0]
    return {p: {"min": round(v[0], 1), "max": round(v[1], 1)} for p, v in ranges.items()}


def allocate(measure_ids, profile=None):
    profile = profile or _prof.default()
    table, players, capped = value_table(profile, measure_ids)
    res = compute(table, players)
    sens = sensitivity(table, players)

    phi = res["phi"]
    ordered = sorted(players, key=lambda p: -phi[p])
    top, second = ordered[0], ordered[1] if len(ordered) > 1 else ordered[0]
    gap = round(phi[top] - phi[second], 1)

    firm_names = {f["id"]: f["name"] for f in profile["firms"]}
    top_name, second_name = firm_names.get(top, top), firm_names.get(second, second)

    if gap < 5:
        hint = f"{top_name} 与 {second_name} 的贡献仅差 {gap} 万元，建议设置保底分配条款，避免谈判破裂。"
    else:
        hint = f"{top_name} 的边际贡献比 {second_name} 高 {gap} 万元，分配差距可解释，建议在协议中固化公式。"

    shares = res["share"]
    uniform = len(shares) > 1 and len({round(v, 1) for v in shares.values()}) == 1
    concentrated = bool(shares) and max(shares.values()) >= 99.9
    pending = False
    no_base = False
    if res["total"] <= 0:
        calc = _chain.evaluate(measure_ids or [], profile)["calc"]
        ids = list(res["players"]) or [f["id"] for f in profile["firms"]]
        pot_total = round(profile["imported"] * profile["tariff_rate"]
                          * (profile.get("annual_batches") or 30), 2)
        pending = True
        if pot_total <= 0:
            # 没有进口料件 → 不产生关税减免，φ 全为 0 是正确结论，不能包装成“预计分配”
            phi = {i: 0.0 for i in ids}
            shares = {i: 0.0 for i in ids}
            res["players"] = ids
            no_base = True
            hint = ("这条链的进口料件金额为 0，海关不产生关税减免，因此没有红利可分配。"
                    "如需演示分配，请回到 01 页补录进口料件金额与内销价。")
            explain = ("Shapley 分配的是“关税节省”。进口料件为 0 时任何联盟的 v(S) 都是 0，"
                       "φ 全为 0 是正确结果，不是页面故障；补上进口料件后会自动出现可分配金额。")
        else:
            # 有潜在红利但当前联盟不成立：给出“达标后预计分配”，避免页面只显示一排 0 元
            va = _firm_va(profile)
            base_va = sum(va.get(i, 0.0) for i in ids)
            if base_va > 0:
                phi = {i: round(pot_total * va.get(i, 0.0) / base_va, 2) for i in ids}
            else:
                phi = {i: round(pot_total / len(ids), 2) for i in ids} if ids else {}
            total_pot = round(sum(phi.values()), 2)
            shares = {i: (round(v / total_pot * 100, 1) if total_pot else 0.0) for i, v in phi.items()}
            res["players"] = ids
            if calc["qualified"]:
                hint = ("当前方案自身已达标，但参与分配的联盟因备案 / 产能校验未能成立，"
                        "实际可分配仍为 0；请回 01 页检查企业备案状态。")
                explain = ("v(S) 只在“所有成员都通过备案与产能校验”时才大于 0；"
                           "当前合格企业凑不成有效联盟，所以 φ 全为 0。补齐备案后这里会自动出现分配。")
            else:
                hint = (f"当前增值率 {calc['rate_pct']}%，距 30% 还差 {abs(calc.get('gap_pp') or 0)} 个百分点，"
                        "现在没有免税额可分配；下方数字是“达标后”的预计分配，仅供谈判参考。")
                explain = ("实际 v(S) 全为 0：增值率没到 30%，海关不产生免税额度，所以当前没有红利可分。"
                           f"预估口径：增值率一旦达标，年节省约 {total_pot:g} 万元，"
                           "按各企业增值贡献占比分摊；补齐自产货物、上游增值或内移工序后，这里会自动变成实际分配。")
    elif concentrated:

        explain = (f"本方案下只有 {top_name} 单独达标；其他企业单独加入都无法让任何联盟新增达标批次，"
                   f"所以 v(S) 只在含 {top_name} 时为 {res['total']:g} 万元，φ 按公式全部归它。"
                   f"这是公式结果，不是系统写死；若希望共享，应在协议中约定保底分配或按投入成本分摊。")
    elif uniform:
        explain = (f"本方案下每家企业单独都能达标，任何联盟的 v(S) 都等于 {res['total']:g} 万元，"
                   "每家的边际贡献完全相同，Shapley 公式在该数据下的唯一解就是平分。"
                   "若要拉开差距，需要让各家的措施额度或增值率不同（例如只给部分企业备案）。")
    else:
        explain = (f"按 φᵢ = Σ w(S)·[v(S∪{{i}}) − v(S)] 逐联盟累加：{top_name} 的边际贡献最高，"
                   f"比 {second_name} 多 {gap} 万元。")
        # 讲清 Shapley 与“按增值额比例分”的差别：缺链主的联盟 v(S)=0，
        # 链主的否决权会被公式计入，因此 φ 通常高于其增值额占比。
        va = _firm_va(profile)
        base_va = sum(va.get(p, 0.0) for p in res["players"])
        if base_va > 0:
            prop = round(res["total"] * va.get(top, 0.0) / base_va, 1)
            if phi[top] > prop + 0.5:
                explain += (f"若直接按增值额比例分，{top_name} 只拿 {prop:g} 万元；"
                            f"多出的 {round(phi[top] - prop, 1):g} 万元是“缺它联盟不成立”的组织溢价。")

    table_rows = []
    for k, v in sorted(table.items(), key=lambda kv: (len(kv[0]), "".join(sorted(kv[0])))):
        label = "".join(sorted(k)) or "∅"
        table_rows.append({
            "coalition": label,
            "coalition_names": " + ".join(firm_names.get(x, x) for x in sorted(k)) or "空联盟",
            "value": v, "size": len(k),
        })

    return {
        "players": res["players"],
        "player_names": {p: firm_names.get(p, p) for p in res["players"]},
        "table": table_rows,
        "phi": phi,
        "share": shares,
        "total": round(sum(phi.values()), 2),
        "pending": pending,
        "no_base": no_base,
        "capped": capped,
        "cap_note": (f"企业共 {len(profile['firms'])} 家，超过 {MAX_PLAYERS} 家上限；"
                     f"为避免组合爆炸，Shapley 仅按前 {MAX_PLAYERS} 家计算，其余企业未参与本轮分配。")
                    if capped else "",
        "sensitivity": sens,
        "hint": hint,
        "explain": explain,
        "plan_measures": list(measure_ids or []),
        "formula": "φᵢ = Σ w(S)·[v(S∪{i}) − v(S)]",
        "weight": "w(S) = |S|!·(n−|S|−1)! / n!",
        "unit": "万元 / 年",
    }
