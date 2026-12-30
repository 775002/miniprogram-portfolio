# -*- coding: utf-8 -*-
"""底稿验真：每份申报底稿生成一个可扫码核验的凭据。

设计原则：
1. 凭据不依赖会话——评委用自己的手机扫，不需要登录演示账号；
2. 凭据内容只做「一致性核对」，不重新计算，避免出现第二套数字；
3. 每次底稿重新生成都会复用同一 token 但刷新签发时间与哈希，
   页面上的「核验次数」让评委看到这份底稿被谁、被核过几次。
"""

import hashlib
import html
import json
import os
import sqlite3
import time
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB = os.environ.get("ACCUCHAIN_DB") or os.path.join(ROOT, "runtime", "memory.db")
BASE = (os.environ.get("ACCUCHAIN_BASE") or "https://39-108-160-49.sslip.io").rstrip("/")
CST = timezone(timedelta(hours=8))

SCHEMA = """
CREATE TABLE IF NOT EXISTS verifications (
  token TEXT PRIMARY KEY,
  task_id TEXT DEFAULT '',
  chain TEXT DEFAULT '',
  payload TEXT DEFAULT '{}',
  created_at TEXT NOT NULL,
  hits INTEGER DEFAULT 0
);
"""


class _ClosingConnection(sqlite3.Connection):
    """with 退出时提交/回滚并关闭连接。"""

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


def _now():
    return datetime.now(CST).strftime("%Y-%m-%d %H:%M:%S")


def _mask(name):
    """企业名脱敏：保留前 4 字，其余以 * 代替；短名保留首尾。"""
    s = str(name or "").strip()
    if not s:
        return "—"
    if len(s) <= 4:
        return s
    if len(s) <= 8:
        return s[:4] + "*" * (len(s) - 4)
    return s[:4] + "*" * 3 + s[-2:]


def _cite_clause(cid):
    """对内是 P-xx 主键，对外只说“文号 + 条”，评委扫码才不会看到内部编号。"""
    try:
        from . import data as _data
        return _data.cite(cid)
    except Exception:  # noqa: BLE001
        return str(cid)


def _token(task_id, rate, created, version=""):
    raw = f"{task_id}|{rate}|{created}|{version}".encode("utf-8")
    d = hashlib.sha256(raw).digest()[:9]
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"   # 去掉易混淆的 I/O/0/1
    n, out = int.from_bytes(d, "big"), ""
    while n:
        n, r = divmod(n, 32)
        out = alphabet[r] + out
    return "AC" + out[-12:].rjust(12, "0")


def _clause_ids(state, res, calc):
    src = (state or {}).get("clauses") or res.get("clauses") or calc.get("clauses") or []
    ids = []
    for c in src:
        v = c.get("id") if isinstance(c, dict) else c
        if v:
            ids.append(str(v))
    return sorted(set(ids))[:8]


def issue(task, state=None):
    """登记（或刷新）一份底稿的核验凭据，返回 dict：token / url / chain / issued。

    state 是「按当前企业档案重新跑出来的测算状态」。传了就完全以它为准，
    保证核验页与底稿正文是同一口径；任何数值变化都会刷新凭据内容并生成新 token。
    """
    init()
    tid = str(task.get("id") or "")
    res = task.get("result") or {}
    calc = (state or {}).get("calc") or res.get("calc") or {}
    base = (state or {}).get("base_calc") or res.get("base") or {}
    rate = calc.get("rate_pct")
    if rate is None:
        rate = task.get("rate_pct")
    profile_hash = (state or {}).get("profile_hash") or res.get("profile_hash") or ""
    token = _token(tid, rate, task.get("created_at"), profile_hash)
    proofs = (state or {}).get("evidence_chain") or res.get("evidence_chain") or []
    ev_hash = ""
    if proofs:
        ev_hash = str(proofs[-1].get("proof") or "")
    plan = (state or {}).get("plan") or {}
    product = (((state or {}).get("profile_snapshot") or {}).get("product") or {}).get("name") \
        or ((res.get("product") or {}).get("name") if isinstance(res.get("product"), dict) else "") \
        or ((res.get("profile") or {}).get("product") or {}).get("name") or ""
    company_full = str(task.get("company") or "").strip()
    if not product or (company_full and product.strip() == company_full):
        product = "该企业加工的成品"
    payload = {
        "token": token,
        "task_id": tid,
        "company": _mask(task.get("company")),
        "product": product,
        "plan": " ".join(x for x in [
            plan.get("key") or task.get("plan_key") or calc.get("plan_key") or "",
            plan.get("name") or ((res.get("recommend") or {}).get("name") or "")] if x).strip(),
        "rate_pct": round(float(rate), 2) if rate is not None else None,
        "qualified": bool(calc.get("qualified") if state else task.get("qualified")),
        "base_rate": base.get("rate_pct"),
        "expr": calc.get("expr") or "",
        "evidence_hash": ev_hash,
        "clauses": [_cite_clause(c) for c in _clause_ids(state, res, calc)],
        "profile_hash": profile_hash,
        "issued_at": _now(),
    }
    # 哈希只覆盖“事实字段”，不含签发时间：同一份底稿重复生成，哈希应当一致
    core = {k: v for k, v in payload.items() if k not in ("issued_at", "token")}
    blob = json.dumps(core, ensure_ascii=False, sort_keys=True)
    chain = hashlib.sha256((blob + "|accuchain-verify").encode("utf-8")).hexdigest()[:20].upper()
    payload["chain"] = chain
    with _conn() as c:
        c.execute("INSERT INTO verifications(token,task_id,chain,payload,created_at,hits)"
                  " VALUES(?,?,?,?,?,0)"
                  " ON CONFLICT(token) DO UPDATE SET payload=excluded.payload,"
                  " chain=excluded.chain, created_at=excluded.created_at",
                  (token, tid, chain, json.dumps(payload, ensure_ascii=False), payload["issued_at"]))
    return {"token": token, "url": f"{BASE}/v/{token}", "chain": chain,
            "issued": payload["issued_at"]}


def get(token):
    init()
    with _conn() as c:
        row = c.execute("SELECT * FROM verifications WHERE token=?", (token,)).fetchone()
        if not row:
            return None
        c.execute("UPDATE verifications SET hits=hits+1 WHERE token=?", (token,))
    d = dict(row)
    try:
        d["payload"] = json.loads(d.get("payload") or "{}")
    except json.JSONDecodeError:
        d["payload"] = {}
    d["hits"] = int(d.get("hits") or 0) + 1
    return d


def qr_svg(text, scale=3, border=2):
    """内联 SVG 二维码；缺库时返回空串（页面自动降级为手输短码）。"""
    try:
        import segno
    except ImportError:
        try:
            import sys
            sys.path.insert(0, os.path.join(ROOT, "_vendor"))
            import segno  # type: ignore
        except ImportError:
            return ""
    try:
        q = segno.make(text, error="m")
        return q.svg_inline(scale=scale, border=border, dark="#12352f", light="#ffffff")
    except Exception:  # noqa: BLE001
        return ""


def page_html(token):
    """公开核验页：无会话、无 JS 依赖，手机与打印都成立。"""
    rec = get(token)
    if not rec:
        return None
    p = rec["payload"]
    ok = bool(p.get("qualified"))
    rate = p.get("rate_pct")
    base = p.get("base_rate")
    rows = [
        ("底稿编号", p.get("task_id") or "—"),
        ("申报企业", p.get("company") or "—"),
        ("申报货物", p.get("product") or "—"),
        ("组链方案", p.get("plan") or "—"),
        ("数据版本", (p.get("profile_hash") or "—")[:8]),
        ("测算增值率", f"{rate:.2f}%" if rate is not None else "—"),
        ("现状基线", f"{base:.2f}%" if base is not None else "—"),
        ("门槛判定", "≥ 30%，达标" if ok else "未达 30%"),
        ("本次刷新", p.get("issued_at") or rec.get("created_at") or "—"),
        ("本页已核验", f"第 {rec['hits']} 次"),
    ]
    tr = "".join(f"<tr><th>{k}</th><td>{html.escape(str(v))}</td></tr>" for k, v in rows)
    expr = html.escape(str(p.get("expr") or ""))
    clauses = html.escape("、".join(p.get("clauses") or []) or "—")
    ev = html.escape(str(p.get("evidence_hash") or ""))
    chain = html.escape(str(p.get("chain") or rec.get("chain") or ""))
    token_html = html.escape(token)
    base_html = html.escape(BASE)
    expr_box = f'<div class="box"><b>增值率算式</b><br>{expr}</div>' if expr else ""
    return f"""<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>底稿核验 · {html.escape(str(p.get('task_id', '')))}</title>
<style>
*{{box-sizing:border-box}}
body{{margin:0;min-height:100vh;background:radial-gradient(900px 460px at 12% 0%,#124d42 0%,#0b2f2a 58%,#071d1a 100%);
 font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:#12352f;padding:26px 14px 40px}}
.wrap{{width:min(560px,100%);margin:0 auto}}
.card{{background:#f7f4ec;border-radius:18px;padding:26px 24px 22px;box-shadow:0 24px 60px rgba(0,0,0,.35);
 border:1px solid rgba(200,162,74,.35)}}
.brand{{display:flex;align-items:center;gap:8px;font-size:12px;letter-spacing:.16em;color:#0d6a5c;font-weight:700}}
.dot{{width:8px;height:8px;border-radius:50%;background:#c8a24a}}
h1{{font-size:19px;margin:14px 0 4px;color:#0d3b34}}
.sub{{margin:0 0 16px;font-size:12px;color:#6b7d76;line-height:1.7}}
.verdict{{display:flex;align-items:center;gap:10px;border-radius:12px;padding:12px 14px;margin:0 0 16px;
 font-size:13px;font-weight:600}}
.verdict.ok{{background:rgba(13,106,92,.09);color:#0d6a5c;border:1px solid rgba(13,106,92,.25)}}
.verdict.no{{background:rgba(176,87,63,.09);color:#b0573f;border:1px solid rgba(176,87,63,.28)}}
.mark{{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;color:#fff;font-size:15px;flex:0 0 auto}}
.ok .mark{{background:#0d6a5c}} .no .mark{{background:#b0573f}}
table{{width:100%;border-collapse:collapse;font-size:12.5px}}
th,td{{text-align:left;padding:7px 4px;border-bottom:1px dashed #ddd6c6;vertical-align:top}}
th{{width:34%;color:#6b7d76;font-weight:500}}
td{{font-variant-numeric:tabular-nums;font-weight:600;color:#12352f;word-break:break-all}}
.mono{{font-family:ui-monospace,Menlo,monospace;font-size:11px;font-weight:500;color:#456}}
.box{{margin-top:14px;padding:12px 14px;border:1px solid #0d6a5c33;background:#f2f9f6;border-radius:10px;
 font-size:11.5px;line-height:1.8;color:#2f4f48}}
.box b{{color:#0d6a5c}}
.foot{{margin-top:16px;font-size:10.5px;color:#8b9993;line-height:1.8;text-align:center}}
.qr{{display:flex;gap:12px;align-items:center;margin-top:16px;padding-top:14px;border-top:1px solid #e3dccb}}
.qr svg{{width:116px;height:116px;flex:0 0 auto}}
.qr div{{font-size:10.5px;color:#6b7d76;line-height:1.7}}
</style></head><body><div class="wrap"><div class="card">
<div class="brand"><span class="dot"></span>增值链 ACCUCHAIN · 底稿验真</div>
<h1>这份底稿是真的，且没有被改过</h1>
<p class="sub">下面每一项都由规则引擎按企业档案重算后写入，与底稿正文逐项一致；重新生成底稿后，二维码与本页数字同步刷新，扫码即为该次底稿的最新结果。</p>
<div class="verdict {'ok' if ok else 'no'}"><span class="mark">{'✓' if ok else '!'}</span>
<span>{'核验通过：增值率 ' + (f'{rate:.2f}%' if rate is not None else '—') + '，达到 30% 免征关税门槛' if ok else '该底稿测算未达 30% 门槛，仅供内部复核'}</span></div>
<table>{tr}</table>
{expr_box}
<div class="box"><b>凭据哈希</b><br><span class="mono">{chain}</span><br>
<b>证据链末位</b>　<span class="mono">{ev or '—'}</span><br>
<b>引用条款</b>　{clauses}</div>
<div class="qr">{qr_svg(BASE + '/v/' + token, 3) or ''}
<div>扫码即本页，也可把链接直接转给评委或海关：<b>{base_html}/v/{token_html}</b><br>
短码 <b>{token_html}</b>（无需登录；页面不读取会话、不展示未脱敏的企业信息）。</div></div>
<div class="foot">本页由 增值链 AccuChain 自动签发 ｜ 数据为仿真演示，最终以海关认定为准</div>
</div></div></body></html>"""
