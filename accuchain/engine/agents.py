# -*- coding: utf-8 -*-
"""L2 Agent 层：六个 Agent + 编排器（支持自定义企业档案）。"""

import hashlib
import json
import time

from . import chain, evidence, policy, profile as _prof, shapley


def _canon(obj):
    return json.dumps(obj, sort_keys=True, ensure_ascii=False, separators=(",", ":"))


def _proof(prev, payload):
    return hashlib.sha256((prev + _canon(payload)).encode("utf-8")).hexdigest()[:16]


class Agent:
    id = ""
    name = ""
    role = ""

    def run(self, ctx):
        raise NotImplementedError


class PolicyAgent(Agent):
    id = "a1"
    name = "① 政策解析"
    role = "把政策文本变成结构化条款"

    def run(self, ctx):
        profile = ctx["profile"]
        plan = ctx["plan"]
        ids = set()
        for mid in plan.get("measure_ids", []):
            m = next((x for x in profile["measures"] if x["id"] == mid), None)
            if m:
                ids.add(m["clause"])
        ids.update({"P-01", "P-02", "P-06", "P-07"})
        clauses = [c for c in profile["clauses"] if c["id"] in ids]
        out = {"policy_version": profile.get("policy_version", ""), "clauses": clauses}
        summary = f"锁定 {len(clauses)} 条条款"
        return summary, out, "P-01"


class ModelingAgent(Agent):
    id = "a2"
    name = "② 企业建模"
    role = "BOM / 工艺路线 → 增值图谱"

    def run(self, ctx):
        profile = ctx["profile"]
        g = chain.graph(ctx["plan"]["measure_ids"], profile)
        passed, excluded = chain.firm_screening(profile)
        out = {"graph": g, "screening": {"passed": [f["id"] for f in passed],
                                         "excluded": excluded}}
        summary = (f"{len(g['nodes'])} 个节点、{len(g['edges'])} 条边；"
                   f"候选企业 {len(profile['firms'])} 家，{len(excluded)} 家被约束排除")
        return summary, out, "P-01"


class CalcAgent(Agent):
    id = "a3"
    name = "③ 增值测算"
    role = "确定性规则引擎，LLM 不参与算术"

    def run(self, ctx):
        profile = ctx["profile"]
        base = policy.calc(policy.financials([], profile), profile)
        cur = policy.calc(policy.financials(ctx["plan"]["measure_ids"], profile), profile)
        out = {"base_calc": base, "calc": cur}
        summary = (f"现状 {base['rate_pct']}%（缺口 {abs(base['gap_pp']):.1f} pp）→ "
                   f"方案 {cur['rate_pct']}%（{cur['gap_pp']:+.2f} pp）")
        return summary, out, "P-02"


class ChainAgent(Agent):
    id = "a4"
    name = "④ 组链优化"
    role = "措施组合 × 候选企业，穷举求最优"

    def run(self, ctx):
        profile = ctx["profile"]
        res = chain.search(profile)
        out = {"search": res["stats"], "plans": res["shown"], "plans_all": res["all"],
               "plans_others": res["others"],
               "excluded_firms": res["excluded_firms"], "weights": res["weights"]}
        summary = (f"搜索 {res['stats']['combos_total']} 种组合，"
                   f"{res['stats']['combos_qualified']} 种达标，输出前 {len(res['shown'])} 套")
        return summary, out, "P-02"


class AllocationAgent(Agent):
    id = "a5"
    name = "⑤ 贡献分配"
    role = "Shapley 值，把贡献变成公式"

    def run(self, ctx):
        profile = ctx["profile"]
        alloc = shapley.allocate(ctx["plan"]["measure_ids"], profile)
        out = {"allocation": alloc}
        summary = " / ".join(f"{p} {alloc['phi'][p]:g}" for p in alloc["players"])
        return summary, out, "P-04"


class EvidenceAgent(Agent):
    id = "a6"
    name = "⑥ 取证稽核"
    role = "底稿、单证、红队问答"

    def run(self, ctx):
        checks = evidence.checklist(ctx["plan"]["measure_ids"], ctx["profile"])
        red = evidence.red_team(ctx["plan"]["measure_ids"])
        out = {"checklist": checks, "red_team": red}
        summary = f"单证齐备 {checks['ready']}/{checks['total']}，红队 {len(red)} 问已备答"
        return summary, out, "P-07"


AGENTS = [PolicyAgent(), ModelingAgent(), CalcAgent(), ChainAgent(),
          AllocationAgent(), EvidenceAgent()]


def run(plan_key=None, profile=None):
    # 已构建好的 profile 直接使用，避免二次 build 丢掉 measures / processes
    if not (isinstance(profile, dict) and "measures" in profile and "processes" in profile):
        profile = _prof.build(profile or {})

    # 先跑一次组链搜索拿到所有方案（用 profile）
    search = chain.search(profile)
    if plan_key is None:
        plan_key = search["shown"][0]["key"] if search["shown"] else (search["all"][0]["key"] if search["all"] else None)
    plan = next((p for p in search["all"] if p["key"] == plan_key), None)
    if plan is None:
        plan = search["shown"][0] if search["shown"] else (search["all"][0] if search["all"] else {"key": "", "measure_ids": [], "calc": policy.calc(policy.financials([], profile), profile)})

    ctx = {"plan": plan, "plan_key": plan["key"], "profile": profile}
    steps, prev = [], ""

    for a in AGENTS:
        t0 = time.perf_counter()
        summary, out, clause = a.run(ctx)
        ms = round((time.perf_counter() - t0) * 1000, 1)
        ctx.update(out)
        proof = _proof(prev, {"agent": a.id, "out": out})
        steps.append({
            "agent": a.name, "role": a.role, "summary": summary,
            "clause": clause, "proof": proof, "prev_proof": prev, "ms": ms,
        })
        prev = proof

    trace = evidence.evidence_chain(steps)
    calc = ctx["calc"]

    # 动态 traces：所有数字从 profile / plan 取，不硬编码
    traces = [
        {
            "key": "rate", "label": "增值率", "value": f"{calc['rate_pct']}%",
            "expr": calc["expr"], "clause": "P-02",
            "inputs": [{"name": r["name"], "amount": r["amount"]} for r in calc["rows"]
                       if r["key"] in ("imported", "domestic", "self_produced", "cumulative", "price")],
            "proof": steps[2]["proof"],
        },
        {
            "key": "value", "label": "增值额", "value": f"{calc['value']:g} 万元",
            "expr": calc["expr"],
            "clause": "P-02",
            "inputs": [{"name": "内销价", "amount": calc["rows"][4]["amount"]},
                       {"name": "可扣除境内采购", "amount": calc["deductible"]}],
            "proof": steps[2]["proof"],
        },
        {
            "key": "gap", "label": "达标裕度", "value": f"{calc['gap_pp']:+.2f} pp",
            "expr": f"{calc['rate_pct']:g}% − 30%",
            "clause": "P-01",
            "inputs": [{"name": "增值率", "amount": calc["rate_pct"]},
                       {"name": "门槛", "amount": 30.0}],
            "proof": steps[2]["proof"],
        },
        {
            "key": "saving", "label": "关税节省",
            "value": f"{plan.get('saving', 0):g} 万元 / 批",
            "expr": f"{profile['imported']:g} × {profile['tariff_rate'] * 100:g}%",
            "clause": "P-01",
            "inputs": [{"name": "进口料件", "amount": profile["imported"]},
                       {"name": "关税率", "amount": profile["tariff_rate"] * 100}],
            "proof": steps[3]["proof"],
        },
    ]

    # 动态贡献分配 trace
    alloc = ctx["allocation"]
    if alloc.get("phi"):
        top_player = max(alloc["phi"], key=alloc["phi"].get)
        recent = sorted(alloc["table"], key=lambda x: len(x["coalition"]))[-3:]
        traces.append({
            "key": f"phi_{top_player}",
            "label": f"{alloc.get('player_names', {}).get(top_player, top_player)} 的 Shapley 贡献",
            "value": f"{alloc['phi'][top_player]:g} 万元",
            "expr": "φᵢ = Σ w(S)·[v(S∪{i}) − v(S)]",
            "clause": "P-04",
            "inputs": [{"name": r["coalition_names"], "amount": r["value"]} for r in recent],
            "proof": steps[4]["proof"],
        })

    profile_hash = hashlib.sha256(_canon(profile).encode("utf-8")).hexdigest()[:16]

    return {
        "profile_hash": profile_hash,
        "product": profile["product"],
        "annual_batches": profile["annual_batches"],
        "version": profile.get("policy_version", ""),
        "plan_key": plan["key"],
        "plan": plan,
        "plans": ctx["plans"],
        "plans_all": ctx["plans_all"],
        "plans_others": ctx["plans_others"],
        "search": ctx["search"],
        "advice": chain.suggestions_for(plan, profile),
        "weights": ctx["weights"],
        "base_calc": ctx["base_calc"],
        "calc": ctx["calc"],
        "graph": ctx["graph"],
        "screening": ctx["screening"],
        "excluded_firms": ctx["excluded_firms"],
        "allocation": ctx["allocation"],
        "checklist": ctx["checklist"],
        "red_team": ctx["red_team"],
        "clauses": ctx["clauses"],
        "all_clauses": profile["clauses"],
        "steps": steps,
        "evidence_chain": trace,
        "traces": traces,
        "profile_snapshot": profile,
        "generated_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "total_ms": round((time.perf_counter() - t0) * 1000 if False else 0, 1),
        "source_note": "企业数据为现场输入；政策条款来自海关总署官方公告，条款 ID 与原文对应。",
    }


def make_report(plan_key=None, profile=None):
    state = run(plan_key, profile)
    plan_info = {"title": state["plan"]["title"], "shown": state["plans"]}
    return evidence.report(
        state["product"], state["calc"], plan_info, state["allocation"],
        state["checklist"], state["evidence_chain"], state["version"],
    ), state
