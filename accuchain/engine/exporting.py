# -*- coding: utf-8 -*-
"""出口线：出口退税（免抵退 / 免退税）+ 原产地规则（RCEP / 中国—东盟）。

与 02–05 页同一份 profile 驱动：进口料件、内销价、批次都来自企业档案；
出口离岸价、目的国、退税率等作为可选参数覆盖。
所有算术在规则引擎完成，前端只展示。
"""

from . import profile as _prof

# 目的国/协定预设：mfn 为最惠国税率，pref 为协定税率（演示口径，可在页面改数）
DESTS = {
    "东盟 · RCEP": {"agreement": "RCEP", "mfn": 0.15, "pref": 0.0,
                 "cert": "RCEP 原产地证明", "note": "RCEP 区域累积，东盟原产料件可计入"},
    "东盟 · 中国—东盟 FTA": {"agreement": "ACFTA", "mfn": 0.15, "pref": 0.0,
                       "cert": "Form E 原产地证书", "note": "中国—东盟自贸协定税率，通常低于 RCEP"},
    "欧盟": {"agreement": "无", "mfn": 0.075, "pref": 0.075,
           "cert": "—", "note": "中欧之间无自贸协定，按最惠国税率征收"},
    "美国": {"agreement": "无", "mfn": 0.10, "pref": 0.10,
           "cert": "—", "note": "无自贸协定，且需关注加征关税清单"},
    "中东": {"agreement": "无", "mfn": 0.05, "pref": 0.05,
           "cert": "—", "note": "无自贸协定，按最惠国税率征收"},
}

RVC_THRESHOLD = 40.0          # RCEP / ACFTA 区域价值成分门槛
# 01 页目标市场 → 出口目的国默认值：没预设的市场名直接当自定义目的国
REGION_DEST = {"RCEP东盟": "东盟 · RCEP", "欧盟": "欧盟", "北美": "美国", "中东": "中东"}
VAT_RATE = 0.13               # 征税率（一般货物）
REFUND_RATE = 0.13            # 退税率（演示值，实际按商品编码确定）
EXPORT_CHECKLIST = [
    {"name": "出口合同 / 订单", "clause": "出口退税管理办法", "owner": "外贸部"},
    {"name": "商业发票与装箱单", "clause": "出口退税管理办法", "owner": "外贸部"},
    {"name": "提单 / 运单（离境凭证）", "clause": "出口退税管理办法", "owner": "货代"},
    {"name": "出口报关单（退税专用联）", "clause": "海关出口申报", "owner": "报关行"},
    {"name": "原产地证书 / 原产地声明", "clause": "RCEP 第三章", "owner": "单证员"},
    {"name": "收汇凭证", "clause": "出口收汇核销", "owner": "财务"},
    {"name": "增值税申报表与退税申报表", "clause": "免抵退申报", "owner": "财务"},
]


def _num(v, default, lo=None, hi=None):
    try:
        n = float(v)
    except (TypeError, ValueError):
        n = float(default)
    if lo is not None:
        n = max(lo, n)
    if hi is not None:
        n = min(hi, n)
    return n


def _hs4(code):
    return str(code or "").replace(".", "")[:4]


def analyze(profile=None, opts=None):
    profile = profile or _prof.default()
    opts = opts or {}

    if opts.get("dest"):
        dest_key = str(opts["dest"]).strip() or "东盟 · RCEP"
    else:
        rg = str(profile.get("region") or "").strip()
        dest_key = ("东盟 · RCEP" if rg in ("", "境内")
                    else REGION_DEST.get(rg) or rg)
    preset = DESTS.get(dest_key)
    custom_dest = preset is None
    if custom_dest:
        # 自定义目的国：没有协定预设，默认按 MFN 10% 估算；页面可手填税率
        preset = {"agreement": "自定义（待核）", "mfn": 0.10, "pref": 0.10,
                  "cert": "原产地证书（按该国要求）",
                  "note": ("自定义目的国：未匹配协定预设，按 MFN 10% 估算；"
                           "若确认该国与我国有自贸协定，把协定税率改小即可同步重算")}
    dest = preset

    fob = _num(opts.get("fob"), profile["price"], 0.01)
    batches = int(_num(opts.get("batches"), profile.get("annual_batches") or 30, 1, 3650))
    vat = _num(opts.get("vat_rate"), VAT_RATE, 0, 1)
    refund_rate = _num(opts.get("refund_rate"), REFUND_RATE, 0, 1)
    mode = opts.get("mode") or "生产企业"          # 生产企业免抵退 / 外贸企业免退税
    purchase = _num(opts.get("purchase"), fob * 0.8, 0.01)
    imported = _num(opts.get("imported"), profile["imported"], 0)
    # 默认不假设已取得原产地证；页面勾选或工具传参后才按区域累积（VNM 归零）
    accumulable = bool(opts.get("accumulable", False))
    hs_in = str(opts.get("hs_in") or "0901.11")
    hs_out = str(opts.get("hs_out") or "0901.21")

    # ---------------- 出口退税 ----------------
    if mode == "外贸企业":
        refund_batch = purchase * refund_rate
        not_deductible = 0.0
        refund_expr = (f"应退税额 = 购进金额 {purchase:g} 万 × 退税率 {refund_rate*100:g}%"
                       f" = {refund_batch:.2f} 万 / 批")
        refund_note = "外贸企业免退税：按购进发票金额与退税率计算，不再扣减征退税差。"
    else:
        refund_batch = fob * refund_rate
        not_deductible = fob * max(vat - refund_rate, 0)
        refund_expr = (f"免抵退税额 = 离岸价 {fob:g} 万 × 退税率 {refund_rate*100:g}%"
                       f" = {refund_batch:.2f} 万 / 批")
        refund_note = ("生产企业免抵退：这是退税上限，实际退税额取「期末留抵税额」与它孰小；"
                       f"征退税率差 {max(vat-refund_rate,0)*100:g}%，对应进项转出 "
                       f"{not_deductible:.2f} 万 / 批。")
    refund_year = refund_batch * batches

    # ---------------- 原产地规则 ----------------
    vnm = 0.0 if accumulable else imported
    rvc = (fob - vnm) / fob * 100 if fob else 0.0
    cth = _hs4(hs_in) != _hs4(hs_out)
    origin_ok = rvc >= RVC_THRESHOLD or cth
    if origin_ok and cth and rvc < RVC_THRESHOLD:
        origin_reason = (f"税则号由 {hs_in} 变为 {hs_out}，满足四位品目改变（CTH），"
                         f"即使区域价值成分只有 {rvc:.1f}% 也可判定原产。")
    elif origin_ok:
        origin_reason = (f"区域价值成分 RVC =（{fob:g} − {vnm:g}）÷ {fob:g} = {rvc:.1f}%，"
                         f"达到 {RVC_THRESHOLD:.0f}% 门槛。")
    else:
        origin_reason = (f"区域价值成分只有 {rvc:.1f}%，低于 {RVC_THRESHOLD:.0f}%；"
                         f"税则号 {hs_in} → {hs_out} 前四位未改变，不满足 CTH。"
                         "两条路径都不成立，无法取得原产资格。")

    # ---------------- 目的国关税 ----------------
    mfn = _num(opts.get("mfn"), dest["mfn"], 0, 1)
    pref = _num(opts.get("pref"), dest["pref"], 0, 1)
    if custom_dest:
        # 自定义目的国：只有手填协定税率低于 MFN 时，才视为存在可享协定
        can_pref = origin_ok and pref < mfn
    else:
        can_pref = origin_ok and dest["agreement"] != "无"
    applied = pref if can_pref else mfn
    saving_batch = fob * max(mfn - applied, 0)
    saving_year = saving_batch * batches
    if custom_dest and not can_pref:
        tariff_reason = (f"自定义目的国「{dest_key}」暂无协定预设，按 MFN {mfn*100:g}% 估算；"
                         "若确认该国与我国有自贸协定，在下方填写协定税率即可同步重算。")
    elif dest["agreement"] == "无":
        tariff_reason = f"{dest_key} 与我国没有自贸协定，原产地证书不产生关税优惠，按 MFN {mfn*100:g}% 征收。"
    elif can_pref:
        tariff_reason = (f"持 {dest['cert']} 且满足原产地规则，进口方按协定税率 {pref*100:g}% 征收，"
                         f"较 MFN {mfn*100:g}% 每批少缴 {saving_batch:.2f} 万。")
    else:
        tariff_reason = (f"未满足原产地规则，不能享协定税率，进口方按 MFN {mfn*100:g}% 征收，"
                         "这部分优惠拿不到。")

    total_year = refund_year + saving_year
    export_scale = fob * batches
    yield_pct = total_year / export_scale * 100 if export_scale else 0.0

    # ---------------- 风险 ----------------
    risks = []
    if not origin_ok:
        risks.append({"level": "high",
                      "text": f"原产地不达标（RVC {rvc:.1f}% < {RVC_THRESHOLD:.0f}%，也未发生 CTH）",
                      "advice": "提高岛内增值、使用区域累积，或调整税则号改变工序，否则目的国按 MFN 征税"})
    if not accumulable:
        risks.append({"level": "mid", "text": "进口料件未按原产材料申报累积",
                      "advice": "向东盟供应商索取原产地证书，RCEP 下可计入区域价值，RVC 可显著提升"})
    if refund_rate < vat:
        risks.append({"level": "mid",
                      "text": f"征退税率差 {(vat-refund_rate)*100:g}%，存在进项转出成本",
                      "advice": f"每批约 {not_deductible:.2f} 万不可退，报价时需计入成本"})
    risks.append({"level": "mid", "text": "退税以单证齐备与收汇为前提",
                  "advice": "报关单退税联、提单、收汇凭证缺一不可，缺失会延迟甚至无法退税"})
    if fob < imported:
        risks.append({"level": "high", "text": "出口离岸价低于进口料件价值",
                      "advice": "价格明显偏低会被质疑转让定价，税务与海关都可能核定调整"})

    table = [
        {"item": "出口离岸价 FOB", "value": fob, "unit": "万元 / 批",
         "formula": "企业申报出口价"},
        {"item": "年出口批次", "value": batches, "unit": "批 / 年", "formula": "档案中的年批次数"},
        {"item": ("应退税额（上限）" if mode == "生产企业" else "应退税额"), "value": round(refund_batch, 2),
         "unit": "万元 / 批", "formula": refund_expr},
        {"item": "年出口退税", "value": round(refund_year, 2), "unit": "万元 / 年",
         "formula": f"{refund_batch:.2f} × {batches}"},
        {"item": "非原产材料价值 VNM", "value": vnm, "unit": "万元 / 批",
         "formula": "进口料件不计累积时为其全额" if not accumulable else "持原产地证，按区域累积计 0"},
        {"item": "区域价值成分 RVC", "value": round(rvc, 1), "unit": "%",
         "formula": f"({fob:g} − {vnm:g}) ÷ {fob:g}"},
        {"item": "目的国关税节省", "value": round(saving_year, 2), "unit": "万元 / 年",
         "formula": f"{fob:g} × ({mfn*100:g}% − {applied*100:g}%) × {batches}"},
    ]

    clauses = [
        {"id": "E-01", "title": "出口退税（免抵退）",
         "text": "生产企业出口自产货物，实行免抵退税：免征出口环节增值税，进项税抵减内销应纳税额，未抵减完的部分予以退还。",
         "source": "财税〔2012〕39 号 · 国家税务总局公告 2012 年第 24 号"},
        {"id": "E-02", "title": "外贸企业免退税",
         "text": "外贸企业出口货物，按购进货物增值税专用发票金额与退税率计算退税，征退税差计入成本。",
         "source": "出口货物劳务增值税管理办法"},
        {"id": "E-03", "title": "RCEP 原产地规则",
         "text": "货物满足区域价值成分（RVC≥40%）或税则归类改变（CTH）等实质性改变标准，可判定为原产货物；区域原产材料可累积。",
         "source": "RCEP 协定 · 第三章 原产地规则"},
        {"id": "E-04", "title": "中国—东盟自贸协定原产地",
         "text": "凭 Form E 原产地证书，出口东盟可适用协定税率；区域价值成分门槛同为 40%。",
         "source": "中国—东盟全面经济合作框架协议 · 原产地规则"},
        {"id": "E-05", "title": "海南自贸港一线放开",
         "text": "岛内企业进口料件一线放开，加工后出口按现行出口税收政策执行，与二线内销免关税是两条不同路径。",
         "source": "海南自由贸易港法 · 封关运作安排"},
    ]

    return {
        "inputs": {"dest": dest_key, "fob": fob, "batches": batches, "mode": mode,
                   "purchase": purchase, "vat_rate": vat, "refund_rate": refund_rate,
                   "accumulable": accumulable, "imported": imported,
                   "hs_in": hs_in, "hs_out": hs_out, "mfn": mfn, "pref": pref},
        "dest": {"key": dest_key, "agreement": dest["agreement"], "cert": dest["cert"],
                 "note": dest["note"], "mfn": mfn, "pref": pref, "applied": applied,
                 "can_pref": can_pref, "reason": tariff_reason},
        "refund": {"mode": mode, "per_batch": round(refund_batch, 2),
                   "year": round(refund_year, 2), "expr": refund_expr,
                   "not_deductible": round(not_deductible, 2), "note": refund_note},
        "origin": {"rvc": round(rvc, 1), "threshold": RVC_THRESHOLD, "vnm": round(vnm, 2),
                   "cth": cth, "hs_in": hs_in, "hs_out": hs_out,
                   "ok": origin_ok, "reason": origin_reason},
        "tariff": {"saving_batch": round(saving_batch, 2), "saving_year": round(saving_year, 2),
                   "mfn": mfn, "applied": applied},
        "total": {"refund_year": round(refund_year, 2), "tariff_year": round(saving_year, 2),
                  "sum_year": round(total_year, 2), "scale": round(export_scale, 2),
                  "yield_pct": round(yield_pct, 2)},
        "table": table,
        "checklist": EXPORT_CHECKLIST,
        "risks": risks,
        "clauses": clauses,
        "notes": [
            "退税率按商品编码确定，本页默认 13%，演示咖啡烘焙品按此口径估算。",
            "目的国 MFN / 协定税率为演示参数，实际以对方海关税则为准。",
            "免抵退的「应退税额」是上限，最终以期末留抵税额为准。",
        ],
    }
