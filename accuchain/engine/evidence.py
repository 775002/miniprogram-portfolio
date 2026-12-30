# -*- coding: utf-8 -*-
"""取证稽核：申报底稿、证据链、红队问答与一键报告。"""

from . import data


def checklist(measure_ids, profile=None):
    ids = set(measure_ids)
    out = []
    source = (profile or {}).get("checklist") or data.CHECKLIST
    for item in source:
        it = dict(item)
        it["clause_no"] = data.cite(it.get("clause", ""))
        it.setdefault("proves", "")
        if it["id"] == "E8":
            it["status"] = "ready" if "M1" in ids else "pending"
            it["detail"] = "已取得园区认定证明" if "M1" in ids else "需 90 天完成认定"
        elif it["id"] == "E6":
            it["status"] = "ready" if "M2" in ids else "pending"
            it["detail"] = "已完成关联企业备案" if "M2" in ids else "需 A / 上游企业关联备案"
        else:
            it["detail"] = "已归档，可随时调阅"
        out.append(it)

    ready = sum(1 for i in out if i["status"] == "ready")
    return {
        "items": out,
        "ready": ready,
        "total": len(out),
        "completeness": round(ready / len(out) * 100, 0),
    }


def red_team(measure_ids):
    ids = set(measure_ids)
    out = []
    for qa in data.RED_TEAM:
        item = dict(qa)
        if item["clause"] == "P-03":
            item["status"] = "已回应" if "M1" in ids else "待补证"
        elif item["clause"] == "P-04":
            item["status"] = "已回应" if "M2" in ids else "待补证"
        else:
            item["status"] = "需留存价格证据"
        out.append(item)
    return out


def evidence_chain(steps):
    """把 Agent 运行轨迹转成可展示的证据链节点。"""
    return [{
        "step": i + 1,
        "agent": s["agent"],
        "summary": s["summary"],
        "proof": s["proof"],
        "prev": s["prev_proof"] or "genesis",
        "clause": s.get("clause", "—"),
    } for i, s in enumerate(steps)]


def report(product, calc, plan, allocation, checks, trace, version):
    lines = []
    lines.append(f"# 加工增值率测算报告")
    lines.append("")
    lines.append(f"- 产品：{product['name']}")
    lines.append(f"- 场景：{product['scene']}")
    lines.append(f"- 政策版本：{version}")
    lines.append(f"- 采用方案：{plan['title']}")
    lines.append("")
    lines.append("## 一、测算结果")
    lines.append("")
    lines.append(f"增值率 **{calc['rate_pct']}%**（门槛 30%，"
                 + ("达标" if calc["qualified"] else "不达标")
                 + f"，裕度 {calc['gap_pp']:+.2f} pp）")
    lines.append("")
    lines.append(f"算式：`{calc['expr']} = {calc['rate_pct']}%`")
    lines.append("")
    lines.append("| 项目 | 金额（万元） | 条款 |")
    lines.append("|---|---:|---|")
    for r in calc["rows"]:
        lines.append(f"| {r['name']} | {r['amount']:g} | {r['clause']} |")
    lines.append("")
    lines.append("## 二、方案对比")
    lines.append("")
    lines.append("| 方案 | 增值率 | 裕度 | 实施成本 | 协调成本 | 综合效用 |")
    lines.append("|---|---:|---:|---:|---:|---:|")
    for p in plan["shown"]:
        lines.append(f"| {p['title']} | {p['calc']['rate_pct']}% | "
                     f"{p['calc']['gap_pp']:+.2f} pp | {p['cost']:g} | {p['coord']:g} | {p['utility']:g} |")
    lines.append("")
    lines.append("## 三、增值贡献分配（Shapley 值）")
    lines.append("")
    for p in allocation["players"]:
        lines.append(f"- {p}：{allocation['phi'][p]} 万元（{allocation['share'][p]}%）")
    lines.append("")
    lines.append(f"> {allocation['hint']}")
    lines.append("")
    lines.append("## 四、单证清单")
    lines.append("")
    for i in checks["items"]:
        mark = "✓" if i["status"] == "ready" else "○"
        lines.append(f"- {mark} {i['name']}（{i['clause']}）{i.get('detail', '')}")
    lines.append("")
    lines.append("## 五、证据链")
    lines.append("")
    for t in trace:
        lines.append(f"{t['step']}. {t['agent']} — {t['summary']} `#{t['proof']}`")
    lines.append("")
    lines.append("---")
    lines.append("本报告由规则引擎生成，所有数字可追溯到条款与算式；示例数据，最终以海关认定为准。")
    return "\n".join(lines)
