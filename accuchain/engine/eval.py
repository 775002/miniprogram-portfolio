"""P4 金标准自评与影子评测。

金标准：15 条确定性断言，覆盖测算、方案、分配、证据链、单证、政策、流程。
影子评测：把系统结论与人工登记的海关结果对比，统计一致率。
"""
from . import agents, data, memory, orchestra, selfimprove, workflow


def _plan(st, key):
    return next(p for p in st["plans"] if p["key"] == key)


def golden():
    st = agents.run("M1")
    base, calc = st["base_calc"], st["calc"]
    m2 = agents.run("M2")
    m3 = agents.run("M3")
    alloc = st["allocation"]
    items = []

    def chk(name, ok, detail=""):
        items.append({"name": name, "ok": bool(ok), "detail": detail})

    chk("基线增值率 25%", abs(base["rate_pct"] - 25.0) < 0.01, f"{base['rate_pct']}%")
    chk("M1 增值率 36.36%", abs(calc["rate_pct"] - 36.36) < 0.02, f"{calc['rate_pct']}%")
    chk("M2 增值率 31.67%", abs(m2["calc"]["rate_pct"] - 31.67) < 0.02, f"{m2['calc']['rate_pct']}%")
    chk("M3 增值率 30.43%", abs(m3["calc"]["rate_pct"] - 30.43) < 0.02, f"{m3['calc']['rate_pct']}%")
    chk("三方案均达标", all(p["calc"]["qualified"] for p in st["plans"]), "")
    chk("推荐方案为 M1", _plan(st, "M1").get("recommended") in (True, None) and st["plan_key"] == "M1", "")
    chk("年免税额 240 万", abs(_plan(st, "M1").get("saving", 0) * data.BASE["annual_batches"] - 240) < 0.5,
        f"{_plan(st, 'M1').get('saving')}×30")
    chk("Shapley 合计 240 万", abs(alloc["total"] - 240) < 0.01, f"{alloc['total']}")
    chk("份额 80/13/7（链主溢价）", [round(alloc["share"][p]) for p in alloc["players"]] == [80, 13, 7],
        str([alloc["share"][p] for p in alloc["players"]]))
    chk("效率性成立", abs(sum(alloc["phi"].values()) - alloc["total"]) < 0.01, "")
    chk("证据链 6 步连续", len(st["evidence_chain"]) == 6, f"{len(st['evidence_chain'])} 步")
    chk("单证 8 张、初始缺 1", st["checklist"]["total"] == 8 and (st["checklist"]["total"] - st["checklist"]["ready"]) == 1,
        f"{st['checklist']['ready']}/{st['checklist']['total']}")
    chk("门槛 30%", calc["threshold_pct"] == 30, f"{calc['threshold_pct']}%")
    chk("政策条款 ≥60 条", len(data.CLAUSES) >= 60, f"{len(data.CLAUSES)} 条")
    chk("流程 10 状态 / 3 闸门", len(workflow.STATES) == 10 and len(workflow.GATES) == 3,
        f"{len(workflow.STATES)} 状态")
    tool_names = {t["function"]["name"] for t in orchestra.TOOLS}
    ro_ok = bool(orchestra.SPECIALIST_TOOLS) and orchestra.SPECIALIST_TOOLS <= tool_names \
        and not any(k in n for n in orchestra.SPECIALIST_TOOLS for k in ("submit", "write", "delete"))
    chk("L5 临时专家仅只读工具", ro_ok, f"{len(orchestra.SPECIALIST_TOOLS)} 个只读工具")
    l5 = selfimprove.status()
    chk("L5 自改进闭环就绪", {"lessons", "patches", "shadow", "counts"} <= set(l5),
        f"教训 {l5['counts']['lessons']} 条 / 补丁 {l5['counts']['patches']} 条")

    total = len(items)
    passed = sum(1 for i in items if i["ok"])
    return {"passed": passed, "total": total, "items": items,
            "ok": passed == total, "generated_at": agents.run("M1").get("generated_at", "")}


def shadow():
    """系统结论 vs 人工登记的海关结果。"""
    rows = memory.list_cases("", 200)
    settled = [r for r in rows if r["outcome"] in ("granted", "rejected")]
    agree = sum(1 for r in settled
                if (r["verdict"] == "approve" and r["outcome"] == "granted")
                or (r["verdict"] in ("revise", "reject") and r["outcome"] == "rejected"))
    return {
        "samples": len(rows), "settled": len(settled), "agree": agree,
        "agree_rate": round(agree / len(settled) * 100, 1) if settled else None,
        "pending": len(rows) - len(settled),
    }
