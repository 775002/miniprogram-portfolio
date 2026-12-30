# -*- coding: utf-8 -*-
"""单一窗口对接（Mock）：按真实接口形态预留，返回可追踪的仿真回执号。

真实对接时只需替换 submit() 的实现（报文签名、企业备案号、申报单号回填），
工作流与前端展示的回执字段保持不变。
"""

import hashlib
import time
from datetime import datetime


class SingleWindow:
    channel = "mock"

    def submit(self, flow_id, snapshot=None, actor=""):
        """提交申报并返回回执号；同一流程重复提交会得到不同回执（模拟重报）。"""
        snap = snapshot or {}
        raw = "|".join([
            str(flow_id), str(snap.get("company", "")), str(snap.get("plan", "")),
            str(actor), str(time.time()),
        ])
        tail = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:4].upper()
        no = "HN" + datetime.now().strftime("%Y%m%d%H%M%S") + tail
        return {"no": no, "status": "已受理", "channel": self.channel}


singlewindow = SingleWindow()
