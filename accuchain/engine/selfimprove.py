"""L5 自我改进：把会审与海关结果沉淀为教训，并生成待人工批准的规则补丁。

设计原则：
- 教训自动入库、自动召回，注入下一次会审的取证/提案/复核上下文；
- 补丁只生成提案，必须人工批准后才会进入提示词，避免系统改坏自己；
- 所有改动留痕（lesson / patch / reviewer），可回滚、可审计。
"""
import re

from . import memory


def _shadow_stats(rows):
    settled = [r for r in rows if r["outcome"] in ("granted", "rejected")]
    agree = sum(1 for r in settled
                if (r["verdict"] == "approve" and r["outcome"] == "granted")
                or (r["verdict"] in ("revise", "reject") and r["outcome"] == "rejected"))
    return {"samples": len(rows), "settled": len(settled), "agree": agree,
            "agree_rate": round(agree / len(settled) * 100, 1) if settled else None}


def _norm(s):
    return "".join(str(s or "").split())


def _case_brief(c):
    return {"id": c.get("id"), "created_at": c.get("created_at") or "",
            "goal": c.get("goal") or "", "plan_key": c.get("plan_key") or "",
            "rate_pct": c.get("rate_pct"), "qualified": c.get("qualified"),
            "verdict": c.get("verdict") or "", "outcome": c.get("outcome") or ""}


def _lesson_brief(l):
    return {"id": l.get("id"), "text": l.get("text") or "",
            "hits": l.get("hits") or 0, "goal": l.get("goal") or "",
            "plan_key": l.get("plan_key") or "",
            "created_at": l.get("created_at") or ""}


def _match_cases(lesson, rows):
    """按会审目标做精确前缀匹配，避免把不同企业的案例硬关联。"""
    goal = _norm(lesson.get("goal"))
    if not goal:
        return []
    key = goal[:24]
    return [c for c in rows if key and key in _norm(c.get("goal"))][:3]


def _trigger_lessons(patch, lessons):
    """按补丁标题回溯触发它的教训。"""
    title = patch.get("title") or ""
    if "影子" in title:
        return []
    if title.startswith("高频问题前置检查："):
        rest = title.split("：", 1)[1]
        key = _norm(rest)[:18]
        exact = [l for l in lessons if key and key in _norm(l.get("text"))]
        if exact:
            return exact[:5]
        m = re.search(r"[A-Z]-\d{2}", rest)
        if m:
            return [l for l in lessons if m.group(0) in (l.get("text") or "")][:5]
        return []
    if "单证" in title:
        return [l for l in lessons if "单证" in (l.get("text") or "")][:5]
    return [l for l in lessons if (l.get("hits") or 0) >= 2][:2]


def _disagreements(rows):
    out = []
    for c in rows:
        if c.get("outcome") not in ("granted", "rejected"):
            continue
        ok = ((c.get("verdict") == "approve" and c.get("outcome") == "granted")
              or (c.get("verdict") in ("revise", "reject") and c.get("outcome") == "rejected"))
        if not ok:
            out.append(c)
    return out[:5]


def _evidence(rows, lessons, patches):
    """为每条补丁生成可审计的五段证据链。"""
    out = {}
    for p in patches:
        trig = _trigger_lessons(p, lessons)
        cases, seen = [], set()
        for l in trig:
            for c in _match_cases(l, rows):
                if c.get("id") not in seen:
                    seen.add(c.get("id"))
                    cases.append(c)
        dis = _disagreements(rows) if "影子" in (p.get("title") or "") else []
        out[str(p.get("id"))] = {
            "trigger_lessons": [_lesson_brief(l) for l in trig],
            "related_cases": [_case_brief(c) for c in cases[:4]],
            "disagreements": [_case_brief(c) for c in dis],
            "rule_before": "无此约束（按模型判断）",
            "rule_after": p.get("guidance") or "",
            "reviewer": p.get("reviewer") or "",
            "reviewed_at": p.get("reviewed_at") or "",
            "source": "shadow" if "影子" in (p.get("title") or "") else ("lesson" if trig else "legacy"),
        }
    return out


def analyze():
    """扫描案例与教训，生成至多 3 条补丁提案（不自动生效）。"""
    rows = memory.list_cases("", 200)
    lessons = memory.list_lessons("", 100)
    shadow = _shadow_stats(rows)
    pending, skipped, titles = [], 0, []

    def add(title, rationale, guidance):
        nonlocal skipped
        p = memory.propose_patch(title, rationale, guidance)
        if p.get("existing"):
            skipped += 1
        else:
            pending.append(p)
            titles.append(title)

    settled = shadow["settled"]
    if settled and shadow["agree"] < settled:
        gap = settled - shadow["agree"]
        add("影子偏差校准",
            f"{gap}/{settled} 例系统结论与海关结果不一致，需加严审核口径。",
            "对历史被驳回但系统通过的案例，重点复核原产地证真实性、价格条款与单货一致性；"
            "单证字段与申报要素不一致时，verdict 不得为 approve。")

    for l in [l for l in lessons if (l.get("hits") or 0) >= 2][:2]:
        add(f"高频问题前置检查：{(l['text'] or '')[:24]}",
            f"该问题在历史会审中重复出现 {l['hits']} 次。",
            f"在提案前先自查：{l['text']}；确认已在提案或 missing_docs 中处理。")

    if any("单证" in (l["text"] or "") for l in lessons):
        add("单证缺失前置拦截",
            "历史会审多次出现单证缺失未列明。",
            "提案前必须调用 list_documents，缺失项逐条写入 missing_docs 并注明补齐责任方；"
            "缺失项未列明时 verdict 不得为 approve。")

    if pending:
        memory.record_lessons("", "", [{
            "text": "自改进生成待批补丁：" + "、".join(titles),
            "source": "selfimprove", "kind": "meta"}])
    return {"proposed": pending, "proposed_titles": titles, "skipped": skipped,
            "shadow": shadow, "patches": memory.list_patches(20)}


def status(query="", limit=20):
    rows = memory.list_cases("", 200)
    lessons = memory.list_lessons(query, limit)
    all_lessons = memory.list_lessons("", 200) if query else lessons
    patches = memory.list_patches(limit)
    archives = memory.list_archives() if hasattr(memory, "list_archives") else []
    latest = None
    if archives:
        a = archives[0]
        full = memory.get_archive(a["archive_id"]) or {}
        p = (full.get("payload") or {}).get("profile") or {}
        latest = {"archive_id": a.get("archive_id"), "company": a.get("company") or p.get("company"),
                  "region": a.get("region") or p.get("region"),
                  "imported": p.get("imported"), "domestic": p.get("domestic"),
                  "self_produced": p.get("self_produced"), "added": p.get("added"),
                  "created_at": a.get("created_at")}
    return {
        "lessons": lessons,
        "patches": patches,
        "evidence": _evidence(rows, all_lessons, patches),
        "patch_log": memory.list_patch_log(30),
        "shadow": _shadow_stats(rows),
        "guidance": memory.active_guidance(),
        "archive": latest,
        "counts": {
            "lessons": len(memory.list_lessons("", 500)),
            "patches": len(patches),
            "pending": sum(1 for p in patches if p["status"] == "pending"),
            "approved": sum(1 for p in patches if p["status"] == "approved"),
            "archives": len(archives),
        },
    }


def record_run(out):
    """会审结束：实质问题入教训库，并自动生成待批补丁。"""
    items = []
    for r in out.get("rounds") or []:
        for i in (r.get("auditor") or {}).get("issues") or []:
            text = f"{i.get('clause', '')} {i.get('problem', '')} → {i.get('fix', '')}".strip()
            items.append({"text": text, "source": "audit", "kind": "issue"})
        for s in (r.get("auditor") or {}).get("subtasks") or []:
            items.append({"text": f"补证：{s.get('task', '')}", "source": "audit", "kind": "evidence"})
    added = memory.record_lessons(out.get("goal", ""), out.get("plan", ""), items)
    return {"lessons_added": added, "proposals": analyze()}


def guidance():
    return memory.active_guidance()
