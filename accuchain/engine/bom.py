# -*- coding: utf-8 -*-
"""BOM 导入：把企业真实的 .xlsx 物料清单解析成建模表单能吃的三列文本。

真实企业档案动辄三五十行料件，手工录入既慢又容易错行；
这里做三件事：找表头、认列、判产地，剩下的交给原有建模流程。
"""

import csv
import io
import re

NAME_KEYS = ("物料名称", "料件名称", "原材料名称", "品名", "名称", "物料", "料件", "原材料", "部件", "组件")
AMT_KEYS = ("金额", "总额", "价值", "成本", "合计金额", "金额万元", "货值")
QTY_KEYS = ("数量", "用量", "件数")
PRICE_KEYS = ("单价", "价格", "单位成本")
ORIGIN_KEYS = ("产地", "来源", "类型", "属性", "供应地", "是否进口", "进口/境内")

IMPORT_WORDS = ("进口", "境外", "海外", "保税", "外购", "国外", "进口料件")
SELF_WORDS = ("海南自产", "自产", "本地", "岛内", "自制", "自产自销")


def _num(v):
    if v is None:
        return None
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).strip().replace(",", "").replace("，", "")
    s = re.sub(r"[^\d.\-]", "", s)
    if s in ("", "-", "."):
        return None
    try:
        return float(s)
    except ValueError:
        return None


def _origin(v):
    s = str(v or "").strip()
    if any(w in s for w in IMPORT_WORDS):
        return "进口"
    if any(w in s for w in SELF_WORDS):
        return "海南自产"
    return "境内"


def _is_wan(header):
    h = str(header or "")
    if "万元" in h:
        return True
    if "元" in h and "万元" not in h:
        return False
    return None


def _clean_name(v):
    s = str(v or "").strip()
    s = re.sub(r"^\d+[.、)\s]+", "", s)
    return s[:40]


def _pick(header_row, keys):
    for i, cell in enumerate(header_row):
        h = str(cell or "").strip()
        if any(k == h or k in h for k in keys):
            return i
    return None


def _table(rows):
    """在表头候选行里找最像表头的一行：命中关键词最多者。"""
    best, best_i, best_hits = None, -1, 0
    for i, row in enumerate(rows[:12]):
        cells = [str(c or "").strip() for c in row]
        hits = sum(1 for c in cells if any(k in c for k in NAME_KEYS + AMT_KEYS + QTY_KEYS + ORIGIN_KEYS))
        if hits > best_hits:
            best, best_i, best_hits = cells, i, hits
    if best_hits < 2:
        return None, -1
    return best, best_i


def parse_rows(rows, sheet_name=""):
    header, hi = _table(rows)
    if header is None:
        return {"error": "没找到表头：前 12 行里应有一行包含「名称 / 金额 / 产地」等字段"}
    ci_name = _pick(header, NAME_KEYS)
    ci_amt = _pick(header, AMT_KEYS)
    ci_qty = _pick(header, QTY_KEYS)
    ci_price = _pick(header, PRICE_KEYS)
    ci_org = _pick(header, ORIGIN_KEYS)
    if ci_name is None:
        return {"error": "缺少物料名称列"}
    if ci_amt is None and not (ci_qty is not None and ci_price is not None):
        return {"error": "缺少金额列（或同时提供数量与单价列）"}

    unit_wan = _is_wan(header[ci_amt]) if ci_amt is not None else None
    parsed, skipped = [], []
    for r in rows[hi + 1:]:
        cells = list(r) + [None] * 8
        name = _clean_name(cells[ci_name])
        if not name or name in ("合计", "小计", "总计", "备注"):
            continue
        if any(k in name for k in ("合计", "小计", "总计")):
            continue
        amt = _num(cells[ci_amt]) if ci_amt is not None else None
        if amt is None and ci_qty is not None and ci_price is not None:
            q, p = _num(cells[ci_qty]), _num(cells[ci_price])
            if q is not None and p is not None:
                amt = q * p
        if amt is None:
            skipped.append(name)
            continue
        parsed.append({"name": name, "amount": round(amt, 4),
                       "origin": _origin(cells[ci_org]) if ci_org is not None else "境内",
                       "raw": cells})
    if not parsed:
        return {"error": "表头认出来了，但没有解析到有效数据行"}

    # 单位推断：表头没写单位、数值又普遍偏大，按“元”折成“万元”
    nums = sorted(p["amount"] for p in parsed)
    med = nums[len(nums) // 2]
    scaled = False
    if unit_wan is False or (unit_wan is None and med > 5000):
        for p in parsed:
            p["amount"] = round(p["amount"] / 10000.0, 4)
        scaled = True

    lines = [f"{p['name']}, {p['amount']:g}, {p['origin']}" for p in parsed]
    total = lambda o: round(sum(p["amount"] for p in parsed if p["origin"] == o), 2)  # noqa: E731
    return {
        "sheet": sheet_name,
        "header": [h for h in header if str(h or "").strip()],
        "columns": {"name": ci_name, "amount": ci_amt, "qty": ci_qty,
                    "price": ci_price, "origin": ci_org},
        "rows": [{k: p[k] for k in ("name", "amount", "origin")} for p in parsed],
        "lines": lines,
        "text": "\n".join(lines),
        "summary": {"count": len(parsed), "imported": total("进口"),
                    "domestic": total("境内"), "self_produced": total("海南自产"),
                    "skipped": len(skipped)},
        "scaled": "已按「元 → 万元」换算" if scaled else "按表内单位直接取数",
        "warnings": ([f"跳过 {len(skipped)} 行：{'、'.join(skipped[:3])}"] if skipped else []),
    }


def parse_xlsx(data, filename="bom.xlsx"):
    try:
        import openpyxl
    except ImportError:
        import os
        import sys
        sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(
            os.path.abspath(__file__))), "_vendor"))
        try:
            import openpyxl  # type: ignore
        except ImportError:
            return {"error": "服务端缺少 openpyxl，无法解析 Excel；可直接粘贴 CSV 文本"}
    if str(filename).lower().endswith(".csv"):
        text = data.decode("utf-8-sig", "ignore") if isinstance(data, bytes) else str(data)
        rows = list(csv.reader(io.StringIO(text)))
        return parse_rows(rows, "CSV")
    try:
        wb = openpyxl.load_workbook(io.BytesIO(data), read_only=True, data_only=True)
    except Exception as e:  # noqa: BLE001
        return {"error": f"文件打不开（只支持 .xlsx）：{e}"}
    best = None
    for ws in wb.worksheets:
        rows = [list(r) for r in ws.iter_rows(values_only=True)]
        out = parse_rows(rows, ws.title)
        if "error" not in out:
            out["sheets"] = [w.title for w in wb.worksheets]
            return out
        best = best or out
    return best or {"error": "工作簿是空的"}
