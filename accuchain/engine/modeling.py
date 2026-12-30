# -*- coding: utf-8 -*-
"""企业建模 Agent 的表单录入入口。

接收前端表单（企业名称 / 上游配套 / BOM / 工序 / 目标市场），
解析为结构化数据，构建产业链拓扑，输出企业基础档案。
不改动主演示的确定性数据，结果仅本次返回。
"""

import hashlib
import json
import time

from . import data

REGIONS = {
    "RCEP东盟": {"note": "可叠加 RCEP 原产地累积规则，区域价值成分门槛 40%",
                 "clause": "RCEP 累积规则"},
    "欧盟": {"note": "关注 CBAM 碳边境申报与原产地非优惠规则", "clause": "EU CBAM"},
    "北美": {"note": "关注 USMCA 区域价值成分与转口审查", "clause": "USMCA RVC"},
    "中东": {"note": "关注海合会原产地证书与清真认证", "clause": "GCC COO"},
}

# 行业模板：只在用户没填 BOM / 工序时用来补全，任何手工输入都优先
INDUSTRY_PRESETS = [
    {"keys": ("奶", "乳"), "product": "乳制品",
     "bom": [("生鲜乳", 120, "境内"), ("包装材料", 15, "海南自产"), ("菌种与白糖", 10, "进口")],
     "processes": [("收奶与检测", 12), ("巴氏杀菌", 18), ("灌装", 15)],
     "upstreams": "牧场A, 已备案, 100"},
    {"keys": ("咖啡", "生豆", "烘焙"), "product": "咖啡制品",
     "bom": [("咖啡生豆", 100, "进口"), ("白砂糖与辅料", 20, "境内"), ("椰浆粉", 10, "海南自产")],
     "processes": [("烘焙", 18), ("研磨", 8), ("挂耳封装", 14)],
     "upstreams": "代工厂B, 已备案, 100"},
    {"keys": ("茶", "茶青"), "product": "茶叶",
     "bom": [("茶青", 80, "境内"), ("包装材料", 12, "海南自产")],
     "processes": [("萎凋", 10), ("杀青", 12), ("揉捻", 8), ("干燥", 10)],
     "upstreams": "茶园A, 已备案, 100"},
    {"keys": ("水产", "鱼", "虾", "海鲜"), "product": "水产加工",
     "bom": [("冰鲜水产", 150, "进口"), ("调味辅料", 20, "境内"), ("包装材料", 10, "海南自产")],
     "processes": [("分拣清洗", 12), ("急冻", 18), ("分装", 12)],
     "upstreams": "捕捞队A, 已备案, 100"},
    {"keys": ("果", "芒果", "荔枝", "蔬"), "product": "果蔬加工",
     "bom": [("鲜果", 90, "境内"), ("包装材料", 12, "海南自产"), ("农资", 8, "进口")],
     "processes": [("清洗分级", 10), ("预冷", 12), ("包装", 10)],
     "upstreams": "种植园A, 已备案, 100"},
    {"keys": ("橡胶", "轮胎"), "product": "橡胶制品",
     "bom": [("天然橡胶", 120, "进口"), ("炭黑", 25, "境内"), ("助剂", 10, "进口")],
     "processes": [("混炼", 20), ("成型", 18), ("硫化", 15)],
     "upstreams": "胶园A, 已备案, 100"},
    {"keys": ("芯片", "电子", "晶圆", "半导体"), "product": "电子信息",
     "bom": [("晶圆", 500, "进口"), ("铜线", 40, "境内")],
     "processes": [("封装", 120), ("测试", 60)],
     "upstreams": "封测厂B, 已备案, 100"},
    {"keys": ("药", "医药", "生物"), "product": "医药制造",
     "bom": [("原料药", 200, "进口"), ("辅料", 30, "境内"), ("包材", 15, "海南自产")],
     "processes": [("配液", 40), ("灌装", 35), ("质检", 20)],
     "upstreams": "原料厂B, 已备案, 100"},
    {"keys": ("服装", "衣", "纺织", "面料", "成衣"), "product": "纺织服装",
     "bom": [("面料", 80, "进口"), ("辅料与纽扣", 12, "境内"), ("包装材料", 5, "海南自产")],
     "processes": [("裁剪", 8), ("缝制", 14), ("水洗整烫", 6)],
     "upstreams": "面料厂A, 已备案, 100"},
    {"keys": ("肉", "牦牛", "猪", "牛", "羊"), "product": "肉类加工",
     "bom": [("冷鲜肉", 180, "进口"), ("调味辅料", 20, "境内"), ("包装材料", 12, "海南自产")],
     "processes": [("分割", 25), ("熟化", 30), ("包装", 15)],
     "upstreams": "养殖场A, 已备案, 100"},
]


def infer_preset(company, materials=()):
    """按企业名称 / 已有物料名匹配行业模板；奶在肉之前，避免“奶牛”被判成肉类。"""
    text = f"{company} {' '.join(materials)}"
    for p in INDUSTRY_PRESETS:
        if any(k in text for k in p["keys"]):
            return p
    return None


def _num(s):
    try:
        return round(float(str(s).replace(",", "").strip()), 2)
    except (TypeError, ValueError):
        return None


def _split_line(line):
    """一行按 , ， | ／ 空白 任意分隔，丢掉空段。"""
    for ch in ("，", "|", "／", "/", "\t"):
        line = line.replace(ch, ",")
    return [p.strip() for p in line.split(",") if p.strip()]


def parse_bom(text):
    """每行：名称 金额(万元) [产地]；产地∈{进口,境内,海南自产}，默认境内。"""
    items, bad = [], []
    for ln, raw in enumerate(str(text).splitlines(), 1):
        raw = raw.strip()
        if not raw:
            continue
        parts = _split_line(raw)
        amt = _num(parts[1]) if len(parts) >= 2 else None
        if not parts or amt is None:
            bad.append({"line": ln, "text": raw})
            continue
        origin = parts[2] if len(parts) >= 3 else "境内"
        if origin not in ("进口", "境内", "海南自产"):
            origin = "境内"
        items.append({"name": parts[0], "amount": amt, "origin": origin})
    return items, bad


REG_WORDS = {"已备案": True, "备案": True, "是": True, "已完成": True,
             "未备案": False, "否": False, "未完成": False, "待核": None, "不确定": None}


def _ratio(s):
    """产能覆盖率：'100' / '100%' → 1.0；'0.8' → 0.8。"""
    if s is None:
        return None
    raw = str(s).strip().replace("%", "")
    if raw == "":
        return None
    v = _num(raw)
    if v is None:
        return None
    if v > 1:
        v = v / 100.0
    return round(max(0.0, min(v, 5.0)), 3)


def parse_upstreams(text):
    """每行一家：名称[, 备案状态[, 产能覆盖率%]]；只写名称则备案/产能记为未知。"""
    out = []
    for raw in str(text).splitlines():
        raw = raw.strip()
        if not raw:
            continue
        parts = _split_line(raw)
        if len(parts) >= 2 and parts[1] in REG_WORDS:
            out.append({"name": parts[0], "registered": REG_WORDS[parts[1]],
                        "capacity": _ratio(parts[2]) if len(parts) >= 3 else None})
        else:
            out.extend({"name": p, "registered": None, "capacity": None} for p in parts)
    return out[:5]


def parse_processes(text):
    """每行：工序名 增值额(万元)。"""
    steps, bad = [], []
    for ln, raw in enumerate(str(text).splitlines(), 1):
        raw = raw.strip()
        if not raw:
            continue
        parts = _split_line(raw)
        val = _num(parts[1]) if len(parts) >= 2 else None
        if not parts or val is None:
            bad.append({"line": ln, "text": raw})
            continue
        steps.append({"name": parts[0], "value": val})
    return steps, bad


def run(payload):
    t0 = time.perf_counter()
    company = (payload.get("company") or "").strip() or "未命名企业"
    up_entries = parse_upstreams(payload.get("upstreams") or "")
    upstreams = [u["name"] for u in up_entries]
    owner = {"registered": REG_WORDS.get((payload.get("company_reg") or "").strip(), None),
             "capacity": _ratio(payload.get("company_cap"))}
    region = (payload.get("region") or "RCEP东盟").strip()
    region_note = (REGIONS[region]["note"] if region in REGIONS
                   else "自定义目标市场：暂无协定预设，可按最惠国税率估算；"
                        "如该国与我国有自贸协定，建议到 11 页出口线单独核验协定税率")
    price = _num(payload.get("price"))
    tariff_pct = _num(payload.get("tariff_pct"))
    tariff_rate = round(max(tariff_pct, 0.0) / 100.0, 4) if tariff_pct is not None else 0.08
    upstream_va = max(_num(payload.get("upstream_va")) or 0.0, 0.0)   # 上游已备案增值（M2）
    outsourced = max(_num(payload.get("outsourced")) or 0.0, 0.0)     # 岛外代工金额（M3）

    bom, bom_bad = parse_bom(payload.get("bom") or "")
    procs, proc_bad = parse_processes(payload.get("processes") or "")
    preset = infer_preset(company, [b["name"] for b in bom]) if (not bom or not procs) else None
    template, template_note = "", ""
    user_materials = [b["name"] for b in bom]

    # 任何输入都能出图：命中行业模板用模板，没命中就按输入本身生成通用链，绝不回落到演示数据
    if not bom or not procs:
        label = company
        src = preset or {
            "product": f"{label}通用链",
            "bom": [(f"{label}主料", 100, "进口"), (f"{label}辅料与包装", 20, "境内")],
            "processes": [(f"{label}初加工", 30), (f"{label}深加工", 20), ("包装入库", 10)],
            "upstreams": f"{label}配套厂A, 待核",
            "generic": True,
        }
        template = src["product"]
        template_note = (f"已按「{src['product']}」行业模板补全 BOM 与工序，可直接在表单里覆盖"
                         if not src.get("generic")
                         else f"未匹配到行业模板，已按输入「{label}」生成通用链路，可直接在表单里改成真实物料与工序")
        if not bom:
            bom = [{"name": n, "amount": a, "origin": o} for n, a, o in src["bom"]]
        if not procs:
            if preset:
                procs = [{"name": n, "value": v} for n, v in src["processes"]]
            elif user_materials:
                # 没匹配到模板但用户填了物料：按物料名生成工序，避免出现与物料无关的默认工序
                procs = [{"name": f"{user_materials[0]}加工", "value": 30},
                         {"name": f"{user_materials[-1]}精制", "value": 20},
                         {"name": "包装入库", "value": 10}]
            else:
                procs = [{"name": n, "value": v} for n, v in src["processes"]]
        if not upstreams and src.get("upstreams"):
            up_entries = parse_upstreams(src["upstreams"])
            upstreams = [u["name"] for u in up_entries]

    imported = round(sum(i["amount"] for i in bom if i["origin"] == "进口"), 2)
    domestic = round(sum(i["amount"] for i in bom if i["origin"] == "境内"), 2)
    self_produced = round(sum(i["amount"] for i in bom if i["origin"] == "海南自产"), 2)
    added = round(sum(p["value"] for p in procs), 2)

    # 估算增值率（与规则引擎同口径）：(内销价 − 进口 − 境内可扣) / (进口 + 境内)
    est = None
    if price and (imported + domestic) > 0:
        ded = domestic          # 海南自产已在境内采购中单列，可全额扣除
        value = round(price - imported - ded, 2)
        denom = imported + domestic
        rate = round(value / denom * 100, 2)
        est = {"price": price, "value": value, "denominator": denom,
               "rate_pct": rate, "qualified": rate >= 30,
               "expr": f"({price:g} − {imported:g} − {ded:g}) ÷ {denom:g}"}

    # 拓扑：料件（按产地分组）→ 工序 → 成品；上游配套挂在首序工序
    nodes = [{"id": f"m{k}", "type": "material", "name": it["name"],
              "sub": f"{it['origin']} · {it['amount']:g} 万元"}
             for k, it in enumerate(bom)]
    nodes += [{"id": f"p{k}", "type": "process", "name": p["name"],
               "sub": f"工序 {k + 1}", "value": p["value"],
               "heat": round(p["value"] / max(added, 0.01), 2)}
              for k, p in enumerate(procs)]
    nodes.append({"id": "out", "type": "product", "name": f"{company} · 成品",
                  "sub": f"目标市场 {region}"})
    edges = [{"from": n["id"], "to": procs and f"p{0}" or "out"}
             for n in nodes if n["type"] == "material"]
    for i in range(len(procs)):
        edges.append({"from": f"p{i}",
                      "to": f"p{i + 1}" if i + 1 < len(procs) else "out"})

    digest = hashlib.sha256(json.dumps(
        {"company": company, "bom": bom, "processes": procs,
         "price": price, "tariff_rate": tariff_rate, "region": region,
         "upstreams": upstreams,
         "upstream_va": upstream_va, "outsourced": outsourced,
         "company_reg": owner["registered"], "company_cap": owner["capacity"]},
        ensure_ascii=False, sort_keys=True, default=str).encode()).hexdigest()[:16]

    # 与 engine.chain.graph 同形，供 01 页「图谱 / 境内料件 / 准入校验」直接渲染
    firms = [{"id": "A", "name": company, "role": "链主", "park": "待补充",
              "registered": owner["registered"], "capacity": owner["capacity"],
              "encouraged": None,
              "note": "" if owner["registered"] is not None else "未填写链主备案状态"}]
    for k, u in enumerate(up_entries, start=1):
        firms.append({"id": chr(ord("A") + k), "name": u["name"], "role": "上游配套",
                      "park": "待补充", "registered": u["registered"],
                      "capacity": u["capacity"], "encouraged": None,
                      "note": "" if u["registered"] is not None else "未填写备案状态"})

    # 企业准入校验：未备案 → 排除；产能覆盖不足 → 排除；信息缺失 → 待核
    excluded = []
    for f in firms:
        reasons = []
        if f["registered"] is False:
            reasons.append("未完成试点企业备案（P-07），不可享惠")
        if f["capacity"] is not None and f["capacity"] < 1.0:
            reasons.append(f"产能仅覆盖 {int(round(f['capacity'] * 100))}% 订单，存在断供风险")
        if reasons:
            excluded.append({"id": f["id"], "name": f["name"], "reason": "；".join(reasons)})

    domestic_items = [{
        "id": f"D{k + 1}", "name": it["name"], "amount": it["amount"],
        "self_produced": it["amount"] if it["origin"] == "海南自产" else 0.0,
        "outsourced": False,
    } for k, it in enumerate(i for i in bom if i["origin"] != "进口")]

    g_nodes = []
    if len(bom) <= 4:
        for k, it in enumerate(bom):
            g_nodes.append({"id": f"m{k}", "type": "material", "name": it["name"],
                            "sub": f"{it['origin']} · {it['amount']:g} 万元",
                            "value": 0.0, "firm": None})
    elif bom:
        g_nodes.append({"id": "m0", "type": "material",
                        "name": f"{bom[0]['name']} 等 {len(bom)} 项料件",
                        "sub": f"进口 {imported:g} · 境内 {domestic:g} · 自产 {self_produced:g} 万元",
                        "value": 0.0, "firm": None})
    max_v = max((p["value"] for p in procs), default=1.0) or 1.0
    for k, p in enumerate(procs):
        g_nodes.append({"id": f"p{k}", "type": "process", "name": p["name"],
                        "sub": f"{company} · +{p['value']:g} 万",
                        "value": p["value"], "firm": "A", "days": None,
                        "clause": "P-01", "heat": round(p["value"] / max_v, 3)})
    g_nodes.append({"id": "OUT", "type": "sale", "name": "内销内地",
                    "sub": f"{price:g} 万元" if price else "未填内销价",
                    "value": 0.0, "firm": None})
    g_edges = [{"from": a["id"], "to": b["id"]} for a, b in zip(g_nodes, g_nodes[1:])]

    return {
        "agent": "② 企业建模 Agent",
        "ms": round((time.perf_counter() - t0) * 1000, 1),
        "graph": {
            "nodes": g_nodes, "edges": g_edges,
            "domestic_items": domestic_items,
            "firms": firms,
            "excluded_firms": excluded,
        },
        "profile": {
            "company": company,
            "upstreams": upstreams,
            "region": region,
            "region_note": region_note,
            "materials": len(bom),
            "processes": len(procs),
            "price": price,
            "tariff_rate": tariff_rate,
            "imported": imported, "domestic": domestic,
            "self_produced": self_produced, "added": added,
            "upstream_value_add": upstream_va, "outsourced_amount": outsourced,
            "archive_id": f"ENT-{digest[:8].upper()}",
            "policy_version": data.POLICY_VERSION,
        },
        "estimate": est,
        "template": template,
        "template_note": template_note,
        "topology": {"nodes": nodes, "edges": edges},
        "warnings": ([f"第 {b['line']} 行无法解析：{b['text']}" for b in bom_bad + proc_bad]
                     + ([] if self_produced else ["BOM 中未标注海南自产料件，可能漏掉可扣除项"])
                     + ([] if imported else ["BOM 中未标注进口料件，本链不产生关税减免，也不会有可分配红利"])
                     + ([] if price else ["未填预计内销价，无法估算增值率"])),
        "proof": digest,
    }


def to_profile(out):
    """把建模结果（档案 payload）还原成 profile.build() 可直接消费的原始结构。"""
    p = out.get("profile") or {}
    g = out.get("graph") or {}
    procs = [{"name": n.get("name", ""), "value_add": n.get("value") or 0}
             for n in g.get("nodes", []) if n.get("type") == "process"]
    firms = [{"name": f.get("name") or f.get("id"), "role": f.get("role") or "配套",
              "registered": f.get("registered"), "capacity": f.get("capacity") or 1.0,
              "park": f.get("park") or "海南自贸港"} for f in g.get("firms", [])]
    raw = {
        "company": p.get("company") or "",
        "region": p.get("region") or "",
        "imported": p.get("imported"), "price": p.get("price"),
        "tariff_rate": p.get("tariff_rate"),
        "processes": procs, "firms": firms,
        "domestic_items": [{"name": d.get("name"), "amount": d.get("amount"),
                            "self_produced": d.get("self_produced") or 0}
                           for d in g.get("domestic_items", [])],
        "self_produced_total": p.get("self_produced"),
        "upstream_value_add": p.get("upstream_value_add"),
        "outsourced_amount": p.get("outsourced_amount"),
    }
    return {k: v for k, v in raw.items() if v not in (None, "", [])}
