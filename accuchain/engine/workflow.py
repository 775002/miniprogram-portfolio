"""P3 申报工作流：9 状态 + 四道审批闸门 + mock 单一窗口。

RECEIVED → PARSED → MODELED → OPTIMIZED → DRAFTED → REVIEWED → SIGNED
→ SUBMITTED → ACCEPTED → CLOSED
闸门（必须带角色与经办人）：
  G1 材料齐全（操作员）→ 进入 MODELED
  G2 方案确认（企业负责人）→ 进入 DRAFTED
  G3 报关员签字（报关员）→ 进入 SUBMITTED
  G4 海关回执（系统）→ 进入 ACCEPTED
"""
import json
import os
import sqlite3
import time

from . import agents, data, memory

STATES = ["RECEIVED", "PARSED", "MODELED", "OPTIMIZED", "DRAFTED",
          "REVIEWED", "SIGNED", "SUBMITTED", "ACCEPTED", "CLOSED"]
LABELS = {"RECEIVED": "接单", "PARSED": "单证解析", "MODELED": "企业建模",
          "OPTIMIZED": "方案比选", "DRAFTED": "底稿生成", "REVIEWED": "内部复核",
          "SIGNED": "签字确认", "SUBMITTED": "申报提交", "ACCEPTED": "海关受理", "CLOSED": "归档"}
GATES = {
    "MODELED": {"gate": "G1", "name": "材料齐全确认", "role": "操作员"},
    "DRAFTED": {"gate": "G2", "name": "方案确认", "role": "企业负责人"},
    "SUBMITTED": {"gate": "G3", "name": "报关员签字", "role": "报关员"},
}


class _ClosingConnection(sqlite3.Connection):
    """with 退出时提交/回滚并关闭连接。"""

    def __exit__(self, exc_type, exc, tb):
        try:
            return super().__exit__(exc_type, exc, tb)
        finally:
            self.close()


def _conn():
    os.makedirs(os.path.dirname(memory.DB), exist_ok=True)
    c = sqlite3.connect(memory.DB, timeout=5, factory=_ClosingConnection)
    c.row_factory = sqlite3.Row
    return c


def init():
    memory.init()
    with _conn() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS flows (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          case_id INTEGER, goal TEXT, plan_key TEXT, state TEXT,
          snapshot TEXT, approvals TEXT DEFAULT '[]',
          receipt_no TEXT, receipt_status TEXT, reject_reason TEXT,
          created_at TEXT, updated_at TEXT
        );""")


def _row(cid):
    init()
    with _conn() as c:
        r = c.execute("SELECT * FROM flows WHERE id=?", (int(cid),)).fetchone()
    if not r:
        return None
    d = dict(r)
    d["snapshot"] = json.loads(d.get("snapshot") or "{}")
    d["approvals"] = json.loads(d.get("approvals") or "[]")
    return d


def start(goal, plan_key="M1", case_id=None, actor="操作员", profile=None):
    init()
    state = agents.run(plan_key, profile)
    p = state["plan"]
    batches = (profile or {}).get("annual_batches") or data.BASE["annual_batches"]
    snap = {"company": ((profile or {}).get("product") or {}).get("name") or "",
            "plan": p["name"], "rate_pct": state["calc"]["rate_pct"],
            "qualified": state["calc"]["qualified"], "gap_pp": state["calc"]["gap_pp"],
            "duty_year": round((p.get("saving") or 0) * batches, 1),
            "docs_ready": state["checklist"]["ready"], "docs_total": state["checklist"]["total"],
            "missing": [i["name"] for i in state["checklist"]["items"] if i["status"] != "ready"]}
    now = time.strftime("%Y-%m-%d %H:%M:%S")
    with _conn() as c:
        cur = c.execute("""INSERT INTO flows(case_id,goal,plan_key,state,snapshot,created_at,updated_at)
                           VALUES(?,?,?,?,?,?,?)""",
                        (case_id, goal, plan_key, "RECEIVED", json.dumps(snap, ensure_ascii=False), now, now))
        fid = cur.lastrowid
        c.execute("INSERT INTO events(case_id,at,actor,action,detail) VALUES(?,?,?,?,?)",
                  (case_id or 0, now, actor, "workflow_start",
                   json.dumps({"flow": fid, "plan": plan_key}, ensure_ascii=False)))
    return _row(fid)


def advance(fid, actor="", role="", note=""):
    f = _row(fid)
    if not f:
        return {"error": "流程不存在"}
    if f["state"] in ("CLOSED", "REJECTED"):
        return {"error": f"流程已结束（{f['state']}）"}
    i = STATES.index(f["state"])
    nxt = STATES[i + 1]
    approvals = f["approvals"]

    gate = GATES.get(nxt)
    if gate:
        if not actor or not role:
            return {"error": f"需要 {gate['gate']} {gate['name']}：请填写经办人与角色（{gate['role']}）"}
        if role != gate["role"]:
            return {"error": f"权限不足：{gate['gate']} 需由「{gate['role']}」确认，当前角色「{role}」"}
        approvals.append({"gate": gate["gate"], "name": gate["name"], "actor": actor,
                          "role": role, "at": time.strftime("%Y-%m-%d %H:%M:%S"), "note": note})

    receipt_no, receipt_status, final_state = f.get("receipt_no"), f.get("receipt_status"), nxt
    if nxt == "SUBMITTED":
        from .integration import singlewindow
        rc = singlewindow.submit(fid, f["snapshot"], actor)
        receipt_no, receipt_status = rc["no"], rc["status"]
        final_state = "ACCEPTED"

    now = time.strftime("%Y-%m-%d %H:%M:%S")
    with _conn() as c:
        c.execute("""UPDATE flows SET state=?, approvals=?, receipt_no=?, receipt_status=?, updated_at=?
                     WHERE id=?""",
                  (final_state, json.dumps(approvals, ensure_ascii=False), receipt_no,
                   receipt_status, now, int(fid)))
        c.execute("INSERT INTO events(case_id,at,actor,action,detail) VALUES(?,?,?,?,?)",
                  (f.get("case_id") or 0, now, actor or "system", "workflow_advance",
                   json.dumps({"flow": int(fid), "from": f["state"], "to": final_state,
                               "gate": (gate or {}).get("gate")}, ensure_ascii=False)))
    return _row(fid)


def reject(fid, actor="", reason=""):
    f = _row(fid)
    if not f:
        return {"error": "流程不存在"}
    now = time.strftime("%Y-%m-%d %H:%M:%S")
    with _conn() as c:
        c.execute("UPDATE flows SET state='REJECTED', reject_reason=?, updated_at=? WHERE id=?",
                  (reason or "未说明原因", now, int(fid)))
        c.execute("INSERT INTO events(case_id,at,actor,action,detail) VALUES(?,?,?,?,?)",
                  (f.get("case_id") or 0, now, actor or "海关", "workflow_reject",
                   json.dumps({"flow": int(fid), "reason": reason}, ensure_ascii=False)))
    return _row(fid)


def get(fid):
    f = _row(fid)
    if not f:
        return {"error": "流程不存在"}
    f["labels"] = LABELS
    f["states"] = STATES
    return f


def list_flows(limit=20):
    init()
    with _conn() as c:
        rows = [dict(r) for r in c.execute(
            "SELECT id,goal,plan_key,state,receipt_no,receipt_status,created_at FROM flows "
            "ORDER BY id DESC LIMIT ?", (int(limit),))]
    return rows
