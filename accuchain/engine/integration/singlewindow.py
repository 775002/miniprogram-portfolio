"""mock 单一窗口适配器。

接口签名与真实对接保持一致：submit(flow_id, payload, actor) -> {no, status, at}
真实环境替换为海关/单一窗口 API，并补上鉴权、超时、幂等与审计。
"""
import hashlib
import json
import os
import sqlite3
import time

from .. import memory


def _conn():
    c = sqlite3.connect(memory.DB, timeout=5)
    c.row_factory = sqlite3.Row
    return c


def submit(flow_id, payload, actor=""):
    """幂等：同一 flow 重复提交返回同一回执号。"""
    with _conn() as c:
        row = c.execute("SELECT receipt_no, receipt_status FROM flows WHERE id=?",
                        (int(flow_id),)).fetchone()
        if row and row["receipt_no"]:
            return {"no": row["receipt_no"], "status": row["receipt_status"],
                    "at": time.strftime("%Y-%m-%d %H:%M:%S"), "idempotent": True}

    raw = f"{flow_id}|" + json.dumps(payload, ensure_ascii=False, sort_keys=True)
    digest = hashlib.sha256(raw.encode()).hexdigest()[:8].upper()
    no = f"SW{time.strftime('%Y%m%d')}{digest}"
    status = "accepted"
    with _conn() as c:
        c.execute("UPDATE flows SET receipt_no=?, receipt_status=? WHERE id=?", (no, status, int(flow_id)))
    return {"no": no, "status": status, "at": time.strftime("%Y-%m-%d %H:%M:%S"),
            "channel": "mock 单一窗口", "actor": actor}


def query(flow_id):
    with _conn() as c:
        row = c.execute("SELECT receipt_no, receipt_status FROM flows WHERE id=?",
                        (int(flow_id),)).fetchone()
    if not row or not row["receipt_no"]:
        return {"status": "not_submitted"}
    return {"no": row["receipt_no"], "status": row["receipt_status"]}
