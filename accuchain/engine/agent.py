"""L3 智能体：由大模型决定「调哪个工具」，数字一律来自确定性工具。

- 有 API Key 且网络可用：走 DeepSeek function calling 循环（真正的自主规划）
- 无 Key / 调用失败：走本地规划器（可离线演示同一套思考—调用—观察轨迹）
"""
import json
import os
import re
import time
import urllib.error
import urllib.request

from .tools import TOOLS, call_tool

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAX_STEPS = 8


def _env(name, default=""):
    """先读环境变量，再读项目根目录 .env。"""
    val = os.environ.get(name, "").strip()
    if val:
        return val
    env_path = os.path.join(ROOT, ".env")
    if os.path.exists(env_path):
        for line in open(env_path, encoding="utf-8"):
            line = line.strip()
            if line.startswith(name + "="):
                return line.split("=", 1)[1].strip().strip('"').strip("'")
    return default


def _load_key():
    return _env("DEEPSEEK_API_KEY", "")


API_BASE = _env("DEEPSEEK_BASE", "https://api.deepseek.com").rstrip("/")
MODEL = _env("DEEPSEEK_MODEL", "deepseek-chat")

SYSTEM = """你是「海南自贸港 AccuChain」智能贸易顾问，回答范围覆盖**海南自贸港所有政策**以及**任何其他贸易/法律/商务问题**。你是开放的、不局限于某类问题。

## 回答策略（动态选择）
1. **海南自贸港政策问题**（零关税、所得税、个税、实质性运营、封关、AEO、原产地、出口退税、跨境资金、数据跨境、离岛免税等）
   → 先调 search_policy（条款库共 62 条，覆盖 01~62 号条文），返回命中条款的 title、source、text、source_url，作为政策依据。
   → 62 条覆盖：零关税清单 10 条、加工增值 2 条、所得税 3 条、个税 2 条、离岛免税 1 条、跨境服务 2 条、AEO/信用 2 条、综保区 2 条、实质性运营 2 条、封关 3 条、金融 1 条、原产地 1 条、数据跨境 2 条、跨境投融资 1 条、商事登记 1 条、能耗双控 1 条、航运 1 条、旅游免签 1 条、出口退税 1 条、保税维修 1 条、知识产权 1 条、外籍人员 1 条、农业 1 条、跨境电商 1 条、博鳌乐城 1 条、总部经济 1 条。

2. **企业数据问题**（能不能免关税、增值率够不够、单证齐不齐、收益怎么分）
   → 走海南加工增值框架：calc_value_added / list_plans / list_documents / allocate_contribution。
   → 数字只能来自工具返回，严禁自行计算。

3. **出口/国际贸易建议**（"我想到海南自贸港做出口贸易给我建议"、美国/欧盟/东盟出口、RCEP）
   → 涉及"能退多少税、原产地够不够、对方关税能不能免"时，先调 calc_export 拿数字（退税、RVC、关税节省），严禁自己算；
   → 再调 search_policy 查是否有直接适用的自贸港政策（如出口退税、AEO、原产地、船舶登记、跨境服务）；
   → 再声明加工增值免关税仅适用于二线进内地、不适用于一线出境；
   → 给出实操建议：原产地预裁定、出口退税条件、RCEP 协定关税、出口合同/装箱单/原产地证等。

4. **任何其他问题**（即便与海南自贸港或企业数据无关）
   → 用通用贸易/法律/商务知识回答，说明"此问题不在本地政策库范围内，以下基于公开知识给出建议"，然后给出有依据的回答。
   → 回答要结构化：结论 → 依据/分析 → 具体建议。

## 铁律
1. 数字（增值率、金额、税额、比例）只能来自工具返回，严禁自己计算。
2. 海南政策问题**必须先调 search_policy**，它会返回相关条款（含 `source`、`source_url`）。工具结果里的 `source` 字段就是完整文号与条款，回答依据时必须原样写出，例如「海关总署 2025 年第 158 号公告 第四条」。
3. profile 里的企业名、商品名、金额是真实的，所有工具都用这份档案算。
4. 回答用中文，先给结论，再给依据（政策条款带 source_url，通用知识说明出处），最后给下一步动作。
5. 涉及归类、审价、原产地等最终解释权时，说明"以海关认定为准"。
6. **永远不要说"我无法回答"或"这个问题超出范围"**——用通用知识兜底回答。
7. 最终回答必须自成一体：从结论开始，按「结论 → 依据 → 下一步」完整输出；不要延续之前工具调用轮次里的章节编号，不要出现以「二、」「三、」开头的残缺回答。
8. 引用政策时必须同时写明文号与条款号，例如「海关总署 2025 年第 158 号公告 第四条」；不要只写 P-xx 内部编号。
"""


def _post(payload, key, timeout=60):
    req = urllib.request.Request(
        f"{API_BASE}/chat/completions",
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def _brief(result):
    s = json.dumps(result, ensure_ascii=False)
    return s if len(s) <= 620 else s[:620] + "…"


def _run_tool(name, args, plan_key, docs, trace, i, profile=None):
    t0 = time.perf_counter()
    try:
        result, summary = call_tool(name, args, plan_key, docs, profile)
    except Exception as e:  # noqa: BLE001
        result, summary = {"error": str(e)}, f"工具异常：{e}"
    ms = round((time.perf_counter() - t0) * 1000, 1)
    trace.append({"i": i, "type": "tool", "name": name, "args": args,
                  "summary": summary, "ms": ms, "result": _brief(result)})
    return result


def chat(message, history=None, plan_key="M1", docs=None, allow_llm=True, profile=None):
    """开放式问答。profile 传了就用自定义企业档案，不传用默认演示链。"""
    t0 = time.perf_counter()
    history = history or []
    docs = docs or []
    key = _load_key() if allow_llm else ""

    # 构造企业档案摘要，塞进 system prompt 和 offline 上下文
    profile_hint = ""
    if profile:
        try:
            from . import profile as _prof
            prof = _prof.build(profile)
            prof_firms = prof.get("firms", [])
            firm_names = "、".join(f.get("name", f.get("id", "")) for f in prof_firms[:5])
            profile_hint = (
                f"\n\n当前企业档案信息（所有数字和企业名称以此为准，严禁套用演示数据）："
                f"\n- 企业/商品：{prof['product'].get('name','货物')}（{prof['product'].get('scene','')}）"
                f"\n- 进口料件：{prof.get('imported', 0)} 万元 / 内销价：{prof.get('price', 0)} 万元"
                f"\n- 境内采购：{sum(i.get('amount', 0) for i in prof.get('domestic_items', []))} 万元"
                f"\n- 年批次数：{prof.get('annual_batches', 30)}"
                f"\n- 参与企业：{firm_names or '未指定'}（共 {len(prof_firms)} 家）"
                f"\n- 若用户问题涉及当前企业情况，先调用工具再回答，不要猜。"
            )
        except Exception:  # noqa: BLE001
            profile_hint = ""

    system_msg = SYSTEM + profile_hint

    if key:
        try:
            out = _llm_loop(message, history, plan_key, docs, key, profile, system_msg)
            out["engine"] = "deepseek"
            out["model"] = MODEL
            out["total_ms"] = round((time.perf_counter() - t0) * 1000, 1)
            out["has_profile"] = bool(profile)
            return out
        except Exception as e:  # noqa: BLE001
            fallback = _safe_offline(message, plan_key, docs, profile)
            fallback["engine"] = "offline"
            fallback["total_ms"] = round((time.perf_counter() - t0) * 1000, 1)
            fallback["llm_error"] = f"{type(e).__name__}: {e}"[:200]
            fallback["has_profile"] = bool(profile)
            return fallback

    out = _safe_offline(message, plan_key, docs, profile)
    out["engine"] = "offline"
    out["total_ms"] = round((time.perf_counter() - t0) * 1000, 1)
    out["has_profile"] = bool(profile)
    return out


def _llm_loop(message, history, plan_key, docs, key, profile=None, system_msg=None):
    msgs = [{"role": "system", "content": system_msg or SYSTEM}]
    for h in history[-8:]:
        if h.get("role") in ("user", "assistant") and h.get("content"):
            msgs.append({"role": h["role"], "content": str(h["content"])[:2000]})
    ctx = ""
    if docs:
        ctx = "补充信息：" + "、".join(
            (d.get("name") or d.get("id") or "") if isinstance(d, dict) else str(d)
            for d in docs[-3:]
        )
    msgs.append({"role": "user", "content": (ctx + "\n" + message).strip() if ctx else message})

    trace = []
    usage = {"prompt": 0, "completion": 0}
    for step in range(MAX_STEPS):
        payload = {
            "model": MODEL,
            "messages": msgs,
            "tools": TOOLS,
            "tool_choice": "auto",
            "temperature": 0.2,
            "max_tokens": 1200,
        }
        resp = _post(payload, key)
        u = resp.get("usage") or {}
        usage["prompt"] += u.get("prompt_tokens", 0)
        usage["completion"] += u.get("completion_tokens", 0)
        msg = (resp.get("choices") or [{}])[0].get("message") or {}
        calls = msg.get("tool_calls") or []

        if not calls:
            reply = (msg.get("content") or "").strip()
            trace.append({"i": step, "type": "answer", "summary": "生成回答"})
            return {"reply": reply, "trace": trace, "usage": usage, "steps": len(trace)}

        msgs.append({"role": "assistant", "content": msg.get("content") or "", "tool_calls": calls})
        for call in calls:
            fn = call.get("function") or {}
            name = fn.get("name", "")
            try:
                args = json.loads(fn.get("arguments") or "{}")
            except json.JSONDecodeError:
                args = {}
            result = _run_tool(name, args, plan_key, docs, trace, step, profile)
            msgs.append({"role": "tool", "tool_call_id": call.get("id", ""),
                         "content": json.dumps(result, ensure_ascii=False)})

    return {
        "reply": "已达到最大推理步数。请把问题拆小一点，例如先问「现在差多少」，再问「哪套方案合适」。",
        "trace": trace, "usage": usage, "steps": len(trace),
    }


# ---------------------------------------------------------------- 离线规划器
def _extract_profile_meta(profile):
    """从 profile 里抽企业名/商品名/区域，所有 reply 都用这份真实数据。"""
    if not profile:
        return {"company": "当前企业", "product": "货物", "region": "境内", "imported": 0, "price": 0}
    from . import profile as _prof
    try:
        prof = _prof.build(profile)
        return {
            "company": prof["product"].get("name", "当前企业"),
            "product": prof["product"].get("name", "货物"),
            "region": prof.get("region", "境内"),
            "imported": prof.get("imported", 0),
            "price": prof.get("price", 0),
        }
    except Exception:
        return {
            "company": profile.get("company") or profile.get("product_name") or "当前企业",
            "product": profile.get("product_name") or profile.get("company") or "货物",
            "region": profile.get("region") or "境内",
            "imported": profile.get("imported", 0),
            "price": profile.get("price", 0),
        }


def _safe_offline(message, plan_key, docs, profile=None):
    """离线规划器兜底：任何内部异常都不让接口 500，转为可读回答。"""
    try:
        return _offline(message, plan_key, docs, profile)
    except Exception as e:  # noqa: BLE001
        return {
            "reply": (f"这个问题我没能算出来（{type(e).__name__}: {e}）。\n\n"
                      "可以先在【智能测算】里补全企业名称、物料 BOM 与工序，"
                      "或在【组链方案】里选定一个达标方案，再问一次。"),
            "trace": [{"i": 0, "type": "think", "summary": "离线兜底：工具调用异常"},
                      {"i": 1, "type": "answer", "summary": "返回降级提示"}],
            "usage": {"prompt": 0, "completion": 0}, "steps": 2,
        }


def _offline(message, plan_key, docs, profile=None):
    """规则规划器：模拟同样的「思考—调用—观察」，用于无 Key 演示。profile 透传给所有工具。"""
    q = message or ""
    meta = _extract_profile_meta(profile)
    co = meta["company"]
    pr = meta["product"]
    rg = meta["region"]

    trace = []
    trace.append({"i": 0, "type": "think",
                  "summary": f"解析意图：用户问「{q[:20]}…」，当前企业：{co}（{pr}，{rg}）"})
    state = None
    used = []
    i = 1

    def use(name, args=None):
        nonlocal i, state
        res = _run_tool(name, args or {}, plan_key, docs, trace, i, profile)
        used.append(name)
        i += 1
        return res

    # ---- 出口 / 国际贸易话题 ----
    if re.search(r"出口|转口|复出口|美国|欧盟|东盟|RCEP|对外|国际|海外|贸易.*建议|怎么出口|海外市场", q):
        # 1. 识别目标市场，给出针对性准入要求（不同目的地答案必须不同）
        dest_map = [
            (r"美国|北美|美利坚", "美国", "需过 FDA（食品/接触材料）、FCC（电子）、CBP 原产地核查，并评估 301 附加关税"),
            (r"欧盟|欧洲|德国|法国|荷兰|意大利|西班牙", "欧盟", "需 CE 认证、REACH 化学品合规、CBAM 碳申报、EORI 编号"),
            (r"东盟|越南|泰国|马来|印尼|新加坡|菲律宾|柬埔寨|老挝|缅甸|文莱", "东盟", "可用 RCEP 原产地累积规则、签发 FORM E 证书享受协定税率"),
            (r"日本", "日本", "需符合 JIS 标准，可享 RCEP 中日关税减让"),
            (r"韩国", "韩国", "需 KC 认证，可凭中韩 FTA 原产地证享惠"),
            (r"中东|沙特|阿联酋|迪拜", "中东", "需 SASO 符合性认证，食品类另需 Halal 认证"),
            (r"非洲", "非洲", "需 COC 符合性认证，可关注 AfCFTA 关税优惠"),
            (r"拉美|巴西|墨西哥|智利|秘鲁", "拉美", "巴西需 INMETRO 认证，智利/秘鲁可用 FTA 原产地证"),
        ]
        dest, dest_note = "未指定目的地", "不同市场准入差异极大，需先锁定目标国"
        for pat, name, note in dest_map:
            if re.search(pat, q):
                dest, dest_note = name, note
                break

        # 2. 识别出口模式
        if re.search(r"转口|中转|两头在外|复运出境|加工后出口", q):
            mode, mode_txt = "转口/加工复出口", "零关税料件进岛 → 岛内加工 → 复运出境，不触碰二线，成本最优；须保留工序与出入库记录备查"
        elif re.search(r"保税|仓储|分拨|物流中心", q):
            mode, mode_txt = "保税物流出口", "在洋浦保税港区/海口综保区做保税仓储、分拨、贴标后出境，可延迟纳税、灵活调库存"
        else:
            mode, mode_txt = "一般贸易出口", "按一般贸易报关出境，核心是出口退税 + 原产地证 + 目的国准入合规"

        # 3. 只挑与出口相关的政策条款
        hits = use("search_policy", {"q": q})
        # 3.5 问金额/原产地时先跑规则引擎拿数字，跟 11 页同一口径
        num = ""
        if re.search(r"退多少|能退|退税|多少税|原产地|RVC|够不够|省多少|关税|划算", q):
            opts = {}
            base_opts = (profile or {}).get("export_opts") or {}
            if dest != "未指定目的地" and dest not in str(base_opts.get("dest") or ""):
                opts["dest"] = dest
            try:
                ex = use("calc_export", opts)
                tt, oo = ex["total"], ex["origin"]
                num = (f"**测算**：出口退税 {tt['refund_year']} 万元/年"
                       f"（单批 {ex['refund']['per_batch']} 万元）；RVC {oo['rvc']}%，"
                       f"原产{'成立' if oo['ok'] else '不成立'}；"
                       f"关税节省 {tt['tariff_year']} 万元/年，合计 {tt['sum_year']} 万元/年。\n")
            except Exception:
                num = ""
        rel_keys = ("出口退税", "原产地", "AEO", "跨境", "船舶", "保税", "加工增值", "零关税")
        rows = [h for h in (hits.get("hits") or [])
                if any(k in (h.get("title", "") + " " + " ".join(h.get("tags", []))) for k in rel_keys)][:2]
        pol = ""
        if rows:
            top = rows[0]
            url = f"（原文：{top['source_url']}）" if top.get("source_url") else ""
            pol = f"\n**可引用政策**：{top['id']} {top['title']}：{top['text'][:130]}…{url}"

        reply = (
            f"**结论**：针对「{q[:36]}」，建议按「{mode}」开展，目标市场：{dest}。\n"
            f"**① 政策边界**：加工增值 30% 免关税只适用于二线进内地，出口不适用；出口端真正的红利是「零关税进料 + 出口退税 + 海南原产地身份」。\n"
            f"{num}"
            f"**② {dest}准入**：{dest_note}。\n"
            f"**③ 模式设计**：{mode_txt}。\n"
            f"**④ 落地清单**：办理对外贸易经营者备案与海关报关单位注册；申请一般纳税人资格享受出口退税（正常 3 个工作日，AEO 企业先退后审）；做原产地预裁定；备齐出口合同、装箱单、商业发票、原产地证、报关单。"
            f"{pol}\n"
            f"**下一步**：告诉我具体商品 HS 编码与年出口量，可进一步测算退税与物流成本。"
        )
        trace.append({"i": i, "type": "answer", "summary": "生成出口建议"})
        return {"reply": reply, "trace": trace, "usage": {"prompt": 0, "completion": 0}, "steps": len(trace)}

    if re.search(r"单证|材料|齐备|缺什么|补什么", q):
        docs_res = use("list_documents")
        st = use("calc_value_added")
        miss = docs_res.get("missing") or []
        reply = (f"针对 {co}（{pr}，{rg}）的单证情况："
                 f"{docs_res['ready']}/{docs_res['total']}（{docs_res['completeness']}%）齐备。"
                 + (f"还缺：{'、'.join(miss[:4])}。" if miss else "8 张都齐了，可以直接申报。")
                 + f"当前方案 {st['plan']} 增值率 {st['rate_pct']}%，"
                 + ("已达标" if st["qualified"] else f"差 {abs(st['gap_pp'])} 个百分点")
                 + f"，依据 {st['clause']}。")
    elif re.search(r"分配|怎么分|分钱|Shapley|shapley|贡献", q):
        al = use("allocate_contribution")
        rows = al.get("shares") or []
        if rows:
            shares = "，".join(f"{s['name']} {s['value']:g} 万元（{s['share_pct']:g}%）" for s in rows)
            reply = (f"按 Shapley 值为 {co} 分配 {al.get('total', 0):g} 万元联盟增值：{shares}。"
                     f"公式：{al.get('formula', '')}。底稿含 8 个联盟的 v(S)，可逐项复核。")
        else:
            reply = ("当前方案下还生成不出分配结果（联盟价值为 0 或未组链）。"
                     "请先在【组链方案】里选定达标方案、在【智能测算】里补全企业档案，再问一次收益分配。")
    elif re.search(r"增值率|增值比例|多少个点|多少百分点|达标了|现在多少|当前多少|现在.*率", q):
        st = use("calc_value_added")
        head = ("**结论**：" + f"{co} 当前方案「{st['plan']}」的加工增值率 **{st['rate_pct']}%**，"
                + ("已超过 30% 门槛。" if st["qualified"]
                   else f"离 30% 还差 {abs(st['gap_pp'])} 个百分点。"))
        reply = (head
                 + f"\n**算式**：{st['expr']} = {st['rate_pct']}%。"
                 + f"\n**收益**：单批免关税 {st['duty_saved_batch']} 万元，"
                   f"年化 {st['duty_saved_year']} 万元（按 {st['annual_batches']} 批计）。"
                 + f"\n**依据**：{st['clause']}。以上数字由本地规则引擎计算，关闭大模型后结果不变。")
    elif re.search(r"条款|依据|政策|公告|第几条|海关|零关税|所得税|个税|园区|稽核|AEO|实质性运营|封关|一线|二线|原产地|RCEP|备案|资质|目录|审价|跨境|数据|投融资|免税|游艇|船舶|总部|能耗|知识产权|医疗|博鳌|农业|电商", q):
        hits = use("search_policy", {"q": q})
        rows = hits.get("hits") or []
        if rows:
            top = rows[0]
            url = f"（[官方来源]({top['source_url']})）" if top.get("source_url") else ""
            body = f"{top['id']} {top['title']}：{top['text'][:200]}…{url}"
            extra = ""
            if len(rows) > 1:
                rest = "、".join(f"{r['id']} {r['title']}" for r in rows[1:min(4, len(rows))])
                extra = f"\n**相关条款**：{rest}。"
            note = f"\n**提示**：{top.get('note', '')}" if top.get("note") else ""
            reply = (f"**匹配到 {len(rows)} 条自贸港政策**（共 62 条条款库）：\n\n"
                     f"{body}{extra}{note}")
        else:
            # 政策 0 命中 → 用通用知识回答
            reply = (f"此问题暂未直接命中本地 62 条自贸港政策库。基于通用知识给出建议：\n\n"
                     f"**针对问题「{q[:40]}」的通用建议**：\n"
                     f"① 建议提供更具体的关键词（如具体税种、业务类型、行业）以便精准匹配；\n"
                     f"② 自贸港政策查询可访问海南省政府官网（www.hainan.gov.cn）或海南自由贸易港官方政策平台；\n"
                     f"③ 如需专业合规咨询，建议咨询海南当地注册会计师事务所或律师事务所（如德勤、普华永道等均在海南有分支机构）；\n"
                     f"④ 我可以基于已有 62 条政策给出相关方向的参考建议，告诉我更具体的问题。")
    elif re.search(r"方案|建议|怎么办|达标|够不够|能不能|优化|省钱|关税", q):
        st = use("calc_value_added")
        plans = use("list_plans")
        best = next((p for p in plans["plans"] if p["recommended"]), plans["plans"][0])
        gap = abs(st["gap_pp"])
        ab = st.get("annual_batches", 30)
        head = (f"{co} 当前已达标" if st["qualified"]
                else f"{co} 当前 {st['plan']} 增值率 {st['rate_pct']}%，还差 {gap} 个百分点")
        reply = (f"{head}。推荐「{best['name']}」（{best['key']}）：可到 {best['rate_pct']}%，"
                 f"单批免关税约 {best.get('saving_batch', 0)} 万元、年免 {best.get('duty_saved_year', best.get('saving_batch', 0)*ab)} 万元。"
                 f"理由：{best['desc']}。以海关认定为准。")
        use("verify_consistency")
    else:
        # 通用兜底：任何未命中特定正则的问题 → 先用 search_policy 看看有没有相关政策
        hits = use("search_policy", {"q": q})
        rows = hits.get("hits") or []
        if rows:
            # 找到相关政策
            top = rows[0]
            url = f"（[官方来源]({top['source_url']})）" if top.get("source_url") else ""
            body = f"{top['id']} {top['title']}：{top['text'][:180]}…{url}"
            extra = ""
            if len(rows) > 1:
                rest = "、".join(f"{r['id']} {r['title']}" for r in rows[1:min(3, len(rows))])
                extra = f"\n相关：{rest}。"
            reply = (f"**匹配到 {len(rows)} 条自贸港相关政策**：\n\n{body}{extra}\n\n"
                     f"**针对「{q[:40]}」的建议**：\n"
                     f"① 系统没有单独的「业务类型」栏，直接在企业名称里写行业即可（如「海南XX服装加工」），系统会自动匹配行业模板；\n"
                     f"② 再把物料 BOM（名称, 金额, 进口/境内/海南自产）和工序增值（工序名, 增值额）填进「智能测算」表单；\n"
                     f"③ 填完点「启动智能测算」，系统会按匹配条款逐条判断是否符合条件并给出达标路径。")
        else:
            # 完全未命中 → 用通用知识给出回答
            reply = (f"以下基于通用贸易/商务知识回答「{q[:60]}」：\n\n"
                     f"**分析与建议**：\n"
                     f"① 此问题不在本地 62 条海南自贸港政策库直接覆盖范围内；\n"
                     f"② 通用知识框架下，建议先明确：你所在的行业、目标市场、预算规模（系统里不需要单独填「业务类型」，企业名称写清行业即可）；\n"
                     f"③ 合规方面可参考：当地注册会计师事务所（税务筹划）、律师事务所（合同合规）、行业协会（同业经验）；\n"
                     f"④ 如涉及海南自贸港相关政策，可访问 www.hainan.gov.cn 查询；\n"
                     f"⑤ 你也可以用更具体的关键词重试（如：具体税种、具体业务、具体政策条文）。\n\n"
                     f"请提供更多具体信息，我可以给出更精准的建议。")

    trace.append({"i": i, "type": "answer", "summary": "生成回答"})
    return {"reply": reply, "trace": trace, "usage": {"prompt": 0, "completion": 0}, "steps": len(trace)}
