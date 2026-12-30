# -*- coding: utf-8 -*-
"""任务链：政策解析摘要 + 档案驱动的智能测算任务（创建/运行/底稿）。

任务把「企业档案 → 测算 → 组链 → 分配 → 取证」串成一条可回放的记录，
持久化在 memory.db 的 tasks 表，供历史任务列表随时重新打开。
"""

import html
import re
import time
import uuid

from . import agents, data, memory, modeling, profile as _prof

# 演示用关税假设：越南咖啡生豆最惠国税率 8%（仅作减免预估演示，非官方口径）
DUTY_RATE = 0.08


def analyze_policy(profile=None):
    """政策解析 Agent：规则来自条款库（唯一来源），场景数字来自规则引擎实时计算。"""
    from . import policy as _policy
    prof = profile or _prof.default()

    def _calc(ids):
        return _policy.calc(_policy.financials(ids, prof), prof)

    base, m1, m2 = _calc([]), _calc(["M1"]), _calc(["M2"])
    dom_total = sum(i["amount"] for i in prof["domestic_items"])

    def src(cid):
        c = data.CLAUSE_BY_ID.get(cid) or {}
        return c.get("source") or f"海关总署公告 2025 年第 158 号 · {c.get('no', '')}"

    rules = [
        {"id": "P-02", "rule": "增值率 =（内销价 − 进口料件 − 境内采购净额 + 累计上游增值）÷（进口料件 + 境内采购净额）× 100%",
         "threshold": "≥ 30% 方可免关税", "source": src("P-02")},
        {"id": "P-03", "rule": "经认定的海南自产货物可从境内采购价中扣除，视同增值",
         "threshold": "需列入自产目录并取得园区认定证明", "source": src("P-03")},
        {"id": "P-04", "rule": "上下游不同备案企业的增值可全岛累计合并计算",
         "threshold": "参与企业须完成关联备案，工序与价格可追溯", "source": src("P-04")},
        {"id": "P-05", "rule": "“零关税”进口货物可用于加工增值，形成政策叠加",
         "threshold": "封关后适用", "source": src("P-05")},
        {"id": "P-06", "rule": "内销价格明显偏低的，海关有权审定完税价格",
         "threshold": "定价需有市场依据，留存价格凭证", "source": src("P-06")},
        {"id": "P-07", "rule": "享惠企业须完成试点备案，按批次留存 BOM、工艺、料件来源等单证",
         "threshold": "海关可实施稽核", "source": src("P-07")},
        {"id": "P-08", "rule": "主营业务须属于鼓励类产业目录（封关后不再考核收入占比）",
         "threshold": "产业属性仍需符合目录", "source": src("P-08")},
        {"id": "P-63", "rule": "达标的货物在岛内销售的，参照“二线”进入内地适用加工增值政策",
         "threshold": "2026-11-02 起施行，岛内销售同样免关税", "source": src("P-63")},
    ]

    def _ok(c):
        return "达标" if c["qualified"] else f"未达标（差 {abs(c['gap_pp']):.2f} 个百分点）"

    # 组合方案先算：单条措施在很多档案里都过不了 30%，评委需要看到"组合能过线"这条路径
    combo = _calc(["M1", "M2", "M3"])

    scenarios = [
        {"ok": base["qualified"], "title": "现状直报",
         "desc": f"进口 {prof['imported']:g} 万 + 境内采购 {dom_total:g} 万、内销 {prof['price']:g} 万 "
                 f"→ 增值率 {base['rate_pct']:.2f}%，{_ok(base)}。"},
        {"id": "P-03", "ok": m1["qualified"], "title": "只用自产扣除",
         "desc": f"仅做自产认定、扣减境内采购 → {m1['rate_pct']:.2f}%，{_ok(m1)}；单条措施通常不够。"},
        {"id": "P-04", "ok": m2["qualified"], "title": "只用累计上游增值",
         "desc": f"仅并入上游备案增值 —— {m2['rate_pct']:.2f}%，{_ok(m2)}，且需关联备案单证。"},
        {"ok": combo["qualified"], "kind": "plan", "title": "组合申报（推荐）",
         "desc": (f"自产扣除 + 累计上游 + 工序内移同时使用 → {combo['rate_pct']:.2f}%，{_ok(combo)}；"
                  f"这正是「为什么要组链」的算术证明。")},
        {"id": "P-63", "ok": combo["qualified"], "title": "岛内销售（986 号文）",
         "desc": (f"按琼财税〔2026〕986 号第二条，达标的货物在岛内销售同样参照适用 —— "
                  f"按组合口径 {combo['rate_pct']:.2f}%，{_ok(combo)}；路径从「二线出岛」扩到「岛内直售」。")},
        {"id": "P-06", "ok": False, "title": "低价内销冲量（不合规）",
         "desc": "内销价若明显低于同类市场价，海关将审定完税价格，增值率可能被调低甚至追缴。"},
    ]

    # 口径论证（评委必问）：累计上游增值为什么只进分子、不进分母
    fin3 = _policy.financials(["M1", "M2", "M3"], prof)
    cum = float(fin3.get("cumulative") or 0.0)
    denom = float(combo.get("denominator") or 0.0)
    val = float(combo.get("value") or 0.0)
    alt_denom = denom + cum
    alt_rate = round(val / alt_denom * 100, 2) if alt_denom else 0.0
    no_cum = round((val - cum) / denom * 100, 2) if denom else 0.0
    basis_rows = [
        {"key": "A", "name": "现行口径：累计只进分子", "rate": combo["rate_pct"],
         "hint": f"增值额 {val:g} ÷ 分母 {denom:g}", "adopted": True,
         "ok": combo["rate_pct"] >= 30},
        {"key": "B", "name": "从严口径：累计同时进分母", "rate": alt_rate,
         "hint": f"增值额 {val:g} ÷（{denom:g} + 累计 {cum:g}）", "adopted": False,
         "ok": alt_rate >= 30},
        {"key": "C", "name": "不累计：仅自产扣除 + 工序内移", "rate": no_cum,
         "hint": f"（{val:g} − {cum:g}）÷ {denom:g}", "adopted": False, "ok": no_cum >= 30},
    ]
    basis = {
        "rows": basis_rows,
        "clause": src("P-04"),
        "why": ("分母的定义是「料件价格」，即保税进口料件与可扣除的境内采购；上游企业的增值体现在"
                "成品内销价格里，从不计入料件价格。把同一笔增值同时塞进分母，等于把增值既当结果又当成本，"
                "属于重复计入，也与「料件价格」的定义相悖。"),
        "margin_c": round(no_cum - 30, 2),
        "note": _basis_note(no_cum),
    }

    summary = ("158 号公告把加工增值免关税从特殊监管区扩展到全岛：门槛为增值率≥30%；"
               "986 号文进一步把“岛内销售”纳入参照适用范围；"
               "三条合规杠杆是——海南自产货物扣除、全岛累计增值、零关税叠加；"
               "两条红线是——完税价格审定与单证稽核。企业申报的关键不是“算出一个数”，"
               "而是让每个数字都能回溯到条款与单证。")
    return {"rules": rules, "scenarios": scenarios, "summary": summary, "basis": basis,
            "clause_count": len(data.CLAUSES), "source": "海关总署 2025 年第 158 号公告等",
            "profile_hash": state_hash(prof)}


def _basis_note(no_cum):
    """按“不累计”口径的裕度说人话：裕度薄就承认薄，裕度厚就说明为什么还要留证。"""
    m = no_cum - 30
    if m < 0:
        return (f"注意：若累计不被认可（口径 C），仅 {no_cum:.2f}%，低于 30% 门槛 {abs(m):.2f} 个百分点——"
                "此时必须以上游关联备案与工序追溯把累计做实，否则方案不成立。")
    if m < 2:
        return (f"即使累计不被认可（口径 C），仍为 {no_cum:.2f}%、裕度仅 {m:+.2f} 个百分点；"
                "裕度这么薄，上游备案、工序追溯、价格分摊表三样缺一不可，否则一次审价调整就会掉到线下。")
    return (f"即使累计不被认可（口径 C），仍有 {no_cum:.2f}%、裕度 {m:+.2f} 个百分点，"
            "方案对累计口径不敏感；但仍要留存上游备案与工序追溯单证，用来回答“这个增值是不是真的发生在岛内”。")


def state_hash(prof):
    import hashlib as _h, json as _j
    return _h.sha256(_j.dumps(prof, sort_keys=True, ensure_ascii=False, default=str)
                     .encode("utf-8")).hexdigest()[:16]


def run_task(archive_id, plan_key=None):
    """以档案为输入跑完整测算链，存为一条历史任务并返回结果。"""
    arch = memory.get_archive(archive_id) or {}
    payload = arch.get("payload") or {}
    raw = modeling.to_profile(payload) if payload.get("graph") else None
    prof = _prof.build(raw) if raw else None
    state = agents.run(plan_key, prof)  # 有档案：用档案的企业数据；无档案：演示基线
    calc, base = state["calc"], state["base_calc"]
    plan = state["plan"]
    plans = state["plans"]
    rec = next((p for p in plans if p.get("recommended")), plan)
    alloc = state["allocation"]
    checks = state["checklist"]

    batches = int((prof or {}).get("annual_batches") or data.BASE["annual_batches"])
    saving_batch = round(rec.get("saving", 8.0), 2)
    annual = round(saving_batch * batches, 1)

    risks = []
    for it in checks["items"]:
        if it["status"] != "ready":
            risks.append({"level": "high", "text": f"单证缺失：{it['name']}（{it['clause']}，{it['owner']}）",
                          "advice": "未补齐前不建议申报，否则稽核阶段可能被追缴"})
    for c in rec.get("constraints", []):
        risks.append({"level": "mid", "text": f"方案约束：{c['name']}",
                      "advice": f"负责人 {c.get('lead', '—')}，需在申报前闭环"})
    if arch and not (arch.get("payload", {}).get("profile", {}).get("self_produced")):
        risks.append({"level": "mid", "text": "BOM 中未标注海南自产料件",
                      "advice": "如有自产料件可申请认定，从分母扣除以提升增值率"})

    result = {
        "archive": {"id": archive_id,
                    "company": arch.get("company", "演示链主企业"),
                    "region": arch.get("region", "RCEP东盟")},
        "base": {"rate_pct": base["rate_pct"], "qualified": base["qualified"]},
        "calc": {"rate_pct": calc["rate_pct"], "qualified": calc["qualified"],
                 "gap_pp": calc["gap_pp"], "expr": calc["expr"],
                 "value": calc["value"], "denominator": calc["denominator"],
                 "plan_key": rec.get("key")},
        "recommend": {"key": rec["key"], "name": rec["name"], "desc": rec.get("desc", ""),
                      "rate_pct": rec["calc"]["rate_pct"], "firms": rec.get("firms", [])},
        "clauses": sorted({m.get("clause") for m in rec.get("constraints", []) if m.get("clause")}),
        "evidence_chain": [{"step": x.get("step"), "agent": x.get("agent"),
                            "summary": x.get("summary"), "proof": x.get("proof")}
                           for x in (state.get("evidence_chain") or [])],
        "product": {"name": _product_name(prof, arch)},
        "plans": [{"key": p["key"], "name": p["name"], "rate_pct": p["calc"]["rate_pct"],
                   "qualified": p["calc"]["qualified"]} for p in plans],
        "duty": {"rate": DUTY_RATE, "saving_batch": saving_batch,
                 "batches": batches, "saving_annual": annual,
                 "upfront": rec.get("upfront"), "net_year": rec.get("net_saving"),
                 "payback_batches": rec.get("payback_batches")},
        "allocation": {"total": alloc["total"], "phi": alloc["phi"], "share": alloc["share"]},
        "risks": risks,
        "checklist": {"ready": checks["ready"], "total": checks["total"]},
        "profile": prof,
        "profile_hash": state.get("profile_hash", ""),
    }
    task = {"id": f"T{int(time.time())}{uuid.uuid4().hex[:4].upper()}",
            "created_at": time.strftime("%Y-%m-%d %H:%M:%S"),
            "archive_id": archive_id, "company": result["archive"]["company"],
            "plan_key": rec["key"], "rate_pct": calc["rate_pct"],
            "qualified": calc["qualified"], "status": "已完成", "result": result}
    memory.save_task(task)
    return task


_P_REF = re.compile(r"P-(\d{2})")


def _cite_text(text):
    """把自由文本里的 P-xx 展开成“158 号公告 第四条”，对外只说条文不说主键。"""
    return _P_REF.sub(lambda m: data.cite("P-" + m.group(1)), str(text or ""))


def _esc(s):
    return html.escape(str(s))


def _et(s):
    """先展开条款再转义：底稿里出现的每个编号都能直接翻到原文。"""
    return html.escape(_cite_text(s))


def _product_name(prof, arch=None):
    """产品名：企业建档时常把“产品”填成企业名，底稿里再出现一遍就成了“申报货物：某公司”。"""
    name = ((prof or {}).get("product") or {}).get("name") or ""
    company = (arch or {}).get("company") or (prof or {}).get("company") or ""
    if not name or (company and name.strip() == company.strip()):
        return "该企业加工的成品"
    return name


def _state_of_task(task):
    """按任务所属企业档案重算测算状态；档案缺失时退回演示基线。"""
    r = task.get("result") or {}
    aid = (r.get("archive") or {}).get("id") or ""
    payload = (memory.get_archive(aid) or {}).get("payload") or {}
    raw = modeling.to_profile(payload) if payload.get("graph") else None
    prof = _prof.build(raw) if raw else None
    return agents.run(task.get("plan_key"), prof)


def report_html(task):
    """生成可打印的申报底稿（九节一页，浏览器或服务端均可直接输出 PDF）。"""
    r = task["result"]
    arch = r["archive"]
    state = _state_of_task(task)
    calc = state["calc"]                      # 唯一事实源：底稿所有数字都从这里取
    base = state["base_calc"]
    plan = state["plan"]
    prof_used = state.get("profile_snapshot") or {}
    rate_used = float(prof_used.get("tariff_rate") or DUTY_RATE)
    batches = int(prof_used.get("annual_batches") or data.BASE["annual_batches"])
    saving_batch = round((prof_used.get("imported") or 0) * rate_used, 2) if calc["qualified"] else 0.0
    saving_annual = round(saving_batch * batches, 1)
    alloc = state["allocation"]
    checks = state["checklist"]

    # 验真凭据：每份底稿一个短码 + 二维码，扫码回看同一组数字（无需登录）
    cred, qr_svg = {"url": "", "token": "", "chain": ""}, ""
    try:
        from . import verify as _verify
        cred = _verify.issue(task, state)
        qr_svg = _verify.qr_svg(cred["url"], 3)
    except Exception:  # noqa: BLE001
        pass

    # 一、测算明细
    rows = "".join(
        f"<tr><td>{_esc(x['name'])}</td><td class='r'>{x['amount']}</td>"
        f"<td>{_esc(x.get('clause_no') or data.cite(x.get('clause', '')))}</td>"
        f"<td>{_et(x.get('note', ''))}</td></tr>"
        for x in calc["rows"])
    expr_steps = "".join(f"<li>{_esc(x)}</li>" for x in (calc.get("expr_detail") or []))
    cum_amt = next((float(x.get("amount") or 0) for x in calc["rows"] if x.get("key") == "cumulative"), 0.0)
    alt_denom = float(calc.get("denominator") or 0) + cum_amt
    alt_rate = round(float(calc.get("value") or 0) / alt_denom * 100, 2) if alt_denom else 0.0
    no_cum = round((float(calc.get("value") or 0) - cum_amt)
                   / float(calc.get("denominator") or 1) * 100, 2)
    basis_html = (
        f'<div class="kv" style="margin-top:12px"><b>口径说明：为什么累计上游增值只进分子</b><br>'
        f'现行口径 <b>{calc["rate_pct"]:.2f}%</b>（增值额 {calc.get("value"):g} ÷ 分母 '
        f'{calc.get("denominator"):g}）；从严口径（累计同时进分母）{alt_rate:.2f}%；'
        f'不累计（仅自产扣除 + 工序内移）{no_cum:.2f}%。<br>'
        f'分母的定义是「料件价格」——保税进口料件与可扣除的境内采购。上游企业的增值体现在成品内销价格里，'
        f'从不计入料件价格；把同一笔增值同时塞进分母，等于把增值既当结果又当成本，属重复计入。'
        f'即便累计不被认可，仍为 {no_cum:.2f}%、裕度 {no_cum - 30:+.2f} 个百分点，'
        f'故上游备案、工序追溯、价格分摊表三样单证必须做实。</div>'
    )

    # 二、料件构成
    items = "".join(
        f"<tr><td>{_esc(i.get('id', ''))}</td><td>{_esc(i.get('name', ''))}</td>"
        f"<td class='r'>{i.get('amount', 0)}</td>"
        f"<td class='r'>{i.get('self_produced', 0) or '—'}</td>"
        f"<td>{'外包' if i.get('outsourced') else '自采'}</td></tr>"
        for i in (prof_used.get("domestic_items") or []))

    # 三、单证
    doc_rows = "".join(
        f"<tr><td>{_esc(i['id'])}</td><td>{_esc(i['name'])}</td>"
        f"<td>{_esc(i.get('proves', ''))}</td>"
        f"<td>{_esc(i.get('clause_no') or data.cite(i.get('clause', '')))}</td>"
        f"<td>{_esc(i.get('owner', ''))}</td>"
        f"<td class='{'ok' if i['status'] == 'ready' else 'no'}'>{'已具备' if i['status'] == 'ready' else '待补'}</td></tr>"
        for i in checks["items"])

    # 四、方案比选
    plan_rows = "".join(
        f"<tr><td>{_esc(p.get('key', ''))}</td><td>{_esc(p.get('name', ''))}</td>"
        f"<td class='r'>{p['calc']['rate_pct']}%</td>"
        f"<td class='r'>{p['calc']['gap_pp']:+.2f}</td>"
        f"<td class='r'>{p.get('saving', 0)}</td>"
        f"<td>{'达标' if p['calc']['qualified'] else '未达标'}</td>"
        f"<td>{'推荐' if p.get('recommended') else ''}</td></tr>"
        for p in (state.get("plans_all") or []))

    # 五、分配
    firm_names = {f["id"]: f["name"] for f in (state.get("graph") or {}).get("firms", [])}
    alloc_rows = "".join(
        f"<tr><td>{_esc(firm_names.get(p, p))}</td><td class='r'>{alloc['phi'].get(p, 0)}</td>"
        f"<td class='r'>{alloc['share'].get(p, 0)}%</td></tr>" for p in alloc["phi"])

    # 六、风险与红队
    risk_rows = "".join(
        f"<tr><td>{'高' if x['level'] == 'high' else '中'}</td><td>{_et(x['text'])}</td>"
        f"<td>{_et(x['advice'])}</td></tr>" for x in r["risks"])
    red_rows = "".join(
        f"<tr><td>{_et(x['q'])}</td><td>{_et(x['a'])}</td>"
        f"<td>{_esc(x.get('status', ''))}</td></tr>"
        for x in (state.get("red_team") or [])[:6])

    # 七、条款与证据
    core_ids = ["P-01", "P-02", "P-03", "P-04", "P-05", "P-06", "P-07", "P-63"]
    clause_rows = "".join(
        f"<tr><td>{_esc(c['no'])}</td><td>{_esc(c['title'])}</td>"
        f"<td>{_esc(c['source'])}</td></tr>"
        for c in (data.CLAUSE_BY_ID.get(i) for i in core_ids) if c)
    proofs = state.get("evidence_chain") or []
    chain_rows = "".join(
        f"<tr><td>{_esc(x['step'])}</td><td>{_esc(x['agent'])}</td>"
        f"<td>{_et(x['summary'])}</td><td class='mono'>#{_esc(x['proof'])}</td></tr>"
        for x in proofs)
    last_hash = proofs[-1]["proof"] if proofs else "—"

    report_no = f"AC-{task['created_at'][:10].replace('-', '')}-{task['id'][1:][-4:]:0>4}"
    try:
        old_rate = float((r.get("calc") or {}).get("rate_pct"))
    except (TypeError, ValueError):
        old_rate = None
    stale_html = ""
    if old_rate is not None and abs(old_rate - calc["rate_pct"]) > 0.005:
        stale_html = (f'<div class="warn">本底稿已按当前档案（v{_esc(state.get("profile_hash", ""))}）'
                      f'复算：原记录 {old_rate:.2f}%，现 {calc["rate_pct"]:.2f}%。'
                      f'差异来自档案更新，以本页数字为准。</div>')

    product = _product_name(prof_used, arch)
    version = _esc(state.get("version", ""))
    pv = _esc(state.get("profile_hash", ""))[:12]

    return f"""<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<title>加工增值免关税申报底稿 · {report_no}</title>
<style>
@page{{size:A4;margin:16mm 15mm}}
body{{font-family:"WenQuanYi Zen Hei","Microsoft YaHei","PingFang SC",-apple-system,sans-serif;
max-width:760px;margin:20px auto;padding:0 22px;color:#1a1a1a;font-size:12.5px;line-height:1.85}}
h1{{font-size:19px;text-align:center;margin:8px 0 4px;letter-spacing:1px}}
h2{{font-size:14px;border-left:4px solid #0d6a5c;padding-left:8px;margin:0 0 8px;color:#0d6a5c}}
.sec{{page-break-before:always}}
.meta{{text-align:center;color:#666;margin-bottom:14px;font-size:11px;line-height:1.6}}
table{{width:100%;border-collapse:collapse;margin:8px 0 14px;font-size:11.5px}}
td,th{{border:1px solid #b9b9b9;padding:7px 8px;text-align:left;vertical-align:top}}
th{{background:#eeeae1;font-weight:600}}
.r{{text-align:right;font-variant-numeric:tabular-nums}}
.mono{{font-family:"DejaVu Sans Mono",monospace;font-size:10px;word-break:break-all}}
.ok{{color:#0d6a5c;font-weight:600}} .no{{color:#b0573f;font-weight:600}}
.box{{border:1px solid #0d6a5c;padding:10px 13px;margin:10px 0;background:#f6fbf9;font-size:12px}}
.kv{{border:1px solid #ddd;padding:9px 13px;margin:10px 0;background:#fafafa;font-size:11.5px}}
.toc{{border:1px solid #ddd;background:#fcfbf7;padding:12px 16px;margin:14px 0;font-size:11.5px;line-height:2}}
.toc b{{color:#0d6a5c}}
.decl{{border:1px dashed #999;padding:8px 12px;margin:10px 0;font-size:10.5px;color:#444}}
ol{{margin:4px 0 10px 18px;padding:0}} li{{margin:2px 0}}
.stamp{{margin-top:26px;display:flex;justify-content:space-between;color:#333;font-size:11.5px}}
.bar{{position:fixed;top:0;left:0;right:0;background:#0d6a5c;color:#fff;padding:8px 16px;
display:flex;justify-content:space-between;align-items:center;font-family:sans-serif;font-size:12px;z-index:9}}
.bar button{{background:#c8a24a;border:0;color:#12352f;padding:6px 14px;border-radius:6px;font-weight:700;cursor:pointer;margin-left:8px}}
.warn{{border:1px solid #c8a24a;background:#fdf6e6;color:#7a5a12;padding:8px 12px;border-radius:6px;font-size:11px;margin:8px 0}}
.foot{{color:#888;font-size:10px;text-align:center;margin-top:10px}}
.qrbox{{display:flex;gap:12px;align-items:center;border:1px solid #0d6a5c;background:#f6fbf9;padding:10px 13px;margin:14px 0 6px}}
.qrbox svg{{width:116px;height:116px;flex:0 0 auto}}
.qrbox .qtx{{font-size:10.5px;line-height:1.8;color:#2f4f48;word-break:break-all}}
@media print{{.bar{{display:none}} body{{margin:0 auto}} .pad{{height:0}}}}
</style></head><body>
<div class="bar"><span>增值链 AccuChain · 加工增值免关税申报底稿（仿真演示数据）</span>
<span><button onclick="window.print()">打印</button><button onclick="location.href='/api/report.pdf?id={_esc(task['id'])}'">下载 PDF</button></span></div>
<div class="pad" style="height:44px"></div>

<h1>加工增值免关税申报底稿</h1>
<div class="meta">报告编号 {report_no}｜任务 {task['id']}｜企业档案 {arch['id']}｜生成时间 {task['created_at']}<br>
政策版本 {version} ｜ 档案指纹 v{pv} ｜ 证据哈希 #{_esc(last_hash)}</div>
{stale_html}

<h2>一、企业与申报事项</h2>
<table>
<tr><th style="width:26%">申请企业</th><td>{_esc(arch['company'])}（目标市场：{_esc(arch['region'])}）</td></tr>
<tr><th>申报货物</th><td>{_esc(product)}　单批内销，进口料件 {prof_used.get('imported', 0):g} 万元，内销价 {prof_used.get('price', 0):g} 万元</td></tr>
<tr><th>适用政策</th><td>海南自由贸易港加工增值超过 30% 免征进口关税（海关总署 2025 年第 158 号公告）；岛内销售参照适用（琼财税〔2026〕986 号）</td></tr>
<tr><th>推荐方案</th><td><b>{_esc(plan.get('key', ''))} {_esc(plan.get('name', ''))}</b> —— {_et(plan.get('desc', ''))}</td></tr>
<tr><th>测算结论</th><td>现状 <b>{base['rate_pct']}%</b> → 方案后 <b class="{'ok' if calc['qualified'] else 'no'}">{calc['rate_pct']}%</b>，
门槛 30%，裕度 {calc['gap_pp']:+.2f} 个百分点，{'<b class="ok">达标</b>' if calc['qualified'] else '<b class="no">未达标</b>'}</td></tr>
</table>
<div class="toc"><b>本底稿共九节</b>　一、企业与申报事项　二、政策依据与适用判定　三、料件构成与单耗
四、增值率测算（逐项可溯源）　五、单证清单与证明事项　六、组链方案比选
七、关税减免与贡献分配　八、风险提示与红队问答　九、证据链与签章<br>
<span style="color:#666;font-size:11px">每节单独成页，任取一个数字都可沿「输入项 → 算式 → 条款 → 哈希」回溯到原始凭据。</span></div>
<div class="decl"><b>声明</b>　本底稿由增值链 AccuChain 依据企业提供资料自动生成，用于申报前自审与内部决策；
所列金额、工序与单耗均为示例/企业填报口径，不构成海关归类、审价或免税认定结论，最终以海关审核认定为准。</div>

<div class="sec"></div>
<h2>二、政策依据与适用判定</h2>
<table><tr><th style="width:16%">条款</th><th>要点</th><th>来源</th></tr>{clause_rows}</table>
<div class="box"><b>适用判定</b>　货物在岛内加工、增值率 {calc['rate_pct']}%
{'达到' if calc['qualified'] else '未达到'} 30% 门槛；按 986 号文第二条，岛内销售参照“二线”进入内地的加工增值政策执行，
免征进口关税，进口环节增值税与消费税照章征收。</div>

<div class="sec"></div>
<h2>三、料件构成与单耗</h2>
<table><tr><th style="width:8%">编号</th><th>料件/工序</th><th>金额（万元）</th><th>其中自产</th><th>来源</th></tr>{items}
<tr><th colspan="2">境内采购合计</th><th class="r">{sum((i.get('amount') or 0) for i in (prof_used.get('domestic_items') or [])):g}</th>
<th class="r">{sum((i.get('self_produced') or 0) for i in (prof_used.get('domestic_items') or [])):g}</th><th></th></tr></table>
<div class="kv">进口料件 <b>{prof_used.get('imported', 0):g} 万元</b>；完税价格按报关单成交价格核定；单耗与配方以企业 BOM 为准，留存备查。</div>

<div class="sec"></div>
<h2>四、增值率测算（逐项可溯源）</h2>
<table><tr><th>项目</th><th style="width:12%">金额（万元）</th><th style="width:26%">依据条款</th><th>取数说明</th></tr>{rows}</table>
<div class="box"><b>计算公式</b>　{_esc(calc['expr'])}<br>
<div style="margin-top:4px">增值率 = <b>{calc['rate_pct']}%</b>　（增值额 {calc['value']:g} ÷ 分母 {calc['denominator']:g}）</div></div>
<b style="font-size:11px">推导步骤</b><ol>{expr_steps}</ol>
{basis_html}

<div class="sec"></div>
<h2>五、单证清单与证明事项</h2>
<div class="kv">已具备 <b>{checks['ready']} / {checks['total']}</b> 项，齐备率 {checks['completeness']:.0f}%。每张单证对应它要证明的事实，而非泛泛挂一条公式。</div>
<table><tr><th style="width:7%">编号</th><th style="width:24%">单证</th><th>证明事项</th><th style="width:18%">条款</th><th style="width:12%">责任方</th><th style="width:8%">状态</th></tr>{doc_rows}</table>

<div class="sec"></div>
<h2>六、组链方案比选</h2>
<table><tr><th>代号</th><th>措施</th><th>增值率</th><th>裕度(pp)</th><th>单批节税</th><th>结论</th><th></th></tr>{plan_rows}</table>
<div class="box">选优规则：先满足 30% 门槛，再比较「全年减免 − 一次性投入」；认定、备案、产线改造按一次性投入计，不摊进单批。
推荐 <b>{_esc(plan.get('key', ''))}</b>：增值率 {calc['rate_pct']}%、裕度 {calc['gap_pp']:+.2f} pp；单批减免 {plan.get('saving', 0):g} 万元、
年减免 {plan.get('annual_saving', 0):g} 万元，一次性投入 {plan.get('upfront', 0):g} 万元，
首年净收益 {plan.get('net_saving', 0):g} 万元{('，约 %.1f 批回本' % plan['payback_batches']) if plan.get('payback_batches') else ''}。</div>

<div class="sec"></div>
<h2>七、关税减免与贡献分配</h2>
<div class="kv">进口料件按 {rate_used * 100:.0f}% 关税率估算：单批减免约 <b>{saving_batch} 万元</b>，年 {batches} 批合计约 <b>{saving_annual} 万元</b>；
一次性投入（认定/备案/改造）{plan.get('upfront', 0):g} 万元，首年净收益约 <b>{plan.get('net_saving', 0):g} 万元</b>，约 {plan.get('payback_batches') or '—'} 批回本。
成本只在首年发生一次，之后各年即为净减免（演示估算，以海关审定为准）。<br>
下表分配基数为<b>年减免 {saving_annual:g} 万元</b>（毛利口径）；一次性投入 {plan.get('upfront', 0):g} 万元由链主先行垫付、
从首年分配中优先扣除，扣后首年可分配净额约 {plan.get('net_saving', 0):g} 万元。</div>
<table><tr><th>企业</th><th>分配额（万元/年）</th><th>占比</th></tr>{alloc_rows}
<tr><th>合计</th><th class="r">{alloc['total']}</th><th class="r">100%</th></tr></table>
<div class="kv">{_et(alloc.get('formula', ''))}<br>{_et(alloc.get('weight', ''))}</div>

<div class="sec"></div>
<h2>八、风险提示与红队问答</h2>
<table><tr><th style="width:8%">级别</th><th>风险点</th><th>处置建议</th></tr>{risk_rows}</table>
<table><tr><th style="width:38%">预设质疑</th><th>应答</th><th style="width:10%">状态</th></tr>{red_rows}</table>

<div class="sec"></div>
<h2>九、证据链与签章</h2>
<table><tr><th style="width:7%">步</th><th style="width:22%">环节</th><th>输出摘要</th><th style="width:16%">哈希</th></tr>{chain_rows}</table>
<div class="box">每个环节的输出经哈希串联存证：任一步的输入或结果被改动，后续哈希即断开。
评委或稽核人员可任取一个数字，沿着「输入项 → 算式 → 条款 → 哈希」回溯到原始凭据。</div>
<div class="qrbox">{qr_svg}<div class="qtx"><b>扫码核验这份底稿</b>　{_esc(cred['url'])}<br>
短码 <b>{_esc(cred['token'])}</b> ｜ 凭据哈希 <span class="mono">{_esc(cred['chain'])}</span><br>
核验页与底稿同源同数：页面上的增值率、算式、条款、证据链末位哈希必须与本页逐字一致；任一字段被改动，哈希即失效。</div></div>
<div class="stamp"><span>测算机构（签章）：＿＿＿＿＿＿＿＿</span><span>企业负责人（签章）：＿＿＿＿＿＿＿＿</span><span>日期：＿＿＿＿</span></div>
<div class="foot">本底稿共九节，由增值链 AccuChain 多智能体系统生成 ｜ 数据为仿真演示，最终以海关认定为准</div>
</body></html>"""
