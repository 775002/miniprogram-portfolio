#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""增值链 AccuChain —— 演示服务（纯 Python 标准库，零依赖）。

启动：
    python3 server.py            # http://127.0.0.1:8765
    python3 server.py --port 9000
"""

import argparse
import base64
import hashlib
import hmac
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import uuid
from html import escape as html_escape
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs, quote

ROOT = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(ROOT, "web")
sys.path.insert(0, ROOT)
# 纯 Python 依赖（segno / openpyxl）放在 _vendor，避免动系统 Python
sys.path.insert(0, os.path.join(ROOT, "_vendor"))

# 会话有效期与登录失败限流（防暴力试密码；阈值放宽，避免误伤现场演示）
SESSION_TTL = 12 * 3600
LOGIN_WINDOW = 300
LOGIN_MAX_FAILS = 10
_LOGIN_FAILS = {}
_LOGIN_LOCK = threading.Lock()

LOGIN_HTML = """<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>登录 · 增值链 AccuChain</title>
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:
  radial-gradient(1200px 600px at 15% 0%,#124d42 0%,#0b2f2a 55%,#071d1a 100%);
  font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:#12352f}
.card{width:min(400px,92vw);background:#f7f4ec;border-radius:18px;padding:34px 32px 26px;
  box-shadow:0 30px 80px rgba(0,0,0,.38);border:1px solid rgba(200,162,74,.35)}
.brand{display:flex;align-items:center;gap:9px;font-size:13px;letter-spacing:.14em;
  color:#0d6a5c;font-weight:700}
.dot{width:9px;height:9px;border-radius:50%;background:#c8a24a;display:inline-block}
h1{margin:16px 0 6px;font-size:22px;line-height:1.35;color:#0d3b34;font-weight:700}
.sub{margin:0 0 22px;font-size:12px;color:#6b7d76;line-height:1.7}
label{display:block;font-size:12px;color:#456;margin:0 0 14px}
input{width:100%;margin-top:6px;padding:11px 12px;border:1px solid #d9d2c2;border-radius:9px;
  background:#fffdf8;font-size:14px;color:#12352f;outline:none}
input:focus{border-color:#0d6a5c;box-shadow:0 0 0 3px rgba(13,106,92,.12)}
#err{min-height:18px;font-size:12px;color:#b23b2e;margin:-4px 0 10px}
.pwd{position:relative;display:block}
.pwd input{padding-right:54px}
.eye{position:absolute;right:6px;top:calc(50% + 3px);transform:translateY(-50%);width:auto;
  padding:4px 8px;background:transparent;color:#0d6a5c;font-size:11px;font-weight:600;
  letter-spacing:0;border-radius:6px}
.eye:hover{background:rgba(13,106,92,.08);color:#0b5c50}
button{width:100%;padding:12px;border:0;border-radius:9px;background:#0d6a5c;color:#fff;
  font-size:14px;font-weight:600;letter-spacing:.06em;cursor:pointer}
button:hover{background:#0b5c50}
button:disabled{opacity:.65;cursor:default}
.demo{margin:0 0 14px;padding:9px 11px;border-radius:8px;background:rgba(13,106,92,.08);
  font-size:11.5px;color:#33554c;line-height:1.7;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.demo:empty{display:none}
.demo b{color:#0d3b34;font-family:ui-monospace,Menlo,monospace}
.demo .fill{margin-left:auto;width:auto;padding:4px 9px;font-size:11px;border-radius:6px;
  background:#0d6a5c;color:#fff;letter-spacing:0}
.demo .fill:hover{background:#0b5c50}
.tip{margin:16px 0 0;font-size:11px;color:#8b9993;line-height:1.6}
</style></head>
<body><div class="card">
  <div class="brand"><span class="dot"></span>增值链 ACCUCHAIN</div>
  <h1>加工增值累计决策中枢</h1>
  <p class="sub">海南自贸港 · 加工增值免关税 · 多智能体申报演示</p>
  <form id="f" autocomplete="on">
    <div class="demo" id="demoBox">{{DEMO}}</div>
    <label>演示账号<input id="u" autocomplete="username" autocapitalize="none"
      autocorrect="off" spellcheck="false" placeholder="请输入账号"></label>
    <label>访问密码<span class="pwd"><input id="p" type="password" autocomplete="current-password"
      autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="请输入密码">
      <button class="eye" id="eye" type="button" aria-label="显示密码">显示</button></span></label>
    <div id="err">{{ERROR}}</div>
    <button id="b" type="submit">进入系统</button>
  </form>
  <p class="tip">账号与密码见作品提交信息（区分大小写）；演示数据均为仿真，最终以海关认定为准。</p>
</div>
<script>
document.getElementById('eye').addEventListener('click', () => {
  const p = document.getElementById('p');
  const show = p.type === 'password';
  p.type = show ? 'text' : 'password';
  document.getElementById('eye').textContent = show ? '隐藏' : '显示';
});
const fillDemo = document.getElementById('fillDemo');
if (fillDemo) fillDemo.addEventListener('click', () => {
  document.getElementById('u').value = fillDemo.dataset.u || '';
  document.getElementById('p').value = fillDemo.dataset.p || '';
  document.getElementById('err').textContent = '';
});
document.getElementById('f').addEventListener('submit', async (e) => {
  e.preventDefault();
  const b = document.getElementById('b');
  b.disabled = true; b.textContent = '正在进入…';
  try {
    const r = await fetch('/api/login', {method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({user: document.getElementById('u').value.trim(),
                            password: document.getElementById('p').value.trim()})});
    const d = await r.json().catch(() => ({}));
    if (r.ok) {
      try { sessionStorage.removeItem('accu_guide_seen'); } catch (e) {}
      location.replace('/#graph'); return;
    }
    document.getElementById('err').textContent = d.error || '登录失败';
  } catch (err) {
    document.getElementById('err').textContent = '网络异常，请重试';
  }
  b.disabled = false; b.textContent = '进入系统';
});
</script></body></html>"""

from engine import (agent, agents, bom as bom_parser, data,  # noqa: E402
                    eval as evaluation, memory, modeling, orchestra,
                    policy as rule_engine, profile as prof_engine, qa, qa_open,
                    selfimprove, taskflow, tools, verify, workflow)

# 会审任务：后台线程跑，前端轮询逐角色点亮（不阻塞 HTTP，也不改一次性接口）
_REVIEWS = {}
_REVIEW_LOCK = threading.Lock()
_REVIEW_TTL = 900          # 15 分钟后清理，避免内存无界增长


def _review_gc():
    now = time.time()
    with _REVIEW_LOCK:
        for k, v in list(_REVIEWS.items()):
            if now - v.get("t0", now) > _REVIEW_TTL:
                _REVIEWS.pop(k, None)


def _review_worker(job_id, goal, plan_key, docs, llm, profile):
    def prog(ev):
        with _REVIEW_LOCK:
            job = _REVIEWS.get(job_id)
            if job is None:
                return
            job["stage"] = ev.get("role") or job["stage"]
            job["events"].append({**ev, "at": round((time.time() - job["t0"]) * 1000)})
            if ev.get("phase") == "done":
                job["done_roles"].append(ev.get("role"))

    try:
        out = orchestra.run(goal, plan_key, docs, llm, profile, progress=prog)
        with _REVIEW_LOCK:
            job = _REVIEWS.get(job_id)
            if job is not None:
                job["result"] = out
                job["done"] = True
                job["ms"] = round((time.time() - job["t0"]) * 1000)
    except Exception as e:  # noqa: BLE001
        with _REVIEW_LOCK:
            job = _REVIEWS.get(job_id)
            if job is not None:
                job["error"] = f"{type(e).__name__}: {e}"[:300]
                job["done"] = True


def _ocr_image(path):
    """扫描件/图片走 tesseract（中文+英文）。返回 '' 表示失败。"""
    try:
        out = subprocess.run(["tesseract", path, "stdout", "-l", "chi_sim+eng", "--psm", "6"],
                             capture_output=True, timeout=60)
        if out.returncode != 0:
            return ""
        return out.stdout.decode("utf-8", errors="ignore").strip()
    except (FileNotFoundError, subprocess.SubprocessError):
        return ""


def _extract_text(blob, name, meta=None):
    """PDF 先抽文本层，抽不到再 OCR；图片直接 OCR。返回 None 表示不支持。"""
    low = name.lower()
    meta = meta if meta is not None else {}
    if low.endswith(".pdf") or blob[:4] == b"%PDF":
        tmp_dir = tempfile.mkdtemp()
        tmp = os.path.join(tmp_dir, "in.pdf")
        try:
            with open(tmp, "wb") as f:
                f.write(blob)
            out = subprocess.run(["pdftotext", "-layout", tmp, "-"],
                                 capture_output=True, timeout=30)
            text = out.stdout.decode("utf-8", errors="ignore").strip() if out.returncode == 0 else ""
            if len(text) >= 20:
                return text
            # 无文本层：扫描件，转图后 OCR（最多 3 页）
            subprocess.run(["pdftoppm", "-r", "200", "-png", "-f", "1", "-l", "3", tmp,
                            os.path.join(tmp_dir, "p")], capture_output=True, timeout=120)
            parts = []
            for img in sorted(os.listdir(tmp_dir)):
                if img.startswith("p") and img.endswith(".png"):
                    parts.append(_ocr_image(os.path.join(tmp_dir, img)))
            ocr = "\n".join(p for p in parts if p).strip()
            if ocr:
                meta["ocr"] = True
            return ocr or text or None
        except (FileNotFoundError, subprocess.SubprocessError):
            return None
        finally:
            shutil.rmtree(tmp_dir, ignore_errors=True)
    if low.endswith((".txt", ".md", ".csv", ".json", ".xml")):
        return blob.decode("utf-8", errors="ignore").strip()
    if low.endswith((".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff")):
        tmp_dir = tempfile.mkdtemp()
        tmp = os.path.join(tmp_dir, "in" + os.path.splitext(low)[1])
        try:
            with open(tmp, "wb") as f:
                f.write(blob)
            text = _ocr_image(tmp)
            if text:
                meta["ocr"] = True
            return text or None
        finally:
            shutil.rmtree(tmp_dir, ignore_errors=True)
    try:
        text = blob.decode("utf-8")
        return text if text.isprintable() or "\n" in text else None
    except UnicodeDecodeError:
        return None


def fix_mojibake(q):
    """兼容被 latin-1 误读的 UTF-8 查询词（代理/旧客户端常见）。"""
    try:
        if any("\x80" <= ch <= "\xff" for ch in q):
            return q.encode("latin-1").decode("utf-8")
    except (UnicodeEncodeError, UnicodeDecodeError):
        pass
    return q


def search(q, state):
    """全局检索：条款 / 企业 / 单证 / 措施 / 方案。"""
    q = fix_mojibake(q)
    ql = q.lower()

    def hit(*texts):
        return any(ql in str(t).lower() for t in texts)

    def kinds(kind, *texts):
        return ql in kind or hit(*texts)

    out = []
    p = data.PRODUCT
    if hit(p["name"], p["scene"]):
        out.append({"type": "商品", "title": f"{p['name']} · {p['scene'][:22]}…",
                    "sub": "查看产业链图谱与工序增值", "tab": "graph"})
    for c in data.CLAUSES:
        if kinds("条款", c["id"], c["title"], c["text"], c["source"], c.get("no", "")):
            out.append({"type": "条款", "title": f"{c['id']} · {c['title']}",
                        "sub": c["text"][:46] + "…", "tab": "trace", "clause": c["id"]})
    for f in data.FIRMS:
        if kinds("企业", f["id"], f["name"], f["park"], f.get("role", "")):
            out.append({"type": "企业", "title": f"{f['id']} {f['name']}",
                        "sub": f"{f['park']} · {'已备案' if f['registered'] else '未备案'} · 产能 {round(f['capacity'] * 100)}%",
                        "tab": "graph"})
    for it in state["checklist"]["items"]:
        if kinds("单证", it["name"], it.get("detail", ""), it["owner"], it["clause"]):
            out.append({"type": "单证", "title": it["name"],
                        "sub": f"{it['owner']} · {it['clause']} · {'已具备' if it['status'] == 'ready' else '待补'}",
                        "tab": "docs"})
    for m in data.MEASURES:
        if kinds("措施", m["id"], m["name"], m.get("desc", "")):
            out.append({"type": "措施", "title": f"{m['id']} {m['name']}",
                        "sub": m.get("desc", ""), "tab": "plans"})
    for p in state["plans_all"]:
        if kinds("方案", p["name"], p.get("desc", "")):
            out.append({"type": "方案", "title": f"{p['name']} · {p['calc']['rate_pct']:g}%",
                        "sub": f"{p.get('desc', '')}　点击应用此方案",
                        "tab": "plans", "plan": p["key"], "apply": True})
    return out[:12]


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        ".json": "application/json; charset=utf-8",
    }

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=WEB, **kw)

    def log_message(self, fmt, *args):
        try:
            msg = fmt % args
        except Exception:  # noqa: BLE001
            msg = str(fmt)
        if "/api/" in msg:
            return
        super().log_message(fmt, *args)

    # ------------------------------------------------------------ auth
    def _check_password(self, user, pwd):
        # 手机输入法常带首尾空格，这里统一去掉，避免误判
        return (hmac.compare_digest(user.strip(), os.environ.get("ACCUCHAIN_USER", "").strip())
                and hmac.compare_digest(pwd.strip(), os.environ.get("ACCUCHAIN_PASSWORD", "")))

    def _session_token(self):
        """带过期时间的签名会话：v1.<到期时间戳>.<HMAC>，服务端可独立校验过期。"""
        secret = os.environ.get("ACCUCHAIN_PASSWORD", "").encode()
        exp = int(time.time()) + SESSION_TTL
        body = f"v1.{exp}"
        sig = hmac.new(secret, body.encode(), hashlib.sha256).hexdigest()
        return f"{body}.{sig}"

    def _session_valid(self, tok):
        try:
            ver, exp_s, sig = tok.split(".", 2)
            exp = int(exp_s)
        except (ValueError, TypeError):
            return False
        if ver != "v1" or exp < time.time():
            return False
        secret = os.environ.get("ACCUCHAIN_PASSWORD", "").encode()
        body = f"v1.{exp}"
        want = hmac.new(secret, body.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, want):
            return False
        # 剩余不足一半时顺手下发新 cookie，实现滑动续期
        if exp - time.time() < SESSION_TTL / 2:
            self._refresh_session = True
        return True

    def _is_https(self):
        proto = (self.headers.get("X-Forwarded-Proto") or "").split(",")[0].strip().lower()
        return proto == "https"

    def _session_cookie(self):
        cookie = (f"accu_session={self._session_token()}; Path=/; HttpOnly; "
                  f"SameSite=Lax; Max-Age={SESSION_TTL}")
        if self._is_https():
            cookie += "; Secure"
        return cookie

    def _authed(self):
        """公网演示时启用登录（本地不设环境变量则关闭）。支持会话 Cookie 与 Basic。"""
        if not os.environ.get("ACCUCHAIN_USER", "").strip():
            return True
        for part in (self.headers.get("Cookie") or "").split(";"):
            k, _, v = part.strip().partition("=")
            if k == "accu_session" and self._session_valid(v):
                return True
        head = self.headers.get("Authorization", "")
        if not head.startswith("Basic "):
            return False
        try:
            raw = base64.b64decode(head[6:]).decode("utf-8")
            u, p = raw.split(":", 1)
        except (ValueError, UnicodeDecodeError):
            return False
        return self._check_password(u, p)

    def _login_page(self, error=""):
        demo = ""
        user = os.environ.get("ACCUCHAIN_USER", "").strip()
        pwd = os.environ.get("ACCUCHAIN_PASSWORD", "")
        if user and pwd:
            demo = (f'演示账号 <b>{html_escape(user)}</b> · 密码 <b>{html_escape(pwd)}</b>'
                    f'<button type="button" class="fill" id="fillDemo"'
                    f' data-u="{html_escape(user, quote=True)}"'
                    f' data-p="{html_escape(pwd, quote=True)}">一键填入</button>')
        html = LOGIN_HTML.replace("{{ERROR}}", error).replace("{{DEMO}}", demo)
        body = html.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _redirect(self, to):
        self.send_response(302)
        self.send_header("Location", to)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def _deny(self):
        if (self.headers.get("Accept") or "").startswith("text/html"):
            return self._redirect("/login")
        return self._json({"error": "未登录或会话已失效"}, 401)

    # ------------------------------------------------------------ helpers
    def _json(self, obj, status=200):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        if getattr(self, "_refresh_session", False):
            self._refresh_session = False
            self.send_header("Set-Cookie", self._session_cookie())
        # 演示环境禁用缓存，避免改样式后看到旧页面
        self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()

    def _text(self, text, filename=None, ctype="text/markdown; charset=utf-8"):
        body = text.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        if filename:
            # HTTP 头只能是 latin-1：ASCII 回退名 + RFC 5987 的 UTF-8 文件名
            ascii_name = filename.encode("ascii", "ignore").decode().strip("_ ")
            if len(ascii_name) < 5:
                ext = os.path.splitext(filename)[1] or ".md"
                ascii_name = "acculchain-report" + ext
            self.send_header("Content-Disposition",
                             f"attachment; filename=\"{ascii_name}\"; "
                             f"filename*=UTF-8''{quote(filename)}")
        self.end_headers()
        self.wfile.write(body)

    def do_HEAD(self):
        if not self._authed():
            return self._deny()
        return super().do_HEAD()

    def _latest_profile(self):
        """最近一次存档的企业档案：仪表盘、方案、底稿共用同一个输入，避免两套数字。"""
        try:
            rows = memory.list_archives(1)
            if not rows:
                return None
            payload = (memory.get_archive(rows[0]["archive_id"]) or {}).get("payload") or {}
            raw = modeling.to_profile(payload) if payload.get("graph") else None
            return prof_engine.build(raw) if raw else None
        except Exception:  # noqa: BLE001
            return None

    def _profile_from(self, body):
        """请求体里带 profile（建模档案）时构建企业测算上下文；
        未带 profile 时回落到最近一次存档档案，保证各页同一口径。"""
        raw = (body or {}).get("profile")
        if not raw:
            return self._latest_profile()
        from engine import profile as _prof
        prof = _prof.build(raw)
        # 11 页当前出口参数随档案下发，07/08 取数时与 11 页保持同一口径
        opts = (body or {}).get("export_opts")
        if isinstance(opts, dict) and opts:
            prof["export_opts"] = opts
        return prof

    CHROME_CANDIDATES = ("/usr/bin/google-chrome", "/usr/bin/google-chrome-stable",
                         "/usr/bin/chromium", "/usr/bin/chromium-browser", "/snap/bin/chromium")

    def _pdf_of(self, task):
        """用本机 Chrome 把底稿 HTML 打成 A4 PDF；没有浏览器时返回 None（前端降级为打印）。"""
        exe = next((p for p in self.CHROME_CANDIDATES if os.path.exists(p)), None)
        if exe is None:
            exe = shutil.which("google-chrome") or shutil.which("chromium")
        if not exe:
            return None
        html_text = taskflow.report_html(task)
        tmp = tempfile.mkdtemp(prefix="accu-pdf-")
        try:
            src = os.path.join(tmp, "report.html")
            out = os.path.join(tmp, "report.pdf")
            with open(src, "w", encoding="utf-8") as f:
                f.write(html_text)
            subprocess.run([exe, "--headless=new", "--no-sandbox", "--disable-gpu",
                            "--disable-dev-shm-usage", "--no-pdf-header-footer",
                            "--virtual-time-budget=4000",
                            f"--print-to-pdf={out}", "file://" + src],
                           timeout=90, capture_output=True, check=False)
            if not os.path.exists(out) or os.path.getsize(out) < 2000:
                return None
            with open(out, "rb") as f:
                return f.read()
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    def _consistency(self):
        """一致性自检：方案、底稿、流程三处的数字是否都等于规则引擎复算值。"""
        out = {"checks": [], "ok": True}
        try:
            state = agents.run(None, None)
        except Exception as e:  # noqa: BLE001
            return {"ok": False, "error": str(e), "checks": []}
        prof = state["profile_snapshot"]

        def chk(name, want, got):
            ok = got is not None and abs(float(want) - float(got)) < 0.005
            out["checks"].append({"name": name, "want": round(float(want), 2),
                                  "got": None if got is None else round(float(got), 2), "ok": ok})
            if not ok:
                out["ok"] = False

        for pl in state.get("plans_all") or []:
            want = rule_engine.calc(rule_engine.financials(pl["measure_ids"], prof), prof)["rate_pct"]
            chk(f"方案 {pl['key']}", want, (pl.get("calc") or {}).get("rate_pct"))

        base_want = rule_engine.calc(rule_engine.financials([], prof), prof)["rate_pct"]
        chk("现状基线", base_want, (state.get("base_calc") or {}).get("rate_pct"))

        for t in memory.list_tasks(50):
            full = memory.get_task(t["id"]) or {}
            try:
                st = taskflow._state_of_task(full)
                chk(f"底稿 {t['id']}", st["calc"]["rate_pct"], t.get("rate_pct"))
            except Exception:  # noqa: BLE001
                out["checks"].append({"name": f"底稿 {t['id']}", "ok": False, "error": "复算失败"})
                out["ok"] = False

        for f in workflow.list_flows(50):
            snap = f.get("snapshot") or {}
            rate = snap.get("rate_pct")
            if rate is None:
                continue
            ok = 0 <= float(rate) <= 100
            out["checks"].append({"name": f"流程 #{f['id']} 增值率区间",
                                  "want": "0–100", "got": rate, "ok": ok})
            if not ok:
                out["ok"] = False

        out["version"] = state.get("profile_hash")
        out["failed"] = [c for c in out["checks"] if not c["ok"]]
        out["total"] = len(out["checks"])
        return out

    def _api_state(self, body, plan_key):
        """GET / POST /api/state：可选 profile（企业档案）驱动整条测算链。"""
        try:
            profile_obj = self._profile_from(body)
            plan = (body or {}).get("plan") or plan_key
            return self._json(agents.run(plan, profile_obj))
        except Exception as e:  # noqa: BLE001
            return self._json({"error": str(e)}, 400)

    def _verify_page(self, token):
        """公开验真页：不校验会话，不返回未脱敏信息。"""
        html_text = verify.page_html((token or "").strip())
        if html_text is None:
            body = ("<!DOCTYPE html><meta charset=\"utf-8\"><title>凭据不存在</title>"
                    "<style>body{font-family:-apple-system,'PingFang SC',sans-serif;background:#0b2f2a;"
                    "color:#f7f4ec;display:grid;place-items:center;height:100vh;margin:0;text-align:center}"
                    "b{color:#c8a24a;display:block;font-size:20px;margin-bottom:10px}</style>"
                    "<div><b>凭据不存在或已失效</b>请核对短码，或回到系统重新生成底稿。</div>").encode("utf-8")
            self.send_response(404)
        else:
            body = html_text.encode("utf-8")
            self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _review_status(self, qs):
        jid = (qs.get("id", [""])[0] or "").strip()
        _review_gc()
        with _REVIEW_LOCK:
            job = _REVIEWS.get(jid)
            if job is None:
                return self._json({"error": "任务不存在或已过期"}, 404)
            return self._json({
                "id": jid, "done": bool(job.get("done")), "stage": job.get("stage"),
                "events": job.get("events")[-40:], "done_roles": job.get("done_roles"),
                "ms": job.get("ms") or round((time.time() - job["t0"]) * 1000),
                "error": job.get("error"), "result": job.get("result"),
            })

    def do_GET(self):
        parsed = urlparse(self.path)
        # 扫码核验走公开通道：评委不需要登录演示账号
        if parsed.path.startswith("/v/"):
            return self._verify_page(parsed.path[3:])
        if parsed.path == "/api/verify":
            tok = (parse_qs(parsed.query).get("token", [""])[0] or "").strip()
            rec = verify.get(tok)
            if not rec:
                return self._json({"ok": False, "error": "凭据不存在"}, 404)
            return self._json({"ok": True, "token": tok, "chain": rec.get("chain"),
                               "hits": rec.get("hits"), "payload": rec.get("payload")})

        if parsed.path == "/login":
            return self._redirect("/") if self._authed() else self._login_page()
        if not self._authed():
            return self._deny()
        path = parsed.path
        qs = parse_qs(parsed.query)
        plan = qs.get("plan", [None])[0]

        if path == "/api/orchestra/status":
            return self._review_status(qs)

        if path == "/api/verify/token":
            tid = (qs.get("task", [""])[0] or "").strip()
            task = memory.get_task(tid)
            if not task:
                return self._json({"error": "任务不存在"}, 404)
            try:
                # 与底稿正文同一口径：按当前档案重算后再签发，数值一变 token/链接就变
                cred = verify.issue(task, taskflow._state_of_task(task))
            except Exception as e:  # noqa: BLE001
                return self._json({"error": f"{type(e).__name__}: {e}"}, 500)
            return self._json({"ok": True, **cred})

        if path == "/api/state":
            body = {}
            if self.command == "POST":
                length = int(self.headers.get("Content-Length") or 0)
                raw = self.rfile.read(length) if length else b""
                try:
                    body = json.loads(raw.decode("utf-8")) if raw else {}
                except json.JSONDecodeError:
                    body = {}
            return self._api_state(body, plan)

        if path == "/api/report":
            try:
                prof = None
                raw_prof = qs.get("profile", [None])[0]
                if raw_prof:
                    from engine import profile as _prof
                    prof = _prof.build(json.loads(raw_prof))
                text, state = agents.make_report(plan, prof)
                name = f"增值链_测算底稿_{state['plan_key']}.md"
                return self._text(text, filename=name)
            except Exception as e:  # noqa: BLE001
                return self._json({"error": str(e)}, 400)

        if path == "/api/search":
            q = (qs.get("q", [""])[0] or "").strip()
            if not q:
                return self._json({"q": q, "results": []})
            try:
                state = agents.run(plan)
            except Exception as e:  # noqa: BLE001
                return self._json({"error": str(e)}, 400)
            res = search(q, state)
            print(f"[search] q={q!r} plan={plan!r} n={len(res)}", flush=True)
            return self._json({"q": fix_mojibake(q), "results": res})

        if path == "/api/workflow/list":
            return self._json({"flows": workflow.list_flows(30)})

        if path == "/api/workflow":
            fid = qs.get("id", [""])[0]
            if not fid:
                return self._json({"error": "缺少 id"}, 400)
            try:
                fid = int(fid)
            except (TypeError, ValueError):
                return self._json({"error": "id 必须是数字"}, 400)
            return self._json(workflow.get(fid))

        if path == "/api/qa":
            return self._json(qa.run_all())

        if path == "/api/qa/open":
            return self._json(qa_open.status())

        if path == "/api/cases":
            q = (qs.get("q", [""])[0] or "").strip()
            try:
                limit = max(1, int(qs.get("limit", ["20"])[0] or 20))
            except (TypeError, ValueError):
                limit = 20
            return self._json({"q": fix_mojibake(q), "cases": memory.list_cases(q, min(limit, 50)),
                               "stats": memory.stats()})

        if path == "/api/eval":
            g = evaluation.golden()
            g["shadow"] = evaluation.shadow()
            return self._json(g)

        if path == "/api/l5":
            q = (qs.get("q", [""])[0] or "").strip()
            return self._json(selfimprove.status(fix_mojibake(q)))

        if path == "/api/health":
            return self._json({"ok": True})

        if path == "/api/health/consistency":
            return self._json(self._consistency())

        if path == "/api/policy":
            # 政策场景数字与仪表盘同一档案，避免两套口径
            return self._json(taskflow.analyze_policy(self._latest_profile()))

        if path == "/api/archives":
            return self._json({"archives": memory.list_archives(20)})

        if path == "/api/archives/latest":
            rows = memory.list_archives(1)
            if not rows:
                return self._json({"archive": None, "result": None})
            full = memory.get_archive(rows[0]["archive_id"]) or {}
            return self._json({"archive": rows[0], "result": full.get("payload") or {}})

        if path == "/api/tasks":
            return self._json({"tasks": memory.list_tasks(20)})

        if path == "/api/task":
            tid = qs.get("id", [""])[0]
            task = memory.get_task(tid)
            return self._json({"task": task} if task else {"error": "任务不存在"},
                              200 if task else 404)

        if path == "/task/report.html":
            task = memory.get_task(qs.get("id", [""])[0])
            if not task:
                return self._json({"error": "任务不存在"}, 404)
            out = taskflow.report_html(task).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(out)))
            self.end_headers()
            self.wfile.write(out)
            return

        if path == "/api/report.pdf":
            tid = qs.get("id", [""])[0]
            task = memory.get_task(tid)
            if not task:
                return self._json({"error": "任务不存在"}, 404)
            try:
                pdf = self._pdf_of(task)
            except Exception as e:  # noqa: BLE001
                return self._json({"error": f"PDF 生成失败：{e}"}, 500)
            if pdf is None:
                return self._json({"error": "服务端未安装浏览器，无法生成 PDF；请在底稿页使用“打印”"}, 501)
            self.send_response(200)
            self.send_header("Content-Type", "application/pdf")
            self.send_header("Content-Length", str(len(pdf)))
            name = quote(f"增值链_申报底稿_{tid}.pdf")
            self.send_header("Content-Disposition",
                             f"attachment; filename=\"report_{tid}.pdf\"; filename*=UTF-8''{name}")
            self.end_headers()
            self.wfile.write(pdf)
            return

        if path == "/api/agent/status":
            return self._json({
                "llm": bool(agent._load_key()),
                "model": agent.MODEL,
                "tools": [t["function"]["name"] for t in agent.TOOLS],
                "max_steps": agent.MAX_STEPS,
            })

        if path == "/":
            self.path = "/index.html"
        return super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except (TypeError, ValueError):
            length = 0
        if length > 24 * 1024 * 1024:
            return self._json({"error": "请求体过大（上限 24MB）"}, 413)
        raw = self.rfile.read(length) if length else b""
        try:
            body = json.loads(raw.decode("utf-8")) if raw else {}
        except json.JSONDecodeError:
            return self._json({"error": "请求体不是合法 JSON"}, 400)

        if parsed.path == "/api/login":
            user = str(body.get("user") or "").strip()
            pwd = str(body.get("password") or "")
            fwd = (self.headers.get("X-Forwarded-For") or "").split(",")[0].strip()
            ip = fwd or self.client_address[0]
            fail_key = (user.lower(), ip)
            now = time.time()
            with _LOGIN_LOCK:
                recent = [t for t in _LOGIN_FAILS.get(fail_key, []) if now - t < LOGIN_WINDOW]
                if len(recent) >= LOGIN_MAX_FAILS:
                    _LOGIN_FAILS[fail_key] = recent
                    return self._json(
                        {"error": f"密码错误次数过多，请 {LOGIN_WINDOW // 60} 分钟后再试"}, 429)
                _LOGIN_FAILS[fail_key] = recent
            if not self._check_password(user, pwd):
                with _LOGIN_LOCK:
                    _LOGIN_FAILS[fail_key] = recent + [now]
                    if len(_LOGIN_FAILS) > 2000:  # 防止字典被大量随机账号撑大
                        cutoff = now - LOGIN_WINDOW
                        for k in [k for k, v in _LOGIN_FAILS.items()
                                  if not v or v[-1] < cutoff]:
                            _LOGIN_FAILS.pop(k, None)
                return self._json({"error": "账号或密码不正确"}, 403)
            with _LOGIN_LOCK:
                _LOGIN_FAILS.pop(fail_key, None)
            out = json.dumps({"ok": True, "user": user}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(out)))
            self.send_header("Set-Cookie", self._session_cookie())
            self.end_headers()
            self.wfile.write(out)
            return

        if parsed.path == "/api/logout":
            out = json.dumps({"ok": True}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(out)))
            self.send_header("Set-Cookie", "accu_session=; Path=/; HttpOnly; Max-Age=0")
            self.end_headers()
            self.wfile.write(out)
            return

        if not self._authed():
            return self._deny()

        if parsed.path == "/api/state":
            return self._api_state(body, None)

        if parsed.path == "/api/export":
            try:
                from engine import exporting
                prof = self._profile_from(body)
                return self._json(exporting.analyze(prof, (body or {}).get("opts") or {}))
            except Exception as e:  # noqa: BLE001
                return self._json({"error": str(e)}, 400)

        if parsed.path == "/api/chat":
            msg = (body.get("message") or "").strip()
            if not msg:
                return self._json({"error": "message 不能为空"}, 400)
            try:
                docs = body.get("docs") or []
                plan = body.get("plan") or "M1"
                profile_raw = body.get("profile")
                if profile_raw:
                    # 透传给 agent.chat()，内部所有工具都用自定义档案计算
                    try:
                        from engine import profile as _prof
                        prof = _prof.build(profile_raw)
                        # 问题品种与档案不一致时，不把档案信息塞进补充上下文，避免品类串台
                        if not agent.product_mismatch(msg, profile_raw)[0]:
                            docs = list(docs) + [f"当前企业档案：{prof['product'].get('name','货物')}，进口料件 {prof['imported']} 万元，内销价 {prof['price']} 万元。"]
                            eo = (body.get("export_opts") or {})
                            if eo:
                                docs = list(docs) + [
                                    f"11 页当前出口参数：目的国 {eo.get('dest') or '未设置'}、FOB {eo.get('fob')} 万元/批、"
                                    f"退税率 {eo.get('refund_rate')}、区域累积 {'是' if eo.get('accumulable') else '否'}；"
                                    f"用户未另行指定时，calc_export 必须沿用这组参数。"]
                    except Exception:
                        pass
                # 只要服务端配置了 Key 就启用 LLM；调用失败时 agent 内部自动降级离线
                allow_llm = bool(agent._load_key()) and bool(body.get("llm", True))
                out = agent.chat(msg, body.get("history") or [], plan,
                                 docs, allow_llm, profile_raw)
                return self._json(out)
            except Exception as e:  # noqa: BLE001
                return self._json({"error": f"{type(e).__name__}: {e}"}, 500)

        if parsed.path == "/api/orchestra":
            goal = (body.get("goal") or "").strip()
            if not goal:
                return self._json({"error": "goal 不能为空"}, 400)
            try:
                out = orchestra.run(goal, body.get("plan") or "M1",
                                    body.get("docs") or [], bool(body.get("llm", True)),
                                    self._profile_from(body))
                return self._json(out)
            except Exception as e:  # noqa: BLE001
                return self._json({"error": f"{type(e).__name__}: {e}"}, 500)

        if parsed.path == "/api/orchestra/start":
            goal = (body.get("goal") or "").strip()
            if not goal:
                return self._json({"error": "goal 不能为空"}, 400)
            _review_gc()
            jid = "rv-" + uuid.uuid4().hex[:10]
            job = {"id": jid, "t0": time.time(), "stage": "planner", "events": [],
                   "done_roles": [], "done": False, "result": None, "error": None}
            with _REVIEW_LOCK:
                _REVIEWS[jid] = job
            threading.Thread(target=_review_worker, daemon=True, args=(
                jid, goal, body.get("plan") or "M1", body.get("docs") or [],
                bool(body.get("llm", True)), self._profile_from(body))).start()
            return self._json({"id": jid, "roles": ["planner", "clerk", "filer", "auditor"]})

        if parsed.path == "/api/bom/xlsx":
            name = str(body.get("name") or "bom.xlsx")
            raw = str(body.get("data") or "")
            if not raw:
                return self._json({"error": "没有收到文件内容"}, 400)
            try:
                import base64 as _b64
                blob = _b64.b64decode(raw.split(",")[-1], validate=False)
            except Exception as e:  # noqa: BLE001
                return self._json({"error": f"文件解码失败：{e}"}, 400)
            if len(blob) > 8 * 1024 * 1024:
                return self._json({"error": "文件超过 8MB，请精简后再试"}, 413)
            try:
                out = bom_parser.parse_xlsx(blob, name)
            except Exception as e:  # noqa: BLE001
                return self._json({"error": f"{type(e).__name__}: {e}"}, 500)
            out["filename"] = name
            return self._json(out, 200 if "error" not in out else 400)

        if parsed.path == "/api/workflow/start":
            try:
                f = workflow.start(body.get("goal") or "未命名批次", body.get("plan") or "M1",
                                   body.get("case_id"), body.get("actor") or "操作员",
                                   self._profile_from(body))
                return self._json({"flow": f})
            except Exception as e:  # noqa: BLE001
                return self._json({"error": f"{type(e).__name__}: {e}"}, 500)

        if parsed.path == "/api/workflow/advance":
            try:
                f = workflow.advance(body.get("id"), body.get("actor") or "",
                                     body.get("role") or "", body.get("note") or "")
                return self._json({"flow": f}, 200 if "error" not in f else 400)
            except Exception as e:  # noqa: BLE001
                return self._json({"error": f"{type(e).__name__}: {e}"}, 500)

        if parsed.path == "/api/workflow/reject":
            try:
                return self._json({"flow": workflow.reject(body.get("id"), body.get("actor") or "",
                                                           body.get("reason") or "")})
            except Exception as e:  # noqa: BLE001
                return self._json({"error": f"{type(e).__name__}: {e}"}, 500)

        if parsed.path == "/api/cases/outcome":
            try:
                row = memory.set_outcome(body.get("id"), body.get("outcome") or "pending",
                                         body.get("note") or "")
                return self._json({"case": row})
            except Exception as e:  # noqa: BLE001
                return self._json({"error": f"{type(e).__name__}: {e}"}, 400)

        if parsed.path == "/api/modeling":
            try:
                out = modeling.run(body)
                preview = "preview=1" in (parsed.query or "")
                if "error" not in out:
                    out["input"] = body
                    if not preview:
                        memory.save_archive(out)
                return self._json(out, 400 if "error" in out else 200)
            except Exception as e:  # noqa: BLE001
                return self._json({"error": f"{type(e).__name__}: {e}"}, 500)

        if parsed.path == "/api/task/run":
            aid = (body.get("archive_id") or "").strip()
            if not aid:
                return self._json({"error": "缺少 archive_id"}, 400)
            if not memory.get_archive(aid):
                return self._json({"error": "档案不存在或尚未存档：请先在 01 页点「提交并存档」，再生成底稿"}, 404)
            try:
                return self._json({"task": taskflow.run_task(aid, body.get("plan") or None)})
            except Exception as e:  # noqa: BLE001
                return self._json({"error": f"{type(e).__name__}: {e}"}, 500)

        if parsed.path == "/api/run":
            """一键跑完整链路：自定义档案 → 方案 → 分配 → 合规 → 条款引用。"""
            try:
                from engine import profile as _prof
                body_profile = body.get("profile") or body.get("firm") or {}
                profile_obj = _prof.build(body_profile)
                out = agents.run(body.get("plan"), profile_obj)
                # 额外包装：把所有 plan 的合规判断和条款引用拉平给前端直接用
                plans_note = []
                for pl in out["plans_all"]:
                    clauses = sorted(set(m["clause"] for m in pl["constraints"]))
                    notes = []
                    if pl["calc"]["qualified"]:
                        notes.append(f"增值率 {pl['calc']['rate_pct']}% ≥ 30%（P-01）")
                    else:
                        notes.append(f"增值率 {pl['calc']['rate_pct']}% 未达标，缺口 {abs(pl['calc']['gap_pp']):.1f} pp")
                    if pl.get("saving", 0) > 0:
                        notes.append(f"单批可省关税 {pl['saving']} 万元，年 {pl['saving'] * out['annual_batches']:.0f} 万元")
                    plans_note.append({
                        "key": pl["key"], "name": pl["name"],
                        "qualified": pl["calc"]["qualified"],
                        "rate_pct": pl["calc"]["rate_pct"],
                        "saving": pl["saving"],
                        "clauses": clauses,
                        "notes": notes,
                    })
                out["plans_flat"] = plans_note
                out["instant_run"] = True
                return self._json(out)
            except Exception as e:  # noqa: BLE001
                print(f"[api/run] {type(e).__name__}: {e}", file=sys.stderr)
                return self._json({"error": "测算失败，请检查输入后重试"}, 500)

        if parsed.path == "/api/patch/propose":
            try:
                return self._json(selfimprove.analyze())
            except Exception as e:  # noqa: BLE001
                return self._json({"error": f"{type(e).__name__}: {e}"}, 500)

        if parsed.path == "/api/patch/review":
            try:
                row = memory.review_patch(body.get("id"), body.get("status") or "approved",
                                          body.get("reviewer") or "人工")
                return self._json({"patch": row})
            except Exception as e:  # noqa: BLE001
                return self._json({"error": f"{type(e).__name__}: {e}"}, 400)

        if parsed.path == "/api/upload":
            name = os.path.basename(body.get("name") or "单证.txt")
            b64 = body.get("data") or ""
            try:
                blob = base64.b64decode(b64)
            except Exception:  # noqa: BLE001
                return self._json({"error": "文件内容解析失败"}, 400)
            if len(blob) > 12 * 1024 * 1024:
                return self._json({"error": "文件超过 12 MB"}, 400)
            meta = {}
            text = _extract_text(blob, name, meta)
            if text is None:
                return self._json({"error": "暂不支持该格式，请上传 PDF / TXT / MD / CSV"}, 400)
            os.makedirs(tools.UPLOAD_DIR, exist_ok=True)
            doc_id = f"{int(time.time())}-{uuid.uuid4().hex[:6]}"
            with open(os.path.join(tools.UPLOAD_DIR, doc_id + ".txt"), "w", encoding="utf-8") as f:
                f.write(text)
            with open(os.path.join(tools.UPLOAD_DIR, doc_id + ".json"), "w", encoding="utf-8") as f:
                json.dump({"name": name, "chars": len(text)}, f, ensure_ascii=False)
            return self._json({"id": doc_id, "name": name, "chars": len(text),
                               "ocr": bool(meta.get("ocr")), "preview": text[:240],
                               "fields": tools._extract(text)})

        return self._json({"error": "not found"}, 404)


def main():
    ap = argparse.ArgumentParser(description="增值链 AccuChain 演示服务")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--host", default="0.0.0.0")
    args = ap.parse_args()

    srv = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"增值链 AccuChain 已启动 → http://{args.host}:{args.port}")
    if os.environ.get("ACCUCHAIN_USER"):
        print(f"已启用访问认证，账号：{os.environ['ACCUCHAIN_USER']}")
    print("按 Ctrl+C 停止")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止")


if __name__ == "__main__":
    main()
