"""P2 长期记忆：SQLite 案例库。

记录每一次会审（目标、方案、增值率、结论、证据哈希、海关结果），
供 recall_cases 工具检索相似案例；写入需人工确认结果，避免错误结论自我强化。
"""
import json
import os
import sqlite3
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB = os.path.join(ROOT, "runtime", "memory.db")

SCHEMA = """
CREATE TABLE IF NOT EXISTS cases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  goal TEXT NOT NULL,
  hs TEXT DEFAULT '',
  plan_key TEXT, plan_name TEXT,
  rate_pct REAL, qualified INTEGER,
  duty_year REAL,
  verdict TEXT, engine TEXT, evidence_hash TEXT,
  outcome TEXT DEFAULT 'pending',
  note TEXT DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_cases_hs ON cases(hs);
CREATE INDEX IF NOT EXISTS idx_cases_plan ON cases(plan_key);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  case_id INTEGER NOT NULL,
  at TEXT NOT NULL,
  actor TEXT, action TEXT, detail TEXT
);
CREATE TABLE IF NOT EXISTS lessons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  goal TEXT DEFAULT '', plan_key TEXT DEFAULT '',
  source TEXT DEFAULT 'audit', kind TEXT DEFAULT 'issue',
  text TEXT NOT NULL, hits INTEGER DEFAULT 0, active INTEGER DEFAULT 1
);
CREATE TABLE IF NOT EXISTS patches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  title TEXT NOT NULL UNIQUE, rationale TEXT DEFAULT '',
  guidance TEXT DEFAULT '', status TEXT DEFAULT 'pending',
  reviewed_at TEXT, reviewer TEXT
);
CREATE TABLE IF NOT EXISTS patch_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patch_id INTEGER NOT NULL,
  at TEXT NOT NULL,
  actor TEXT DEFAULT '', action TEXT DEFAULT '', detail TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS archives (
  archive_id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  company TEXT DEFAULT '', region TEXT DEFAULT '',
  payload TEXT DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  archive_id TEXT DEFAULT '', company TEXT DEFAULT '',
  plan_key TEXT DEFAULT '', rate_pct REAL, qualified INTEGER,
  status TEXT DEFAULT '已完成', result TEXT DEFAULT '{}'
);
"""


class _ClosingConnection(sqlite3.Connection):
    """with 退出时提交/回滚并关闭连接，避免长跑服务累积文件描述符。"""

    def __exit__(self, exc_type, exc, tb):
        try:
            return super().__exit__(exc_type, exc, tb)
        finally:
            self.close()


def _conn():
    os.makedirs(os.path.dirname(DB), exist_ok=True)
    c = sqlite3.connect(DB, timeout=5, factory=_ClosingConnection)
    c.row_factory = sqlite3.Row
    return c


def init():
    with _conn() as c:
        c.executescript(SCHEMA)


def save_case(out):
    """从会审结果落库，返回 case_id。"""
    init()
    last = (out.get("rounds") or [{}])[-1]
    prop = (last.get("filer") or {}).get("proposal") or {}
    hs = ""
    for r in out.get("rounds") or []:
        for e in r.get("events") or []:
            if e.get("name") == "get_product_info" and e.get("summary"):
                hs = "0901.11"
    with _conn() as c:
        cur = c.execute(
            """INSERT INTO cases(created_at,goal,hs,plan_key,plan_name,rate_pct,qualified,
               duty_year,verdict,engine,evidence_hash)
               VALUES(?,?,?,?,?,?,?,?,?,?,?)""",
            (time.strftime("%Y-%m-%d %H:%M:%S"), out.get("goal", ""), hs,
             out.get("plan", ""), prop.get("plan", ""), prop.get("rate_pct"),
             1 if prop.get("qualified") else 0, prop.get("duty_saved_year"),
             out.get("verdict", ""), out.get("engine", ""), out.get("evidence_hash", "")))
        cid = cur.lastrowid
        c.execute("INSERT INTO events(case_id,at,actor,action,detail) VALUES(?,?,?,?,?)",
                  (cid, time.strftime("%Y-%m-%d %H:%M:%S"), "orchestra", "run",
                   json.dumps({"verdict": out.get("verdict"), "rounds": out.get("rounds_used")},
                              ensure_ascii=False)))
    out["case_id"] = cid
    return cid


def list_cases(q="", limit=20):
    init()
    sql = "SELECT * FROM cases"
    args = []
    if q:
        sql += " WHERE goal LIKE ? OR plan_name LIKE ? OR hs LIKE ?"
        like = f"%{q}%"
        args = [like, like, like]
    sql += " ORDER BY id DESC LIMIT ?"
    args.append(int(limit))
    with _conn() as c:
        rows = [dict(r) for r in c.execute(sql, args)]
    return rows


def get_case(cid):
    init()
    with _conn() as c:
        row = c.execute("SELECT * FROM cases WHERE id=?", (int(cid),)).fetchone()
        ev = [dict(r) for r in c.execute("SELECT * FROM events WHERE case_id=? ORDER BY id", (int(cid),))]
    return {"case": dict(row) if row else None, "events": ev}


def set_outcome(cid, outcome, note=""):
    init()
    with _conn() as c:
        c.execute("UPDATE cases SET outcome=?, note=? WHERE id=?", (outcome, note, int(cid)))
        c.execute("INSERT INTO events(case_id,at,actor,action,detail) VALUES(?,?,?,?,?)",
                  (int(cid), time.strftime("%Y-%m-%d %H:%M:%S"), "human", "outcome",
                   json.dumps({"outcome": outcome, "note": note}, ensure_ascii=False)))
    return get_case(cid)["case"]


def recall(q="", plan_key=None, limit=3):
    init()
    sql = "SELECT * FROM cases WHERE 1=1"
    args = []
    if q:
        sql += " AND (goal LIKE ? OR plan_name LIKE ?)"
        args += [f"%{q}%", f"%{q}%"]
    if plan_key:
        sql += " AND plan_key=?"
        args.append(plan_key)
    sql += " ORDER BY id DESC LIMIT ?"
    args.append(int(limit))
    with _conn() as c:
        return [dict(r) for r in c.execute(sql, args)]


def stats():
    init()
    with _conn() as c:
        total = c.execute("SELECT COUNT(*) FROM cases").fetchone()[0]
        by_outcome = {r["outcome"]: r["n"] for r in c.execute(
            "SELECT outcome, COUNT(*) n FROM cases GROUP BY outcome")}
        by_verdict = {r["verdict"]: r["n"] for r in c.execute(
            "SELECT verdict, COUNT(*) n FROM cases GROUP BY verdict")}
    return {"total": total, "outcome": by_outcome, "verdict": by_verdict}


# ---------------------------------------------------------------- L5 经验库
def record_lessons(goal, plan_key, items):
    """把会审中出现的实质问题沉淀为教训；同文去重、命中计数。"""
    init()
    added = 0
    now = time.strftime("%Y-%m-%d %H:%M:%S")
    with _conn() as c:
        for it in items or []:
            text = str((it or {}).get("text") or "").strip()[:300]
            if len(text) < 4:
                continue
            row = c.execute("SELECT id FROM lessons WHERE text=?", (text,)).fetchone()
            if row:
                c.execute("UPDATE lessons SET hits=hits+1 WHERE id=?", (row["id"],))
                continue
            c.execute("""INSERT INTO lessons(created_at,goal,plan_key,source,kind,text)
                         VALUES(?,?,?,?,?,?)""",
                      (now, goal or "", plan_key or "", it.get("source") or "audit",
                       it.get("kind") or "issue", text))
            added += 1
    return added


def list_lessons(q="", limit=30):
    init()
    sql = "SELECT * FROM lessons WHERE active=1"
    args = []
    if q:
        sql += " AND (text LIKE ? OR goal LIKE ?)"
        args = [f"%{q}%", f"%{q}%"]
    sql += " ORDER BY hits DESC, id DESC LIMIT ?"
    args.append(int(limit))
    with _conn() as c:
        return [dict(r) for r in c.execute(sql, args)]


def recall_lessons(q="", limit=4):
    """按关键词重合度召回教训，命中即累加 hits。"""
    init()
    rows = [r for r in list_lessons("", 200) if (r.get("kind") or "") != "meta"]
    tokens = [t for t in str(q or "").replace("，", " ").replace("？", " ").split() if len(t) >= 2][:8]
    scored = []
    for r in rows:
        blob = f"{r['text']} {r.get('goal') or ''}"
        score = sum(3 for t in tokens if t in blob)
        score += sum(1 for t in tokens for ch in t if ch in blob)
        if score or not tokens:
            scored.append((score + r.get("hits", 0) * 0.1, r))
    scored.sort(key=lambda x: -x[0])
    picked = [r for _, r in scored[:limit]]
    if picked:
        with _conn() as c:
            for r in picked:
                c.execute("UPDATE lessons SET hits=hits+1 WHERE id=?", (r["id"],))
    return picked


def propose_patch(title, rationale, guidance):
    """登记一条待人工批准的规则补丁（title 唯一，重复提案直接返回）。"""
    init()
    with _conn() as c:
        row = c.execute("SELECT id,status FROM patches WHERE title=?", (title,)).fetchone()
        if row:
            return {"id": row["id"], "status": row["status"], "existing": True}
        cur = c.execute("""INSERT INTO patches(created_at,title,rationale,guidance,status)
                           VALUES(?,?,?,?,'pending')""",
                        (time.strftime("%Y-%m-%d %H:%M:%S"), title[:120], rationale[:500], guidance[:800]))
        pid = cur.lastrowid
        c.execute("INSERT INTO patch_log(patch_id,at,actor,action,detail) VALUES(?,?,?,?,?)",
                  (pid, time.strftime("%Y-%m-%d %H:%M:%S"), "selfimprove", "propose", title[:120]))
        return {"id": pid, "status": "pending", "existing": False}


def list_patches(limit=30):
    init()
    with _conn() as c:
        return [dict(r) for r in c.execute(
            "SELECT * FROM patches ORDER BY id DESC LIMIT ?", (int(limit),))]


def review_patch(pid, status, reviewer="人工"):
    """批准/驳回/撤回补丁；只有 approved 的补丁会进入后续会审提示词。"""
    if status not in ("approved", "rejected", "pending"):
        raise ValueError("status 只能是 approved / rejected / pending")
    init()
    with _conn() as c:
        row = c.execute("SELECT * FROM patches WHERE id=?", (int(pid),)).fetchone()
        if not row:
            raise ValueError("补丁不存在")
        action = {"approved": "approve", "rejected": "reject", "pending": "rollback"}[status]
        c.execute("UPDATE patches SET status=?, reviewer=?, reviewed_at=? WHERE id=?",
                  (status, reviewer or "人工", time.strftime("%Y-%m-%d %H:%M:%S"), int(pid)))
        c.execute("INSERT INTO patch_log(patch_id,at,actor,action,detail) VALUES(?,?,?,?,?)",
                  (int(pid), time.strftime("%Y-%m-%d %H:%M:%S"), reviewer or "人工",
                   action, row["title"][:120]))
        row = c.execute("SELECT * FROM patches WHERE id=?", (int(pid),)).fetchone()
    return dict(row)


def list_patch_log(limit=30):
    init()
    with _conn() as c:
        return [dict(r) for r in c.execute(
            """SELECT l.*, p.title FROM patch_log l
               LEFT JOIN patches p ON p.id = l.patch_id
               ORDER BY l.id DESC LIMIT ?""", (int(limit),))]


def active_guidance(limit=5):
    """已批准补丁拼成提示词片段。"""
    init()
    with _conn() as c:
        rows = [r["guidance"] for r in c.execute(
            "SELECT guidance FROM patches WHERE status='approved' ORDER BY id DESC LIMIT ?",
            (int(limit),)) if r["guidance"]]
    return "\n".join(rows)


# ---------------------------------------------------------------- 企业档案与任务链
def save_archive(out):
    """建模 Agent 产出的企业档案落库（archive_id 为内容哈希，幂等）。"""
    init()
    p = out.get("profile", {})
    with _conn() as c:
        c.execute("INSERT OR REPLACE INTO archives(archive_id,created_at,company,region,payload)"
                  " VALUES(?,?,?,?,?)",
                  (p.get("archive_id", ""), time.strftime("%Y-%m-%d %H:%M:%S"),
                   p.get("company", ""), p.get("region", ""),
                   json.dumps(out, ensure_ascii=False)))
    return p.get("archive_id", "")


def list_archives(limit=20):
    init()
    with _conn() as c:
        return [dict(r) for r in c.execute(
            "SELECT archive_id,created_at,company,region FROM archives"
            " ORDER BY created_at DESC LIMIT ?", (int(limit),))]


def get_archive(aid):
    init()
    with _conn() as c:
        row = c.execute("SELECT * FROM archives WHERE archive_id=?", (aid,)).fetchone()
    if not row:
        return None
    d = dict(row)
    try:
        d["payload"] = json.loads(d.get("payload") or "{}")
    except json.JSONDecodeError:
        d["payload"] = {}
    return d


def save_task(task):
    init()
    with _conn() as c:
        c.execute("INSERT OR REPLACE INTO tasks"
                  "(id,created_at,archive_id,company,plan_key,rate_pct,qualified,status,result)"
                  " VALUES(?,?,?,?,?,?,?,?,?)",
                  (task["id"], task["created_at"], task.get("archive_id", ""),
                   task.get("company", ""), task.get("plan_key", ""), task.get("rate_pct"),
                   1 if task.get("qualified") else 0, task.get("status", "已完成"),
                   json.dumps(task.get("result", {}), ensure_ascii=False)))
    return task["id"]


def list_tasks(limit=20):
    init()
    with _conn() as c:
        return [dict(r) for r in c.execute(
            "SELECT id,created_at,archive_id,company,plan_key,rate_pct,qualified,status"
            " FROM tasks ORDER BY created_at DESC LIMIT ?", (int(limit),))]


def get_task(tid):
    init()
    with _conn() as c:
        row = c.execute("SELECT * FROM tasks WHERE id=?", (tid,)).fetchone()
    if not row:
        return None
    d = dict(row)
    try:
        d["result"] = json.loads(d.get("result") or "{}")
    except json.JSONDecodeError:
        d["result"] = {}
    return d
