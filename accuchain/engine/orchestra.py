"""多智能体编排：Planner / Clerk / Filer / Auditor 四方协作（L4 动态派发）。

- Planner 不再输出固定流水线，而是按目标动态派发角色与步骤，并决定最大轮次
- Planner/Auditor 可按需临时创建只读专家（specialist），实现自组织分工
- Auditor 的 revise 可附带补充取证子任务，下一轮先取证再重报
- 历史教训与已批准补丁自动注入提案/复核上下文（L5 自改进）
- 每个角色是独立的大模型实例，拥有各自的工具白名单（最小权限）
- Auditor 只有只读权限 + 一票否决；Filer 的数字必须来自工具
- 无 Key 时走离线角色模拟，轨迹结构与动态派发字段保持一致
"""
import hashlib
import json
import re
import time

from . import agent, agents, data, exporting, memory, selfimprove
from .tools import TOOLS, call_tool

MAX_ROUNDS = 3
T_EXAMPLES = {"M1", "M2", "M3"}
DISPATCH_ROLES = {"clerk", "filer", "auditor", "specialist"}
SPECIALIST_TOOLS = {"get_product_info", "calc_value_added", "list_plans", "list_documents",
                    "allocate_contribution", "search_policy", "read_document",
                    "recall_cases", "verify_consistency", "calc_export"}

PLANNER_SYSTEM = """你是多智能体申报组的 Planner（规划员），只做任务派发，不做计算。
按用户目标决定这一单需要哪些角色、各自做什么，并给出最大复核轮次。
输出且只输出 JSON：
{"plan":[{"role":"clerk","task":"具体取证动作"},
         {"role":"specialist","name":"原产地核查专家","tools":["read_document","search_policy"],"task":"专项核查动作"},
         {"role":"filer","task":"具体提案动作"},
         {"role":"auditor","task":"具体复核动作"}],
 "focus":"本轮最需要回答的问题","need_docs":true,"max_rounds":2}
要求：
1. role 只能是 clerk / specialist / filer / auditor；必须包含 filer 与 auditor，最多 5 步。
2. specialist 最多 2 个，须给出中文 name 与 tools；tools 只能从只读工具集选择
   （read_document、search_policy、calc_value_added、calc_export、list_documents、list_plans、
    get_product_info、recall_cases、verify_consistency、allocate_contribution）。
3. 目标涉及已上传单证时派发 clerk；涉及归类/原产地/审价争议、或涉及出口退税/RCEP 原产地时可派 specialist。
4. max_rounds 取 1-3：事实清楚的 1 轮，需要补证/复核的 2-3 轮。
5. 不得出现任何具体数字；涉及金额、税率时写"由 Filer 计算"。
6. 目标涉及出口（退税、原产地、RCEP、对方关税）时，Filer 与 Auditor 的任务描述里须点名使用 calc_export。"""

CLERK_SYSTEM = """你是申报组的 Clerk（取证员），只负责读单证、核对字段，不改结论。
可用工具：list_documents、read_document。先列清单，再读用户上传的文件。
输出且只输出 JSON：
{"facts":[{"doc":"文件名","hs":"","amount":"","origin":"","date":""}],"missing":["缺的单证"],"notes":["异常点"]}"""

FILER_SYSTEM = """你是申报组的 Filer（申报员），负责给出可复核的申报提案。
铁律：
1. 所有数字必须来自工具返回，严禁自己算；方案结论用 calc_value_added，单证用 list_documents。
2. 政策依据必须用 search_policy 查到的条款号，不要凭记忆。
3. 涉及出口（退税、原产地、RCEP、对方关税）时，必须用 calc_export 取数，
   不得用内销增值率代替出口口径。
4. 最终输出且只输出 JSON：
{"proposal":{"plan":"方案名或代号","rate_pct":0,"gap_pp":0,"qualified":true,
"duty_saved_year":0,"missing_docs":[],"clauses":["P-0x"],
"export":{"dest":"目的国","refund_year":0,"rvc_pct":0,"origin_ok":true,
"dest_duty_saved_year":0,"total_year":0}},"statement":"150字内的申报建议，结尾须写“以海关认定为准”"}
出口相关字段仅在出口场景填写，其余场景 export 可省略或置 null。
数字保留 2 位小数；没有依据的字段填 null，不要编。"""

AUDITOR_SYSTEM = """你是申报组的 Auditor（审核员），只有只读权限，但拥有一票否决权。
职责：逐项核对 Filer 的提案，宁严勿宽。
核对表：
1. 增值率、增值额、免税额是否与工具复算一致（用 calc_value_added 复算）
2. 引用的条款号是否真实存在（用 search_policy 验证）
3. 达标判断是否正确（>=30% 才达标）
4. 单证是否齐备（用 list_documents）
5. 是否声明"以海关认定为准"这类边界
6. 涉及出口时，退税、RVC、原产判定、对方关税节省是否与 calc_export 复算一致（用 calc_export 复算，
   注意 RVC 门槛为 40%，且不得把内销增值率当成出口口径）
输出且只输出 JSON：
{"verdict":"approve|revise|reject","issues":[{"clause":"P-0x","problem":"问题","fix":"怎么改"}],
 "subtasks":[{"role":"clerk|specialist","name":"可选专家名","tools":["只读工具"],"task":"下一轮需先补做的取证动作"}],
 "notes":["非阻断建议"],"checks":["已核对项"]}
判定规则（严格执行）：
- 只有四类属于实质问题，才可写进 issues 并要求 revise：
  a) 数字与工具复算不一致（含出口退税、RVC、对方关税节省与 calc_export 不一致）；
  b) 引用条款号不存在；c) 达标判断错误；d) 缺失单证未在提案中列明。
- verdict 为 revise 时，可在 subtasks 里派发 clerk 补充取证（最多 2 条），下一轮会先执行再重报。
- 措辞、补齐路径、责任人、时限、排版、是否提及其他方案，一律放进 notes，不得据此要求修订。
- 把未达标说成达标、编造条款，用 reject。
- 四类实质问题都不存在时，verdict 必须为 approve，subtasks 必须为空。"""

SPECIALIST_SYSTEM = """你是申报组按需创建的临时专家「{name}」，只做专项核查与取证，不改最终结论。
可用工具限于只读能力；所有结论必须有工具结果或条款原文支撑，找不到就明确说没有依据。
输出且只输出 JSON：
{{"findings":[{{"point":"发现","basis":"工具结果或条款号","impact":"对申报的影响"}}],
 "sources":["用到的工具或条款"],"notes":["边界与不确定性"]}}"""

ROLE_TOOLS = {
    "planner": [],
    "clerk": ["list_documents", "read_document"],
    "filer": ["get_product_info", "calc_value_added", "list_plans", "list_documents",
              "allocate_contribution", "search_policy", "read_document", "recall_cases",
              "calc_export"],
    "auditor": ["calc_value_added", "calc_export", "list_documents", "verify_consistency",
                "search_policy", "recall_cases"],
}
ROLE_NAMES = {"planner": "Planner 规划员", "clerk": "Clerk 取证员",
              "filer": "Filer 申报员", "auditor": "Auditor 审核员",
              "specialist": "Specialist 专项专家"}


# ---------------------------------------------------------------- helpers
def _tools_for(role, extra=None):
    if role == "specialist":
        allow = set(SPECIALIST_TOOLS) & set(extra or [])
        if not allow:
            allow = {"search_policy", "read_document"}
    else:
        allow = set(ROLE_TOOLS.get(role, []))
    return [t for t in TOOLS if t["function"]["name"] in allow]


def _json_block(text):
    """从模型输出里抠出第一个完整 JSON 对象。"""
    if not text:
        return None
    t = re.sub(r"```(?:json)?", "", text)
    start = t.find("{")
    while start != -1:
        depth = 0
        for i in range(start, len(t)):
            if t[i] == "{":
                depth += 1
            elif t[i] == "}":
                depth -= 1
                if depth == 0:
                    try:
                        return json.loads(t[start:i + 1])
                    except json.JSONDecodeError:
                        break
        start = t.find("{", start + 1)
    return None


def _call(messages, tools, key, temperature=0.2, max_tokens=800):
    payload = {"model": agent.MODEL, "messages": messages, "temperature": temperature,
               "max_tokens": max_tokens}
    if tools:
        payload["tools"] = tools
        payload["tool_choice"] = "auto"
    return agent._post(payload, key)


def _ping(progress, role, phase, **kw):
    """向编排器外层的进度通道汇报角色状态；无回调时零成本。"""
    if progress is None:
        return
    try:
        progress({"role": role, "phase": phase, **kw})
    except Exception:  # noqa: BLE001
        pass


def _run_role(role, task, plan_key, docs, key, max_steps=3, seed=None, spec=None,
              profile=None, progress=None):
    """跑一个角色的工具循环，返回 {content, trace, usage}。"""
    spec = spec or {}
    name = spec.get("name") if role == "specialist" else ROLE_NAMES.get(role, role)
    _ping(progress, role, "start", name=name, task=str(task)[:80])
    t_start = time.perf_counter()
    tools = _tools_for(role, spec.get("tools"))
    if role == "specialist":
        system = SPECIALIST_SYSTEM.format(name=spec.get("name") or "专项专家")
    else:
        system = {"planner": PLANNER_SYSTEM, "clerk": CLERK_SYSTEM,
                  "filer": FILER_SYSTEM, "auditor": AUDITOR_SYSTEM}[role]
    msgs = [{"role": "system", "content": system}]
    if seed:
        msgs.append({"role": "user", "content": seed})
    msgs.append({"role": "user", "content": task})

    trace, usage = [], {"prompt": 0, "completion": 0}
    for step in range(max_steps):
        resp = _call(msgs, tools, key)
        u = resp.get("usage") or {}
        usage["prompt"] += u.get("prompt_tokens", 0)
        usage["completion"] += u.get("completion_tokens", 0)
        msg = (resp.get("choices") or [{}])[0].get("message") or {}
        calls = msg.get("tool_calls") or []
        if not calls:
            _ping(progress, role, "done", name=name,
                  ms=round((time.perf_counter() - t_start) * 1000, 1), tools=len(trace))
            return {"content": (msg.get("content") or "").strip(), "trace": trace, "usage": usage}
        msgs.append({"role": "assistant", "content": msg.get("content") or "", "tool_calls": calls})
        for call in calls:
            fn = call.get("function") or {}
            name = fn.get("name", "")
            try:
                args = json.loads(fn.get("arguments") or "{}")
            except json.JSONDecodeError:
                args = {}
            t0 = time.perf_counter()
            try:
                result, summary = call_tool(name, args, plan_key, docs, profile)
            except Exception as e:  # noqa: BLE001
                result, summary = {"error": str(e)}, f"工具异常：{e}"
            ms = round((time.perf_counter() - t0) * 1000, 1)
            trace.append({"type": "tool", "role": role, "name": name, "args": args,
                          "summary": summary, "ms": ms, "step": step})
            msgs.append({"role": "tool", "tool_call_id": call.get("id", ""),
                         "content": json.dumps(result, ensure_ascii=False)})
    _ping(progress, role, "done", name=name,
          ms=round((time.perf_counter() - t_start) * 1000, 1), tools=len(trace), truncated=True)
    return {"content": "", "trace": trace, "usage": usage, "truncated": True}


def _resolve_plan(proposal, plan_key, profile=None):
    st = agents.run(plan_key, profile)
    raw = str((proposal or {}).get("plan") or "").strip()
    for p in st["plans_all"]:
        if raw and (p["key"] in raw.upper() or p["name"] in raw):
            return p, st
    return None, st


def _checks(proposal, plan_key, profile=None):
    """确定性核对：不依赖模型，发现的问题一律并入审核意见。"""
    ex = proposal.get("export") if isinstance(proposal.get("export"), dict) else None
    if ex and ex.get("refund_year") is not None:
        # 出口提案：按 calc_export 同一套引擎复算，不走内销增值率口径
        opts = dict((profile or {}).get("export_opts") or {})
        dest = ex.get("dest") or opts.get("dest") or "东盟 · RCEP"
        if dest != opts.get("dest"):
            # 目的国变了，上一目的国的 MFN / 协定税率不能沿用
            opts.pop("mfn", None); opts.pop("pref", None)
        opts["dest"] = dest
        raw = exporting.analyze(profile, opts)
        issues, checks = [], []
        checks.append(f"出口复算 {raw['dest']['key']}：RVC {raw['origin']['rvc']}%、"
                      f"原产{'成立' if raw['origin']['ok'] else '不成立'}")
        pairs = [
            ("refund_year", raw["refund"]["year"], "年出口退税"),
            ("rvc_pct", raw["origin"]["rvc"], "RVC"),
            ("dest_duty_saved_year", raw["tariff"]["saving_year"], "目的国关税节省"),
            ("total_year", raw["total"]["sum_year"], "年度合计收益"),
        ]
        for key, truth, label in pairs:
            if ex.get(key) is None:
                issues.append({"clause": "E-02", "problem": f"出口提案未给出{label}",
                               "fix": "调用 calc_export 取数"})
                continue
            try:
                if abs(float(ex[key]) - float(truth)) > 0.5:
                    issues.append({"clause": "E-02",
                                   "problem": f"{label} {ex[key]} 与复算 {truth} 不一致",
                                   "fix": f"改为 {truth}"})
            except (TypeError, ValueError):
                issues.append({"clause": "E-02", "problem": f"{label} 不是有效数字",
                               "fix": "调用 calc_export 取数"})
        if ex.get("origin_ok") is not None and bool(ex["origin_ok"]) != bool(raw["origin"]["ok"]):
            issues.append({"clause": "E-03", "problem": "原产判定与复算不符",
                           "fix": "按 RVC≥40% 或 CTH 判定"})
        ids = {c["id"] for c in data.CLAUSES} | {c["id"] for c in raw["clauses"]}
        for cid in proposal.get("clauses") or []:
            if cid not in ids:
                issues.append({"clause": str(cid), "problem": "条款号不存在",
                               "fix": "用 search_policy 查到的真实条款"})
        return issues, checks

    issues, checks = [], []
    p, st = _resolve_plan(proposal, plan_key, profile)
    if not p:
        return [{"clause": "P-01", "problem": "提案未给出可识别的方案", "fix": "注明方案代号 M1/M2/M3"}], checks
    calc = p["calc"]
    checks.append(f"复算 {p['key']}：{calc['rate_pct']}%")
    try:
        if abs(float(proposal.get("rate_pct")) - calc["rate_pct"]) > 0.05:
            issues.append({"clause": "P-02", "problem": f"增值率 {proposal.get('rate_pct')}% 与复算 {calc['rate_pct']}% 不一致",
                           "fix": f"改为 {calc['rate_pct']}%"})
    except (TypeError, ValueError):
        issues.append({"clause": "P-02", "problem": "提案未给出增值率", "fix": "调用 calc_value_added 取数"})
    if bool(proposal.get("qualified")) != bool(calc["qualified"]):
        issues.append({"clause": "P-01", "problem": "达标判断与复算不符", "fix": "按 >=30% 判定"})
    duty = round((p.get("saving") or 0) * ((profile or {}).get("annual_batches") or data.BASE["annual_batches"]), 1)
    try:
        if proposal.get("duty_saved_year") is not None and abs(float(proposal["duty_saved_year"]) - float(duty)) > 0.5:
            issues.append({"clause": "P-01", "problem": f"年免税额 {proposal['duty_saved_year']} 与测算 {duty} 不一致",
                           "fix": f"改为 {duty}"})
    except (TypeError, ValueError):
        pass
    ready = {i["name"] for i in st["checklist"]["items"] if i["status"] == "ready"}
    miss = {i["name"] for i in st["checklist"]["items"] if i["status"] != "ready"}
    claimed = set(proposal.get("missing_docs") or [])
    if claimed - miss:
        issues.append({"clause": "P-04", "problem": f"误报缺失单证：{'、'.join(sorted(claimed - miss))}", "fix": "按清单核对状态"})
    if miss - claimed:
        issues.append({"clause": "P-04", "problem": f"漏报缺失单证：{'、'.join(sorted(miss - claimed))}", "fix": "补入缺失清单"})
    ids = {c["id"] for c in data.CLAUSES}
    for cid in proposal.get("clauses") or []:
        if cid not in ids:
            issues.append({"clause": str(cid), "problem": "条款号不存在", "fix": "用 search_policy 查到的真实条款"})
    checks.append(f"单证 {st['checklist']['ready']}/{st['checklist']['total']}")
    return issues, checks


def _normalize_dispatch(pj, docs):
    """把 Planner 输出规范成可执行派发单；不合法时回退默认流水线。"""
    raw = pj.get("plan") if isinstance(pj.get("plan"), list) else []
    steps = []
    for s in raw[:5]:
        if not isinstance(s, dict):
            continue
        role = str(s.get("role") or "").strip().lower()
        task = str(s.get("task") or "").strip()
        if role not in DISPATCH_ROLES or not task:
            continue
        if role == "specialist":
            tools = [t for t in (s.get("tools") or []) if t in SPECIALIST_TOOLS][:5]
            steps.append({"role": "specialist",
                          "name": str(s.get("name") or "专项专家")[:20],
                          "tools": tools or ["search_policy", "read_document"],
                          "task": task[:160]})
        else:
            steps.append({"role": role, "task": task[:160]})
    # 临时专家最多 2 个，避免无限自组织
    specs = [s for s in steps if s["role"] == "specialist"]
    for s in specs[2:]:
        steps.remove(s)
    if not steps:
        steps = ([{"role": "clerk", "task": "核对上传单证的字段与缺失项"}] if docs else [])
        steps += [{"role": "filer", "task": "根据目标与取证结果给出申报提案"},
                  {"role": "auditor", "task": "复核提案并给出裁决"}]
    roles = {s["role"] for s in steps}
    if "filer" not in roles:
        steps.append({"role": "filer", "task": "根据目标与取证结果给出申报提案"})
    if "auditor" not in roles:
        steps.append({"role": "auditor", "task": "复核提案并给出裁决"})
    if not docs:
        steps = [s for s in steps if s["role"] != "clerk"]
    try:
        mr = int(pj.get("max_rounds") or 2)
    except (TypeError, ValueError):
        mr = 2
    return {
        "steps": steps,
        "tasks": [s["task"] for s in steps],
        "focus": str(pj.get("focus") or "").strip()[:120],
        "max_rounds": max(1, min(mr, MAX_ROUNDS)),
        "need_docs": bool(pj.get("need_docs", bool(docs))),
        "dynamic": bool(raw),
    }


def _gather(steps, plan_key, docs, key, profile=None, progress=None):
    """按派发单跑 Clerk / 临时专家取证，返回 (facts, trace)。"""
    facts, trace = [], []
    for s in steps:
        role = s.get("role") or "clerk"
        res = _run_role(role, s["task"], plan_key, docs, key, 2, spec=s, profile=profile,
                        progress=progress)
        trace.extend(res["trace"])
        payload = _json_block(res["content"]) or {}
        if role == "specialist":
            for f in payload.get("findings") or []:
                facts.append({"expert": s.get("name") or "专项专家", "finding": f})
        else:
            facts.extend(payload.get("facts") or [])
    return facts, trace


def _evidence(events):
    h = "genesis"
    for e in events:
        h = hashlib.sha256((h + json.dumps(e, ensure_ascii=False, sort_keys=True)).encode()).hexdigest()[:16]
    return h


def _finish(goal, plan_key, rounds, engine, t0, extra=None):
    verdict = "approve"
    for r in rounds:
        v = (r.get("auditor") or {}).get("verdict") or "revise"
        if v == "reject":
            verdict = "reject"
            break
        verdict = v  # 多轮时以最后一轮裁决为准
    ev = [{"round": r["round"], "verdict": (r.get("auditor") or {}).get("verdict")} for r in rounds]
    out = {
        "goal": goal, "plan": plan_key, "rounds": rounds, "verdict": verdict,
        "engine": engine, "rounds_used": len(rounds),
        "steps": sum(len([e for e in (r.get("events") or []) if e["type"] == "tool"]) for r in rounds)
                 + len(rounds) * 2,
        "total_ms": round((time.perf_counter() - t0) * 1000, 1),
        "evidence_hash": _evidence(ev),
        "final": _final_text(rounds, verdict),
    }
    if extra:
        out.update(extra)
    return out


def _final_text(rounds, verdict):
    last = rounds[-1] if rounds else {}
    filer = last.get("filer") or {}
    statement = filer.get("statement") or ""
    aud = last.get("auditor") or {}
    issues = aud.get("issues") or []
    head = {"approve": "审核通过", "revise": "审核未通过，需修订", "reject": "审核否决"}[verdict]
    tail = ""
    if issues:
        tail = "\n\n待改：" + "；".join(f"{i.get('clause', '')} {i.get('problem', '')}" for i in issues[:3])
    return f"{head}。{statement}{tail}"


# ---------------------------------------------------------------- LLM 编排
def _llm(goal, plan_key, docs, key, profile=None, progress=None):
    t0 = time.perf_counter()
    events = []

    planner = _run_role("planner", f"申报目标：{goal}\n已上传单证：{len(docs)} 份",
                        plan_key, docs, key, 1, profile=profile, progress=progress)
    pj = _json_block(planner["content"]) or {}
    dispatch = _normalize_dispatch(pj, docs)
    events.extend(planner["trace"])
    events.append({"type": "dispatch", "role": "planner",
                   "summary": "派发 " + "→".join(
                       (s.get("name") or "专家") if s["role"] == "specialist" else s["role"]
                       for s in dispatch["steps"])
                   + f"，最多 {dispatch['max_rounds']} 轮"})

    # L5：召回历史教训 + 已批准补丁，注入提案与复核
    lessons = [l["text"] for l in memory.recall_lessons(goal, 4)]
    guidance = selfimprove.guidance()
    if lessons or guidance:
        events.append({"type": "dispatch", "role": "system",
                       "summary": f"注入 {len(lessons)} 条历史教训"
                                  + ("、已批准补丁" if guidance else "")})

    # 第一轮：按派发单执行 Clerk / 专项专家取证
    pre_steps = [s for s in dispatch["steps"] if s["role"] in ("clerk", "specialist")]
    facts, clerk_trace = _gather(pre_steps, plan_key, docs, key, profile=profile,
                                 progress=progress) if pre_steps else ([], [])
    events.extend(clerk_trace)

    rounds, prev_issues, focus = [], [], dispatch["focus"]
    for r in range(1, dispatch["max_rounds"] + 1):
        steps = dispatch["steps"] if r == 1 else [
            {"role": "filer", "task": "按补充取证与审核意见修订提案"},
            {"role": "auditor", "task": "复核修订后的提案"},
        ]
        seed = json.dumps({"planner_tasks": [s["task"] for s in steps], "focus": focus,
                           "facts": facts, "previous_issues": prev_issues,
                           "lessons": lessons, "approved_guidance": guidance,
                           "round": r}, ensure_ascii=False)
        filer = _run_role("filer", f"申报目标：{goal}\n请给出提案。", plan_key, docs, key, 4, seed=seed,
                          profile=profile, progress=progress)
        events.extend(filer["trace"])
        proposal = (_json_block(filer["content"]) or {}).get("proposal") or {}
        statement = (_json_block(filer["content"]) or {}).get("statement") or ""

        det_issues, checks = _checks(proposal, plan_key, profile)
        audit_seed = json.dumps({"proposal": proposal, "deterministic_checks": checks,
                                 "deterministic_issues": det_issues,
                                 "lessons": lessons, "approved_guidance": guidance},
                                ensure_ascii=False)
        auditor = _run_role("auditor", f"请审核这份提案。\n{json.dumps(proposal, ensure_ascii=False)}",
                            plan_key, docs, key, 3, seed=audit_seed, profile=profile,
                            progress=progress)
        events.extend(auditor["trace"])
        aj = _json_block(auditor["content"]) or {}
        issues = list(det_issues)
        for i in (aj.get("issues") or []):
            if i not in issues:
                issues.append(i)
        verdict = aj.get("verdict") or ("approve" if not issues else "revise")
        if det_issues and verdict == "approve":
            verdict = "revise"
        if not det_issues and verdict == "revise" and not issues:
            verdict = "approve"
        subtasks = []
        if verdict == "revise":
            for s in (aj.get("subtasks") or [])[:2]:
                if not isinstance(s, dict):
                    continue
                role = str(s.get("role") or "").lower()
                task = str(s.get("task") or "").strip()
                if not task:
                    continue
                if role == "clerk":
                    subtasks.append({"role": "clerk", "task": task[:160]})
                elif role == "specialist":
                    tools = [t for t in (s.get("tools") or []) if t in SPECIALIST_TOOLS][:5]
                    subtasks.append({"role": "specialist",
                                     "name": str(s.get("name") or "专项专家")[:20],
                                     "tools": tools or ["search_policy", "read_document"],
                                     "task": task[:160]})
        rounds.append({
            "round": r,
            "planner": {"tasks": [s["task"] for s in steps], "focus": focus,
                        "steps": steps, "max_rounds": dispatch["max_rounds"]},
            "filer": {"proposal": proposal, "statement": statement,
                      "tools": [e["name"] for e in filer["trace"] if e["type"] == "tool"]},
            "auditor": {"verdict": verdict, "issues": issues, "notes": aj.get("notes") or [],
                        "subtasks": subtasks,
                        "checks": checks + (aj.get("checks") or [])},
            "dispatch": steps,
            "subtasks": subtasks,
            "events": [e for e in (filer["trace"] + auditor["trace"])],
        })
        prev_issues = issues
        if verdict != "revise":
            break
        # 审核员触发补充取证：下一轮前先跑 Clerk
        if subtasks and r < dispatch["max_rounds"]:
            extra, extra_trace = _gather(subtasks, plan_key, docs, key, profile=profile)
            facts = facts + extra
            events.extend(extra_trace)
            events.append({"type": "dispatch", "role": "auditor",
                           "summary": f"触发补充取证 {len(subtasks)} 项"})

    specialists = [s for s in dispatch["steps"] if s["role"] == "specialist"]
    return _finish(goal, plan_key, rounds, "deepseek", t0,
                   {"dispatch": dispatch, "dynamic": dispatch["dynamic"],
                    "specialists": specialists, "lessons_used": lessons,
                    "guidance": guidance, "facts": facts[:6]})


# ---------------------------------------------------------------- 离线编排
def _offline(goal, plan_key, docs, profile=None, progress=None):
    t0 = time.perf_counter()
    _ping(progress, "planner", "start", name=ROLE_NAMES["planner"], task="拆解目标与派发角色")
    time.sleep(0.2)
    steps = ([{"role": "clerk", "task": "核对上传单证字段与缺失项"}] if docs else []) + [
        {"role": "filer", "task": "复算增值率并给出组链方案"},
        {"role": "auditor", "task": "复核数字、条款与单证"},
    ]
    dispatch = {"steps": steps, "tasks": [s["task"] for s in steps],
                "focus": "能否达标与如何补差", "max_rounds": 1,
                "need_docs": bool(docs), "dynamic": False}
    tasks = dispatch["tasks"]
    _ping(progress, "planner", "done", name=ROLE_NAMES["planner"], ms=200, tools=0)
    if docs:
        _ping(progress, "clerk", "start", name=ROLE_NAMES["clerk"], task="核对上传单证字段与缺失项")
        time.sleep(0.2)
    facts = []
    if docs:
        res, summary = call_tool("read_document", {"doc_id": docs[-1]["id"]}, plan_key, docs, profile)
        facts = [{"doc": docs[-1].get("name", ""), "hs": ",".join(res.get("fields", {}).get("hs_codes", []))}]

    _ping(progress, "clerk", "done", name=ROLE_NAMES["clerk"], ms=200, tools=len(facts))
    _ping(progress, "filer", "start", name=ROLE_NAMES["filer"], task="复算增值率并给出组链方案")
    time.sleep(0.2)
    filer_trace = []
    for name, args in (("list_documents", {}), ("calc_value_added", {}), ("list_plans", {})):
        s0 = time.perf_counter()
        result, summary = call_tool(name, args, plan_key, docs, profile)
        filer_trace.append({"type": "tool", "role": "filer", "name": name, "args": args,
                            "summary": summary, "ms": round((time.perf_counter() - s0) * 1000, 1)})
        if name == "calc_value_added":
            calc = result
        elif name == "list_documents":
            checklist = result
        else:
            plans = result

    best = next((p for p in plans["plans"] if p.get("recommended")), plans["plans"][0])
    proposal = {
        "plan": best["name"], "rate_pct": best["rate_pct"], "gap_pp": best["gap_pp"],
        "qualified": best["rate_pct"] >= 30, "duty_saved_year": best.get("duty_saved_year"),
        "missing_docs": checklist.get("missing") or [], "clauses": [calc.get("clause", "P-01")],
    }
    _ping(progress, "filer", "done", name=ROLE_NAMES["filer"], ms=300, tools=len(filer_trace))
    _ping(progress, "auditor", "start", name=ROLE_NAMES["auditor"], task="复核数字、条款与单证")
    time.sleep(0.2)
    det_issues, checks = _checks(proposal, plan_key, profile)
    payback = best.get("payback_batches")
    statement = (f"当前 {calc['plan']} 为 {calc['rate_pct']}%，建议采用「{best['name']}」"
                 f"（{best['rate_pct']}%，裕度 {best['gap_pp']} pp），周期 {best['lead']}；"
                 f"年免关税约 {best.get('duty_saved_year')} 万元，一次性投入 {best.get('upfront')} 万元，"
                 f"首年净收益约 {best.get('net_year')} 万元"
                 + (f"，约 {payback:g} 批回本。" if payback else "。"))
    _ping(progress, "auditor", "done", name=ROLE_NAMES["auditor"], ms=300, tools=0)
    rounds = [{
        "round": 1,
        "planner": {"tasks": tasks, "focus": dispatch["focus"],
                    "steps": steps, "max_rounds": 1},
        "filer": {"proposal": proposal, "statement": statement,
                  "tools": ["list_documents", "calc_value_added", "list_plans"]},
        "auditor": {"verdict": "approve" if not det_issues else "revise",
                    "issues": det_issues, "subtasks": [], "checks": checks},
        "dispatch": steps,
        "subtasks": [],
        "events": [{"type": "message", "role": "planner", "summary": "拆解 3 步"}] + filer_trace,
    }]
    return _finish(goal, plan_key, rounds, "offline", t0,
                   {"dispatch": dispatch, "dynamic": False, "specialists": [],
                    "lessons_used": [], "guidance": "", "facts": facts})


def run(goal, plan_key="M1", docs=None, allow_llm=True, profile=None, progress=None):
    docs = docs or []
    key = agent._load_key() if allow_llm else ""
    if key:
        try:
            out = _llm(goal, plan_key, docs, key, profile, progress=progress)
        except Exception as e:  # noqa: BLE001
            out = _offline(goal, plan_key, docs, profile, progress=progress)
            out["llm_error"] = f"{type(e).__name__}: {e}"[:200]
    else:
        out = _offline(goal, plan_key, docs, profile, progress=progress)
    try:
        memory.save_case(out)
        out["self_improve"] = selfimprove.record_run(out)
    except Exception as e:  # noqa: BLE001
        out["memory_error"] = str(e)[:160]
    return out
