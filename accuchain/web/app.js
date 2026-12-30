/* 增值链 AccuChain · 演示前端（零依赖） */
const S = { d: null, tab: "graph", traceKey: "rate", clauseId: "P-02", searchResults: [],
  chat: [], docs: [], agentStatus: null, busy: false,
  orch: null, orchBusy: false, cases: [],
  flows: [], flow: null, flowBusy: false, evalr: null, l5: null, l5Busy: false,
  qa: null, qaBusy: false, qaOpen: null, qaOpenTimer: null,
  offlineDemo: false,
  netOffline: false,
  llmDown: false, localDeclined: false, askOpen: false, tour: false, tourTimer: null,
  modeling: null, modelingBusy: false, modelingDraft: null,
  exportRes: null, exportBusy: false, exportOpts: null, exportStamp: "",
  tasks: [], task: null, archives: [], policy: null, policyBusy: false, taskBusy: false,
  guide: { open: false, step: 0, log: [], answers: {}, done: false, flow: 0 }, guideDraft: null,
  goal: "", wanTeD: 25, readonly: false };
try { S.readonly = sessionStorage.getItem("accu_readonly") === "1"; } catch (e) { /* 忽略 */ }

const DISCLAIMER = `<div class="hint" style="margin:14px 0 4px;line-height:1.7">
  ⓘ 测算基于企业申报数据与海关总署 2025 年第 158 号公告口径，属决策辅助结果，不构成海关审定结论；正式申报以主管海关认定为准。</div>`;

const META = {
  graph: ["01 / 建模", "把一条链，画成可计算的图"],
  dash: ["02 / 测算", "增值率仪表盘"],
  plans: ["03 / 组链", "三套方案，三种取舍"],
  alloc: ["04 / 分配", "把“谁贡献大”变成公式"],
  docs: ["05 / 取证", "能不能报得上，看这一页"],
  trace: ["06 / 溯源", "每个数字，都能点回原文"],
  agent: ["07 / 智能体", "它自己决定调哪个工具"],
  orchestra: ["08 / 多智能体", "提案 → 质疑 → 修正，三方留痕"],
  flow: ["09 / 流程", "签字才提交，回执可追踪"],
  selfevo: ["10 / 自进化", "会审之后，它自己沉淀，也自己改"],
  export: ["11 / 出海", "出口退税与 RCEP 原产地"],
};

const $ = (id) => document.getElementById(id);
const f = (n, d = 1) => {
  const v = Number(n);
  if (!isFinite(v)) return "—";
  return (Math.round(v * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d).replace(/\.0+$/, "");
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/* 会话失效统一处理：先把正在填的建档表单存成草稿，再回登录页 */
let authRedirecting = false;
const rawFetch = window.fetch.bind(window);
window.fetch = (input, init) => rawFetch(input, init).then((resp) => {
  if (resp.status === 401 && !authRedirecting) {
    authRedirecting = true;
    try {
      if (document.querySelector(".mform")) {
        localStorage.setItem("accu_draft", JSON.stringify(readModelingForm()));
      }
    } catch (err) { /* 忽略 */ }
    location.href = "/login";
  }
  return resp;
});

/* 设备网络断开/恢复：先询问，用户确认后才切到本地模式 */
async function syncNetStatus() {
  const off = navigator.onLine === false;
  if (!off) {
    const wasLocal = S.netOffline || S.llmDown;
    S.netOffline = false;
    S.llmDown = false;
    S.localDeclined = false;
    if (wasLocal) {
      toast("网络已恢复，已退出本地模式，下一条问答会重试在线大模型");
      if (S.tab === "agent") render();
    }
    return;
  }
  if (S.netOffline || S.offlineDemo) {
    toast("网络已离线，当前保持本地模式");
    return;
  }
  if (S.localDeclined) return;
  if (S.tab !== "agent") {
    toast("网络已离线，进入问答时可按提示切换本地模式");
    return;
  }
  const ok = await askSwitchLocal(
    "当前网络已断开，在线大模型不可用。是否切换到本地离线模式？" +
    "切换后数字仍由规则引擎计算，结果不变，回答措辞可能更简洁。");
  if (ok) {
    S.netOffline = true;
    toast("已切换本地离线模式");
  } else {
    S.localDeclined = true;
    toast("已保持在线模式");
  }
  if (S.tab === "agent") render();
}
window.addEventListener("offline", syncNetStatus);
window.addEventListener("online", syncNetStatus);

/* 自动巡演：展台无人值守时每 12 秒翻一页，任何手动导航都会停止 */
function stopTour() {
  if (S.tourTimer) { clearInterval(S.tourTimer); S.tourTimer = null; }
  if (S.tour) {
    S.tour = false;
    const b = document.getElementById("tourBtn");
    if (b) b.textContent = "自动巡演";
  }
}

/** 转义后把 [text](url) 替换成 <a target="_blank">。agent 回复里带的政策条款链接。 */
const formatChat = (s) => esc(s).replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
  (_m, text, url) => `<a href="${url}" target="_blank" rel="noopener" class="chat-link">${text}</a>`);

/** 只读模式：所有写操作统一在这里拦截，避免漏掉按钮。 */
function roBlocked() {
  if (!S.readonly) return false;
  toast("只读模式：写操作已禁用，可在左侧关闭只读");
  return true;
}

/* ------------------------------------------------------------ gauge */
const pol = (cx, cy, r, deg) => {
  const t = (deg * Math.PI) / 180;
  return { x: cx + r * Math.cos(t), y: cy - r * Math.sin(t) };
};
const angleOf = (pct) => 180 - Math.min(Math.max(pct, 0), 50) / 50 * 180;
function arcPath(cx, cy, r, a0, a1) {
  const p0 = pol(cx, cy, r, a0), p1 = pol(cx, cy, r, a1);
  const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
  return `M ${p0.x.toFixed(2)} ${p0.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
}
function gauge(ratePct, qualified) {
  const cx = 150, cy = 152, r = 116;
  const color = qualified ? "var(--green)" : "var(--red)";
  const end = pol(cx, cy, r, angleOf(ratePct));
  return `<svg width="300" height="176" viewBox="0 0 300 176">
    <path d="${arcPath(cx, cy, r, 180, 72)}" fill="none" stroke="#ecd9cd" stroke-width="13" stroke-linecap="round"/>
    <path d="${arcPath(cx, cy, r, 72, 0)}" fill="none" stroke="#d9e8df" stroke-width="13" stroke-linecap="round"/>
    <path d="${arcPath(cx, cy, r, 180, angleOf(ratePct))}" fill="none" stroke="${color}" stroke-width="13" stroke-linecap="round"/>
    <line x1="${pol(cx, cy, r - 15, 72).x}" y1="${pol(cx, cy, r - 15, 72).y}"
          x2="${pol(cx, cy, r + 9, 72).x}" y2="${pol(cx, cy, r + 9, 72).y}"
          stroke="#0b1f33" stroke-width="2"/>
    <circle cx="${end.x}" cy="${end.y}" r="6" fill="${color}" stroke="#fff" stroke-width="2"/>
    <text x="${pol(cx, cy, r - 26, 72).x - 4}" y="${pol(cx, cy, r - 26, 72).y - 6}"
          text-anchor="middle" font-size="9" fill="#6b7a88">30%</text>
    <text x="${cx - r}" y="${cy + 18}" text-anchor="middle" font-size="9" fill="#6b7a88">0</text>
    <text x="${cx + r}" y="${cy + 18}" text-anchor="middle" font-size="9" fill="#6b7a88">50%</text>
  </svg>`;
}

/* ------------------------------------------------------------ modeling form */
const MODEL_SAMPLE = {
  company: "海南椰丰食品有限公司",
  upstreams: "配套工厂A, 已备案, 100\n配套工厂B, 已备案, 100",
  company_reg: "已备案",
  company_cap: "100",
  upstream_va: "8",
  outsourced: "5",
  region: "RCEP东盟",
  price: "150",
  tariff: "8",
  bom: "越南咖啡生豆, 100, 进口\n白砂糖与辅料, 20, 境内\n海南自产椰浆粉, 10, 海南自产",
  processes: "烘焙, 18\n研磨, 8\n挂耳封装, 14",
};

function modelingResultHTML() {
  const r = S.modeling;
  if (!r || r.error) return "";
  const p = r.profile;
  const topo = r.topology.nodes.map((n) => {
    const cls = n.type === "process" ? "proc" : (n.type === "product" ? "prod" : "mat");
    const val = n.type === "process" ? `<small>+${f(n.value)}万</small>` : "";
    return `<span class="mnode ${cls}">${esc(n.name)}${val}<i>${esc(n.sub)}</i></span>`;
  }).join('<span class="marrow">→</span>');
  const est = r.estimate
    ? `<div class="trace-formula" style="background:#f7f4ec;color:#0b1f33">${esc(r.estimate.expr)} = ${f(r.estimate.rate_pct, 2)}%
         <span class="badge ${r.estimate.qualified ? "ok" : "bad"}" style="margin-left:8px">${r.estimate.qualified ? "估算达标" : "估算不达标"}</span></div>
       <div class="hint" style="margin-top:6px">简化口径仿真估算，正式测算以 02 页规则引擎为准</div>`
    : `<div class="hint">未填写内销价格，跳过增值率估算</div>`;
  const warns = (r.warnings || []).map((w) => `<div class="hint" style="color:#b23b2e">⚠ ${esc(w)}</div>`).join("");
  return `<div class="card section-gap">
    <div class="card-title"><b>企业基础档案</b>　${esc(r.agent)} · 耗时 ${r.ms}ms · 存证 <code>${r.proof}</code></div>
    <table class="tbl">
      <tbody>
        <tr><td class="name">档案编号</td><td><b>${esc(p.archive_id)}</b></td><td class="name">政策版本</td><td>${esc(p.policy_version)}</td></tr>
        <tr><td class="name">企业名称</td><td>${esc(p.company)}</td><td class="name">目标市场</td><td>${esc(p.region)}</td></tr>
        <tr><td class="name">上游配套</td><td>${p.upstreams.length ? esc(p.upstreams.join("、")) : "—"}</td>
            <td class="name">料件 / 工序</td><td>${p.materials} 项 / ${p.processes} 道</td></tr>
        <tr><td class="name">进口料件</td><td>${f(p.imported)} 万</td><td class="name">境内采购</td><td>${f(p.domestic)} 万（自产 ${f(p.self_produced)} 可扣）</td></tr>
        <tr><td class="name">工序增值</td><td>+${f(p.added)} 万</td><td class="name">区域提示</td><td>${esc(p.region_note)}</td></tr>
      </tbody>
    </table>
    <div class="card-title" style="margin-top:12px"><b>产业链拓扑</b></div>
    <div class="mtopo">${topo}</div>
    ${est}${warns}
  </div>`;
}

function upstreamsText(v) {
  // 后端可能给字符串（一行一家）也可能给数组（多家），统一成“一行一家”
  if (Array.isArray(v)) {
    return v.map((u) => {
      if (u && typeof u === "object") {
        return [u.name, u.status || u.reg || u.company_reg || "", u.va || u.value || u.amount || ""]
          .filter((x) => x !== "" && x != null).join(", ");
      }
      return String(u);
    }).join("\n");
  }
  let t = String(v || "");
  // 历史草稿可能把多家拼成一行（"…100配套工厂B…"），在数字与中文交界处补换行
  if (!t.includes("\n") && /\d{2}\s*[\u4e00-\u9fa5]{2}/.test(t)) {
    // 只在“两位数金额 + 中文名称”的接缝处断行，避免把“2号工厂”这种名字拆开
    t = t.replace(/(?<=\d{2})\s*(?=[\u4e00-\u9fa5]{2})/g, "\n");
  }
  return t;
}

function viewModelingForm() {
  const dr = S.modelingDraft || {};
  const custom = !!(S.modeling && S.modeling.graph);
  const regions = ["RCEP东盟", "欧盟", "北美", "中东"];
  const curRegion = dr.region || "RCEP东盟";
  const regionCustom = !regions.includes(curRegion);
  return `<div class="card">
    <div class="card-title"><b>企业建模录入</b>　边填边算：下方图谱 / 采购构成 / 准入校验随输入实时同步</div>
    <div class="mform">
      <label>企业名称<input id="mCompany" value="${esc(dr.company || "")}" placeholder="如：海南椰丰食品有限公司"></label>
      <label class="mfull">上游配套企业（每行一家：名称, 备案状态, 年增值万元）<textarea id="mUpstreams" rows="2" placeholder="配套工厂B, 已备案, 100">${esc(upstreamsText(dr.upstreams))}</textarea></label>
      <label>链主备案状态<select id="mReg">
        ${["待核", "已备案", "未备案"].map((r) => `<option ${(dr.company_reg || "待核") === r ? "selected" : ""}>${r}</option>`).join("")}
      </select></label>
      <label>链主产能覆盖率（%）<input id="mCap" value="${esc(dr.company_cap || "")}" placeholder="100"></label>
      <label>上游已备案增值（万元）<input id="mUpVa" value="${esc(dr.upstream_va || "")}" placeholder="8"></label>
      <label>岛外代工金额（万元）<input id="mOut" value="${esc(dr.outsourced || "")}" placeholder="5"></label>
      <label>目标市场<select id="mRegionSel">
        ${regions.map((r) => `<option value="${esc(r)}" ${!regionCustom && curRegion === r ? "selected" : ""}>${esc(r)}</option>`).join("")}
        <option value="__custom" ${regionCustom ? "selected" : ""}>自定义（手动输入）</option>
      </select>
      <input id="mRegion" value="${esc(regionCustom ? curRegion : "")}" placeholder="输入国家或地区，如：越南、沙特" style="${regionCustom ? "" : "display:none"}"></label>
      <label>预计内销价（万元/批）<input id="mPrice" value="${esc(dr.price || "")}" placeholder="150"></label>
      <label>进口关税率（%）<input id="mTariff" value="${esc(dr.tariff_pct || "")}" placeholder="8（留空按 8%）"></label>
      <label class="mfull"><span class="lbl-row">物料 BOM 清单（每行：名称, 金额万元, 进口/境内/海南自产）
        <button type="button" class="chip" id="bomImport" title="解析 .xlsx 的物料名称、金额、产地三列，自动换算成万元">导入 Excel</button>
        <span class="hint" id="bomHint">${esc(S.bomNote || "")}</span></span>
        <textarea id="mBom" rows="3" placeholder="留空则按企业名称自动匹配行业模板，例如：生鲜乳, 120, 境内">${esc(dr.bom || "")}</textarea>
        <input type="file" id="bomFile" accept=".xlsx,.csv" hidden></label>
      <label class="mfull">各工序增值（每行：工序名, 增值额万元）<textarea id="mProc" rows="3" placeholder="留空则按企业名称自动匹配行业模板，例如：巴氏杀菌, 18">${esc(dr.processes || "")}</textarea></label>
    </div>
    <div class="hint" style="margin-top:8px">不知道填什么？点右下角「AI 建档引导」，对话几轮自动填好；手工填写优先。</div>
    <div class="hint" style="margin-top:6px;color:#8a6d3b">演示说明：默认档案为仿真脱敏样本（企业名、金额、工序均为示例）；计算口径依据海关总署公告 2025 年第 158 号，正式申报请替换为企业真实档案。</div>
    <div style="display:flex;gap:10px;margin-top:10px;flex-wrap:wrap">
      <button class="btn line" id="modelFill">填入演示样例</button>
      <button class="btn hi" id="modelSubmit" ${S.modelingBusy || S.readonly ? "disabled" : ""}>${S.readonly ? "只读模式" : (S.modelingBusy ? "解析中…" : "提交并测算")}</button>
      ${custom ? `<button class="btn line" id="modelReset">清除本次录入，回到演示基线</button>` : ""}
      <span class="hint" style="align-self:center">${S.modelingLive ? "已实时同步" : "输入后自动预览，点「提交并测算」生成正式档案"}</span>
    </div>
  </div>`;
}

async function onBomFile(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  // 注意：不能把变量命名成 f，f 是全局的数值格式化函数
  const btn = $("bomImport"), hint = $("bomHint");
  if (btn) { btn.disabled = true; btn.textContent = "解析中…"; }
  try {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    const r = await fetch("/api/bom/xlsx", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: file.name, data: btoa(bin) }),
    });
    const d = await r.json();
    if (d.error) throw new Error(d.error);
    const ta = $("mBom");
    if (ta) ta.value = d.text || "";
    const sm = d.summary || {};
    S.bomNote = `已读 ${esc(d.sheet || "")}：${sm.count} 行 · 进口 ${f(sm.imported)} 万 · 境内 ${f(sm.domestic)} 万 · 自产 ${f(sm.self_produced)} 万 · ${esc(d.scaled || "")}`;
    if (hint) hint.innerHTML = S.bomNote;
    toast(`BOM 导入 ${sm.count} 行（${file.name}）`);
    ta.dispatchEvent(new Event("input", { bubbles: true }));
    scheduleLiveModeling();
  } catch (err) {
    toast("导入失败：" + err.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "导入 Excel"; }
    e.target.value = "";
  }
}

function fillModelingSample() {
  $("mCompany").value = MODEL_SAMPLE.company;
  $("mUpstreams").value = upstreamsText(MODEL_SAMPLE.upstreams);
  $("mReg").value = MODEL_SAMPLE.company_reg;
  $("mCap").value = MODEL_SAMPLE.company_cap;
  $("mUpVa").value = MODEL_SAMPLE.upstream_va;
  $("mOut").value = MODEL_SAMPLE.outsourced;
  const sel = $("mRegionSel");
  if (sel) sel.value = MODEL_SAMPLE.region;
  $("mRegion").value = "";
  $("mRegion").style.display = "none";
  $("mPrice").value = MODEL_SAMPLE.price;
  $("mTariff").value = MODEL_SAMPLE.tariff;
  $("mBom").value = MODEL_SAMPLE.bom;
  $("mProc").value = MODEL_SAMPLE.processes;
  scheduleLiveModeling();   // 手动触发预览，让图谱/采购立即刷新
  toast("已填入演示样例，图谱/采购已同步更新");
}

/* 把建模结果还原成测算内核可消费的 profile（02–05 页共用同一份输入） */
function modelingProfile(d) {
  const p = d.profile || {}, g = d.graph || {};
  return {
    company: p.company, product_name: p.company, region: p.region,
    imported: p.imported, price: p.price, tariff_rate: p.tariff_rate,
    processes: (g.nodes || []).filter((n) => n.type === "process")
      .map((n) => ({ name: n.name, value_add: n.value })),
    firms: (g.firms || []).map((f) => ({ name: f.name, role: f.role,
      registered: f.registered, capacity: f.capacity || 1 })),
    domestic_items: (g.domestic_items || []).map((x) => ({
      name: x.name, amount: x.amount, self_produced: x.self_produced || 0 })),
    self_produced_total: p.self_produced,
    upstream_value_add: p.upstream_value_add,
    outsourced_amount: p.outsourced_amount,
  };
}

/* —— 跨窗口实时联动：任一窗口改档案，其他窗口立即同口径重算 —— */
let __syncBC = null;
try { __syncBC = new BroadcastChannel("accu_sync"); } catch (e) { __syncBC = null; }
let __applyingPeer = false, __lastSig = "";
function syncBroadcast(profile, planKey) {
  if (__applyingPeer || !__syncBC || !profile) return;
  let sig = "";
  try { sig = JSON.stringify(profile); } catch (e) { return; }
  if (sig === __lastSig) return;          // 同一份档案不重复广播
  __lastSig = sig;
  try { __syncBC.postMessage({ t: Date.now(), profile, planKey: planKey || null }); } catch (e) {}
}
if (__syncBC) {
  __syncBC.onmessage = (ev) => {
    const m = ev.data || {};
    if (!m.profile || __applyingPeer) return;
    __applyingPeer = true;
    loadStateWithProfile(m.profile, m.planKey)
      .then(() => { try { render(); } catch (e) {} })
      .catch(() => {})
      .finally(() => { setTimeout(() => { __applyingPeer = false; }, 60); });
  };
}

async function loadStateWithProfile(profile, planKey) {
  const r = profile
    ? await fetch("/api/state", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profile, plan: planKey || undefined }),
    })
    : await fetch(planKey ? `/api/state?plan=${encodeURIComponent(planKey)}` : "/api/state");
  const d = await r.json();
  if (d.error) throw new Error(d.error);
  S.d = d;
  if (!S.d.traces.find((x) => x.key === S.traceKey)) S.traceKey = "rate";
  syncBroadcast(profile, planKey);
  return d;
}

function currentCompany() {
  const p = (S.modeling && S.modeling.profile) || {};
  return p.company || "";
}

function defaultGoal() {
  const c = currentCompany();
  return c ? `${c} 这批货，能否加工增值免关税？该走哪套方案？` : "这批货物能否加工增值免关税？该走哪套方案？";
}

function chatHint() {
  const c = currentCompany();
  return c ? `问：${c} 这批货能不能免关税？还缺哪些单证？` : "问：这批货能不能免关税？还缺哪些单证？";
}

function readModelingForm() {
  const v = (id) => { const el = $(id); return el ? el.value.trim() : ""; };
  const sel = $("mRegionSel");
  const region = sel ? (sel.value === "__custom" ? v("mRegion") : sel.value) : v("mRegion");
  return {
    company: v("mCompany"), upstreams: v("mUpstreams"), region,
    company_reg: v("mReg"), company_cap: v("mCap"),
    upstream_va: v("mUpVa"), outsourced: v("mOut"),
    price: v("mPrice"), tariff_pct: v("mTariff"), bom: v("mBom"), processes: v("mProc"),
  };
}

async function submitModeling() {
  if (roBlocked()) return;
  if (S.modelingBusy) return;
  const payload = readModelingForm();
  if (!payload.company) { toast("请至少填写企业名称"); return; }
  S.modelingDraft = payload;
  S.modelingBusy = true;
  render();
  let ok = false;
  try {
    const r = await fetch("/api/modeling", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = await r.json();
    if (d.error) throw new Error(d.error);
    S.modeling = d;
    try { localStorage.setItem("accu_modeling", JSON.stringify({ draft: payload, result: d })); } catch (err) { /* 隐私模式忽略 */ }
    try { await loadStateWithProfile(modelingProfile(d)); } catch (err) { /* 测算同步失败不阻断建模展示 */ }
    ok = true;
    toast(`建模完成：档案 ${d.profile.archive_id}，02–05 已按本次录入重算`);
  } catch (e) {
    toast("建模失败：" + e.message);
  } finally {
    S.modelingBusy = false;
    render();
    // 建档完成 → 自动带评委进入下一步（仅当引导流程处于第 1 步）
    if (ok && S.guide.flow === 1) {
      guideFlowGo(2);
      toast("建档完成 · 已带你到 02 增值率仪表盘");
    }
  }
}

/* ------------------------------------------------------------ AI 建档引导：对话填表，不靠手册 */
const GUIDE_TPL = {
  coffee: { mat: "越南咖啡生豆", aux: "白砂糖与包装", auxAmt: 20, selfName: "椰浆粉",
    proc: [["烘焙", 18], ["研磨", 8], ["挂耳封装", 14]] },
  dairy: { mat: "新西兰生鲜乳", aux: "包装材料", auxAmt: 15, selfName: "椰浆粉",
    proc: [["收奶检测", 6], ["巴氏杀菌", 18], ["灌装", 12]] },
  seafood: { mat: "越南冻虾", aux: "调味辅料", auxAmt: 12, selfName: "香料",
    proc: [["解冻分拣", 8], ["蒸煮调味", 15], ["速冻包装", 12]] },
  fruit: { mat: "泰国鲜果", aux: "包装材料", auxAmt: 10, selfName: "果浆",
    proc: [["清洗分级", 6], ["榨汁调配", 16], ["灌装", 10]] },
  fertilizer: { mat: "进口氯化钾", aux: "包膜与包装", auxAmt: 18, selfName: "有机质",
    proc: [["配料混配", 14], ["造粒烘干", 12], ["筛分包装", 8]] },
  pharma: { mat: "进口原料药", aux: "包材与辅料", auxAmt: 25, selfName: "黎药提取物",
    proc: [["提取纯化", 16], ["配制", 14], ["灌装包装", 10]] },
  jewelry: { mat: "进口裸石与贵金属", aux: "镶嵌辅料", auxAmt: 30, selfName: "珍珠",
    proc: [["设计起版", 10], ["镶嵌打磨", 22], ["质检包装", 8]] },
  machinery: { mat: "进口核心部件", aux: "结构件与包装", auxAmt: 22, selfName: "本地铸件",
    proc: [["下料加工", 15], ["整机装配", 17], ["调试包装", 9]] },
  other: { mat: "进口原料", aux: "包装材料", auxAmt: 15, selfName: "本地辅料",
    proc: [["来料加工", 16], ["组装", 12], ["包装", 8]] },
};

/* 行业关键词 → 模板；没命中就用企业自己填的品类生成一套通用料件工序 */
const GUIDE_MATCH = [
  { k: ["咖啡", "烘焙", "生豆", "挂耳"], v: "coffee" },
  { k: ["乳", "奶", "奶粉", "酸奶", "冰淇淋"], v: "dairy" },
  { k: ["水产", "虾", "鱼", "蟹", "海鲜", "贝"], v: "seafood" },
  { k: ["果", "芒果", "荔枝", "椰子", "果汁", "水果"], v: "fruit" },
  { k: ["肥", "氯化钾", "复合肥", "有机肥", "尿素"], v: "fertilizer" },
  { k: ["药", "医", "保健", "疫苗", "器械", "生物"], v: "pharma" },
  { k: ["珠宝", "钻", "珍珠", "首饰", "宝石", "黄金"], v: "jewelry" },
  { k: ["机械", "装备", "电子", "汽车", "零件", "设备"], v: "machinery" },
];

function guideTemplate(key, label) {
  if (GUIDE_TPL[key]) return GUIDE_TPL[key];
  const name = String(label || "").replace(/[，,。;；:：\s]/g, "").slice(0, 12);
  if (!name) return GUIDE_TPL.other;
  return { mat: `进口${name}原料`, aux: `${name}包装材料`, auxAmt: 15,
    selfName: "本地辅料", proc: [["来料加工", 16], ["成型", 12], ["包装", 8]] };
}

function guideMatchProduct(text) {
  const t = String(text || "");
  const hit = GUIDE_MATCH.find((m) => m.k.some((k) => t.includes(k)));
  return hit ? hit.v : "";
}

/* 把自然语言里的数字捞出来，单位统一按“万” */
function guideCnNum(s) {
  const d = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
  const u = { 十: 10, 百: 100, 千: 1000 };
  let total = 0, sec = 0, num = 0;
  for (const ch of s) {
    if (d[ch] != null) num = d[ch];
    else if (u[ch]) { sec += (num || 1) * u[ch]; num = 0; }
    else if (ch === "万") { total += (sec + num) * 10000; sec = 0; num = 0; }
    else if (ch === "亿") { total = (total + sec + num) * 100000000; sec = 0; num = 0; }
  }
  return total + sec + num;
}

function guideParseAmount(text) {
  const t = String(text || "").replace(/[,，\s]/g, "");
  const m = t.match(/(\d+(?:\.\d+)?)/);
  if (m) {
    let v = parseFloat(m[1]);
    if (/亿/.test(t)) v *= 10000;
    else if (!/万/.test(t) && /元/.test(t)) v = v / 10000;
    return Math.round(v * 100) / 100;
  }
  if (/[一二两三四五六七八九十百千万亿]/.test(t)) {
    const raw = guideCnNum(t);
    const v = /万|亿/.test(t) ? raw / 10000 : raw;
    return Math.round(v * 100) / 100;
  }
  return null;
}

function guideParseChain(text) {
  const t = String(text || "");
  let upN = 0;
  let self = 0;
  const up = t.match(/([0-9一二两三四五])\s*家/);
  if (up) {
    const map = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5 };
    upN = map[up[1]] || parseInt(up[1], 10) || 0;
  } else if (/都有|没有|无上游|零/.test(t)) upN = 0;
  const sf = t.match(/自产\s*([0-9]+(?:\.[0-9]+)?)/);
  if (sf) self = parseFloat(sf[1]);
  else if (/自产/.test(t) && !/[0-9]/.test(t)) self = 10;
  return { upN: Math.min(upN, 5), self };
}

const GUIDE_STEPS = [
  { key: "company", ph: "输入企业名称，回车确认",
    ask: "先告诉我企业名称，直接输入，或者点下面的例子。",
    chips: [{ label: "海南一鹏食品有限公司", value: "海南一鹏食品有限公司" },
      { label: "洋浦绿源肥业有限公司", value: "洋浦绿源肥业有限公司" }] },
  { key: "product", ph: "也可以自己填，比如：肥料、塑料制品",
    ask: "主要加工什么？点一个行业，或者直接打字——没列出的品类我也能配。",
    chips: [{ label: "咖啡烘焙", value: "coffee" }, { label: "乳制品", value: "dairy" },
      { label: "水产品", value: "seafood" }, { label: "热带水果", value: "fruit" },
      { label: "肥料", value: "fertilizer" }, { label: "医药保健", value: "pharma" },
      { label: "珠宝首饰", value: "jewelry" }, { label: "装备制造", value: "machinery" }] },
  { key: "imported", ph: "输入年进口额，比如 150 万",
    ask: "进口原料一年大概多少钱？点下面，或直接输入金额。",
    chips: [{ label: "约 100 万", value: 100 }, { label: "约 120 万", value: 120 },
      { label: "约 200 万", value: 200 }] },
  { key: "price", ph: "输入内销价，比如 200 万",
    ask: "这批货内销价大概多少？也可以直接输入。",
    chips: [{ label: "150 万", value: 150 }, { label: "200 万", value: 200 },
      { label: "300 万", value: 300 }] },
  { key: "chain", ph: "如：2 家上游，自产 20 万",
    ask: "链上还有其他备案企业吗？点下面，或直接说几家、自产多少。",
    chips: [{ label: "1 家上游 + 自产 10 万", value: { upN: 1, self: 10 } },
      { label: "2 家上游", value: { upN: 2, self: 0 } },
      { label: "都没有", value: { upN: 0, self: 0 } }] },
];

function guideReset() {
  S.guide = { open: true, step: 0, log: [], answers: {}, done: false, flow: 0 };
  S.guideDraft = null;
  guidePush("ai", "我是建档引导助手。不用看手册，跟着点几下，我把 01 页的表直接填好。");
}

function guidePush(role, text) { S.guide.log.push({ role, text }); }

/* 全流程引导：每一步做完，自动把人带到下一步，评委不用记菜单 */
const FLOW_STEPS = [
  { tab: "graph", n: "第 1 步 · 建档", short: "建模", title: "把企业填成一张可算的图",
    say: "企业、料件、工序填完点「提交并测算」，下方图谱就是这条链。表已由 AI 填好，你确认后提交即可，提交完我自动带你去 02。",
    todo: "核对表单 → 提交并测算" },
  { tab: "dash", n: "第 2 步 · 测算", short: "测算", title: "先看增值率够不够 30%",
    say: "这一页只回答一个问题：增值率过不过线。指针落在绿区就免关税，点下面的数字还能追到条款原文。",
    todo: "看仪表盘 → 点一个数字看溯源" },
  { tab: "plans", n: "第 3 步 · 组链", short: "组链", title: "三套方案，选一套",
    say: "系统给出三套组链方案并标出推荐项。点方案卡片可以切换，右侧的代价与约束会同步变化。",
    todo: "点卡片对比 → 记下推荐方案" },
  { tab: "alloc", n: "第 4 步 · 分配", short: "分配", title: "省下的关税怎么分",
    say: "按 Shapley 值把红利分给链上企业，谁贡献大分得多；联盟底稿、公式和敏感区间都在这页。",
    todo: "看分配表 → 读一句结论" },
  { tab: "docs", n: "第 5 步 · 取证", short: "取证", title: "能不能报，看这一页",
    say: "单证缺哪份、归谁负责、对应哪条条款都写明；清单齐备后就能生成申报底稿。",
    todo: "看单证清单 → 生成申报底稿" },
  { tab: "export", n: "第 6 步 · 出口（可选）", short: "出口", title: "同一批货卖到海外，退多少、原产地够不够",
    say: "这是内销之外的第二条线：出口退税按离岸价 × 退税率算，再按 RCEP 原产地规则判断对方关税能不能免。数字全部跟着 01 页档案走，改售价或料件这里立刻变。",
    todo: "看三个大数字 → 切一次目的国" },
];

function guideFlowGo(n) {
  if (n < 1) n = 1;
  if (n > FLOW_STEPS.length) { guideFlowEnd(); return; }
  S.guide.flow = n;
  S.guide.open = true;
  S.tab = FLOW_STEPS[n - 1].tab;
  setHash(S.tab);
  render();
}

function guideFlowEnd() {
  S.guide.flow = 0;
  S.guide.open = false;
  try { sessionStorage.setItem("accu_guide_seen", "1"); } catch (err) { /* 忽略 */ }
  renderGuide(true);
  toast("流程走完了：06–11 页可继续看条款溯源、申报智能体、多智能体与出口线");
}

function guideFlowSync(tab) {
  const i = FLOW_STEPS.findIndex((t) => t.tab === tab);
  if (i >= 0) { S.guide.flow = i + 1; return; }
  S.guide.flow = 0;
  S.guide.open = false;
}

function guideDraft(a) {
  const t = guideTemplate(a.product, a.productLabel);
  const n = (a.chain && a.chain.upN) || 0;
  const self = (a.chain && a.chain.self) || 0;
  const bom = [`${t.mat}, ${a.imported}, 进口`, `${t.aux}, ${t.auxAmt}, 境内`];
  if (self) bom.push(`海南自产${t.selfName}, ${self}, 海南自产`);
  return {
    company: a.company,
    upstreams: Array.from({ length: n }, (_, i) => `配套工厂${String.fromCharCode(65 + i)}, 已备案, 100`).join("\n"),
    region: "RCEP东盟", company_reg: "已备案", company_cap: "100",
    upstream_va: n ? "8" : "0", outsourced: "0",
    price: String(a.price), bom: bom.join("\n"),
    processes: t.proc.map(([name, v]) => `${name}, ${v}`).join("\n"),
  };
}

function guideAnswer(label, value) {
  const st = GUIDE_STEPS[S.guide.step];
  if (!st) return;
  S.guide.answers[st.key] = value;
  if (st.key === "product" && !GUIDE_TPL[value]) S.guide.answers.productLabel = label;
  guidePush("me", label);
  S.guide.step += 1;
  if (S.guide.step >= GUIDE_STEPS.length) {
    S.guideDraft = guideDraft(S.guide.answers);
    S.guide.done = true;
    guidePush("ai", "信息够了，我按这些内容填好企业、料件、工序、内销价和上游关系。点下面按钮写进表单。");
  }
  renderGuide(true);
}

function guideFromInput() {
  const el = $("guideInput");
  const v = el ? el.value.trim() : "";
  if (!v) return;
  const st = GUIDE_STEPS[S.guide.step];
  if (!st) return;
  if (st.key === "product") {
    guideAnswer(v, guideMatchProduct(v) || v);
    return;
  }
  if (st.key === "imported" || st.key === "price") {
    const num = guideParseAmount(v);
    if (num == null || !(num > 0)) {
      guidePush("ai", "没听出金额，直接写个数就行，比如 150 万。");
      renderGuide(true);
      return;
    }
    guideAnswer(v, num);
    return;
  }
  if (st.key === "chain") { guideAnswer(v, guideParseChain(v)); return; }
  guideAnswer(v, v);
}

function applyGuideDraft(keepFlow) {
  if (!S.guideDraft) return;
  S.modelingDraft = S.guideDraft;
  S.guide.open = !!keepFlow;
  if (keepFlow) S.guide.flow = 1;
  try { sessionStorage.setItem("accu_guide_seen", "1"); } catch (err) { /* 忽略 */ }
  if (S.tab !== "graph") { S.tab = "graph"; setHash("graph"); }
  render();
  scheduleLiveModeling();
  toast(keepFlow ? "表单已填好：确认后点「提交并测算」，我自动带你到 02"
    : "已按对话填好建模表，02–05 页会随输入自动重算");
}

let guideLastHTML = "";
function renderGuide(force) {
  const root = $("guideRoot");
  if (!root) return;
  const g = S.guide;
  let html;
  if (!g.open) {
    html = `<button class="g-fab" id="guideFab">
        <span class="g-ava">AI</span>
        <span class="g-fab-t"><b>AI 建档引导</b><i>不用看手册 · 点几下填好表</i></span>
      </button>`;
  } else if (g.flow) {
    const i = g.flow - 1;
    const st = FLOW_STEPS[i];
    const next = FLOW_STEPS[i + 1];
    const last = i === FLOW_STEPS.length - 1;
    const dots = FLOW_STEPS.map((_, k) => `<i class="${k <= i ? "on" : ""}"></i>`).join("");
    html = `<div class="g-panel">
      <div class="g-head">
        <span class="g-ava">AI</span>
        <div class="g-title"><b>操作引导</b><i>跟着点，流程不会走错</i></div>
        <span class="g-prog">${g.flow}/${FLOW_STEPS.length}</span>
        <button class="g-x" id="guideFlowExit">×</button>
      </div>
      <div class="g-body" id="guideBody">
        <div class="g-msg ai"><b>${esc(st.n)}　${esc(st.title)}</b></div>
        <div class="g-msg ai">${esc(st.say)}</div>
        <div class="g-todo">本步要做：${esc(st.todo)}</div>
        <div class="g-dots">${dots}</div>
      </div>
      <div class="g-foot"><div class="g-done">
        <button class="btn hi" id="guideFlowNext">${last ? "完成流程" : `下一步：0${g.flow + 1} ${next.short}`}</button>
        ${i > 0 ? `<button class="btn line" id="guideFlowPrev">上一步</button>` : ""}
      </div></div>
    </div>`;
  } else {
    const st = g.done ? null : GUIDE_STEPS[g.step];
    const log = g.log.map((m) => `<div class="g-msg ${m.role}">${esc(m.text)}</div>`).join("");
    const q = st ? `<div class="g-msg ai">${esc(st.ask)}</div>` : "";
    const chips = st ? `<div class="g-chips">${st.chips.map((c, i) =>
      `<button class="g-chip" data-gchip="${i}">${esc(c.label)}</button>`).join("")}</div>` : "";
    const askRow = st
      ? `<div class="g-input"><input id="guideInput" placeholder="${esc(st.ph || "也可以直接输入")}" /><button class="btn hi" id="guideSend">发送</button></div>`
      : "";
    const done = g.done ? `<div class="g-done">
        <button class="btn hi" id="guideGoGraph">去 01 看已填表单</button>
        <button class="btn line" id="guideSubmit">直接生成档案</button>
        <button class="btn line" id="guideFlowStart">走完整个流程</button>
        <button class="btn line" id="guideGoExport">顺便算算出口退税</button>
        <button class="btn line" id="guideRestart">重新来一遍</button>
      </div>` : "";
    html = `<div class="g-panel">
      <div class="g-head">
        <span class="g-ava">AI</span>
        <div class="g-title"><b>AI 建档引导</b><i>对话填表，不影响其他模块</i></div>
        <span class="g-prog">已填 ${Math.min(g.step, GUIDE_STEPS.length)}/${GUIDE_STEPS.length}</span>
        <button class="g-x" id="guideClose">×</button>
      </div>
      <div class="g-body" id="guideBody">${log}${q}${chips}</div>
      <div class="g-foot">${askRow}${done}
        ${st ? `<button class="g-skip" id="guideFlowStart">跳过填表，直接看 6 步操作流程</button>` : ""}
        ${st ? `<button class="g-skip" id="guideSkip">跳过，直接填表</button>` : ""}
      </div>
    </div>`;
  }
  if (!force && html === guideLastHTML) return;
  root.innerHTML = html;
  guideLastHTML = html;
  const body = $("guideBody");
  if (body) body.scrollTop = body.scrollHeight;
  const inp = $("guideInput");
  if (inp) inp.focus();
  document.querySelectorAll("#nav button").forEach((b) => b.classList.remove("tour-focus"));
  if (g.open && g.flow) {
    const cur = FLOW_STEPS[g.flow - 1];
    const btn = cur && document.querySelector(`#nav button[data-tab="${cur.tab}"]`);
    if (btn) btn.classList.add("tour-focus");
  }
}


/* ------------------------------------------------------------ 任务链（政策解析/智能测算/历史任务） */
function citeOf(id) {
  const c = (S.d && S.d.all_clauses || []).find((x) => x.id === id);
  if (!c) return id;
  const src = c.source || "";
  let doc = "";
  if (src.includes("986")) doc = "986 号文";
  else {
    const m = src.match(/(\d{4}) 年第 (\d+) 号/);
    if (m) doc = m[2] + " 号公告";
  }
  return `${doc} ${c.no || ""}`.trim() || id;
}

function citeText(t) {
  return String(t || "").replace(/P-(\d{2})/g, (m, n) => citeOf("P-" + n));
}

function clauseTag(src) {
  const s = src || "";
  const m = s.match(/第[一二三四五六七八九十百]+条(（[一二三四五六七八九十]+）)?/);
  if (m) return m[0];
  const k = s.match(/(986 号文|158 号公告|\d{4} 年第 \d+ 号)/);
  return k ? k[0] : "条款";
}

function basisCard(p) {
  const b = p && p.basis;
  if (!b || !b.rows) return "";
  const cells = b.rows.map((r) => `<div class="basis-cell ${r.adopted ? "on" : ""}">
      <span class="bk">口径 ${esc(r.key)}${r.adopted ? " · 本稿采用" : ""}</span>
      <b class="${r.ok ? "bp-ok" : "bp-no"}">${f(r.rate, 2)}%</b>
      <div class="hint">${esc(r.hint)}</div>
    </div>`).join("");
  return `<div class="basis">
    <div class="basis-h"><b>口径论证：累计上游增值为什么只进分子</b>
      <span class="hint">${esc(b.clause || "")}</span></div>
    <div class="basis-grid">${cells}</div>
    <div class="hint" style="margin-top:9px">${esc(b.why)}</div>
    <div class="callout" style="margin-top:9px">${esc(b.note)}</div>
  </div>`;
}

function viewPolicyCard() {
  const p = S.policy;
  const body = !p
    ? `<div class="hint">点击下方按钮，政策解析 Agent 将检索条款库、提炼可执行规则，并对照合规 / 不合规场景。</div>`
    : `<div class="pol-rules">${p.rules.map((r) => `<div class="pol-rule">
        <span class="badge teal" title="内部主键 ${esc(r.id)}">${esc(clauseTag(r.source))}</span>
        <div><div class="pr-text">${esc(r.rule)}</div>
        <div class="hint">判定：${esc(r.threshold)} ｜ ${esc(r.source)}</div></div>
      </div>`).join("")}</div>
      <div class="pol-scenes">${p.scenarios.map((sc) => {
        const illegal = /不合规|违规/.test(sc.title);
        const tag = sc.ok ? "✓ 达标" : (illegal ? "✗ 不合规" : "· 未达标");
        return `<div class="pol-scene ${sc.ok ? "ok" : "bad"}">
        <b>${tag} · ${esc(sc.title)}</b>
        <div class="hint">${esc(sc.desc)}</div>
      </div>`;
      }).join("")}</div>
      <div class="callout" style="margin-top:10px"><b>政策摘要</b>　${esc(p.summary)}</div>
      ${basisCard(p)}`;
  return `<div class="card section-gap">
    <div class="card-title" style="display:flex;justify-content:space-between;align-items:center">
      <span><b>政策解析</b>　${p ? `${p.clause_count} 条条款 → ${p.rules.length} 条可执行规则` : "法规检索 · 规则提炼"}</span>
      <button class="btn gold" id="policyLoad" ${S.policyBusy ? "disabled" : ""}>${S.policyBusy ? "解析中…" : p ? "重新解析" : "读取政策"}</button>
    </div>
    ${body}
  </div>`;
}

function viewSmartCalc() {
  const opts = S.archives.map((a) =>
    `<option value="${esc(a.archive_id)}">${esc(a.company)}（${esc(a.archive_id)} · ${esc(a.created_at.slice(5, 16))}）</option>`).join("");
  const curAid = (S.modeling && S.modeling.profile && S.modeling.profile.archive_id) || "";
  const t = (S.task && (!curAid || S.task.archive_id === curAid)
    && (!S.d || !S.task.plan_key || S.task.plan_key === S.d.plan_key)) ? S.task : null;
  const result = !t ? "" : (() => {
    const r = t.result;
    const risks = r.risks.map((x) => `<div class="risk ${x.level}">
      <b>${x.level === "high" ? "高风险" : "关注"}</b> ${esc(citeText(x.text))}<span>${esc(citeText(x.advice))}</span></div>`).join("");
    return `<div class="task-result">
      <div class="tr-grid">
        <div class="tr-cell"><span>✅ 推荐产业链组合</span><b>${esc(r.recommend.key)} ${esc(r.recommend.name)}</b>
          <div class="hint">${esc(citeText(r.recommend.desc))}</div></div>
        <div class="tr-cell"><span>✅ 整体增值率</span><b style="color:${r.calc.qualified ? "var(--green)" : "var(--red)"}">${f(r.calc.rate_pct, 2)}%</b>
          <div class="hint">现状 ${f(r.base.rate_pct, 1)}% → ${r.calc.qualified ? "已达标" : "未达标"}（${r.calc.gap_pp > 0 ? "+" : ""}${f(r.calc.gap_pp, 2)} pp）</div></div>
        <div class="tr-cell"><span>✅ 关税减免预估</span><b>${f(r.duty.saving_batch)} 万 / 批 · 年 ${f(r.duty.saving_annual)} 万</b>
          <div class="hint">按进口料件关税率 ${r.duty.rate * 100}% 估算，年 ${r.duty.batches} 批</div></div>
      </div>
      <div class="tr-risks"><b>⚠ 风险提示</b>${risks}</div>
      <div style="display:flex;gap:8px;margin-top:12px">
        <button class="btn line" data-apply="${esc(t.plan_key)}" data-tab="alloc">查看收益分配</button>
        <button class="btn line" data-apply="${esc(t.plan_key)}" data-tab="docs">去生成申报底稿</button>
        <span class="hint" style="align-self:center">已存入历史任务 ${esc(t.id)}，可随时在 01 页重新打开</span>
      </div>
    </div>`;
  })();
  return `<div class="card section-gap">
    <div class="card-title"><b>智能测算</b>　选择企业档案，一键跑完「测算 + 组链 + 分配 + 风险」</div>
    <div class="mform" style="grid-template-columns:2fr 1fr">
      <label>企业档案<select id="taskArchive">${opts || `<option value="">（先在 01 页录入企业档案）</option>`}</select></label>
      <label>&nbsp;<button class="btn hi" id="taskRun" style="width:100%" ${S.taskBusy || !S.archives.length || S.readonly ? "disabled" : ""}>${S.readonly ? "只读模式" : (S.taskBusy ? "智能体运算中…" : "启动智能测算")}</button></label>
    </div>
    ${S.taskBusy ? `<div class="hint" style="margin-top:8px">增值测算 Agent 计算各厂增值率 → 组链优化 Agent 搜索组合 → 收益分配 Agent 预跑 Shapley → 风险扫描…</div>` : ""}
    ${result}
  </div>`;
}

function viewTaskList() {
  const rows = S.tasks.map((t) => `<tr>
      <td class="name">${esc(t.id)}</td><td>${esc(t.company)}</td><td>${esc(t.plan_key)}</td>
      <td style="color:${t.qualified ? "var(--green)" : "var(--red)"}">${f(t.rate_pct, 2)}%</td>
      <td>${esc(t.created_at.slice(5, 16))}</td>
      <td><button class="btn line" data-task="${esc(t.id)}">打开</button></td>
    </tr>`).join("");
  return `<div class="card section-gap">
    <div class="card-title"><b>历史任务</b>　${S.tasks.length} 条 · 完整流程已存证，可重新打开</div>
    ${rows ? `<table class="tbl"><thead><tr><th>任务号</th><th>企业</th><th>方案</th><th>增值率</th><th>时间</th><th></th></tr></thead><tbody>${rows}</tbody></table>`
      : `<div class="hint">暂无任务。录入企业档案后，到 03 页点「启动智能测算」即生成第一条。</div>`}
    ${S.archives.length ? `<div class="hint" style="margin-top:8px">已录入企业档案 ${S.archives.length} 个：${S.archives.slice(0, 3).map((a) => `<b>${esc(a.company || "—")}</b>（${esc(a.archive_id)}）`).join("、")} —— 到 03 页可选择并运行。</div>` : ""}
  </div>`;
}

async function loadTasks() {
  try {
    const r = await fetch("/api/tasks");
    if (r.ok) { S.tasks = (await r.json()).tasks || []; }
  } catch (e) { /* 忽略 */ }
}

async function loadArchives() {
  try {
    const r = await fetch("/api/archives");
    if (r.ok) { S.archives = (await r.json()).archives || []; }
  } catch (e) { /* 忽略 */ }
}

async function loadPolicy() {
  if (S.policyBusy) return;
  S.policyBusy = true; render();
  try {
    const r = await fetch("/api/policy");
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.error || !d.rules) throw new Error(d.error || "政策服务暂不可用");
    S.policy = d;
    toast(`政策解析完成：${S.policy.rules.length} 条规则、${S.policy.scenarios.length} 个场景`);
  } catch (e) { toast("政策解析失败，请重试"); }
  S.policyBusy = false; render();
}

async function runSmartTask() {
  if (roBlocked()) return;
  if (S.taskBusy) return;
  const aid = ($("taskArchive") || {}).value || (S.archives[0] || {}).archive_id;
  if (!aid) { toast("请先在 01 页录入企业档案"); return; }
  S.taskBusy = true; S.task = null; render();
  try {
    const r = await fetch("/api/task/run", { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ archive_id: aid, plan: (S.d && S.d.plan_key) || "M1" }) });
    const d = await r.json();
    if (!r.ok || d.error) throw new Error(d.error || "运行失败");
    S.task = d.task;
    loadTasks();
    toast(`任务 ${d.task.id} 完成：${d.task.plan_key} · ${f(d.task.rate_pct, 2)}%`);
  } catch (e) { toast(e.message || "测算失败"); }
  S.taskBusy = false; render();
}

async function openTask(tid) {
  try {
    const r = await fetch(`/api/task?id=${encodeURIComponent(tid)}`);
    const d = await r.json();
    if (!r.ok || d.error) throw new Error(d.error || "读取失败");
    S.task = d.task;
    S.tab = "plans"; setHash("plans"); render();
    toast(`已重新打开任务 ${tid}`);
  } catch (e) { toast(e.message); }
}

/** 底稿必须对应当前已存档的档案：档案变了就先跑一条新任务，保证二维码随数值同步更新。 */
async function ensureTaskForCurrentArchive() {
  const aid = (S.modeling && S.modeling.profile && S.modeling.profile.archive_id) || "";
  if (!aid) return S.task || null;
  const planNow = (S.d && S.d.plan_key) || "M1";
  if (S.task && S.task.archive_id === aid && (!S.task.plan_key || S.task.plan_key === planNow)) return S.task;
  toast("档案已更新，正在生成最新底稿…");
  const r = await fetch("/api/task/run", { method: "POST",
    headers: { "Content-Type": "application/json" }, body: JSON.stringify({ archive_id: aid, plan: planNow }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) throw new Error(d.error || "生成最新底稿失败");
  S.task = d.task;
  try { loadTasks(); } catch (e) { /* 忽略 */ }
  return S.task;
}

async function openTaskReport() {
  // 先同步占位打开，避免 await 之后 window.open 被浏览器当作非用户手势拦截
  let win = null;
  try { win = window.open("", "_blank"); } catch (e) { win = null; }
  try {
    const t = await ensureTaskForCurrentArchive();
    const tid = (t || {}).id || (S.task || {}).id || (S.tasks[0] || {}).id;
    if (!tid) {
      if (win) win.close();
      toast("暂无任务，请先在 03 页运行智能测算");
      return;
    }
    const url = `/task/report.html?id=${encodeURIComponent(tid)}`;
    if (win) win.location.href = url;
    else window.open(url, "_blank");
  } catch (e) {
    if (win) win.close();
    toast(e.message || "生成底稿失败");
  }
}

function modelingPanelsHTML() {
  const custom = !!(S.modeling && S.modeling.graph);
  const g = custom ? S.modeling.graph : S.d.graph;
  const nodes = g.nodes.map((n) => {
    const heat = n.type === "process"
      ? `<i class="heat" style="background:${heatColor(n.heat)}"></i>` : "";
    const firmName = n.firm ? (g.firms.find((x) => x.id === n.firm) || {}).name : "";
    const firm = n.firm ? `<span class="fn-firm">${esc(firmName || n.firm)}</span>` : "";
    const val = n.type === "process"
      ? `<div class="fn-val" style="color:${heatColor(n.heat)}">+${f(n.value)}<small>万元增值</small></div>`
      : "";
    return `<div class="flow-node ${n.type}">
      ${heat}
      <div class="fn-top"><span></span>${firm}</div>
      <div class="fn-name">${esc(n.name)}</div>
      <div class="fn-sub">${esc(n.sub)}</div>
      ${val}
    </div>`;
  }).join("");

  const firms = g.firms.map((x) => {
    const out = g.excluded_firms.find((e) => e.id === x.id);
    const unknown = x.registered === null || x.registered === undefined || x.capacity === null || x.capacity === undefined;
    const reg = x.registered === null || x.registered === undefined
      ? "待核" : (x.registered ? "已备案" : "未备案");
    const cap = x.capacity === null || x.capacity === undefined ? "—" : `${Math.round(x.capacity * 100)}%`;
    const verdict = out
      ? `<span class="badge bad">排除</span>`
      : (unknown ? `<span class="badge warn">待核</span>` : `<span class="badge ok">可入链</span>`);
    return `<tr>
      <td class="name"><b>${x.id}</b> ${esc(x.name)}${x.role ? `<small class="hint"> · ${esc(x.role)}</small>` : ""}</td>
      <td class="name">${esc(x.park || "待补充")}</td>
      <td>${reg}</td>
      <td>${cap}</td>
      <td>${verdict}</td>
    </tr>`;
  }).join("");

  const items = g.domestic_items.map((i) => `<tr>
      <td class="name">${esc(i.name)}</td>
      <td>${f(i.amount)}</td>
      <td>${i.self_produced ? `<span class="badge ok">自产 ${f(i.self_produced)}</span>` : "—"}</td>
      <td>${i.outsourced ? `<span class="badge warn">可内移</span>` : "—"}</td>
    </tr>`).join("");

  const pending = g.firms.filter((x) => x.registered === null || x.registered === undefined).length;
  const passedN = g.firms.length - g.excluded_firms.length - pending;
  const selfSum = g.domestic_items.reduce((a, b) => a + (b.self_produced || 0), 0);
  const outSum = g.domestic_items.filter((i) => i.outsourced).reduce((a, b) => a + b.amount, 0);
  const domHint = custom
    ? (g.domestic_items.length
      ? `本次录入的境内采购 ${f(g.domestic_items.reduce((a, b) => a + b.amount, 0))} 万元${selfSum ? `，其中 ${f(selfSum)} 万元为海南自产、可申请认定从分母扣除` : "，未标注海南自产料件"}${outSum ? `；${f(outSum)} 万元岛外代工可内移` : ""}。`
      : `本次 BOM 未包含「境内 / 海南自产」料件，境内采购为 0；如需扣除项请在 BOM 里补充产地。`)
    : `其中 10 万元可申请海南自产货物认定，5 万元岛外研磨代工可内移 —— 这正是后续三套方案的来源。`;

  return `<div class="card section-gap">
      <div class="card-title"><b>料件—工序—增值图谱</b>　单批内销订单 · 万元 · ${custom ? "本次录入" : "演示基线"}</div>
      ${S.modeling && S.modeling.template_note ? `<div class="hint" style="margin:-4px 0 8px">${esc(S.modeling.template_note)}</div>` : ""}
      <div class="flow">${nodes}</div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px">
        <div class="legend"><span>增值热力</span><span class="grad"></span><span>低 → 高</span></div>
        <div class="hint">节点金额为该工序在岛内实现的增值额，是累计与分配的计算基础</div>
      </div>
    </div>

    <div class="two-col section-gap">
      <div class="card">
        <div class="card-title"><b>境内采购料件构成</b>　合计 ${f(g.domestic_items.reduce((a, b) => a + b.amount, 0))} 万元</div>
        ${items ? `<table class="tbl">
          <thead><tr><th>料件 / 费用</th><th>金额</th><th>自产认定</th><th>可调</th></tr></thead>
          <tbody>${items}</tbody>
        </table>` : `<div class="hint">本次录入无境内采购料件。</div>`}
        <div class="hint" style="margin-top:10px">${domHint}</div>
      </div>

      <div class="card">
        <div class="card-title"><b>企业准入校验</b>　${g.firms.length} 家候选 → ${passedN} 家可入链${pending ? ` · ${pending} 家待核` : ""}</div>
        <table class="tbl">
          <thead><tr><th>企业</th><th>园区</th><th>备案</th><th>产能</th><th>结论</th></tr></thead>
          <tbody>${firms}</tbody>
        </table>
        <div class="hint" style="margin-top:10px">${g.excluded_firms.length
          ? g.excluded_firms.map((e) => `<b>${e.id} ${esc(e.name)}</b>：${esc(e.reason)}`).join("<br/>")
          : (pending ? "本次录入未包含试点备案（P-07）与产能信息，暂标「待核」；补充后可在 03 页重新测算。" : "")}</div>
      </div>
    </div>`;
}

function viewGraph() {
  return `<div class="view">
    ${viewModelingForm()}
    <div id="mgResult">${modelingResultHTML()}</div>
    ${viewTaskList()}
    <div id="mgPanels">${modelingPanelsHTML()}</div>
    <div class="callout section-gap">
      约束先于优化：产能不足与未备案的企业在建模阶段就被排除，避免优化器给出“算得漂亮、报不上去”的方案。
    </div>
  </div>`;
}

function heatColor(h) {
  const a = [201, 162, 39], b = [46, 125, 91];
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * Math.min(Math.max(h, 0), 1)));
  return `rgb(${c.join(",")})`;
}

function viewDash() {
  const c = S.d.calc, b = S.d.base_calc;
  const snap = S.d.profile_snapshot || {};
  const rawDomestic = (snap.domestic_items || []).reduce((a, x) => a + Number(x.amount || 0), 0);
  const rawSelf = (snap.domestic_items || []).reduce((a, x) => a + Number(x.self_produced || 0), 0);
  const appliedCut = (S.d.plan && (S.d.plan.measure_ids || []).includes("M3"))
    ? Number(((snap.measures || []).find((m) => m.id === "M3") || {}).domestic_cut || 0) : 0;
  const rawOther = Math.max(rawDomestic - rawSelf, 0);
  const caliberNote = appliedCut > 0
    ? `口径说明：表里的“其他境内采购”就是你填的 ${f(rawOther, 2)}；组合把 ${f(appliedCut, 2)} 万岛外代工内移，作为减项单列，所以计入分母的是 ${f(rawOther - appliedCut, 2)}。海南自产 ${f(rawSelf, 2)} 单列参考，不再重复计入分母；切回单项方案时内移减项消失，计入分母仍是 ${f(rawOther, 2)}。`
    : `口径说明：表里的“其他境内采购”就是你填的 ${f(rawOther, 2)}；海南自产 ${f(rawSelf, 2)} 单列参考，不再重复计入分母。`;
  const pick = (key) => c.rows.find((x) => x.key === key) || {};
  const importedRow = pick("imported"), priceRow = pick("price"), cumRow = pick("cumulative"), valueRow = pick("value");
  const displayRows = [
    importedRow,
    { ...pick("domestic"), name: "其他境内采购（你在 BOM 填的）", amount: rawOther },
    ...(appliedCut > 0 ? [{ ...pick("domestic"), key: "cut", name: "减：关键工序内移（M3）", amount: appliedCut, clause: "P-08" }] : []),
    ...(rawSelf > 0 ? [{ ...pick("self_produced"), name: "海南自产（单列，不计入分母）", amount: rawSelf }] : []),
    ...(cumRow.key ? [cumRow] : []),
    priceRow,
    valueRow,
  ];
  const rows = displayRows.map((r) => `<tr>
      <td class="name">${esc(r.name)}
        <button class="row-trace" data-trace="rate" title="查看溯源">i</button></td>
      <td>${f(r.amount, 2)}</td>
      <td>${esc(r.clause)}</td>
    </tr>`).join("");
  const innerTxt = appliedCut > 0 ? `(${f(rawOther, 2)} − ${f(appliedCut, 2)})` : f(rawOther, 2);
  const exprTxt = `(${f(priceRow.amount, 2)} − ${f(importedRow.amount, 2)} − ${innerTxt}${cumRow.amount ? ` + ${f(cumRow.amount, 2)}` : ""}) ÷ (${f(importedRow.amount, 2)} + ${innerTxt})`;

  const pathCount = S.d.plans.length;
  const pathSingles = (S.d.plans_all || []).filter((p) => (p.measure_ids || []).length === 1);
  const pathHasSingle = S.d.plans.some((p) => (p.measure_ids || []).length === 1);
  const pathsTitle = S.d.search.any_qualified ? `${pathCount} 条达标路径` : `${pathCount} 条候选路径`;
  const pathsNote = (S.d.search.any_qualified && pathCount > 0 && !pathHasSingle)
    ? `当前数据下单项措施均无法单独达标${pathSingles.length ? `（${pathSingles.map((p) => `${esc(p.name)} ${f(p.calc.rate_pct, 2)}%`).join("、")}）` : ""}，只有${pathCount === 1 ? "三项组合" : "下列组合"}能到 30%，所以不再单列单项；想看单项各自能到多少，把数据切回未达标再测算即可。`
    : "";

  const paths = S.d.plans.map((p) => {
    const on = p.key === S.d.plan_key;
    return `<div class="path ${on ? "on" : ""}">
      <div class="p-k">${p.recommended ? "推荐 · " : ""}${esc(p.name)}</div>
      <div class="p-v" style="color:${p.calc.qualified ? "var(--green)" : "var(--red)"}">${f(p.calc.rate_pct, 2)}%</div>
      <div class="p-d">${esc(p.desc)}</div>
      <div class="p-a">${on
        ? `<span class="badge cur">当前方案</span>`
        : `<button class="btn hi" data-apply="${p.key}">应用此方案</button>`}</div>
    </div>`;
  }).join("");

  return `<div class="view">
    <div class="two-col">
      <div class="card">
        <div class="card-title"><b>加工增值率</b>　门槛 30% · 单批订单</div>
        <div class="gauge-wrap">
          <div class="gauge">
            ${gauge(c.rate_pct, c.qualified)}
            <div class="gauge-center">
              <div class="rate" style="color:${c.qualified ? "var(--green)" : "var(--red)"}">${f(c.rate_pct, 2)}%</div>
              <div class="lab">当前增值率</div>
            </div>
          </div>
          <div class="kpis">
            <div class="kpi"><div class="k">达标裕度</div>
              <div class="v" style="color:${c.qualified ? "var(--green)" : "var(--red)"}">${c.gap_pp > 0 ? "+" : ""}${f(c.gap_pp, 2)}<small>pp</small></div></div>
            <div class="kpi"><div class="k">距门槛</div>
              <div class="v" style="color:${c.qualified ? "var(--green)" : "var(--red)"};font-size:18px">${c.qualified ? "已达标" : `差 ${f(Math.abs(c.gap_pp), 1)} pp`}</div></div>
            <div class="kpi"><div class="k">增值额</div><div class="v">${f(c.value, 2)}<small>万元</small></div></div>
            <div class="kpi"><div class="k">政策依据</div><div class="v" style="font-size:18px">${esc(c.clause)}<small>条款级</small></div></div>
          </div>
        </div>
        <div class="hint" style="margin-top:4px">现状 ${f(b.rate_pct, 1)}% → 当前方案 ${f(c.rate_pct, 2)}%　·　${esc(S.d.plan.title)}</div>
      </div>

      <div class="card">
        <div class="card-title"><b>逐项明细</b>　每个数字都可点击溯源</div>
        <table class="tbl">
          <thead><tr><th>项目</th><th>金额（万元）</th><th>条款</th></tr></thead>
          <tbody>
            ${rows}
            <tr class="total"><td class="name">增值率</td><td>${f(c.rate_pct, 2)}%</td><td>${esc(c.clause_no || "158 号公告 第四条")}</td></tr>
          </tbody>
        </table>
        <div class="trace-formula" style="background:#f7f4ec;color:#0b1f33">${esc(exprTxt)} = ${f(c.rate_pct, 2)}%</div>
        <div class="hint" style="margin-top:8px">规则引擎计算，模型不参与算术；算式与条款一并写入底稿。</div>
        <div class="hint" style="margin-top:6px;color:#8a6d3b;line-height:1.7">${caliberNote}</div>
      </div>
    </div>

    <div class="card section-gap">
      <div class="card-title"><b>${pathsTitle}</b>　由组链优化器搜索得出，可一键应用</div>
      ${pathsNote ? `<div class="hint" style="margin:6px 0 2px;line-height:1.75">${pathsNote}</div>` : ""}
      <div class="paths" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr))">${paths}</div>
    </div>

    <div class="callout section-gap">
      ${c.qualified
        ? `当前方案已达标，边际裕度 ${f(c.gap_pp, 2)} pp。建议关注方案稳定性：自产货物认定、关联备案任一环节失守，都会让增值率回落到门槛以下。`
        : `差额不在“算错”，而在“没把可扣、可累计、可调整的三件事用上”：自产货物认定、上游累计增值、工序内移。`}
    </div>
  </div>`;
}

function viewPlans() {
  const maxU = Math.max(...S.d.plans.map((p) => p.utility), 1);
  const shownBest = Number.isFinite(S.d.search.shown_best_rate_pct) ? S.d.search.shown_best_rate_pct : Math.max(...S.d.plans.map((p) => p.calc.rate_pct), 0);
  const shownGap = Number.isFinite(S.d.search.shown_best_gap_pp) ? S.d.search.shown_best_gap_pp : (shownBest - 30);
  const betterCombo = S.d.search.best_rate_pct - shownBest > 0.005;
  const adv = S.d.advice || {};
  const tips = (adv.suggestions || S.d.search.suggestions || []).map((x) => `<li>${esc(x)}</li>`).join("");
  const sug = adv.base || S.d.search.suggest_base || {};
  const combo = (S.d.plans_all || []).filter((p) => (p.measure_ids || []).length > 1)
    .sort((a, b) => b.calc.rate_pct - a.calc.rate_pct)[0];
  const alters = adv.plans || S.d.search.suggest_plans || [];
  const noQualified = S.d.search.any_qualified === false && !S.d.search.base_qualified;
  const alterCards = alters.map((p) => `<div class="plan">
    <div class="plan-top">
      <div><div class="plan-name">${esc(p.title)}</div><div class="plan-sub">${esc(p.note)}</div></div>
      <span class="badge" style="background:#e7f1e9;color:var(--green)">可达标</span>
    </div>
    <div class="plan-rate" style="color:var(--green)">${p.result_rate ? f(p.result_rate, 2) : "—"}<small>% 增值率</small></div>
    <div class="metrics">
      <div class="metric"><span>当前值</span><b>${f(p.current, 2)} 万元</b></div>
      <div class="metric"><span>目标值</span><b style="color:var(--green)">${f(p.target, 2)} 万元</b></div>
      <div class="metric"><span>${p.direction === "down" ? "需要降低" : "需要提高"}</span><b>${f(Math.abs(p.delta), 2)} 万元</b></div>
    </div>
  </div>`).join("");
  const comboCard = combo && betterCombo ? `<div class="card section-gap" style="border-left:4px solid #b8452f">
    <div class="card-title"><b>组合方案：${esc(combo.name)}</b>
      <span class="badge" style="background:#f3e2de;color:#b8452f">最接近达标 · 仍未达标</span></div>
    <div class="hint" style="line-height:1.8">${esc(combo.desc)}<br>
      这是把 ${combo.measure_ids.length} 项措施<strong>同时启用</strong>，不是三选一；因此增值率高于任一单项，但仍差 ${f(Math.abs(combo.calc.gap_pp), 2)} 个百分点。<br>
      不改你的 BOM 数字；14.50% → 25.40% 来自自产认定、上游累计增值、工序内移三项措施同时生效。措施未落地前，不能按 25.40% 申报。<br>
      仪表盘与建议卡现在都按你填的“其他境内采购 31”展示；自产 10 单列参考，内移 5 单列为减项。</div>
    <div class="metrics" style="margin-top:10px">
      <div class="metric"><span>组合增值率</span><b style="color:var(--red)">${f(combo.calc.rate_pct, 2)}%</b></div>
      <div class="metric"><span>距 30%</span><b style="color:var(--red)">${f(combo.calc.gap_pp, 2)} pp</b></div>
      <div class="metric"><span>首年净收益</span><b>${f(combo.net_saving)} 万元 / 年</b></div>
      <div class="metric"><span>一次性投入</span><b>${f(combo.upfront)} 万元</b></div>
    </div>
    <div style="margin-top:10px"><button class="btn hi" data-apply="${esc(combo.key)}">应用此组合</button>
      <span class="hint" style="margin-left:8px">应用后 02/04/05 和底稿都按组合口径重算</span></div>
  </div>` : "";
  const cards = S.d.plans.map((p) => {
    const on = p.key === S.d.plan_key;
    const chips = p.constraints.map((x) =>
      `<span class="chip">${esc(x.name)} · ${esc(x.lead)}</span>`).join("");
    return `<div class="plan ${p.recommended ? "rec" : ""} ${on ? "sel" : ""}">
      <div class="plan-top">
        <div>
          <div class="plan-name">${esc(p.name)}</div>
          <div class="plan-sub">${esc(p.desc)}</div>
        </div>
        ${p.recommended
          ? `<span class="badge rec">推荐</span>`
          : (S.d.search.shown_kind === "none"
            ? `<span class="badge" style="background:#f3e2de;color:#b8452f">不适用</span>`
            : (p.calc.qualified ? "" : `<span class="badge" style="background:#f3e2de;color:#b8452f">未达标</span>`))}
      </div>
      <div class="plan-rate" style="color:${p.calc.qualified ? "var(--green)" : "var(--red)"}">
        ${f(p.calc.rate_pct, 2)}<small>% 增值率</small></div>
      <div class="metrics">
        <div class="metric"><span>达标裕度</span><b style="color:${p.calc.qualified ? "var(--green)" : "var(--red)"}">${p.calc.gap_pp > 0 ? "+" : ""}${f(p.calc.gap_pp, 2)} pp</b></div>
        <div class="metric"><span>关税节省</span><b>${f(p.saving)} 万 / 批 · 年 ${f(p.saving * S.d.annual_batches)} 万</b></div>
        <div class="metric"><span>实施 / 协调 / 物流</span><b>${f(p.cost)} / ${f(p.coord)} / ${f(p.logistics)}</b></div>
        <div class="metric"><span>首年净收益</span><b>${f(p.net_saving)} 万元 / 年</b>
          <div class="hint" style="font-size:10.5px">一次性投入 ${f(p.upfront)} 万 · ${p.payback_batches ? f(p.payback_batches, 1) + " 批回本" : "—"}</div></div>
        <div class="metric"><span>实施周期</span><b>${esc(p.lead)}</b></div>
      </div>
      <div class="ubar"><i style="width:${Math.max(4, p.utility / maxU * 100)}%"></i></div>
      <div class="hint" style="font-size:10.5px">综合效用 U = ${f(p.utility, 2)}（权重见下方）</div>
      <div class="chips">${chips}</div>
      <div class="plan-foot">${on
        ? `<span class="badge cur">当前方案</span><button class="btn hi" data-tab="dash">查看仪表盘 →</button>`
        : `<button class="btn hi" data-apply="${p.key}">应用此方案</button>`}</div>
    </div>`;
  }).join("");

  const plansBlock = noQualified && alters.length
    ? `<div class="card section-gap"><div class="card-title"><b>改这些数就能到 30%</b>　任选一项，其余数值不变</div>
        <div class="hint" style="margin-bottom:8px">以当前方案「${esc((S.d.plan || {}).name || sug.name || "当前方案")}」${f(S.d.calc.rate_pct, 2)}% 为起点反算；修改后重新提交测算即可。</div>
        <div class="plan-grid">${alterCards}</div>
        <div class="hint" style="margin-top:8px">原 M1/M2/M3 单项措施均未达标，只作为组合基础，不再单独占三张卡片。</div></div>`
    : `<div class="plan-grid">${cards}</div>`;

  const others = S.d.plans_others.map((p) => `<div class="metric"><span>${esc(p.title)}</span>
      <b>${f(p.calc.rate_pct, 2)}% · U ${f(p.utility, 2)}</b></div>`).join("");

  return `<div class="view">
    ${viewSmartCalc()}
    ${S.d.search.base_qualified && S.d.search.any_qualified === false ? `<div class="callout section-gap">
      <b style="color:var(--green)">当前基线 ${f(S.d.search.base_rate_pct, 2)}% 已达标</b>
      　三项优化措施对当前档案没有额外增益（没有可扣除的自产货物、可累计的上游增值或可内移工序），可直接进入 05 取证。
    </div>` : ""}
    ${S.d.search.any_qualified === false && !S.d.search.base_qualified ? `<div class="callout section-gap" style="border-left-color:#b8452f;background:#fdf1ee">
      <b style="color:#b8452f">当前数据下没有方案能达到 30%</b>
      　当前方案「${esc((S.d.plan || {}).name || "未选择")}」${f(S.d.calc.rate_pct, 2)}%，距 30% 还差 ${f(Math.abs(S.d.calc.gap_pp), 2)} 个百分点。
      ${betterCombo ? `（参考：单项最高 ${f(shownBest, 2)}%，组合最高 ${f(S.d.search.best_rate_pct, 2)}%。）` : ""}
      原因：${S.d.search.combos_usable > 0
        ? `你填写的自产、上游增值、代工金额都已进入测算；当前方案仍差 ${f(Math.abs(S.d.calc.gap_pp), 2)} 个百分点，下面按当前方案反算可调数值。`
        : `这份档案的三项措施都没有正增益；你已填写的数值已计入测算，问题不在漏填，而在料件结构或售价仍未达到 30%。`}
      ${tips && !(noQualified && alters.length) ? `<div style="margin-top:9px;line-height:1.9">
        <b>以单项最优「${esc(sug.name || "当前方案")}」${f(sug.rate_pct, 2)}% 为起点，下列任一调整都能达到 30%（其余数值不变）：</b>
        <ul style="margin:6px 0 0 18px">${tips}</ul></div>` : ""}
    </div>` : ""}
    ${comboCard}
    ${plansBlock}

    <div class="two-col section-gap">
      <div class="card">
        <div class="card-title"><b>搜索过程</b>　穷举 + 约束过滤</div>
        <div class="metrics">
          <div class="metric"><span>措施组合搜索空间</span><b>${S.d.search.combos_total} 种</b></div>
          <div class="metric"><span>其中达标</span><b>${S.d.search.combos_qualified} 种</b></div>
          <div class="metric"><span>候选企业</span><b>${S.d.search.firms_total} 家 → ${S.d.search.firms_passed} 家可入链</b></div>
          <div class="metric"><span>展示方案</span><b>${S.d.search.shown} 套${
            S.d.search.shown_kind === "combination" ? "组合方案（单项均未达标，按综合效用）"
            : S.d.search.shown_kind === "none" ? "单措施方案（对当前数据均无增益）"
            : "单措施方案（按综合效用）"}</b></div>
        </div>
        <div class="hint" style="margin-top:10px">规模上量后替换为 OR-Tools 整数规划，接口与目标函数不变。</div>
      </div>
      <div class="card">
        <div class="card-title"><b>目标函数</b>　可解释的取舍</div>
        <div class="trace-formula" style="background:#f7f4ec;color:#0b1f33;margin-top:0">
max U = ${S.d.weights.alpha}·达标裕度 + ${S.d.weights.beta}·关税节省
      − ${S.d.weights.gamma}·协调成本 − ${S.d.weights.delta}·物流成本 − 实施成本</div>
        <div class="hint" style="margin-top:10px">达标时按“达标前提下的成本最优”排序；未达标时只能按“缺口最小”排序，所以组合也不是达标解。其他组合：</div>
        <div class="metrics" style="margin-top:6px">${others}</div>
      </div>
    </div>
  </div>`;
}

function viewAlloc() {
  const a = S.d.allocation;
  if (a && a.no_base) {
    return `<div class="view">
      <div class="card" style="padding:30px 26px">
        <div class="card-title"><b>暂无可分配的关税红利</b>　${esc(S.d.plan.name)}</div>
        <div class="callout" style="font-size:13px">${esc(a.hint)}</div>
        <div class="hint" style="margin-top:10px;font-size:12px;line-height:1.9">为什么全是 0：${esc(a.explain || "")}</div>
        <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap">
          <button class="btn hi" data-tab="graph">去 01 产业链图谱补录进口料件</button>
          <button class="btn line" data-tab="dash">查看增值率测算</button>
        </div>
      </div>
    </div>`;
  }
  const names = {};
  (S.d.graph.firms || []).forEach((x) => { names[x.id] = x.name; });
  const topPlayer = a.players.slice().sort((x, y) => (a.phi[y] || 0) - (a.phi[x] || 0))[0] || "A";
  const palette = ["var(--gold)", "var(--teal)", "#7a8fa3", "#b08968", "#52796f", "#9c6644"];
  const colors = {};
  a.players.forEach((p, i) => { colors[p] = palette[i % palette.length]; });
  const maxPhi = Math.max(...a.players.map((p) => a.phi[p]), 1);
  const bars = a.players.map((p) => `<div class="bar-row">
      <div class="bl"><b>${esc(names[p] || p)}（${p}）</b><span>${f(a.phi[p])} 万元 · ${f(a.share[p], 1)}%</span></div>
      <div class="bar-track"><div class="bar-fill" data-w="${a.phi[p] / maxPhi * 100}"
        style="background:${colors[p]}"></div></div>
    </div>`).join("");

  const vt = a.table.filter((r) => r.size > 0).map((r) => `<tr>
      <td class="name">{${esc(r.coalition.split("").join(","))}}</td>
      <td>${f(r.value)}</td>
    </tr>`).join("");

  const sens = a.players.map((p) => {
    const s = (a.sensitivity || {})[p] || { min: 0, max: 0 };
    return `<tr>
      <td class="name">${p}</td>
      <td>${f(a.phi[p])}</td>
      <td>${f(s.min)} – ${f(s.max)}</td>
    </tr>`;
  }).join("");

  return `<div class="view">
    <div class="card" style="margin-bottom:18px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
      <div><b>收益分配 Agent</b>　<span class="hint">基于 Shapley 博弈算法，对「${esc((S.modeling && S.modeling.profile.company) || "当前企业")}」这条链（${esc(S.d.plan.name)}）的关税红利自动分配</span></div>
      <button class="btn hi" id="allocRun">自动分配</button>
    </div>
    ${a.cap_note ? `<div class="callout" style="margin-bottom:14px;font-size:12px">${esc(a.cap_note)}</div>` : ""}
    <div class="two-col">
      <div class="card">
        <div class="card-title"><b>增值贡献分配</b>　${esc(S.d.plan.name)} · ${a.pending ? "达标后预计" : ""}合计 ${f(a.total)} 万元 / 年</div>
        ${a.pending ? `<div class="alloc-pending">当前未达标，实际可分配 <b>0 元</b>；以下为「增值率做到 30% 后」的预计分配，只用于谈判参考。</div>` : ""}
        <div class="bars">${bars}</div>
        <div class="alloc-legend">分配依据是“边际贡献”，不是营业额或投入规模。<br/>
          ${esc(names[topPlayer] || topPlayer)} 的份额最高，是因为它最能提升整个联盟的达标概率。</div>
        <div class="callout section-gap" style="font-size:12px">${esc(a.hint)}</div>
        ${a.explain ? `<div class="hint" style="margin-top:8px">为什么是这个结果：${esc(a.explain)}</div>` : ""}
      </div>

      <div class="card">
        <div class="card-title"><b>联盟价值底稿 v(S)</b>　万元 / 年</div>
        <table class="tbl">
          <thead><tr><th>联盟 S</th><th>v(S)</th></tr></thead>
          <tbody>${vt}</tbody>
        </table>
        <div class="hint" style="margin-top:10px">底稿由规则引擎对每个联盟单独测算${S.modeling ? "（当前企业档案）" : "；此处为演示数据"}。Shapley 只做分配，不改变总额。</div>
      </div>
    </div>

    <div class="two-col section-gap">
      <div class="card">
        <div class="card-title"><b>敏感性分析</b>　两两联盟价值 ±10%</div>
        <table class="tbl">
          <thead><tr><th>企业</th><th>基准 φ</th><th>波动区间</th></tr></thead>
          <tbody>${sens}</tbody>
        </table>
        <div class="hint" style="margin-top:8px">区间越窄，分配越稳；区间宽的企业适合在协议里约定复核机制。</div>
      </div>
      <div class="card">
        <div class="card-title"><b>可复算的公式</b></div>
        <div class="trace-formula" style="background:#0b1f33;color:#fff">
${esc(a.formula)}
${esc(a.weight)}</div>
        <div class="hint" style="margin-top:10px">按 n! 种加入顺序取平均边际贡献 —— 结果与加入顺序无关，这是它能被各方接受的原因。</div>
      </div>
    </div>
  </div>`;
}

function viewDocs() {
  const c = S.d.checklist;
  const items = c.items.map((i) => `<div class="check">
      <span class="dot ${i.status}"></span>
      <div class="cn">${esc(i.name)}
        <div class="cd">${esc(i.owner)} · 依据 ${esc(i.clause_no || i.clause)} · ${esc(i.detail || "")}</div>
        ${i.proves ? `<div class="cd" style="color:var(--teal)">证明：${esc(i.proves)}</div>` : ""}
      </div>
      <span class="badge ${i.status === "ready" ? "ok" : "warn"}">${i.status === "ready" ? "已具备" : "待补"}</span>
    </div>`).join("");

  const chain = S.d.evidence_chain.map((t) => `<div class="chain-item">
      <div class="chain-num">${t.step}</div>
      <div style="flex:1">
        <div style="font-weight:700;font-size:11.5px">${esc(t.agent)}</div>
        <div class="hint" style="font-size:10.5px;margin-top:2px">${esc(t.summary)}</div>
        <div class="chain-h">#${t.proof} ← ${t.prev}</div>
      </div>
    </div>`).join("");

  const qa = S.d.red_team.map((r) => `<div class="qa">
      <div class="q"><i>Q</i>${esc(citeText(r.q))}
        <span class="badge ${r.status === "已回应" ? "ok" : "warn"}" style="margin-left:auto">${esc(r.status)}</span></div>
      <div class="a">${esc(citeText(r.a))}</div>
    </div>`).join("");

  return `<div class="view">
    <div class="doc-grid">
      <div class="card">
        <div class="card-title" style="display:flex;justify-content:space-between;align-items:center">
          <span><b>单证清单</b>　${c.ready}/${c.total} 已齐备</span>
          <span style="display:flex;gap:8px">
            <button class="btn line" id="taskReport">生成申报底稿</button>
            <button class="btn line" id="verifyLink" title="生成可扫码核验的公开链接，评委手机可直接打开">复制核验链接</button>
            <button class="btn gold" id="exportBtn">导出 PDF 底稿</button>
          </span>
        </div>
        <div class="progress"><i style="width:${c.completeness}%"></i></div>
        <div style="margin-top:6px">${items}</div>
      </div>

      <div class="card">
        <div class="card-title"><b>证据链</b>　每一步都在链上</div>
        ${chain}
        <div class="hint" style="margin-top:10px">哈希由“上一步哈希 + 本步输入输出”计算，篡改任一步都会断开。</div>
      </div>
    </div>

    <div class="card section-gap">
      <div class="card-title"><b>红队稽核</b>　模拟海关质疑，提前备好答案</div>
      ${qa}
    </div>
  </div>`;
}

/* 公开报道的政策落地记录：只录官方披露字段，缺项不反推成增值率 */
const REAL_CASES = [
  { date: "2021-07-23", org: "海南澳斯卡国际粮油",
    url: "https://www.hainan.gov.cn/hainan/zymygxwzxd/202204/0748eb740f1d4ca2b6015741be62fd94.shtml",
    known: "大豆油 500 吨；进口货值 455 万元；免征关税 41 万元（隐含税率 9.0%）。",
    derived: "按 30% 门槛、境内采购为 0 反推：最低内销价约 591.5 万元，最低增值额约 136.5 万元。",
    missing: "内销价、境内采购未披露，因此不计算实际增值率。" },
  { date: "2026-06-01", org: "和之力（海南）汽车",
    url: "https://www.hainan.gov.cn/hainan/c100721/202606/75eaa0a6e95f4e3f95e287367ba366dc.shtml",
    known: "进口整车改装救护车；加工增值超 30%；每辆免 15% 关税、节约成本 3.7 万元。",
    derived: "单车进口货值约 24.67 万元（3.7÷15%）；按 30% 门槛反推：单车最低内销价约 32.07 万元，最低增值额约 7.40 万元。",
    missing: "单车内销价、境内改装成本未披露。" },
  { date: "2026-09", org: "农夫山泉（海口）火山饮料",
    url: "https://www.hainan.gov.cn/hainan/c100722/202609/1dfcefdc502c43699df7f9969f9060b6.shtml",
    known: "海口首单“零关税”料件加工增值业务落地；此前进口无菌灌装机等设备免税 2500 余万元。",
    derived: "报道未披露本批进口料件货值与内销货值，无法反推门槛值。",
    missing: "进口料件、内销价、境内采购均未披露。" },
  { date: "2026-11-03", org: "万特制药（海南）",
    url: "https://dofcom.hainan.gov.cn/dofcom/zwdt/202611/1177fda35b884296bb737c72443bb3bc.shtml",
    known: "氯雷他定片/糖浆；内销货值 53.95 万元；减免关税 2356 元；进口料件税率 6%。",
    derived: "进口料件约 3.93 万元（2356÷6%）；按 30% 门槛反推：境内采购不超过约 37.57 万元即可达标。",
    missing: "境内采购实际金额未披露，因此不计算实际增值率。" },
];

function realCasesHTML() {
  const rows = REAL_CASES.map((c) => `<div class="clause">
      <div class="ch"><span class="ct">${esc(c.date)} · ${esc(c.org)}</span>
        <span class="clause-actions"><a class="clause-link" href="${esc(c.url)}" target="_blank" rel="noopener">🔗 官方原文</a></span></div>
      <div class="cx"><b>公开</b>　${esc(c.known)}</div>
      <div class="cx" style="margin-top:4px"><b>反推</b>　${esc(c.derived)}</div>
      <div class="hint" style="margin-top:4px">缺口：${esc(c.missing)}</div>
    </div>`).join("");
  return `<div class="card section-gap">
    <div class="card-title"><b>政策落地实证</b>　公开报道 ${REAL_CASES.length} 条 · 官方来源可点开核验</div>
    <div class="hint" style="margin-bottom:8px">只录入官方披露字段；反推值按 30% 门槛与已披露税率计算，不生成未经披露的增值率。以下记录非本系统合作试点。</div>
    ${rows}
    <div class="hint" style="margin-top:10px;line-height:1.7">
      宏观口径：政策实施 5 年累计内销货值 121.2 亿元、免关税 9.2 亿元，覆盖 11 个行业；封关至 2026-06-30 加工增值货物内销货值 6.8 亿元、免征关税 3948.2 万元。
      <a class="clause-link" href="https://db.hainan.gov.cn/xwdt/yszx/202607/t20260713_4109785.html" target="_blank" rel="noopener">🔗 来源</a>
    </div>
  </div>`;
}

/* 万特制药公开案例：内销 53.95 万、进口约 3.93 万为真实/反推值，境内采购为可调假设 */
const WANTE = { price: 53.95, imported: 3.9267, maxDomestic: 37.5733 };
const wanTeRate = (d) => (WANTE.price - WANTE.imported - d) / (WANTE.imported + d) * 100;

function wanTeSensitivityHTML() {
  const d = Number(S.wanTeD == null ? 25 : S.wanTeD);
  const rate = wanTeRate(d);
  const ok = rate >= 30;
  return `<div class="card section-gap">
    <div class="card-title"><b>万特制药 · 真实案例敏感性</b>　公开值 + 可调假设</div>
    <div class="hint" style="margin-bottom:10px">内销价 53.95 万元、进口料件约 3.93 万元来自公开报道与反推；境内采购未披露，下面用滑块做敏感性演示，不写回企业档案。</div>
    <div class="mform" style="grid-template-columns:repeat(3,1fr)">
      <label>内销价（万元）<input value="53.95" disabled></label>
      <label>进口料件（万元）<input value="3.93" disabled></label>
      <label>境内采购（万元，可调）<input id="wanTeCell" value="${f(d, 1)}" disabled></label>
    </div>
    <input id="wanTeRange" type="range" min="0" max="45" step="0.5" value="${d}"
      style="width:100%;margin:12px 0 6px;accent-color:#0d6a5c">
    <div style="display:flex;gap:18px;align-items:baseline;flex-wrap:wrap;margin:4px 0 6px">
      <div>境内采购 <b id="wanTeD">${f(d, 1)}</b> 万元</div>
      <div>增值率 <b id="wanTeRate" style="font-size:22px;color:${ok ? "var(--green)" : "var(--red)"}">${f(rate, 1)}%</b></div>
      <span class="badge ${ok ? "ok" : "bad"}" id="wanTeBadge">${ok ? "达标" : "未达标"}</span>
    </div>
    <div style="height:8px;background:#e8e0d2;border-radius:6px;overflow:hidden">
      <div id="wanTeBar" style="height:100%;width:${Math.max(0, Math.min(100, rate))}%;background:${ok ? "var(--green)" : "var(--red)"};transition:width .12s"></div>
    </div>
    <div class="hint" style="margin-top:8px">30% 达标线：境内采购 ≤ ${f(WANTE.maxDomestic, 2)} 万元（占内销货值 ${f(WANTE.maxDomestic / WANTE.price * 100, 1)}%）。超过此值即不达标。</div>
    <div class="trace-formula" style="background:#f7f4ec;color:#0b1f33">增值率 =（内销价 − 进口料件 − 境内采购）÷（进口料件 + 境内采购）</div>
    <div class="hint" style="margin-top:8px;line-height:2">
      数据来源（点击核验）：
      <a class="clause-link" href="http://www3.xinhuanet.com/fortune/20261104/73876671220e41d5aa308a19bd1f6f0e/c.html" target="_blank" rel="noopener">新华网 · 内销 53.95 万、减免关税 2356 元</a>
      <span>·</span>
      <a class="clause-link" href="https://dofcom.hainan.gov.cn/dofcom/zwdt/202611/1177fda35b884296bb737c72443bb3bc.shtml" target="_blank" rel="noopener">海南省商务厅 · 岛内销售首单</a>
      <span>·</span>
      <a class="clause-link" href="https://finance.sina.com.cn/roll/2026-11-04/doc-inixqnss6151933.shtml.md" target="_blank" rel="noopener">新浪财经 · 进口料件税率 6%</a>
      <span style="color:#8b9993">（检索日期 2026-11-19）</span>
    </div>
  </div>`;
}

function updateWanTe(d) {
  S.wanTeD = d;
  const rate = wanTeRate(d);
  const ok = rate >= 30;
  const el = $("wanTeD");
  if (el) el.textContent = f(d, 1);
  const cell = $("wanTeCell");
  if (cell) cell.value = f(d, 1);
  const rt = $("wanTeRate");
  if (rt) { rt.textContent = `${f(rate, 1)}%`; rt.style.color = ok ? "var(--green)" : "var(--red)"; }
  const bd = $("wanTeBadge");
  if (bd) { bd.className = `badge ${ok ? "ok" : "bad"}`; bd.textContent = ok ? "达标" : "未达标"; }
  const bar = $("wanTeBar");
  if (bar) {
    bar.style.width = `${Math.max(0, Math.min(100, rate))}%`;
    bar.style.background = ok ? "var(--green)" : "var(--red)";
  }
}

function viewTrace() {
  const t = S.d.traces.find((x) => x.key === S.traceKey) || S.d.traces[0];
  const clauses = S.d.all_clauses.map((c) => {
    const url = c.source_url || "";
    const verified = c.verified !== false && c.link_type === "official";
    let link;
    if (!url) {
      link = `<span class="clause-link muted" title="该条款暂未提供官方原文链接">未附链接</span>`;
    } else if (verified) {
      link = `<a class="clause-link" href="${esc(url)}" target="_blank" rel="noopener" title="已核验官方原文 · 核验日期 ${esc(c.checked_at || "")}">🔗 官方原文</a>`;
    } else {
      link = `<a class="clause-link muted" href="${esc(url)}" target="_blank" rel="noopener" title="条文未逐条核验，点击在官网检索">🔍 官网检索</a>`;
    }
    const tag = verified
      ? `<span class="badge ok" title="已核验官方原文">已核验</span>`
      : `<span class="badge warn" title="政策方向已确认，条文待逐条核验">待核验</span>`;
    return `<div class="clause ${c.id === S.clauseId ? "on" : ""}" data-clause="${c.id}">
      <div class="ch"><span class="ct">${c.id} · ${esc(c.title)}</span>
        <span class="clause-actions">
          ${tag}${c.no ? `<span class="badge ghost2">${esc(c.no)}</span>` : ""}${link}
        </span></div>
      <div class="cs">${esc(c.source)}</div>
      <div class="cx">${esc(c.text)}</div>
    </div>`;
  }).join("");

  const inputs = t.inputs.map((i) => `<div class="trace-line">
      <span>${esc(i.name)}</span><span>${f(i.amount, 2)}</span></div>`).join("");

  const cur = S.d.all_clauses.find((c) => c.id === t.clause) || {};

  return `<div class="view">
    ${viewPolicyCard()}
    <div class="trace-grid">
      <div class="card">
        <div class="card-title"><b>数字溯源</b>　任选一项查看计算链</div>
        <div class="trace-box">
          <div class="tk">${esc(t.label)}</div>
          <div class="tv">${esc(t.value)}</div>
          <div class="trace-line"><span>算式</span><span class="mono">${esc(t.expr)}</span></div>
          ${inputs}
          <div class="trace-line"><span>条款</span><span>${esc(t.clause)} · ${esc(cur.title || "")}</span></div>
          <div class="trace-line"><span>政策版本</span><span>${esc(S.d.version)}</span></div>
          <div class="trace-line"><span>证明哈希</span><span class="mono">#${esc(t.proof)}</span></div>
          <div class="trace-cite">✓ 该数字由规则引擎生成，模型未参与计算</div>
        </div>
        <div class="hint" style="margin-top:12px">
          完整溯源路径：数字 → 输入项 → 算式 → 条款 ID → 政策版本 → 证明哈希。
        </div>
      </div>

      <div class="card">
        <div class="card-title"><b>政策条款库</b>　${S.d.all_clauses.length} 条 · 已核验 ${S.d.all_clauses.filter((c) => c.verified).length} 条</div>
        <input class="search" id="clauseSearch" placeholder="搜索：自产 / 累计 / 审价 / 门槛…" />
        <div id="clauseList" style="max-height:520px;overflow-y:auto;padding-right:4px">${clauses}</div>
      </div>
    </div>
    ${realCasesHTML()}
    ${wanTeSensitivityHTML()}
  </div>`;
}

function viewAgent() {
  const st = S.agentStatus;
  const online = st && st.llm;
  const localMode = S.offlineDemo || S.netOffline || S.llmDown;
  const modeText = S.netOffline ? "网络已离线 · 本地模式"
    : S.offlineDemo ? "断网演练 · 大模型已关闭"
    : S.llmDown ? "大模型不可达 · 本地模式"
    : (online ? "DeepSeek 在线" : "离线规划器");
  const tools = st ? st.tools.map((t) => `<span class="chip">${esc(t)}</span>`).join("") : "";
  const docs = S.docs.length
    ? S.docs.map((d) => `<div class="doc-item"><b>${esc(d.name)}</b><span>${d.chars} 字</span></div>`).join("")
    : `<div class="hint">还没有上传文件。可上传合同、发票、原产地证（PDF/TXT）。</div>`;
  const think = S.busy ? `<div class="msg ai thinking" id="chatThinking">
        <div class="bubble">
          <div class="think-line"><span class="think-dots"><i></i><i></i><i></i></span>
          <span id="thinkText">正在思考…</span></div>
          <div class="think-slow" id="thinkSlow" style="display:none">已超过 30 秒：模型仍在推理，网络较慢时属正常现象，请继续等待。</div>
        </div></div>` : "";
  const msgs = (S.chat.length
    ? S.chat.map((m) => m.role === "user"
      ? `<div class="msg me"><div class="bubble">${esc(m.content)}</div></div>`
      : `<div class="msg ai"><div class="bubble">
          <pre>${formatChat(m.content)}</pre>
          ${m.trace && m.trace.length ? `<div class="trace-mini">${m.trace.map((t) => t.type === "tool"
            ? `<span class="tm"><b>${esc(t.name)}</b>${esc(t.summary || "")}<i>${t.ms} ms</i></span>`
            : `<span class="tm think">${esc(t.summary || t.type)}</span>`).join("")}</div>` : ""}
          ${m.engine ? `<div class="eng">${m.engine === "deepseek" ? "DeepSeek 规划" : (m.auto_offline ? "离线规划器（网络不可达 · 已切换本地）" : m.local_note ? "离线规划器（本次未切换模式）" : "离线规划器")} · ${m.steps} 步 · ${m.total_ms} ms</div>` : ""}
        </div></div>`).join("")
    : (S.busy ? "" : `<div class="chat-empty">
        <div class="ce-title">问一句话，它自己去调工具</div>
        <div class="ce-sub">例如：“这批货能不能免关税？差多少？”</div>
        <div class="ce-chips">
          <button class="ce-chip" data-ask="这批货现在能免关税吗？还差多少？">① 算增值率</button>
          <button class="ce-chip" data-ask="申报还缺哪些单证？">② 查单证</button>
          <button class="ce-chip" data-ask="如果出口到越南，能退多少税？原产地够不够？">③ 算出口</button>
        </div>
        <div class="ce-note">数字全部来自规则引擎；模型只负责选工具、组织语言。${S.netOffline ? "<br><b>网络已离线：问答已自动切换本地模式，数字仍由规则引擎计算。</b>" : S.offlineDemo ? "<br><b>当前为断网演练：大模型已关闭，回答由离线规划器生成，计算结果不变。</b>" : S.llmDown ? "<br><b>大模型暂时不可达：问答已自动切换本地模式，联网恢复后可点「恢复大模型」重试。</b>" : ""}</div>
      </div>`)) + think;

  return `<div class="view">
    <div class="agent-grid">
      <div class="card agent-chat">
        <div class="chat-head">
          <div><b>申报对话</b>　<span class="hint">LLM 规划 · 确定性计算</span></div>
          <div style="display:flex;gap:8px;align-items:center">
            <div class="eng-badge ${!localMode && online ? "on" : "off"}">${modeText}</div>
            <button class="btn line" id="offlineToggle" style="padding:4px 9px;font-size:11px">${localMode ? (S.netOffline ? "网络离线" : "恢复大模型") : "断网演练"}</button>
          </div>
        </div>
        <div class="chat-log" id="chatLog">${msgs}</div>
        <div class="chat-input">
          <input id="chatInput" placeholder="${esc(S.busy ? "正在推理，请稍候…" : chatHint())}" autocomplete="off"${S.busy ? " disabled" : ""} />
          <button class="btn hi" id="chatSend"${S.busy ? " disabled" : ""}>${S.busy ? "推理中…" : "发送"}</button>
          ${S.readonly ? `<span class="btn line up" style="opacity:.5;cursor:not-allowed">只读模式</span>` : `<label class="btn line up">上传单证<input type="file" id="fileInput" accept=".pdf,.txt,.md,.csv" hidden /></label>`}
        </div>
      </div>

      <div class="card agent-side">
        <div class="card-title"><b>它能调用的工具</b>　<span class="hint">${st ? st.tools.length : "—"} 个</span></div>
        <div class="chips">${tools || `<span class="hint">加载中…</span>`}</div>
        <div class="card-title" style="margin-top:16px"><b>已上传材料</b></div>
        ${docs}
        <div class="card-title" style="margin-top:16px"><b>快捷提问</b></div>
        <div class="quick">
          ${["这批货能不能免关税？", "还缺哪些单证？", "推荐哪套方案？", "收益怎么分？", "出口能退多少税？"]
            .map((q) => `<button class="btn line" data-ask="${esc(q)}">${esc(q)}</button>`).join("")}
        </div>
        <div class="callout" style="margin-top:16px;font-size:11.5px">
          模型最多推理 ${st ? st.max_steps : 8} 步，每步只能调用左侧工具；增值率、税额、分配额均由规则引擎计算，模型无权改动。
        </div>
      </div>
    </div>
  </div>`;
}


function viewOrchestra() {
  const out = S.orch;
  const badge = (v) => (v === "approve" ? ["通过", "ok"] : v === "reject" ? ["否决", "no"] : ["需修订", "warn"]);
  const roleShort = { clerk: "取证", filer: "提案", auditor: "复核" };
  const rounds = out ? out.rounds.map((r) => {
    const [vt, vc] = badge((r.auditor || {}).verdict || "revise");
    const p = (r.filer || {}).proposal || {};
    const tools = ((r.filer || {}).tools || []).map((t) => `<span class="tm">${esc(t)}</span>`).join("");
    const issues = (r.auditor || {}).issues || [];
    const checks = ((r.auditor || {}).checks || []).slice(0, 4)
      .map((c) => `<span class="chip">${esc(c)}</span>`).join("");
    return `<div class="round">
      <div class="round-h"><b>第 ${r.round} 轮</b><span class="vd ${vc}">${vt}</span></div>
      <div class="round-grid">
        <div class="rcol">
          <div class="rlabel">Planner 规划员</div>
          <div class="chips">${(r.planner.steps || (r.planner.tasks || []).map((t) => ({ role: "filer", task: t }))).map((s) => `<span class="chip"><b>${esc(s.name || roleShort[s.role] || s.role)}</b> ${esc(s.task)}</span>`).join("")}</div>
          <div class="hint" style="margin-top:8px">关注：${esc(r.planner.focus || "—")}</div>
        </div>
        <div class="rcol">
          <div class="rlabel">Filer 申报员</div>
          <table class="mini">
            <tr><th>方案</th><td>${esc(p.plan || "—")}</td></tr>
            <tr><th>增值率</th><td>${p.rate_pct == null ? "—" : esc(p.rate_pct)}%</td></tr>
            <tr><th>年免税额</th><td>${p.duty_saved_year == null ? "—" : esc(p.duty_saved_year)} 万元</td></tr>
            ${p.export ? `<tr><th>出口退税</th><td>${p.export.refund_year == null ? "—" : esc(p.export.refund_year)} 万元 / 年</td></tr>
            <tr><th>原产地 RVC</th><td>${p.export.rvc_pct == null ? "—" : esc(p.export.rvc_pct)}%　${p.export.origin_ok ? "原产成立" : "原产不成立"}</td></tr>
            <tr><th>对方关税</th><td>省 ${p.export.dest_duty_saved_year == null ? "—" : esc(p.export.dest_duty_saved_year)} 万元 / 年</td></tr>
            <tr><th>年度合计</th><td><b>${p.export.total_year == null ? "—" : esc(p.export.total_year)} 万元</b></td></tr>` : ""}
            <tr><th>缺单证</th><td>${esc((p.missing_docs || []).join("、") || "无")}</td></tr>
          </table>
          <div class="rstate">${esc((r.filer || {}).statement || "")}</div>
          <div class="trace-mini">${tools}</div>
        </div>
        <div class="rcol">
          <div class="rlabel">Auditor 审核员</div>
          <div class="chips">${checks}</div>
          ${issues.length
            ? `<ul class="issues">${issues.map((i) => `<li><b>${esc(i.clause || "")}</b>${esc(i.problem || "")}<i>→ ${esc(i.fix || "")}</i></li>`).join("")}</ul>`
            : `<div class="hint" style="margin-top:8px">无实质异议，准予提交</div>`}
          ${((r.auditor || {}).notes || []).length
            ? `<div class="notes">${((r.auditor || {}).notes || []).slice(0, 3).map((n) => `<div>· ${esc(n)}</div>`).join("")}</div>` : ""}
          ${((r.auditor || {}).subtasks || []).length
            ? `<div class="notes">↻ 触发补充取证：${((r.auditor || {}).subtasks || []).map((s) => esc(s.task)).join("；")}</div>` : ""}
        </div>
      </div>
    </div>`;
  }).join("") : "";

  const hist = `<div class="card orch-hist">
    <div class="orch-sum-h"><b>历史会审</b><span class="hint">长期记忆 ${(S.cases || []).length} 条 · 点标题回填目标</span></div>
    <div class="hist-list">${(S.cases || []).map((c) => `
      <div class="hist-row">
        <span class="vd ${c.verdict === "approve" ? "ok" : c.verdict === "reject" ? "no" : "warn"}">${c.verdict === "approve" ? "通过" : c.verdict === "reject" ? "否决" : "修订"}</span>
        <div class="hist-b">
          <div class="hist-n" data-case-goal="${esc(c.goal)}">${esc(String(c.goal || "").slice(0, 40))}</div>
          <div class="hint">${esc(c.created_at)} · ${esc(c.plan_name || "—")} · ${c.rate_pct == null ? "—" : c.rate_pct}% · 海关结果：${({ granted: "已享惠", rejected: "被驳回" })[c.outcome] || "待回填"}</div>
        </div>
        <div class="hist-act">
          <button class="chip" data-outcome="granted" data-case="${c.id}"${S.readonly ? " disabled" : ""}>已享惠</button>
          <button class="chip" data-outcome="rejected" data-case="${c.id}"${S.readonly ? " disabled" : ""}>被驳回</button>
        </div>
      </div>`).join("") || `<div class="hint">还没有记录，发起一次会审就会自动归档。</div>`}</div>
  </div>`;

  const [vt, vc] = out ? badge(out.verdict) : ["", ""];
  const summary = out ? `<div class="card orch-sum">
      <div class="orch-sum-h"><span class="vd ${vc}">${vt}</span>
        <span class="hint">${out.rounds_used} 轮 · ${out.steps} 步 · ${(out.total_ms / 1000).toFixed(1)} s · 证据 ${esc(out.evidence_hash)} · ${out.engine === "deepseek" ? "DeepSeek 四方会审" : "离线角色模拟"}</span></div>
      <div class="orch-final">${esc(out.final)}</div>
    </div>` : "";

  const dispatch = out && out.dispatch ? `<div class="card orch-dispatch">
    <div class="orch-sum-h"><b>Planner 动态派发</b>
      <span class="hint">${out.dynamic ? "按目标动态编排" : "默认编排"} · 最多 ${out.dispatch.max_rounds} 轮</span></div>
    <div class="chips">${(out.dispatch.steps || []).map((s) => `<span class="chip"><b>${esc(s.name || roleShort[s.role] || s.role)}</b> ${esc(s.task)}</span>`).join("")}</div>
    <div class="hint" style="margin-top:8px">关注：${esc(out.dispatch.focus || "—")}</div>
  </div>` : "";

  return `<div class="view">
    <div class="card orch-head">
      <div class="orch-goal">
        <input id="goalInput" value="${esc(S.goal || defaultGoal())}" placeholder="${esc(defaultGoal())}" />
        <button class="btn hi" id="orchRun"${S.readonly ? " disabled" : (S.orchBusy ? " disabled" : "")}>${S.readonly ? "只读模式" : (S.orchBusy ? "四方会审中…" : "发起会审")}</button>
      </div>
      <div class="chips" style="margin-top:10px">预设：
        ${[defaultGoal(), "还缺哪些单证？补齐后才能申报吗？", "收益怎么分才公平？"].map((g) => `<button class="chip preset" data-goal="${esc(g)}">${esc(g)}</button>`).join("")}
      </div>
      <div class="hint" style="margin-top:9px">Planner 按目标动态派发角色与轮次（1-3 轮）→ Clerk 取证 → Filer 出提案 → Auditor 只读复核并可否决；审核员可触发补充取证，数字由规则引擎计算，模型无权改动。</div>
    </div>
    ${S.orchBusy || S.review ? `<div class="card rev-rail" id="revRail">${railHtml()}</div>` : ""}
    ${summary}
    ${dispatch}
    ${hist}
    ${rounds || `<div class="card"><div class="chat-empty" style="padding:34px 0">
      <div class="ce-title">本次会话还没有会审结果</div>
      <div class="ce-sub">上方是历史归档记录；点「发起会审」，看四个角色如何互相挑错。</div>
    </div></div>`}
  </div>`;
}


function viewFlow() {
  const f = S.flow;
  const list = (S.flows || []).map((x) => `
    <div class="flow-row ${f && f.id === x.id ? "on" : ""}" data-flow="${x.id}">
      <div class="flow-id">#${x.id}</div>
      <div class="flow-b"><div class="flow-g">${esc(String(x.goal || "").slice(0, 26))}</div>
        <div class="hint">${esc(x.created_at)} · ${esc(x.plan_key)}</div></div>
      <span class="vd ${x.state === "ACCEPTED" || x.state === "CLOSED" ? "ok" : x.state === "REJECTED" ? "no" : "warn"}">${esc(x.state)}</span>
    </div>`).join("") || `<div class="hint">还没有流程，先新建一条。</div>`;

  const body = f ? (() => {
    const idx = (f.states || []).indexOf(f.state);
    const steps = (f.states || []).map((st, i) => `
      <div class="step ${i < idx ? "done" : ""} ${i === idx ? "cur" : ""} ${f.state === "REJECTED" ? "bad" : ""}">
        <span class="dot"></span><span class="st">${esc((f.labels || {})[st] || st)}</span>
        <span class="sc">${esc(st)}</span>
      </div>`).join("");
    const appr = (f.approvals || []).map((a) => `<li><b>${esc(a.gate)}</b>${esc(a.name)} · ${esc(a.actor)}（${esc(a.role)}）<i>${esc(a.at)}</i></li>`).join("");
    const gate = f.state === "REJECTED" || f.state === "CLOSED" ? "" : `
      <div class="flow-act">
        <input id="flowActor" placeholder="经办人姓名" />
        <select id="flowRole">
          <option value="操作员">操作员</option>
          <option value="企业负责人">企业负责人</option>
          <option value="报关员">报关员</option>
        </select>
        <button class="btn hi" id="flowNext"${S.readonly || S.flowBusy ? " disabled" : ""}>推进下一步</button>
        <button class="btn line" id="flowReject"${S.readonly || S.flowBusy ? " disabled" : ""}>驳回</button>
      </div>`;
    return `<div class="flow-detail">
      <div class="flow-dh"><b>流程 #${f.id}</b><span class="hint">${esc(String(f.goal || "").slice(0, 40))}</span></div>
      <div class="stepper">${steps}</div>
      <div class="flow-meta">
        <div><span class="hint">企业</span><b>${esc(f.snapshot.company || "演示基线")}</b></div>
        <div><span class="hint">方案</span><b>${esc(f.snapshot.plan || "—")}</b></div>
        <div><span class="hint">增值率</span><b>${f.snapshot.rate_pct == null ? "—" : f.snapshot.rate_pct}%</b></div>
        <div><span class="hint">年免税额</span><b>${f.snapshot.duty_year == null ? "—" : f.snapshot.duty_year} 万</b></div>
        <div><span class="hint">单证</span><b>${f.snapshot.docs_ready || 0}/${f.snapshot.docs_total || 0}</b></div>
      </div>
      ${f.receipt_no ? `<div class="callout" style="margin:10px 0">
        <b>回执 ${esc(f.receipt_no)}</b> · 状态 ${esc(f.receipt_status)} · 通道 mock 单一窗口（接口已按真实签名预留）</div>` : ""}
      ${f.reject_reason ? `<div class="callout" style="margin:10px 0;border-color:var(--red)">驳回原因：${esc(f.reject_reason)}</div>` : ""}
      <div class="appr"><div class="rlabel">审批记录</div>${appr ? `<ul>${appr}</ul>` : `<div class="hint">尚未签批</div>`}</div>
      ${gate}
    </div>`;
  })() : `<div class="chat-empty" style="padding:40px 0"><div class="ce-title">选一条流程</div><div class="ce-sub">左侧点开，或新建。</div></div>`;

  const ev = S.evalr;
  const evalCard = `<div class="card eval-card">
    <div class="orch-sum-h"><b>金标准自评</b>
      <span class="hint">${ev ? `${ev.passed}/${ev.total} 通过` : "未运行"}${ev && ev.shadow ? ` · 影子样本 ${ev.shadow.settled} 条，一致率 ${ev.shadow.agree_rate == null ? "待登记" : ev.shadow.agree_rate + "%"}` : ""}</span>
      <button class="btn line" id="evalRun" style="margin-left:auto">重跑自评</button></div>
    ${ev && !ev.ok ? `<ul class="issues">${ev.items.filter((i) => !i.ok).map((i) => `<li><b>${esc(i.name)}</b>${esc(i.detail || "")}</li>`).join("")}</ul>` : `<div class="hint" style="margin-top:6px">固化回归样本（进口 100 / 境内 20 / 内销 150），用来验证引擎有没有被改坏，与当前演示档案无关；覆盖测算、方案、分配、证据链、单证、政策与流程状态机。</div>`}
  </div>`;
  return `<div class="view">
    <div class="card flow-head">
      <div class="orch-goal">
        <input id="flowGoal" value="${esc(S.goal || defaultGoal())}" placeholder="${esc(defaultGoal())}" />
        <button class="btn hi" id="flowStart"${S.readonly || S.flowBusy ? " disabled" : ""}>新建流程</button>
      </div>
      <div class="hint" style="margin-top:8px">G1 材料齐全（操作员）→ G2 方案确认（企业负责人）→ G3 报关员签字 → 提交并回调执；未签批不得提交。</div>
    </div>
    <div class="flow-grid">
      <div class="card flow-list">
        <div class="card-title"><b>流程列表</b>　<span class="hint">${(S.flows || []).length} 条</span></div>
        ${list}
      </div>
      <div class="card">${body}</div>
    </div>
    ${evalCard}
  </div>`;
}

function patchEvidenceHTML(p, ev) {
  ev = ev || {};
  const tl = ev.trigger_lessons || [];
  const cs = ev.related_cases || [];
  const ds = ev.disagreements || [];
  const statusText = p.status === "approved" ? "已生效" : p.status === "rejected" ? "已驳回" : "待批准";
  const caseLines = cs.length
    ? cs.map((c) => `#${c.id} ${esc((c.goal || "").slice(0, 46))} · ${esc(c.verdict || "—")} · ${esc(c.created_at || "")}`).join("<br>")
    : `<span class="hint">未关联到具体案例（该补丁生成于案例溯源字段上线前，或由人工直接提出）</span>`;
  const lessonLines = tl.length
    ? tl.map((x) => `${esc((x.text || "").slice(0, 90))} <span class="hint">命中 ${x.hits || 0} 次</span>`).join("<br>")
    : `<span class="hint">非教训触发（影子偏差或人工提案）</span>`;
  const srcText = ev.source === "shadow" ? "影子偏差触发" : ev.source === "lesson" ? "教训命中触发" : "历史提案";
  return `<details style="margin-top:8px">
    <summary style="cursor:pointer;color:#0d6a5c;font-size:12px;font-weight:600">查看证据链（${tl.length} 条教训 · ${cs.length} 条案例${ds.length ? " · " + ds.length + " 条偏差" : ""}）</summary>
    <div style="margin:8px 0 0 10px;border-left:2px solid #d9d2c2;padding-left:12px;font-size:12px;line-height:1.9">
      <div><b>① 会审记录</b> <span class="hint">${srcText}</span><br>${caseLines}</div>
      <div style="color:#b9a98c;margin:2px 0">↓</div>
      <div><b>② 教训</b><br>${lessonLines}</div>
      <div style="color:#b9a98c;margin:2px 0">↓</div>
      <div><b>③ 补丁</b> ${esc(p.title)} <span class="hint">${statusText}</span></div>
      <div style="color:#b9a98c;margin:2px 0">↓</div>
      <div><b>④ 规则变化</b><br><span class="hint">改前：</span>${esc(ev.rule_before || "无此约束")}<br><span class="hint">改后：</span>${esc(ev.rule_after || "—")}</div>
      <div style="color:#b9a98c;margin:2px 0">↓</div>
      <div><b>⑤ 审批</b><br>${ev.reviewer ? esc(ev.reviewer) + " · " + esc(ev.reviewed_at || "") : `<span class="hint">待人工批准；未批准不会进入下一次会审</span>`}</div>
      ${ds.length ? `<div style="margin-top:6px"><b style="color:#b23b2e">影子偏差</b><br>${ds.map((c) => `#${c.id} 系统 ${esc(c.verdict || "—")} / 海关 ${esc(c.outcome || "—")}`).join("<br>")}</div>` : ""}
    </div>
  </details>`;
}

function viewSelfEvo() {
  const l = S.l5 || {};
  const c = l.counts || {};
  const shadow = l.shadow || {};
  const lessons = (l.lessons || []).map((x) => `
    <div class="hist-row">
      <span class="vd">${x.hits || 0} 次</span>
      <div class="hist-b">
        <div class="hist-n">${esc(x.text)}</div>
        <div class="hint">${esc(x.source || "")} · ${esc(x.created_at || "")}</div>
      </div>
    </div>`).join("") || `<div class="hint">还没有教训；发起一次会审后自动沉淀。</div>`;
  const evidenceAll = l.evidence || {};
  const logs = l.patch_log || [];
  const activeRules = (l.guidance || "").split("\n").filter(Boolean).length;
  const linkedPatches = (l.patches || []).filter((p) => {
    const e = evidenceAll[p.id] || {};
    return (e.trigger_lessons || []).length || (e.related_cases || []).length || (e.disagreements || []).length;
  }).length;
  const patches = (l.patches || []).map((p) => `
    <div class="hist-row">
      <span class="vd ${p.status === "approved" ? "ok" : p.status === "rejected" ? "no" : "warn"}">${p.status === "approved" ? "已生效" : p.status === "rejected" ? "已驳回" : "待批准"}</span>
      <div class="hist-b">
        <div class="hist-n">${esc(p.title)}</div>
        <div class="hint">${esc(p.rationale || "")}</div>
        ${p.guidance ? `<div class="notes">${esc(p.guidance)}</div>` : ""}
        ${patchEvidenceHTML(p, evidenceAll[p.id])}
      </div>
      ${p.status === "pending" ? `<div class="hist-act">
        <button class="chip" data-patch="${p.id}" data-act="approved"${S.readonly ? " disabled" : ""}>批准</button>
        <button class="chip" data-patch="${p.id}" data-act="rejected"${S.readonly ? " disabled" : ""}>驳回</button>
      </div>` : `<div class="hist-act">
        <button class="chip" data-patch="${p.id}" data-act="pending"${S.readonly ? " disabled" : ""}>${p.status === "approved" ? "撤回生效" : "恢复待批"}</button>
      </div>`}
    </div>`).join("") || `<div class="hint">还没有补丁提案；点「扫描生成补丁」。</div>`;
  const specs = ((S.orch || {}).specialists || []).map((s) =>
    `<span class="chip"><b>${esc(s.name || "专项专家")}</b> ${esc((s.tools || []).join("、"))}</span>`).join("");
  return `<div class="view">
    <div class="card orch-head">
      <div class="orch-sum-h"><span class="vd ok">L5</span><b>自组织 · 自改进</b>
        <span class="hint">临时专家按需创建；教训自动沉淀；规则补丁须人工批准后才生效</span></div>
      <div class="hint" style="margin-top:9px">教训 ${c.lessons || 0} 条 · 补丁 ${c.patches || 0} 条（待批 ${c.pending || 0}）· 影子一致率 ${shadow.agree_rate == null ? "待登记" : shadow.agree_rate + "%"}（${shadow.agree || 0}/${shadow.settled || 0}）· 证据链已关联 ${linkedPatches}/${(l.patches || []).length} 条补丁</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:10px">
        <span class="chip">① 会审 ${shadow.samples || 0}</span><span class="hint">→</span>
        <span class="chip">② 教训 ${c.lessons || 0}</span><span class="hint">→</span>
        <span class="chip">③ 补丁提案 ${c.patches || 0}</span><span class="hint">→</span>
        <span class="chip">④ 人工批准 ${c.approved || 0}</span><span class="hint">→</span>
        <span class="chip">⑤ 生效规则 ${activeRules}</span><span class="hint">→</span>
        <span class="chip">⑥ 影子复核 ${shadow.agree_rate == null ? "待登记" : shadow.agree_rate + "%"}</span>
      </div>
      <div class="hint" style="margin-top:6px">补丁只生成提案，不自动改规则；人工批准后才进入下一次会审提示词，且可随时撤回。</div>
      <div class="hint" style="margin-top:6px">${(() => {
        const live = (S.modeling && S.modeling.profile) || null;
        if (live) return `当前企业档案：${esc(live.company)}（${esc(live.region || "—")}，本次录入）· 进口 ${live.imported == null ? "—" : live.imported} 万 · 境内 ${live.domestic == null ? "—" : live.domestic} 万 · 自产 ${live.self_produced == null ? "—" : live.self_produced} 万 · 增值 ${live.added == null ? "—" : live.added} 万`;
        return (l.archive && l.archive.company)
          ? `当前企业档案：${esc(l.archive.company)}（${esc(l.archive.region || "—")}）· 进口 ${l.archive.imported == null ? "—" : l.archive.imported} 万 · 境内 ${l.archive.domestic == null ? "—" : l.archive.domestic} 万 · 自产 ${l.archive.self_produced == null ? "—" : l.archive.self_produced} 万 · 增值 ${l.archive.added == null ? "—" : l.archive.added} 万（共 ${c.archives || 0} 份档案）`
          : "尚无企业档案：01 页录入后，会审教训、影子样本与补丁都围绕该企业沉淀。";
      })()}</div>
    </div>
    <div class="card" style="margin-bottom:14px">
      <div class="orch-sum-h"><b>本次会审的临时专家</b><span class="hint">Planner 按目标动态创建，只读权限</span></div>
      <div class="chips" style="margin-top:10px">${specs || `<span class="hint">本次未派生专家；遇到归类、原产地或审价争议时，Planner 会自动创建。</span>`}</div>
    </div>
    <div class="l5-grid">
      <div class="card">
        <div class="orch-sum-h"><b>经验教训库</b><span class="hint">${c.lessons || 0} 条 · 自动召回注入下次会审</span></div>
        <div class="hist-list">${lessons}</div>
      </div>
      <div class="card">
        <div class="orch-sum-h"><b>规则补丁</b>
          <span class="hint">每条可展开：会审 → 教训 → 补丁 → 规则 → 审批</span>
          <button class="btn line" id="patchPropose" style="margin-left:auto"${S.l5Busy || S.readonly ? " disabled" : ""}>${S.readonly ? "只读模式" : (S.l5Busy ? "扫描中…" : "扫描生成补丁")}</button></div>
        <div class="hist-list">${patches}</div>
      </div>
    </div>
    <div class="card" style="margin-top:14px">
      <div class="orch-sum-h"><b>审批留痕</b><span class="hint">提案 / 批准 / 驳回 / 撤回，每次操作都可追溯</span></div>
      <div class="hist-list">${logs.length ? logs.map((x) => {
        const act = { propose: "提案", approve: "批准", reject: "驳回", rollback: "撤回" }[x.action] || x.action || "操作";
        const cls = x.action === "approve" ? "ok" : x.action === "reject" ? "no" : "warn";
        return `<div class="hist-row">
          <span class="vd ${cls}">${act}</span>
          <div class="hist-b">
            <div class="hist-n">${esc(x.title || x.detail || "补丁")}</div>
            <div class="hint">${esc(x.actor || "—")} · ${esc(x.at || "")}</div>
          </div>
        </div>`;
      }).join("") : `<div class="hint">暂无操作记录；批准或驳回补丁后会在这里留痕。</div>`}</div>
    </div>
    <div class="card" style="margin-top:14px">
      <div class="orch-sum-h"><b>知识库问答自评</b>
        <span class="hint">30 题标准测试集 · 门槛判定 / 口径计算 / 累计规则 / 单证流程 / 边界合规</span>
        <button class="btn line" id="qaRun" style="margin-left:auto"${S.qaBusy ? " disabled" : ""}>${S.qaBusy ? "评测中…" : "运行 30 题"}</button></div>
      ${qaBody()}
    </div>
  </div>`;
}

function qaBody() {
  const q = S.qa;
  const openBlock = `<div style="margin-top:16px;border-top:1px solid #ece5d8;padding-top:14px">
      <div class="orch-sum-h"><b>开放式问答抽检</b>
        <span class="hint">50 道真实口吻问题 · 大模型自由作答 · 判结论 / 条款 / 幻觉</span>
        <button class="btn line" id="qaOpenRun" style="margin-left:auto"${openBusy() || S.readonly ? " disabled" : ""}>${S.readonly ? "只读模式" : (openBusy() ? "抽检中…" : "抽检 50 题")}</button></div>
      ${openBody()}
    </div>`;
  if (!q || q.error) {
    return `<div class="hint" style="margin-top:10px">点「运行 30 题」，用标准答案逐题比对知识库口径与条款引用。</div>` + openBlock;
  }
  const typeName = { A: "门槛判定", B: "口径计算", C: "累计规则", D: "单证流程", E: "边界合规" };
  const chips = Object.entries(q.by_type || {}).map(([k, v]) =>
    `<span class="chip">${typeName[k] || k} ${v.passed}/${v.total}</span>`).join("");
  const fails = (q.items || []).filter((x) => !x.ok).map((x) => `
    <div class="hist-row"><span class="vd no">✗</span><div class="hist-b">
      <div class="hist-n">${esc(x.q)}</div>
      <div class="hint">${esc((x.fails || []).join("；"))}</div>
    </div></div>`).join("");
  return `<div style="display:flex;align-items:baseline;gap:14px;margin-top:12px">
      <div style="font-size:30px;font-weight:700;color:${q.accuracy === 100 ? "var(--green)" : "var(--red)"}">${q.accuracy}%</div>
      <div class="hint">${q.passed}/${q.total} 题通过 · 知识库 ${q.kb.clauses} 条条款 · 政策版本 ${esc(q.policy_version)}</div>
    </div>
    <div class="chips" style="margin-top:10px">${chips}</div>
    ${fails ? `<div class="hist-list" style="margin-top:10px">${fails}</div>`
            : `<div class="hint" style="margin-top:10px">全部通过：结论、条款引用与数值判定一致。</div>`}
    ${openBlock}`;
}

const openBusy = () => !!(S.qaOpen && S.qaOpen.running);

function openBody() {
  const o = S.qaOpen;
  if (!o) {
    return `<div class="hint" style="margin-top:10px">让 DeepSeek 用自己的话回答 50 道客户口吻的问题，再按结论、条款、幻觉三项打分。约需 5 分钟。</div>`;
  }
  if (o.running) {
    return `<div class="hint" style="margin-top:10px">正在逐题抽检：${o.finished || 0} / ${o.total || 50}（每题约 5–8 秒）</div>`;
  }
  if (o.error) return `<div class="hint" style="margin-top:10px">抽检失败：${esc(o.error)}</div>`;
  const r = o.result;
  if (!r) return `<div class="hint" style="margin-top:10px">尚未开始。</div>`;
  const bad = (r.items || []).filter((x) => !x.ok).slice(0, 8).map((x) => `
    <div class="hist-row"><span class="vd no">✗</span><div class="hist-b">
      <div class="hist-n">${esc(x.q)}</div>
      <div class="hint">${esc([
        x.verdict_ok ? "" : "结论不符",
        x.clause_ok === false ? `条款应为 ${x.expect_clause}` : "",
        x.rate_ok === false ? "数值不符" : "",
        (x.fabricated || []).length ? `编造条款 ${x.fabricated.join(",")}` : ""].filter(Boolean).join("；"))}</div>
    </div></div>`).join("");
  return `<div style="display:flex;gap:22px;margin-top:12px;flex-wrap:wrap">
      <div><div class="hint">结论准确率</div><div style="font-size:22px;font-weight:700;color:var(--green)">${r.verdict_rate}%</div></div>
      <div><div class="hint">条款引用正确率</div><div style="font-size:22px;font-weight:700">${r.clause_rate}%</div></div>
      <div><div class="hint">编造条款</div><div style="font-size:22px;font-weight:700;color:${r.fabrication_count ? "var(--red)" : "var(--green)"}">${r.fabrication_count}</div></div>
      <div><div class="hint">综合通过</div><div style="font-size:22px;font-weight:700;color:${r.overall_rate === 100 ? "var(--green)" : "var(--red)"}">${r.overall_rate}%</div></div>
      <div><div class="hint">平均耗时</div><div style="font-size:22px;font-weight:700">${(r.avg_ms / 1000).toFixed(1)}s</div></div>
    </div>
    <div class="hint" style="margin-top:8px">引擎 ${esc(r.engine || "—")} · ${r.total} 题 · 结论 ${r.verdict_rate}% / 条款 ${r.clause_rate}% / 综合 ${r.overall_rate}%</div>
    ${bad ? `<div class="hist-list" style="margin-top:10px">${bad}</div>` : `<div class="hint" style="margin-top:10px">50 题全部通过：结论、条款、数值均正确，无编造政策。</div>`}`;
}

async function runQaOpen() {
  if (roBlocked()) return;
  if (openBusy()) return;
  try {
    const r = await fetch("/api/qa/open", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    S.qaOpen = await r.json();
    render();
    if (S.qaOpenTimer) clearInterval(S.qaOpenTimer);
    S.qaOpenTimer = setInterval(pollQaOpen, 3000);
  } catch (e) {
    toast("抽检启动失败：" + e.message);
  }
}

async function pollQaOpen() {
  try {
    const r = await fetch("/api/qa/open");
    S.qaOpen = await r.json();
    if (!S.qaOpen.running) {
      clearInterval(S.qaOpenTimer);
      S.qaOpenTimer = null;
      const res = S.qaOpen.result;
      if (res) toast(`开放式抽检完成：综合通过 ${res.overall_rate}%`);
    }
    if (S.tab === "selfevo") render();
  } catch (e) { /* 静默 */ }
}

/* ------------------------------------------------------------ render */
/* ------------------------------------------------------------ 11 出海：出口退税 + 原产地 */
const EX_DESTS = ["东盟 · RCEP", "东盟 · 中国—东盟 FTA", "欧盟", "美国", "中东"];

function exportStampOf() {
  if (!S.modeling) return "demo";
  const p = modelingProfile(S.modeling);
  const key = [
    p.company, p.region, p.imported, p.price,
    p.self_produced_total, p.upstream_value_add, p.outsourced_amount,
    (p.domestic_items || []).map((x) => `${x.name}:${x.amount}:${x.self_produced}`).join(","),
    (p.processes || []).map((x) => `${x.name}:${x.value_add}`).join(","),
  ].join("|");
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
  return `${h}:${key.length}`;
}

function viewExport() {
  const stamp = exportStampOf();
  if (S.exportStamp !== stamp) {
    S.exportStamp = stamp;
    S.exportRes = null;
    S.exportOpts = null;
    S.exportErr = "";
  }
  const r = S.exportRes;
  if (!r) {
    if (S.exportErr) {
      return `<div class="card"><div class="card-title"><b>出口测算没跑起来</b></div>
        <div class="hint" style="color:#b23b2e">${esc(S.exportErr)}</div>
        <button class="btn hi" id="exRetry" style="margin-top:10px">重试</button></div>`;
    }
    if (!S.exportBusy) setTimeout(() => loadExport(), 0);
    return `<div class="card"><div class="hint">正在按当前企业档案测算出口退税与原产地…</div></div>`;
  }
  const o = S.exportOpts || r.inputs;
  const customDest = !EX_DESTS.includes(o.dest);
  const origin = r.origin, refund = r.refund, tariff = r.tariff, total = r.total;
  const okBadge = origin.ok
    ? `<span class="badge ok">原产资格成立</span>`
    : `<span class="badge bad">原产资格不成立</span>`;
  const prefBadge = tariff.saving_year > 0
    ? `<span class="badge ok">可享协定税率 ${f(tariff.applied * 100, 1)}%</span>`
    : `<span class="badge bad">按 MFN ${f(tariff.mfn * 100, 1)}% 征税</span>`;
  const opt = (v, cur) => `<option ${v === cur ? "selected" : ""}>${esc(v)}</option>`;
  const kpi = (label, val, sub, color) => `<div class="card">
      <div class="card-title">${esc(label)}</div>
      <div style="font-size:30px;font-weight:700;color:${color};line-height:1.2">${val}</div>
      <div class="hint" style="margin-top:6px">${sub}</div>
    </div>`;
  const rows = r.table.map((x) => `<tr>
      <td class="name">${esc(x.item)}</td>
      <td class="r"><b>${f(x.value)}</b> <span class="hint">${esc(x.unit)}</span></td>
      <td class="hint">${esc(x.formula)}</td>
    </tr>`).join("");
  const risks = r.risks.map((x) => `<div class="risk ${x.level === "high" ? "high" : "mid"}">
      <b>${esc(x.text)}</b><span>${esc(x.advice)}</span></div>`).join("");
  const checks = r.checklist.map((x) => `<tr>
      <td class="name">${esc(x.name)}</td><td>${esc(x.clause)}</td><td>${esc(x.owner)}</td>
    </tr>`).join("");
  const clauses = r.clauses.map((c) => `<div style="padding:10px 0;border-bottom:1px dashed var(--line)">
      <b>${esc(c.id)} ${esc(c.title)}</b>
      <div class="hint" style="margin-top:4px;line-height:1.75">${esc(c.text)}</div>
      <div class="hint" style="margin-top:4px">依据：${esc(c.source)}</div>
    </div>`).join("");

  const batchNo = o.batches || S.d.annual_batches || 30;
  const dutyPerBatch = Number(S.d.plan.saving || 0);
  const dutyYear = dutyPerBatch * (S.d.annual_batches || 30);
  const exPerBatch = total.sum_year / (batchNo || 1);
  const dual = `<div class="card section-gap">
    <div class="card-title"><b>双线对照</b>　同一批货二选一：内销免关税，还是出口退税 + 协定税率</div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:10px">
      <div><div class="hint">内销 · 单批免关税</div>
        <div style="font-size:26px;font-weight:700">${f(dutyPerBatch)} <span class="hint">万/批</span></div>
        <div class="hint">按当前方案年化 ${f(dutyYear)} 万</div></div>
      <div><div class="hint">出口 · 单批综合收益</div>
        <div style="font-size:26px;font-weight:700;color:var(--green)">${f(exPerBatch)} <span class="hint">万/批</span></div>
        <div class="hint">退税 ${f(total.refund_year / (batchNo || 1))} + 关税节省 ${f(total.tariff_year / (batchNo || 1))}，年化 ${f(total.sum_year)} 万</div></div>
      <div><div class="hint">建议</div>
        <div style="font-size:15px;font-weight:600;line-height:1.6">${exPerBatch > dutyPerBatch ? "出口单批收益更高，订单可优先进 11 页这条线" : "内销单批收益更高，优先走二线内销"}</div>
        <div class="hint">两条线的批次不能重复计算</div></div>
    </div>
  </div>`;

  return `<div class="view">
    <div class="card" style="margin-bottom:18px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
      <div><b>出口线 Agent</b>　<span class="hint">出口退税 + 原产地规则，与企业档案同源；这是与「二线内销免关税」并列的第二条路径</span></div>
      <button class="btn hi" id="exRun" ${S.exportBusy ? "disabled" : ""}>${S.exportBusy ? "重算中…" : "重新测算"}</button>
    </div>
    ${dual}

    <div class="card section-gap">
      <div class="card-title"><b>出口场景参数</b>　改任意一项即时重算</div>
      <div class="ex-form">
        <label>目的国 / 协定<select id="exDestSel">
          ${EX_DESTS.map((d) => `<option value="${esc(d)}" ${!customDest && o.dest === d ? "selected" : ""}>${esc(d)}</option>`).join("")}
          <option value="__custom" ${customDest ? "selected" : ""}>自定义（手动输入）</option>
        </select>
        <input id="exDest" data-ex value="${esc(customDest ? o.dest : "")}" placeholder="输入国家或地区，如：越南、印尼、沙特" style="${customDest ? "" : "display:none"}"></label>
        ${customDest ? `<label>该国 MFN 税率（%）<input id="exMfn" data-ex type="number" step="0.1" value="${f((o.mfn ?? 0.1) * 100, 1)}"></label>
        <label>协定税率（%，无协定填与 MFN 相同）<input id="exPref" data-ex type="number" step="0.1" value="${f((o.pref ?? 0.1) * 100, 1)}"></label>` : ""}
        <label>退税方式<select id="exMode" data-ex>
          <option ${o.mode === "生产企业" ? "selected" : ""}>生产企业（免抵退）</option>
          <option ${o.mode === "外贸企业" ? "selected" : ""}>外贸企业（免退税）</option>
        </select></label>
        <label>出口离岸价 FOB（万元/批）<input id="exFob" data-ex type="number" step="0.1" value="${o.fob}"></label>
        <label>年出口批次<input id="exBatches" data-ex type="number" step="1" value="${o.batches}"></label>
        <label>征税率（%）<input id="exVat" data-ex type="number" step="0.1" value="${f(o.vat_rate * 100, 1)}"></label>
        <label>退税率（%）<input id="exRefund" data-ex type="number" step="0.1" value="${f(o.refund_rate * 100, 1)}"></label>
        <label>进口 HS（前六位）<input id="exHsIn" data-ex value="${esc(o.hs_in)}"></label>
        <label>出口 HS（前六位）<input id="exHsOut" data-ex value="${esc(o.hs_out)}"></label>
        <label style="flex-direction:row;align-items:center;gap:8px;align-self:end">
          <input id="exAccum" data-ex type="checkbox" style="width:auto" ${o.accumulable ? "checked" : ""}>
          <span>进口料件持原产地证，可按区域累积（未勾选=按未持证计，VNM 全额计入）</span>
        </label>
      </div>
      <div class="hint" style="margin-top:8px">${esc(r.dest.note)}；退税率按商品编码确定，此处为演示口径。</div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:18px">
      ${kpi(refund.mode === "生产企业" ? "年出口退税（上限）" : "年出口退税", `${f(total.refund_year)} 万`, `${f(refund.per_batch)} 万 / 批 × ${o.batches} 批 · ${refund.mode}`, "var(--teal)")}
      ${kpi("目的国关税节省", `${f(total.tariff_year)} 万`, `${esc(r.dest.key)} · ${esc(r.dest.cert)}`, "var(--gold)")}
      ${kpi("合计可量化收益", `${f(total.sum_year)} 万`, `占出口额 ${f(total.yield_pct, 2)}% · 出口规模 ${f(total.scale)} 万`, "var(--navy)")}
    </div>

    <div class="two-col section-gap">
      <div class="card">
        <div class="card-title"><b>原产地规则判定</b>　${okBadge}</div>
        <div class="trace-formula" style="background:#0b1f33;color:#fff">
RVC = (${f(o.fob)} − ${f(origin.vnm)}) ÷ ${f(o.fob)} = ${f(origin.rvc, 1)}%
门槛：RVC ≥ ${f(origin.threshold, 0)}% 或 CTH（税则号前四位改变）</div>
        <table class="tbl" style="margin-top:10px">
          <tbody>
            <tr><td class="name">区域价值成分 RVC</td><td><b>${f(origin.rvc, 1)}%</b></td></tr>
            <tr><td class="name">非原产材料 VNM</td><td>${f(origin.vnm)} 万</td></tr>
            <tr><td class="name">税则号改变 CTH</td><td>${origin.cth ? "满足" : "不满足"}（${esc(origin.hs_in)} → ${esc(origin.hs_out)}）</td></tr>
            <tr><td class="name">判定结论</td><td>${origin.ok ? "原产货物，可申领证书" : "非原产，不能享协定税率"}</td></tr>
          </tbody>
        </table>
        <div class="hint" style="margin-top:10px;line-height:1.8">${esc(origin.reason)}</div>
      </div>
      <div class="card">
        <div class="card-title"><b>目的国关税</b>　${prefBadge}</div>
        <table class="tbl">
          <tbody>
            <tr><td class="name">协定 / 证书</td><td>${esc(r.dest.agreement)} · ${esc(r.dest.cert)}</td></tr>
            <tr><td class="name">MFN 税率</td><td>${f(tariff.mfn * 100, 1)}%</td></tr>
            <tr><td class="name">实际适用税率</td><td><b>${f(tariff.applied * 100, 1)}%</b></td></tr>
            <tr><td class="name">每批节省</td><td>${f(tariff.saving_batch)} 万</td></tr>
            <tr><td class="name">全年节省</td><td><b>${f(tariff.saving_year)} 万</b></td></tr>
          </tbody>
        </table>
        <div class="hint" style="margin-top:10px;line-height:1.8">${esc(r.dest.reason)}</div>
      </div>
    </div>

    <div class="card section-gap">
      <div class="card-title"><b>逐项计算底稿</b>　每一项都能对回公式</div>
      <table class="tbl">
        <thead><tr><th>项目</th><th>结果</th><th>公式 / 口径</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="hint" style="margin-top:10px;line-height:1.8">${esc(refund.note)}</div>
    </div>

    <div class="two-col section-gap">
      <div class="card">
        <div class="card-title"><b>出口单证清单</b>　共 ${r.checklist.length} 项</div>
        <table class="tbl">
          <thead><tr><th>单证</th><th>依据</th><th>负责人</th></tr></thead>
          <tbody>${checks}</tbody>
        </table>
      </div>
      <div class="card">
        <div class="card-title"><b>风险提示</b>　${r.risks.length} 条</div>
        <div class="tr-risks">${risks}</div>
      </div>
    </div>

    <div class="card section-gap">
      <div class="card-title"><b>政策依据</b>　出口线与内销线分开引用</div>
      ${clauses}
    </div>

    <div class="hint" style="margin-top:12px;line-height:1.8">${r.notes.map((n) => "· " + esc(n)).join("<br/>")}</div>
  </div>`;
}

function readExportOpts() {
  const base = S.exportOpts || {};
  const raw = (id) => { const el = $(id); return el ? el.value : null; };
  const num = (id) => { const v = parseFloat(raw(id)); return isFinite(v) ? v : null; };
  const o = { ...base };
  const get = (id, key) => { const v = raw(id); if (v != null && v !== "") o[key] = v; };
  const destSel = $("exDestSel");
  if (destSel && destSel.value === "__custom") {
    o.dest = raw("exDest") || "";
  } else {
    get("exDest", "dest");
  }
  if ($("exMfn") && !EX_DESTS.includes(o.dest)) {
    ["exMfn", "exPref"].forEach((id) => {
      const v = num(id);
      if (v != null) o[id === "exMfn" ? "mfn" : "pref"] = v / 100;
    });
  } else {
    delete o.mfn;
    delete o.pref;
  }
  const modeEl = $("exMode");
  if (modeEl) o.mode = modeEl.value.indexOf("外贸") === 0 ? "外贸企业" : "生产企业";
  ["exFob", "exBatches"].forEach((id) => {
    const v = num(id); if (v != null) o[id === "exFob" ? "fob" : "batches"] = v;
  });
  ["exVat", "exRefund"].forEach((id) => {
    const v = num(id);
    if (v != null) o[id === "exVat" ? "vat_rate" : "refund_rate"] = v / 100;
  });
  const acc = $("exAccum");
  if (acc) o.accumulable = acc.checked;
  ["exHsIn", "exHsOut"].forEach((id) => {
    const v = raw(id);
    if (v) o[id === "exHsIn" ? "hs_in" : "hs_out"] = v.trim();
  });
  return o;
}

async function loadExport() {
  if (S.exportBusy) return;
  S.exportBusy = true;
  S.exportErr = "";
  const opts = readExportOpts();
  try {
    const r = await fetch("/api/export", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        profile: S.modeling ? modelingProfile(S.modeling) : undefined,
        opts,
      }),
    });
    const d = await r.json();
    if (d.error) throw new Error(d.error);
    S.exportRes = d;
    S.exportOpts = d.inputs;
  } catch (e) {
    S.exportErr = e.message;
    toast("出口测算失败：" + e.message);
  } finally {
    S.exportBusy = false;
    if (S.tab === "export") render();
  }
}

const VIEWS = { graph: viewGraph, dash: viewDash, plans: viewPlans, alloc: viewAlloc, docs: viewDocs, trace: viewTrace, agent: viewAgent, orchestra: viewOrchestra, flow: viewFlow, selfevo: viewSelfEvo, export: viewExport };

function render() {
  const ro = $("roBtn");
  if (ro) {
    ro.textContent = S.readonly ? "只读模式：开" : "只读模式：关";
    ro.classList.toggle("ro-on", S.readonly);
    ro.style.background = S.readonly ? "#fff4d6" : "#fffdf8";
    ro.style.color = S.readonly ? "#7a5b12" : "#0d6a5c";
    ro.style.borderColor = S.readonly ? "#e6c86a" : "#c8a24a";
    ro.style.fontWeight = "600";
  }
  const rb = $("roBanner");
  if (rb) rb.style.display = S.readonly ? "block" : "none";
  const meta = META[S.tab] || META.dash;
  $("eyebrow").textContent = meta[0];
  $("title").textContent = meta[1];
  if (!S.d || S.d.error) {
    $("view").innerHTML = `<div class="card"><div class="hint">正在加载测算数据…</div></div>`;
    return;
  }
  $("railVersion").textContent = S.d.version;
  $("planPillV").textContent = S.d.plan.name;
  if (S.d.generated_at) setSync(`已同步 ${S.d.generated_at.slice(11)}`);
  // 后台重绘时保留正在输入的表单控件，避免重建 DOM 打断输入或丢字符
  let keepInput = null;
  const ae = document.activeElement;
  if (S.tab === "graph" && ae && ae.closest && ae.closest(".mform") && ae.id) {
    keepInput = { id: ae.id, value: ("value" in ae) ? ae.value : undefined,
                  start: ae.selectionStart, end: ae.selectionEnd };
  }
  $("view").innerHTML = (() => {
    try { return VIEWS[S.tab](); }
    catch (e) {
      console.error(e);
      return `<div class="card"><div class="card-title"><b>这一页渲染失败了</b></div>
        <div class="hint">${esc(e && e.message || String(e))}</div>
        <div class="hint">多半是当前档案缺少某个字段，换一个档案或点“运行轨迹”重算即可。</div></div>`;
    }
  })() + (["dash", "docs"].includes(S.tab) ? DISCLAIMER : "");

  if (keepInput) {
    const el = $(keepInput.id);
    if (el) {
      if (keepInput.value !== undefined && "value" in el) el.value = keepInput.value;
      try {
        el.focus({ preventScroll: true });
        if (keepInput.start != null) el.setSelectionRange(keepInput.start, keepInput.end);
      } catch (e) { /* 不支持 setSelectionRange 的控件忽略 */ }
    }
  }

  document.querySelectorAll("#nav button").forEach((b) =>
    b.classList.toggle("active", b.dataset.tab === S.tab));

  if (S.tab === "alloc") {
    requestAnimationFrame(() => {
      document.querySelectorAll(".bar-fill").forEach((el) => {
        el.style.width = el.dataset.w + "%";
      });
    });
  }
  if (S.tab === "graph") {
    const bf = $("bomFile");
    if (bf && !bf.dataset.bound) {
      bf.dataset.bound = "1";
      bf.addEventListener("change", onBomFile);
    }
  }
  if (S.tab === "trace") {
    const input = $("clauseSearch");
    if (input) {
      input.addEventListener("input", () => {
        const q = input.value.trim();
        document.querySelectorAll("#clauseList .clause").forEach((el) => {
          el.style.display = !q || el.textContent.includes(q) ? "" : "none";
        });
      });
    }
  }
  if (S.tab === "docs") {
    const btn = $("exportBtn");
    if (btn) btn.addEventListener("click", exportReport);
    const vl = $("verifyLink");
    if (vl) vl.addEventListener("click", copyVerifyLink);
  }
  if (S.tab === "export") {
    const btn = $("exRun");
    if (btn) btn.addEventListener("click", () => loadExport());
    const retry = $("exRetry");
    if (retry) retry.addEventListener("click", () => loadExport());
    const destSel = $("exDestSel");
    if (destSel) destSel.addEventListener("change", () => {
      const custom = destSel.value === "__custom";
      const inp = $("exDest");
      if (inp) {
        inp.style.display = custom ? "" : "none";
        inp.value = custom ? "" : destSel.value;
        if (custom) { inp.focus(); return; }   // 等用户输入后再重算
      }
      clearTimeout(S.exTimer);
      S.exTimer = setTimeout(() => loadExport(), 0);
    });
    document.querySelectorAll("[data-ex]").forEach((el) => {
      const quick = el.tagName === "SELECT" || el.type === "checkbox";
      el.addEventListener(quick ? "change" : "input", () => {
        clearTimeout(S.exTimer);
        S.exTimer = setTimeout(() => loadExport(), quick ? 0 : 450);
      });
    });
    document.querySelectorAll("[data-ex-commit]").forEach((el) => {
      el.addEventListener("change", () => {
        clearTimeout(S.exTimer);
        S.exTimer = setTimeout(() => loadExport(), 0);
      });
    });
  }
  renderGuide();
}

async function copyVerifyLink() {
  try {
    const t = await ensureTaskForCurrentArchive();
    let tid = (t && t.id) || (S.task && S.task.id) || (S.tasks[0] && S.tasks[0].id);
    if (!tid) {
      const tr = await fetch("/api/tasks");
      if (tr.ok) {
        const ts = (await tr.json()).tasks || [];
        tid = ts[0] && ts[0].id;
      }
    }
    if (!tid) { toast("暂无底稿任务，请先在 02 页运行智能测算"); return; }
    const r = await fetch(`/api/verify/token?task=${encodeURIComponent(tid)}`);
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.ok) throw new Error(d.error || "生成失败");
    const url = String(d.url || "");
    if (!url) throw new Error("服务端未返回核验链接");
    try {
      await copyText(url);
      toast(`核验链接已复制：${url}`);
    } catch (err) {
      window.open(url, "_blank");
      toast("自动复制被浏览器拦截，已打开核验页，请复制地址栏链接");
    }
  } catch (e) {
    toast("复制失败：" + e.message);
  }
}

/** 兼容 http:// 与旧浏览器：优先 Clipboard API，降级 execCommand。 */
function copyText(text) {
  const s = String(text || "");
  if (!s) return Promise.reject(new Error("没有可复制的内容"));
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(s);
  }
  return new Promise((resolve, reject) => {
    const ta = document.createElement("textarea");
    ta.value = s;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
    ta.remove();
    ok ? resolve() : reject(new Error("浏览器不允许自动复制"));
  });
}

async function exportReport() {
  try {
    const t = await ensureTaskForCurrentArchive();
    const tid = (t && t.id) || (S.task || {}).id || (S.tasks[0] || {}).id;
    if (tid) {
      const res = await fetch(`/api/report.pdf?id=${encodeURIComponent(tid)}`);
      const ct = res.headers.get("Content-Type") || "";
      if (res.ok && ct.includes("pdf")) {
        const blob = await res.blob();
        const a = document.createElement("a");
        const href = URL.createObjectURL(blob);
        a.href = href;
        a.download = `增值链_申报底稿_${tid}.pdf`;
        a.style.display = "none";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(href), 10000);
        toast("申报底稿已导出（PDF · 九节）");
        return;
      }
      const j = await res.json().catch(() => ({}));
      toast(j.error || "PDF 生成不可用，已打开底稿页，可用“打印”存为 PDF");
      window.open(`/task/report.html?id=${encodeURIComponent(tid)}`, "_blank");
      return;
    }
    const q = new URLSearchParams({ plan: S.d.plan_key });
    if (S.modeling) q.set("profile", JSON.stringify(modelingProfile(S.modeling)));
    const res = await fetch(`/api/report?${q.toString()}`);
    const text = await res.text();
    const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    const a = document.createElement("a");
    const href = URL.createObjectURL(blob);
    a.href = href;
    a.download = `增值链_测算底稿_${S.d.plan_key}.md`;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 10000);
    toast("已导出测算摘要（Markdown）");
  } catch (e) {
    toast("导出失败：" + e.message);
  }
}

async function applyPlan(key) {
  try {
    setSync("重算中…", true);
    const prof = S.modeling ? modelingProfile(S.modeling) : null;
    const data = await loadStateWithProfile(prof, key);
    S.task = null;  // 方案变了，旧任务不再代表当前口径
    const u = new URL(location.href);
    u.searchParams.set("plan", key);
    u.hash = S.tab;
    history.replaceState(null, "", u);
    render();
    toast(`已应用：${data.plan.name}　增值率 ${data.calc.rate_pct}%　${data.total_ms} ms`);
  } catch (e) {
    setSync("同步失败");
    toast("应用失败：" + e.message);
  }
}

function setHash(tab) {
  const u = new URL(location.href);
  u.hash = tab;
  history.replaceState(null, "", u);
}

/* ------------------------------------------------------------ search */
let searchTimer = null;
let searchSeq = 0;

function setSync(text, busy) {
  const t = $("syncText");
  if (!t) return;
  t.textContent = text;
  $("syncState").classList.toggle("busy", !!busy);
}

function closeSearch() {
  $("searchPop").classList.remove("on");
}

async function runSearch(q) {
  const pop = $("searchPop");
  if (!q) {
    S.searchResults = [];
    closeSearch();
    pop.innerHTML = "";
    return;
  }
  const seq = ++searchSeq;
  try {
    const r = await fetch(`/api/search?q=${encodeURIComponent(q)}&plan=${encodeURIComponent(S.d.plan_key)}`);
    const data = await r.json();
    if (seq !== searchSeq) return;
    const list = data.results || [];
    S.searchResults = list;
    pop.innerHTML = list.length
      ? list.map((x, i) => `<div class="sr" data-idx="${i}">
          <span class="sr-t">${esc(x.type)}</span>
          <div class="sr-b"><div class="sr-n">${esc(x.title)}</div>
          <div class="sr-s">${esc(x.sub || "")}</div></div>
        </div>`).join("")
      : `<div class="search-empty">没有匹配项。试试“自产 / 累计 / 单证 / 分配”</div>`;
    pop.classList.add("on");
  } catch (e) {
    pop.innerHTML = `<div class="search-empty">搜索失败：${esc(e.message)}</div>`;
    pop.classList.add("on");
  }
}

function pickSearch(x) {
  if (!x) return;
  closeSearch();
  if (x.apply && x.plan) {
    S.tab = "plans";
    render();
    applyPlan(x.plan);
    return;
  }
  S.tab = x.tab;
  if (x.clause) {
    S.clauseId = x.clause;
    const t = S.d.traces.find((z) => z.clause === x.clause);
    if (t) S.traceKey = t.key;
  }
  setHash(S.tab);
  render();
}

/* ------------------------------------------------------------ live sync */
let syncing = false;
async function syncNow(manual) {
  if (syncing || !S.d) return;
  syncing = true;
  setSync("同步中…", true);
  try {
    const prev = S.d;
    const prof = S.modeling ? modelingProfile(S.modeling) : null;
    const data = await loadStateWithProfile(prof, prev.plan_key);
    const changed = data.calc.rate_pct !== prev.calc.rate_pct
      || data.plan_key !== prev.plan_key
      || data.checklist.ready !== prev.checklist.ready;
    if (changed) render();
    else setSync(`已同步 ${data.generated_at.slice(11)}`);
    if (manual) {
      setSync(`已重算 ${data.calc.rate_pct}%`, false);
      toast(`已重新计算：${data.calc.rate_pct}% · ${data.total_ms} ms`);
      setTimeout(() => {
        if (S.d) setSync(`已同步 ${S.d.generated_at.slice(11)}`);
      }, 1600);
    }
  } catch (e) {
    setSync("同步失败", false);
    if (manual) toast("同步失败：" + e.message);
  } finally {
    syncing = false;
  }
}

/* ------------------------------------------------------------ chat */
function scrollLog() {
  const el = $("chatLog");
  if (el) el.scrollTop = el.scrollHeight;
}

/* 等待模型时的“思考中”提示：文案随时间推进，避免用户以为页面卡死 */
let thinkTimer = null, thinkStart = 0;
const THINK_STAGES = [
  [0, "正在理解问题…"],
  [4, "正在选择工具并调用规则引擎…"],
  [10, "正在核对条款与单证…"],
  [18, "正在组织答复（模型推理较慢，请稍候）…"],
];
function startThinkTicker() {
  stopThinkTicker();
  thinkStart = Date.now();
  const tick = () => {
    const t = $("thinkText");
    if (!t) return;
    const sec = Math.floor((Date.now() - thinkStart) / 1000);
    const stage = THINK_STAGES.reduce((acc, s) => (sec >= s[0] ? s[1] : acc), THINK_STAGES[0][1]);
    t.textContent = `${stage}（已等待 ${sec} 秒）`;
    if (sec >= 30) {
      const note = $("thinkSlow");
      if (note) note.style.display = "block";
    }
  };
  tick();
  thinkTimer = setInterval(tick, 1000);
}
function stopThinkTicker() {
  if (thinkTimer) clearInterval(thinkTimer);
  thinkTimer = null;
}

async function sendChat(text) {
  const content = String(text || "").trim();
  if (!content || S.busy) return;
  if (navigator.onLine === false) {
    S.chat.push({ role: "user", content });
    if (!S.netOffline && !S.localDeclined) {
      const ok = await askSwitchLocal("当前没有网络，无法使用在线大模型。是否切换到本地离线模式？");
      if (ok) { S.netOffline = true; toast("已切换本地离线模式"); }
      else { S.localDeclined = true; toast("已保持在线模式"); }
    }
    S.chat.push({ role: "assistant", content: S.netOffline
      ? "已切换到本地离线模式，但当前设备仍没有网络，暂时无法连接测算服务。网络恢复后可直接继续提问。"
      : "当前网络已离线，无法连接测算服务。你选择了保持在线模式，网络恢复后可重试。" });
    render();
    scrollLog();
    return;
  }
  S.chat.push({ role: "user", content });
  S.busy = true;
  render();
  scrollLog();
  startThinkTicker();
  try {
    const history = S.chat.slice(0, -1).slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));
    const r = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: content, history, plan: S.d.plan_key,
        docs: S.docs, llm: !(S.offlineDemo || S.netOffline || S.llmDown),
        export_opts: S.exportOpts || undefined,
        profile: S.modeling ? modelingProfile(S.modeling) : null,
      }),
    });
    const data = await r.json();
    if (data.error) throw new Error(data.error);
    const expectedOnline = !S.offlineDemo && !S.netOffline && !S.llmDown;
    let autoOffline = false;
    let localNote = false;
    if (data.engine === "offline" && expectedOnline) {
      if (!S.localDeclined) {
        const ok = await askSwitchLocal(
          "在线大模型暂时不可用（网络异常或超时）。是否切换到本地离线模式？" +
          "切换后数字仍由规则引擎计算，结果不变。");
        if (ok) { S.llmDown = true; autoOffline = true; toast("已切换本地离线模式"); }
        else { S.localDeclined = true; localNote = true; toast("已保持在线模式"); }
      } else {
        localNote = true;
      }
    } else if (data.engine === "deepseek") {
      S.llmDown = false;
      S.localDeclined = false;
    }
    S.chat.push({ role: "assistant", content: data.reply, trace: data.trace,
      engine: data.engine, steps: data.steps, total_ms: data.total_ms,
      auto_offline: autoOffline, local_note: localNote });
  } catch (e) {
    if (navigator.onLine === false) {
      if (!S.netOffline && !S.localDeclined) {
        const ok = await askSwitchLocal("网络已断开，是否切换到本地离线模式？");
        if (ok) { S.netOffline = true; toast("已切换本地离线模式"); }
        else { S.localDeclined = true; toast("已保持在线模式"); }
      }
      S.chat.push({ role: "assistant", content: S.netOffline
        ? "网络已断开：已切换本地离线模式，但当前无法连接测算服务。网络恢复后可直接继续提问。"
        : "网络已断开：你选择了保持在线模式，暂时无法连接测算服务。网络恢复后可重试。" });
    } else {
      S.chat.push({ role: "assistant", content: "调用失败：" + e.message });
    }
  } finally {
    stopThinkTicker();
    S.busy = false;
    render();
    scrollLog();
  }
}

async function uploadDoc(file) {
  if (roBlocked()) return;
  if (!file) return;
  toast("正在解析 " + file.name + " …");
  try {
    const b64 = await new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(String(fr.result).split(",")[1] || "");
      fr.onerror = rej;
      fr.readAsDataURL(file);
    });
    const r = await fetch("/api/upload", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: file.name, data: b64 }),
    });
    const d = await r.json();
    if (d.error) throw new Error(d.error);
    S.docs.push(d);
    const fields = d.fields || {};
    S.chat.push({ role: "assistant",
      content: `已解析《${d.name}》${d.ocr ? "（扫描件 OCR）" : ""}（${d.chars} 字）。识别到 HS：${(fields.hs_codes || []).join("、") || "未识别"}；`
        + `金额：${(fields.amounts || []).join("、") || "未识别"}；原产地：${(fields.origins || []).join("、") || "未识别"}。`
        + "你可以让我核对这张单证与申报口径是否一致。",
      trace: [{ type: "tool", name: "read_document", summary: "抽取字段", ms: 0 }],
      engine: "offline", steps: 1, total_ms: 0 });
    render();
    scrollLog();
    toast("已解析：" + d.name);
  } catch (e) {
    toast("上传失败：" + e.message);
  }
}





async function loadEval() {
  try {
    const r = await fetch("/api/eval");
    S.evalr = await r.json();
    if (S.tab === "flow") render();
  } catch (e) { /* 静默 */ }
}

async function loadL5() {
  try {
    const r = await fetch("/api/l5");
    S.l5 = await r.json();
    if (S.tab === "selfevo") render();
  } catch (e) { /* 静默 */ }
}

async function loadQa() {
  try {
    const r = await fetch("/api/qa");
    S.qa = await r.json();
    if (S.tab === "selfevo") render();
  } catch (e) { /* 静默 */ }
}

async function runQa() {
  if (S.qaBusy) return;
  S.qaBusy = true;
  render();
  try {
    await loadQa();
    toast(S.qa && S.qa.accuracy === 100
      ? `知识库问答自评：30/30 全部通过`
      : `自评完成：${S.qa ? S.qa.passed : 0}/${S.qa ? S.qa.total : 0}`);
  } catch (e) {
    toast("评测失败：" + e.message);
  }
  S.qaBusy = false;
  render();
}

async function proposePatches() {
  if (roBlocked()) return;
  if (S.l5Busy) return;
  S.l5Busy = true;
  render();
  try {
    const r = await fetch("/api/patch/propose", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
    });
    const d = await r.json();
    if (d.error) throw new Error(d.error);
    const n = (d.proposed || []).length;
    await loadL5();
    toast(n ? `生成 ${n} 条补丁提案，待人工批准` : "没有新的补丁可生成");
  } catch (e) {
    toast("生成失败：" + e.message);
  } finally {
    S.l5Busy = false;
    render();
  }
}

async function reviewPatch(id, status) {
  if (roBlocked()) return;
  try {
    const r = await fetch("/api/patch/review", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: Number(id), status }),
    });
    const d = await r.json();
    if (d.error) throw new Error(d.error);
    await loadL5();
    toast(status === "approved" ? "补丁已批准，下次会审自动生效"
      : status === "rejected" ? "补丁已驳回"
      : "已撤回，规则回到待批状态，不再注入会审");
  } catch (e) {
    toast("操作失败：" + e.message);
  }
}

async function loadFlows() {
  try {
    const r = await fetch("/api/workflow/list");
    const d = await r.json();
    S.flows = d.flows || [];
    if (!S.flow && S.flows.length) S.flow = await fetchFlow(S.flows[0].id);
    if (S.tab === "flow") render();
  } catch (e) { /* 静默 */ }
}

async function fetchFlow(id) {
  const r = await fetch("/api/workflow?id=" + encodeURIComponent(id));
  const d = await r.json();
  return d.error ? null : d;
}

async function openFlow(id) {
  S.flow = await fetchFlow(id);
  render();
}

async function startFlow() {
  if (roBlocked()) return;
  const el = $("flowGoal");
  const goal = String((el ? el.value : S.goal) || defaultGoal()).trim() || "未命名批次";
  S.flowBusy = true; render();
  try {
    const r = await fetch("/api/workflow/start", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ goal, plan: S.d.plan_key,
        profile: S.modeling ? modelingProfile(S.modeling) : null }),
    });
    const d = await r.json();
    if (d.error) throw new Error(d.error);
    S.flow = d.flow; await loadFlows();
    toast(`已建单 #${d.flow.id}，起始状态 RECEIVED`);
  } catch (e) { toast("建单失败：" + e.message); }
  finally { S.flowBusy = false; render(); }
}

async function advanceFlow(action) {
  if (roBlocked()) return;
  if (!S.flow || S.flowBusy) return;
  const actor = ($("flowActor") || {}).value || "";
  const role = ($("flowRole") || {}).value || "";
  S.flowBusy = true; render();
  try {
    const url = action === "reject" ? "/api/workflow/reject" : "/api/workflow/advance";
    const payload = action === "reject"
      ? { id: S.flow.id, actor: actor || "海关", reason: "单证或口径不实，退回补正" }
      : { id: S.flow.id, actor, role };
    const r = await fetch(url, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = await r.json();
    if (d.error) throw new Error(d.error);
    const bad = d.flow && d.flow.error;
    if (bad) throw new Error(bad);
    S.flow = d.flow;
    toast(bad ? bad : `已推进至 ${d.flow.state}${d.flow.receipt_no ? " · 回执 " + d.flow.receipt_no : ""}`);
    await loadFlows();
  } catch (e) { toast(e.message); }
  finally { S.flowBusy = false; render(); }
}

async function loadCases() {
  try {
    const r = await fetch("/api/cases?limit=8");
    const d = await r.json();
    S.cases = d.cases || [];
    if (S.tab === "orchestra") render();
  } catch (e) { /* 静默 */ }
}

async function markOutcome(id, outcome) {
  if (roBlocked()) return;
  try {
    await fetch("/api/cases/outcome", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, outcome, note: "界面标记" }),
    });
    toast(outcome === "granted" ? "已标记：海关准予享惠" : "已标记：申报被驳回");
    loadCases();
  } catch (e) { toast("标记失败：" + e.message); }
}

const REVIEW_ROLES = [
  { key: "planner", name: "Planner 规划员", duty: "拆目标 · 派角色 · 定轮次" },
  { key: "clerk", name: "Clerk 取证员", duty: "读单证 · 取事实 · 标缺失" },
  { key: "filer", name: "Filer 申报员", duty: "组链 · 复算增值率 · 出提案" },
  { key: "auditor", name: "Auditor 审核员", duty: "只读复核 · 可否决 · 退回补证" },
];

function railRoles() {
  const st = (S.review && S.review.roles) || {};
  const list = REVIEW_ROLES.slice();
  if (Object.keys(st).some((k) => k.indexOf("specialist") === 0 && st[k] !== "wait")) {
    list.splice(1, 0, { key: "specialist", name: "专项专家", duty: "按目标临时创建 · 只读工具" });
  }
  return list;
}

function roleLabel(key) {
  const r = REVIEW_ROLES.find((x) => x.key === key);
  if (r) return r.name;
  if (String(key).indexOf("specialist") === 0) return "专项专家";
  return key || "系统";
}

function railHtml() {
  const st = (S.review && S.review.roles) || {};
  const plannerDone = st.planner === "done";
  const secs = ((S.review && S.review.ms) || 0) / 1000;
  const active = Object.keys(st).find((k) => st[k] === "active");
  const head = S.orchBusy
    ? `<b>四方会审进行中</b><span class="hint">${active ? roleLabel(active) + " 正在工作" : "正在启动"} · ${secs.toFixed(1)} s</span>`
    : `<b>会审已完成</b><span class="hint">${secs >= 1 ? secs.toFixed(1) + " s" : ""}</span>`;
  const cells = railRoles().map((r, i) => {
    let stt = st[r.key] || "wait";
    if (stt === "wait" && plannerDone && r.key === "clerk") stt = "skip";
    const cls = stt === "done" ? "done" : stt === "active" ? "act" : stt === "skip" ? "skip" : "wait";
    const mark = stt === "done" ? "✓" : stt === "active" ? "●" : stt === "skip" ? "·" : String(i + 1);
    const ms = (S.review && S.review.msOf && S.review.msOf[r.key]) || null;
    return `<div class="rev-step ${cls}">
      <span class="rev-dot">${mark}</span>
      <div><b>${r.name}</b><div class="hint">${stt === "skip" ? "本单未派发（无上传单证）" : r.duty}</div>
      ${ms ? `<div class="rev-ms">${(ms / 1000).toFixed(1)} s</div>` : ""}</div>
    </div>`;
  }).join(`<span class="rev-link"></span>`);
  const logs = ((S.review && S.review.log) || []).slice(-3).map((e) => {
    const t = String(e.task || "").slice(0, 48);
    return `<div class="rev-log"><b>${esc(e.name || roleLabel(e.role))}</b>${esc(t)}${t ? "…" : ""}
      ${e.tools != null ? `　工具 ${e.tools} 次` : ""}${e.ms ? `　${(e.ms / 1000).toFixed(1)} s` : ""}</div>`;
  }).join("");
  return `<div class="orch-sum-h">${head}</div><div class="rev-track">${cells}</div>
    ${logs ? `<div class="rev-logs">${logs}</div>` : ""}
    <div class="hint" style="margin-top:8px">四个角色逐个点亮：Planner 派单 → Clerk 取证 → Filer 提案 → Auditor 只读复核；遇到归类/原产地争议时 Planner 会临时造一个专项专家，数字仍由规则引擎算。</div>`;
}

function paintReview() {
  const el = $("revRail");
  if (!el) { render(); return; }
  el.innerHTML = railHtml();
}

async function runOrchestra() {
  if (roBlocked()) return;
  const el = $("goalInput");
  const goal = String((el ? el.value : S.goal) || defaultGoal()).trim();
  if (!goal || S.orchBusy) return;
  S.goal = goal;
  S.orchBusy = true;
  S.review = { id: null, roles: { planner: "wait", clerk: "wait", filer: "wait", auditor: "wait" },
    log: [], ms: 0, msOf: {} };
  render();
  try {
    const r = await fetch("/api/orchestra/start", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ goal, plan: S.d.plan_key, docs: S.docs,
        llm: true, export_opts: S.exportOpts || undefined,
        profile: S.modeling ? modelingProfile(S.modeling) : null }),
    });
    const d = await r.json();
    if (d.error) throw new Error(d.error);
    S.review.id = d.id;
    const out = await pollReview(d.id);
    S.orch = out;
    const label = out.verdict === "approve" ? "通过" : out.verdict === "reject" ? "否决" : "需修订";
    const si = out.self_improve || {};
    const extra = si.lessons_added ? ` · 沉淀 ${si.lessons_added} 条教训` : "";
    toast(`会审完成：${label} · ${out.rounds_used} 轮 · ${(out.total_ms / 1000).toFixed(1)} s${extra}`);
    loadCases();
    loadL5();
  } catch (e) {
    toast("会审失败：" + e.message);
  } finally {
    S.orchBusy = false;
    render();
    setTimeout(() => { S.review = null; }, 1200);
  }
}

async function pollReview(id) {
  const t0 = Date.now();
  let lastCount = 0;
  for (;;) {
    await new Promise((res) => setTimeout(res, 500));
    const r = await fetch(`/api/orchestra/status?id=${encodeURIComponent(id)}`);
    const d = await r.json();
    if (d.error) throw new Error(d.error);
    const evs = d.events || [];
    if (evs.length > lastCount) {
      evs.slice(lastCount).forEach((ev) => {
        if (!ev.role) return;
        if (!S.review.roles[ev.role]) S.review.roles[ev.role] = "wait";
        if (ev.phase === "start") S.review.roles[ev.role] = "active";
        if (ev.phase === "done") {
          S.review.roles[ev.role] = "done";
          if (ev.ms) S.review.msOf[ev.role] = ev.ms;
        }
      });
      lastCount = evs.length;
      S.review.log = evs;
    }
    S.review.ms = d.ms || 0;
    paintReview();
    if (d.done) {
      if (d.error) throw new Error(d.error);
      Object.keys(S.review.roles).forEach((k) => { S.review.roles[k] = "done"; });
      paintReview();
      return d.result;
    }
    if (Date.now() - t0 > 150000) throw new Error("会审超时（150 s），请稍后重试");
  }
}

let toastTimer = null;
function toast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("on"), 3000);
}

/* 断网/大模型不可用时，先询问是否切换本地模式；确认后才切换 */
function askSwitchLocal(message) {
  return new Promise((resolve) => {
    if (S.askOpen) { resolve(false); return; }
    S.askOpen = true;
    const wrap = document.createElement("div");
    wrap.id = "localAsk";
    wrap.style.cssText = "position:fixed;inset:0;background:rgba(10,20,26,.45);display:flex;align-items:center;justify-content:center;z-index:120;padding:20px";
    wrap.innerHTML = `<div style="width:min(420px,100%);background:#fff;border-radius:14px;padding:20px 20px 16px;box-shadow:0 18px 50px rgba(0,0,0,.25)">
      <div style="font-size:15px;font-weight:700;color:#12262f;margin-bottom:8px">是否切换本地离线模式？</div>
      <div style="font-size:13px;line-height:1.7;color:#5b6d76">${esc(message)}</div>
      <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px">
        <button class="btn line" id="localNo">保持在线</button>
        <button class="btn hi" id="localYes">切换本地模式</button>
      </div></div>`;
    document.body.appendChild(wrap);
    const done = (ok) => {
      S.askOpen = false;
      wrap.remove();
      resolve(ok);
    };
    wrap.querySelector("#localYes").onclick = () => done(true);
    wrap.querySelector("#localNo").onclick = () => done(false);
    wrap.onclick = (ev) => { if (ev.target === wrap) done(false); };
  });
}

/* ------------------------------------------------------------ drawer */
const ORD = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩"];
const short = (h) => (h && h.length > 12 ? `${h.slice(0, 10)}…` : h || "genesis");
function renderDrawer() {
  $("drawerBody").innerHTML = `<div class="tsteps">${S.d.steps.map((s, i) => `
    <div class="tstep">
      <span class="tno">${ORD[i] || i + 1}</span>
      <div class="thead">
        <b class="tname">${esc(s.agent)}</b>
        <span class="trole">${esc(s.role)}</span>
        <span class="tms">规则 ${s.ms} ms</span>
      </div>
      <p class="tsum">${esc(s.summary)}</p>
      <div class="tproof">
        <code title="${esc(s.proof)}">#${esc(short(s.proof))}</code>
        <span>←</span>
        <code title="${esc(s.prev_proof || "genesis")}">${esc(short(s.prev_proof))}</code>
      </div>
    </div>`).join("")}</div>`;
}
function openDrawer(open) {
  $("drawer").classList.toggle("on", open);
  $("mask").classList.toggle("on", open);
  if (open) renderDrawer();
}

/* ------------------------------------------------------------ events */
let liveModelTimer = null;
function scheduleLiveModeling() {
  clearTimeout(liveModelTimer);
  liveModelTimer = setTimeout(liveModelingPreview, 550);
}

async function liveModelingPreview() {
  if (!document.querySelector(".mform")) return;
  const payload = readModelingForm();
  if (!payload.company) return;       // 只要求企业名存在；BOM/工序留空时后端按行业模板补全
  try {
    const r = await fetch("/api/modeling?preview=1", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = await r.json();
    if (d.error) return;
    S.modeling = d; S.modelingDraft = payload; S.modelingLive = true;
    const res = $("mgResult"), pan = $("mgPanels");
    if (res) res.innerHTML = modelingResultHTML();
    if (pan) pan.innerHTML = modelingPanelsHTML();
    try { localStorage.setItem("accu_modeling", JSON.stringify({ draft: payload, result: d })); } catch (err) { /* 忽略 */ }
    try {
      await loadStateWithProfile(modelingProfile(d));
      if (S.tab !== "graph") render();   // 其他页签打开时，测算/方案/分配/单证随输入即时刷新
    } catch (err) { /* 测算刷新失败不影响建模展示 */ }
  } catch (err) { /* 网络异常时保留上一次结果 */ }
}

document.addEventListener("input", (e) => {
  if (e.target.id === "wanTeRange") { updateWanTe(Number(e.target.value)); return; }
  if (e.target.closest && e.target.closest(".mform")) scheduleLiveModeling();
});
document.addEventListener("change", (e) => {
  if (e.target.id === "mRegionSel") {
    const custom = e.target.value === "__custom";
    const inp = $("mRegion");
    if (inp) {
      inp.style.display = custom ? "" : "none";
      inp.value = custom ? "" : e.target.value;
      if (custom) inp.focus();
    }
    if (!custom) scheduleLiveModeling();
    return;
  }
  if (e.target.closest && (e.target.closest(".mform") || e.target.closest("#mRegion") || e.target.closest("#mReg"))) {
    scheduleLiveModeling();
  }
});

document.addEventListener("click", (e) => {
  if (e.target.closest("#roBtn")) {
    S.readonly = !S.readonly;
    try { sessionStorage.setItem("accu_readonly", S.readonly ? "1" : "0"); } catch (err) { /* 忽略 */ }
    render();
    toast(S.readonly ? "已开启只读模式：写操作已禁用" : "已关闭只读模式：可以写入");
    return;
  }
  if (e.target.closest("#guideFab")) {
    if (!S.guide.log.length) guideReset(); else S.guide.open = true;
    renderGuide(true);
    return;
  }
  if (e.target.closest("#guideClose")) {
    S.guide.open = false;
    try { sessionStorage.setItem("accu_guide_seen", "1"); } catch (err) { /* 忽略 */ }
    renderGuide(true);
    return;
  }
  if (e.target.closest("#guideSkip")) {
    S.guide.open = false;
    try { sessionStorage.setItem("accu_guide_seen", "1"); } catch (err) { /* 忽略 */ }
    renderGuide(true);
    toast("可直接在 01 页填表；需要时点右下角「AI 建档引导」");
    return;
  }
  const gchip = e.target.closest("[data-gchip]");
  if (gchip) {
    const st = GUIDE_STEPS[S.guide.step];
    const c = st && st.chips[Number(gchip.dataset.gchip)];
    if (c) guideAnswer(c.label, c.value);
    return;
  }
  if (e.target.closest("#guideSend")) { guideFromInput(); return; }
  if (e.target.closest("#guideGoGraph")) { applyGuideDraft(true); return; }
  if (e.target.closest("#guideSubmit")) { applyGuideDraft(true); submitModeling(); return; }
  if (e.target.closest("#guideFlowStart")) { guideFlowGo(1); return; }
  if (e.target.closest("#guideGoExport")) {
    applyGuideDraft(true);
    setTimeout(() => guideFlowGo(FLOW_STEPS.length), 1400);
    return;
  }
  if (e.target.closest("#guideFlowNext")) { guideFlowGo(S.guide.flow + 1); return; }
  if (e.target.closest("#guideFlowPrev")) { guideFlowGo(S.guide.flow - 1); return; }
  if (e.target.closest("#guideFlowExit")) { guideFlowEnd(); return; }
  if (e.target.closest("#guideRestart")) { guideReset(); renderGuide(true); return; }

  const tabBtn = e.target.closest("#nav button");
  if (tabBtn) {
    stopTour();
    S.tab = tabBtn.dataset.tab;
    if (S.guide.flow) guideFlowSync(S.tab);
    setHash(S.tab); render(); return;
  }

  const tabLink = e.target.closest("[data-tab]");
  if (tabLink && !tabBtn && !tabLink.dataset.apply) {
    stopTour();
    S.tab = tabLink.dataset.tab;
    if (S.guide.flow) guideFlowSync(S.tab);
    setHash(S.tab); render(); return;
  }

  const sr = e.target.closest(".sr");
  if (sr) { pickSearch(S.searchResults[Number(sr.dataset.idx)]); return; }

  if (!e.target.closest(".tb-search")) closeSearch();

  if (e.target.closest("#syncState")) { syncNow(true); return; }

  if (e.target.closest("#bomImport")) {
    const fi = $("bomFile");
    if (fi) fi.click();
    return;
  }
  if (e.target.closest("#modelFill")) { fillModelingSample(); return; }
  if (e.target.closest("#modelReset")) {
    S.modeling = null; S.modelingDraft = null; S.modelingLive = false;
    try { localStorage.removeItem("accu_modeling"); } catch (err) { /* 忽略 */ }
    loadStateWithProfile(null).then(() => { render(); toast("已清除本次录入，回到演示基线"); })
      .catch((err) => { render(); toast("回到基线失败：" + err.message); });
    return;
  }
  if (e.target.closest("#modelSubmit")) { submitModeling().then(async () => { await Promise.all([loadArchives(), loadTasks(), (async () => { try { const r = await fetch("/api/agent/status"); if (r.ok) S.agentStatus = await r.json(); } catch (e) {} })()]); render(); }); return; }
  if (e.target.closest("#policyLoad")) { loadPolicy(); return; }
  if (e.target.closest("#taskRun")) { runSmartTask(); return; }
  if (e.target.closest("#taskReport")) { openTaskReport(); return; }
  const tk = e.target.closest("[data-task]");
  if (tk) { openTask(tk.dataset.task); return; }
  if (e.target.closest("#allocRun")) {
    const a = S.d.allocation;
    if (a && a.no_base) { toast("当前档案没有进口料件，不产生关税减免，暂无红利可分配"); return; }
    toast(`Shapley 分配完成：${a.players.map((p) => `${(S.d.graph.firms.find((x) => x.id === p) || {}).name || p} ${f(a.phi[p])} 万/年`).join(" · ")}，合计 ${f(a.total)} 万/年`);
    return;
  }

  if (e.target.closest("#evalRun")) { loadEval().then(() => toast("自评已刷新")); return; }
  if (e.target.closest("#qaRun")) { runQa(); return; }
  if (e.target.closest("#qaOpenRun")) { runQaOpen(); return; }
  if (e.target.closest("#patchPropose")) { proposePatches(); return; }
  const pt = e.target.closest("[data-patch]");
  if (pt) { reviewPatch(pt.dataset.patch, pt.dataset.act); return; }
  if (e.target.closest("#flowStart")) { startFlow(); return; }
  if (e.target.closest("#flowNext")) { advanceFlow("next"); return; }
  if (e.target.closest("#flowReject")) { advanceFlow("reject"); return; }
  const fr = e.target.closest("[data-flow]");
  if (fr) { openFlow(fr.dataset.flow); return; }

  if (e.target.closest("#orchRun")) { runOrchestra(); return; }
  const oc = e.target.closest("[data-outcome]");
  if (oc) { markOutcome(oc.dataset.case, oc.dataset.outcome); return; }
  const cg = e.target.closest("[data-case-goal]");
  if (cg) {
    S.goal = cg.dataset.caseGoal;
    const gi = $("goalInput");
    if (gi) gi.value = S.goal;
    return;
  }
  const preset = e.target.closest("[data-goal]");
  if (preset) {
    S.goal = preset.dataset.goal;
    const gi = $("goalInput");
    if (gi) gi.value = S.goal;
    runOrchestra();
    return;
  }

  if (e.target.closest("#fsBtn")) {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => toast("浏览器未允许全屏"));
    return;
  }

  if (e.target.closest("#tourBtn")) {
    if (S.tour) { stopTour(); toast("已停止自动巡演"); return; }
    S.tour = true;
    const keys = Object.keys(META);
    let i = Math.max(0, keys.indexOf(S.tab));
    const b = document.getElementById("tourBtn");
    if (b) b.textContent = "停止巡演";
    toast("自动巡演开始：每 12 秒切换一页，点击任意页签即停止");
    S.tourTimer = setInterval(() => {
      i = (i + 1) % keys.length;
      S.tab = keys[i];
      setHash(S.tab);
      render();
    }, 12000);
    return;
  }

  if (e.target.closest("#logoutBtn")) {
    fetch("/api/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })
      .catch(() => {})
      .finally(() => {
        try { localStorage.removeItem("accu_modeling"); sessionStorage.removeItem("accu_guide_seen"); } catch (err) { /* 忽略 */ }
        location.href = "/login";
      });
    return;
  }

  if (e.target.closest("#resetDemo")) {
    if (confirm("清除本机保存的建档档案，回到咖啡演示基线？")) {
      try { localStorage.removeItem("accu_modeling"); sessionStorage.removeItem("accu_guide_seen"); } catch (err) { /* 忽略 */ }
      // 带上 fresh=1，跳过服务端「最新档案」的自动恢复，否则刷新后又被旧档案盖回来
      location.href = location.pathname + "?fresh=1#graph";
    }
    return;
  }

  if (e.target.closest("#offlineToggle")) {
    const wasLocal = S.offlineDemo || S.netOffline || S.llmDown;
    if (wasLocal) {
      S.offlineDemo = false;
      S.llmDown = false;
      S.localDeclined = false;
      toast(S.netOffline ? "设备网络仍未连接；已恢复在线模式，联网后自动重试"
                         : "已恢复大模型规划");
    } else {
      S.offlineDemo = true;
      toast("断网演练：大模型已关闭，数字仍由规则引擎计算");
    }
    render();
    return;
  }

  if (e.target.closest("#chatSend")) {
    const el = $("chatInput");
    sendChat(el ? el.value : "");
    return;
  }
  const ask = e.target.closest("[data-ask]");
  if (ask) { sendChat(ask.dataset.ask); return; }

  const applyBtn = e.target.closest("[data-apply]");
  if (applyBtn) {
    if (applyBtn.dataset.tab) S.tab = applyBtn.dataset.tab;
    applyPlan(applyBtn.dataset.apply);
    return;
  }

  const traceBtn = e.target.closest("[data-trace]");
  if (traceBtn) { S.traceKey = traceBtn.dataset.trace; S.tab = "trace"; render(); return; }

  const clauseBtn = e.target.closest("[data-clause]");
  if (clauseBtn) {
    S.clauseId = clauseBtn.dataset.clause;
    const t = S.d.traces.find((x) => x.clause === S.clauseId);
    if (t) S.traceKey = t.key;
    render();
    return;
  }

  if (e.target.id === "drawerBtn") { openDrawer(true); return; }
  if (e.target.id === "drawerClose" || e.target.id === "mask") { openDrawer(false); }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") openDrawer(false);
  if (e.key === "1" && e.altKey) { S.tab = "graph"; render(); }
  if (e.key === "Enter" && e.target && e.target.id === "goalInput") {
    e.preventDefault();
    runOrchestra();
  }
  if (e.key === "Enter" && e.target && e.target.id === "chatInput") {
    e.preventDefault();
    sendChat(e.target.value);
  }
  if (e.key === "Enter" && e.target && e.target.id === "guideInput") {
    e.preventDefault();
    guideFromInput();
  }
});

document.addEventListener("change", (e) => {
  if (e.target && e.target.id === "fileInput") {
    const file = e.target.files && e.target.files[0];
    if (file) uploadDoc(file);
  }
});

/* ------------------------------------------------------------ live wiring */
const searchInput = $("globalSearch");
searchInput.addEventListener("input", () => {
  const q = searchInput.value.trim();
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => runSearch(q), 180);
});
searchInput.addEventListener("focus", () => {
  const q = searchInput.value.trim();
  if (q) runSearch(q);
});
searchInput.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { closeSearch(); searchInput.blur(); }
  if (e.key === "Enter") { e.preventDefault(); pickSearch((S.searchResults || [])[0]); }
});

$("syncState").addEventListener("click", (e) => {
  e.stopPropagation();
  syncNow(true);
});

setInterval(() => {
  if (!document.hidden) syncNow(false);
}, 20000);

/* ------------------------------------------------------------ boot */
(async function boot() {
  try {
    const bootParams = new URLSearchParams(location.search);
    const fresh = bootParams.get("fresh") === "1";
    if (fresh) {
      try { localStorage.removeItem("accu_modeling"); } catch (err) { /* 忽略 */ }
    }
    try {
      const saved = fresh ? null : JSON.parse(localStorage.getItem("accu_modeling") || "null");
      if (saved && saved.result && saved.result.graph) {
        S.modeling = saved.result; S.modelingDraft = saved.draft || null;
      }
    } catch (err) { /* 忽略损坏的本地缓存 */ }
    let restored = false;
    if (!S.modeling && !fresh) {
      try {
        const ar = await fetch("/api/archives/latest");
        const aj = ar.ok ? await ar.json() : null;
        if (aj && aj.result && aj.result.graph) {
          S.modeling = aj.result;
          S.modelingDraft = aj.result.input || null;
          restored = true;
        }
      } catch (err) { /* 服务器无档案时保持演示基线 */ }
    }

    // 会话过期跳登录前存的建档草稿：登录回来后恢复表单并自动预览一次
    let restoredDraft = false;
    try {
      const dr = JSON.parse(localStorage.getItem("accu_draft") || "null");
      if (dr && typeof dr === "object") {
        S.modelingDraft = dr;
        restoredDraft = true;
        localStorage.removeItem("accu_draft");
      }
    } catch (err) { /* 忽略损坏草稿 */ }

    const keepPlan = new URLSearchParams(location.search).get("plan");
    const prof = S.modeling ? modelingProfile(S.modeling) : null;
    const [stRes, statusRes] = await Promise.all([
      loadStateWithProfile(prof, keepPlan),
      fetch("/api/agent/status"),
    ]);
    if (!stRes) throw new Error("状态加载失败");
    if (statusRes.ok) S.agentStatus = await statusRes.json();
    const h = location.hash.slice(1);
    if (h && META[h]) S.tab = h;
    try {
      // 默认只露出右下角小胶囊，不自动展开面板，避免遮挡正文与按钮
      if (!sessionStorage.getItem("accu_guide_seen") && !S.guide.log.length) {
        S.guide = { open: false, step: 0, log: [], answers: {}, done: false, flow: 0 };
      }
    } catch (err) { /* 隐私模式忽略 */ }
    await Promise.all([loadTasks(), loadArchives()]);
    render();
    if (fresh) {
      try { const u = new URL(location.href); u.searchParams.delete("fresh"); history.replaceState(null, "", u); } catch (err) { /* 忽略 */ }
    }
    if (restored) {
      try {
        localStorage.setItem("accu_modeling", JSON.stringify({ draft: S.modelingDraft, result: S.modeling }));
      } catch (err) { /* 隐私模式忽略 */ }
      toast(`已从服务器恢复企业档案：${(S.modeling.profile || {}).company || ""}`);
    }
    if (restoredDraft) {
      try { await liveModelingPreview(); } catch (err) { /* 草稿预览失败时保留服务端档案 */ }
    }
    loadCases();
    loadFlows();
    loadEval();
    loadL5();
    loadQa();
    const qp = new URLSearchParams(location.search).get("q");
    if (qp) {
      searchInput.value = qp;
      runSearch(qp);
    }
  } catch (e) {
    $("view").innerHTML = `<div class="card"><div class="card-title"><b>加载失败</b></div>
      <div class="hint">${esc(e.message)}<br/>请确认服务已启动：python3 server.py</div></div>`;
  }
})();
