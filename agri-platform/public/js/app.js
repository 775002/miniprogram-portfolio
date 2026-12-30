import {
  createApp, ref, reactive, computed, watch, nextTick, onMounted, onBeforeUnmount
} from '/vendor/vue.esm-browser.prod.js';
import {
  createTrendChart, updateTrendChart, createGaugeChart, updateGaugeChart, createLightChart, updateLightChart
} from '/js/charts.js?v=3.5.0';

/* ------------------------------------------------------------------ */
/* 基础工具                                                            */
/* ------------------------------------------------------------------ */

const api = async (path, options = {}) => {
  const response = await fetch(path, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  if (response.status === 401) {
    window.location.replace('/login.html');
    throw new Error('登录已过期');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `请求失败 HTTP ${response.status}`);
  return data;
};

const ICONS = {
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  leaf: 'M5 19c0-8 5-13 14-14 0 9-5 14-14 14Z M9 15c2-3 5-5 8-6',
  device: 'M4 7h16v10H4zM8 21h8M12 17v4',
  cart: 'M4 5h2l2.4 10.4a2 2 0 0 0 2 1.6h7.2a2 2 0 0 0 2-1.6L21 8H7',
  seed: 'M12 21V9M12 9c0-3 2-5 5-5 0 3-2 5-5 5ZM12 13c0-3-2-5-5-5 0 3 2 5 5 5Z',
  users: 'M16 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20M9.5 10.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM17 4.2a3.5 3.5 0 0 1 0 6.8M21 20v-1.5a4 4 0 0 0-3-3.85',
  temp: 'M14 14.8V5a2 2 0 1 0-4 0v9.8a4 4 0 1 0 4 0ZM12 9v6',
  humidity: 'M12 3s6 6.3 6 10.5a6 6 0 1 1-12 0C6 9.3 12 3 12 3Z',
  soil: 'M3 8c3-2 6-2 9 0s6 2 9 0M3 14c3-2 6-2 9 0s6 2 9 0M3 20c3-2 6-2 9 0s6 2 9 0',
  light: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
  bell: 'M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8M10.3 21a2 2 0 0 0 3.4 0',
  money: 'M12 2v20M17 6.5c0-2-2.2-3-5-3s-5 1-5 3 2 2.7 5 3.2 5 1.2 5 3.3-2.2 3-5 3-5-1-5-3',
  gear: 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z'
};

const PAGE_META = {
  overview: { title: '平台总览', sub: '生产 · 营销 · 管理 · 控制 一体化驾驶舱' },
  env: { title: '大棚环境监测', sub: '多源传感融合 · 实时曲线 · 智能告警闭环' },
  iot: { title: '智能设备控制', sub: '远程操控 · 批量下发 · IF-THEN 自动化联动' },
  adopt: { title: '农产品认养', sub: '云认养 · 生长陪伴 · 收获交付' },
  mall: { title: '有机商城', sub: '现货预售 · 购物车订单 · 一物一码溯源' },
  farm: { title: '农事管理', sub: '农事日志 · 任务调度 · 全周期档案' },
  users: { title: '用户与权限', sub: '三级 RBAC · 操作审计 · 最小权限原则' }
};

const NAV_DEFS = [
  { label: '总览', items: [{ key: 'overview', label: '平台总览', icon: ICONS.grid, roles: ['ADMIN', 'FARMER', 'USER'] }] },
  { label: '环境感知', items: [{ key: 'env', label: '环境监测', icon: ICONS.leaf, roles: ['ADMIN', 'FARMER', 'USER'] }] },
  { label: '生产管控', items: [
    { key: 'iot', label: '智能设备控制', icon: ICONS.device, roles: ['ADMIN', 'FARMER'] },
    { key: 'farm', label: '农事管理', icon: ICONS.seed, roles: ['ADMIN', 'FARMER'] }
  ] },
  { label: '商业运营', items: [
    { key: 'adopt', label: '农产品认养', icon: ICONS.leaf, roles: ['ADMIN', 'FARMER', 'USER'] },
    { key: 'mall', label: '有机商城', icon: ICONS.cart, roles: ['ADMIN', 'FARMER', 'USER'] }
  ] },
  { label: '系统支撑', items: [{ key: 'users', label: '用户与权限', icon: ICONS.users, roles: ['ADMIN'] }] }
];

const BUSINESS_CENTERS = [
  { key: 'env', name: '环境感知中心', desc: '传感器 → MQTT → 数据库 → 用户端', icon: ICONS.leaf },
  { key: 'iot', name: '智能控制中心', desc: '指令 → Broker → PLC / 继电器', icon: ICONS.device },
  { key: 'adopt', name: '商业运营中心', desc: '认养 · 生长追踪 · 收获交付', icon: ICONS.leaf },
  { key: 'mall', name: '有机商城', desc: '现货预售 · 订单 · 一物一码溯源', icon: ICONS.cart },
  { key: 'farm', name: '生产管理中心', desc: '农事日志 · 任务 · 全周期溯源', icon: ICONS.seed }
];

/* ------------------------------------------------------------------ */
/* 应用                                                                */
/* ------------------------------------------------------------------ */

createApp({
  setup() {
    const me = ref(null);
    const loading = ref(true);
    const saving = ref(false);
    const wsConnected = ref(false);
    const sidebarOpen = ref(false);
    const clockTime = ref('');
    const clockDate = ref('');
    const presentation = ref(false);
    const contrastMode = ref(false);
    const aiOffline = ref(false);
    const systemMode = ref('AI_MODE');
    const aiConfigured = ref(false);
    const aiModel = ref('');
    const aiDegraded = ref(false);
    const aiError = ref('');
    const agentOpen = ref(false);
    const agentMessages = ref([]);
    const agentInput = ref('');
    const agentSending = ref(false);
    const agentBodyEl = ref(null);
    const agentPresets = ['当前环境是否正常？', '设备运行状态与规则', '本周认养与商城经营情况', '番茄叶子发黄怎么办？'];
    const demoOpen = ref(false);
    const demoLoading = ref(false);
    const demoResult = ref(null);
    const demoForm = reactive({ cropType: '热带香蕉', variety: '巴西蕉', temperature: 26, humidity: 65, soilMoisture: 55, lightIntensity: 20000 });
    const soundEnabled = ref(localStorage.getItem('agri-sound') === 'on');
    const auditOpen = ref(false);
    const maintenance = ref(null);
    const auditBusy = ref(false);
    const aiJudge = ref(null);
    const aiJudgeLoading = ref(false);
    const aiJudgeNote = ref('');
    const deviceModal = ref(false);
    const deviceForm = reactive({ deviceId: '', name: '', zone: 'A 区', cropType: '热带香蕉', variety: '巴西蕉', editing: false });

    const view = ref('overview');
    const overview = ref(null);
    const devices = ref([]);
    const sensors = ref([]);
    const alerts = ref([]);
    const alertFilter = ref('pending');
    const thresholds = ref({ crops: [] });
    const checked = ref([]);

    const selectedDeviceId = ref('');
    const range = ref(60);
    const live = ref(true);
    const rangeOptions = [
      { label: '1H', value: 60 },
      { label: '6H', value: 360 },
      { label: '24H', value: 1440 }
    ];
    const historyPoints = ref([]);
    const forecastPoints = ref([]);

    const iotDevices = ref([]);
    const iotRules = ref([]);
    const iotLogs = ref([]);
    const selectedIot = ref([]);

    const plots = ref([]);
    const adoptions = ref([]);
    const adoptDialog = ref(null);
    const adoptMonths = ref(3);
    const timelineModal = ref(null);

    const products = ref([]);
    const cart = ref({ items: [], total: 0, count: 0 });
    const cartOpen = ref(false);
    const mallTab = ref('shop');
    const mallOrders = ref([]);
    const checkout = reactive({ receiver: '', phone: '', address: '' });
    const traceModal = ref(null);

    const farmLogs = ref([]);
    const farmTasks = ref([]);
    const farmFilterPlot = ref('');
    const logModal = ref(false);
    const logForm = reactive({ plotId: null, operationType: 'FERTILIZING', operationTime: '', description: '', imagesText: '' });

    const users = ref([]);
    const auditEntries = ref([]);
    const userModal = ref(false);
    const userForm = reactive({ id: null, username: '', name: '', role: 'USER', phone: '', password: '', status: 'ACTIVE' });

    const ruleModal = ref(false);
    const ruleForm = reactive({
      name: '', deviceId: '', triggerDeviceId: '', sensor: 'temp', op: '>', value: 35,
      action: 'OPEN', actionValue: 100
    });

    const thresholdModal = ref(false);
    const thresholdForm = reactive({
      cropType: '', tempMax: 35, tempMin: 20, humidityMin: 40, humidityMax: 90, soilMoistureMin: 30, lightThreshold: 800
    });

    const notifications = ref([]);
    const unreadCount = ref(0);
    const notifOpen = ref(false);
    const toasts = ref([]);

    const overviewChartEl = ref(null);
    const trendEl = ref(null);
    const gaugeEl = ref(null);
    const lightEl = ref(null);
    const charts = { trend: null, gauge: null, light: null };
    let overviewChart = null;

    let socket = null;
    let wsRetry = null;
    let wsAttempts = 0;
    let clockTimer = null;
    let pollTimer = null;
    let unmounted = false;

    /* ---------------- 计算属性 ---------------- */

    const navGroups = computed(() => {
      const role = me.value?.role || 'USER';
      return NAV_DEFS.map((g) => ({
        label: g.label,
        items: g.items.filter((i) => i.roles.includes(role))
      })).filter((g) => g.items.length);
    });

    const canManage = computed(() => me.value && ['ADMIN', 'FARMER'].includes(me.value.role));
    const isAdmin = computed(() => me.value && me.value.role === 'ADMIN');
    const pageTitle = computed(() => {
      if (view.value === 'adopt' && canManage.value) return '认养管理';
      if (view.value === 'mall' && isAdmin.value) return '商城管理';
      return PAGE_META[view.value]?.title || '智慧农业';
    });
    const pageSub = computed(() => {
      if (view.value === 'adopt' && canManage.value) return '地块、作物与认养订单管理';
      if (view.value === 'mall' && isAdmin.value) return '商品、库存与订单履约管理';
      return PAGE_META[view.value]?.sub || '';
    });
    const canManageThresholds = computed(() => me.value?.role === 'ADMIN');

    const roleBadgeClass = computed(() => ({
      ADMIN: 'purple', FARMER: 'info', USER: 'ok'
    }[me.value?.role] || 'muted'));

    const pendingAlerts = computed(() => alerts.value.filter((a) => a.status === 'pending').length);
    const filteredAlerts = computed(() => alertFilter.value === 'pending' ? alerts.value.filter((a) => a.status === 'pending') : alerts.value);
    const currentDevice = computed(() => devices.value.find((d) => d.id === selectedDeviceId.value) || null);
    const currentSensor = computed(() => sensors.value.find((s) => s.deviceId === selectedDeviceId.value) || null);
    const pendingTasks = computed(() => farmTasks.value.filter((t) => t.status !== 'DONE'));
    const thresholdCrops = computed(() => thresholds.value.crops || []);
    const currentThreshold = computed(() => {
      const cropType = currentDevice.value?.cropType;
      return thresholdCrops.value.find((c) => c.cropType === cropType) || thresholdCrops.value[0] || {
        tempMax: 35, tempMin: 20, humidityMin: 40, humidityMax: 90, soilMoistureMin: 30, lightThreshold: 800
      };
    });
    const rangeLabel = computed(() => rangeOptions.find((r) => r.value === range.value)?.label || '');
    const availablePlots = computed(() => plots.value.filter((p) => p.status === 'AVAILABLE'));
    const adoptStats = computed(() => [
      { label: '认养地块', value: plots.value.length, unit: '块' },
      { label: '已认养', value: plots.value.filter((p) => p.status === 'ADOPTED').length, unit: '块' },
      { label: '待收获订单', value: adoptions.value.filter((o) => o.status === 'READY_TO_HARVEST').length, unit: '单' },
      {
        label: '认养营收',
        value: Math.round(adoptions.value.filter((o) => o.status !== 'EXPIRED').reduce((sum, o) => sum + Number(o.totalAmount || 0), 0)),
        unit: '元'
      }
    ]);
    const mallStats = computed(() => [
      { label: '商品总数', value: products.value.length, unit: '款' },
      { label: '在售商品', value: products.value.filter((p) => p.status === 'ON_SALE').length, unit: '款' },
      { label: '库存总量', value: products.value.filter((p) => !p.isPresale).reduce((sum, p) => sum + Number(p.stockCount || 0), 0), unit: '件' },
      { label: '订单总数', value: mallOrders.value.length, unit: '单' },
      {
        label: '商城营收',
        value: Math.round(mallOrders.value.filter((o) => o.status !== 'CANCELLED').reduce((sum, o) => sum + Number(o.totalAmount || 0), 0)),
        unit: '元'
      }
    ]);
    const plotModal = ref(false);
    const plotForm = reactive({
      plotId: null, code: '', name: '', zone: 'A 区', area: 60,
      cropType: '热带香蕉', variety: '巴西蕉', status: 'AVAILABLE',
      pricePerSeason: 1000, imageUrl: '/images/plots/p1.jpg', editing: false
    });
    const productModal = ref(false);
    const productForm = reactive({
      productId: null, name: '', category: '鲜果', price: 0, stockCount: 0,
      isPresale: false, status: 'ON_SALE', harvestDate: '', plotId: null,
      imageUrl: '', description: '', editing: false
    });
    const adoptTotal = computed(() => {
      if (!adoptDialog.value) return 0;
      const months = Math.min(12, Math.max(1, Number(adoptMonths.value) || 3));
      return Math.round(adoptDialog.value.pricePerSeason * (months / 3) * 100) / 100;
    });

    const demoCrop = computed(() => thresholdCrops.value.find((c) => c.cropType === demoForm.cropType) || thresholdCrops.value[0] || null);
    const demoVarietyMeta = computed(() => {
      const crop = demoCrop.value;
      if (!crop) return null;
      return (crop.varietyDetails || []).find((v) => v.name === demoForm.variety) || null;
    });
    const demoThreshold = computed(() => {
      const crop = demoCrop.value;
      if (!crop) return null;
      return { ...crop, ...(demoVarietyMeta.value?.threshold || {}) };
    });
    const demoOptimal = computed(() => {
      const crop = demoCrop.value;
      if (!crop) return {};
      return { ...(crop.optimal || {}), ...(demoVarietyMeta.value?.optimal || {}) };
    });

    function demoFieldStatus(key) {
      const t = demoThreshold.value;
      if (!t) return '';
      const value = Number(demoForm[key]);
      if (key === 'temperature') return value > t.tempMax ? 'high' : value < t.tempMin ? 'low' : '';
      if (key === 'humidity') return value > t.humidityMax ? 'high' : value < t.humidityMin ? 'low' : '';
      if (key === 'soilMoisture') return value < t.soilMoistureMin ? 'low' : '';
      if (key === 'lightIntensity') return value < t.lightThreshold ? 'low' : '';
      return '';
    }

    const demoFields = [
      { key: 'temperature', label: '温度', unit: '°C', min: 0, max: 50, step: 0.5 },
      { key: 'humidity', label: '空气湿度', unit: '%', min: 0, max: 100, step: 1 },
      { key: 'soilMoisture', label: '土壤墒情', unit: '%', min: 0, max: 100, step: 1 },
      { key: 'lightIntensity', label: '光照强度', unit: 'lux', min: 0, max: 80000, step: 500 }
    ];
    const demoOutCount = computed(() => demoFields.filter((f) => demoFieldStatus(f.key)).length);

    const overviewKpis = computed(() => {
      if (!overview.value) return [];
      const o = overview.value;
      return [
        { label: '棚内平均温度', value: o.env.avgTemp ?? '--', unit: '°C', meta: `适宜区间 ${currentThreshold.value.tempMin}–${currentThreshold.value.tempMax}°C`, icon: ICONS.temp, color: '#3ee08f', bg: 'rgba(62,224,143,.12)' },
        { label: '空气平均湿度', value: o.env.avgHumidity ?? '--', unit: '%', meta: `多棚均值 · ${o.env.onlineCount} 个监测点`, icon: ICONS.humidity, color: '#63c7ff', bg: 'rgba(99,199,255,.12)' },
        { label: '土壤平均墒情', value: o.env.avgSoil ?? '--', unit: '%', meta: `墒情下限 ${currentThreshold.value.soilMoistureMin}%`, icon: ICONS.soil, color: '#b18cff', bg: 'rgba(177,140,255,.12)' },
        { label: '待处理告警', value: o.alerts.pending, unit: '条', meta: `严重 ${o.alerts.critical} 条 · 今日 ${o.alerts.today} 条`, icon: ICONS.bell, color: '#ffc857', bg: 'rgba(255,200,87,.12)' },
        { label: '在线执行设备', value: o.iot.onlineCount, unit: '台', meta: `共 ${o.iot.deviceCount} 台 · ${o.iot.activeRules} 条规则启用`, icon: ICONS.device, color: '#ff9f7a', bg: 'rgba(255,159,122,.12)' }
      ];
    });

    const envKpis = computed(() => {
      const s = currentSensor.value;
      const t = currentThreshold.value;
      const v = (x, d = 1) => x == null ? '--' : Number(x).toFixed(d);
      return [
        { label: '棚内温度', value: v(s?.temp), unit: '°C', meta: s ? `适宜 ${t.tempMin}–${t.tempMax}°C` : '等待上报', icon: ICONS.temp, color: '#3ee08f', bg: 'rgba(62,224,143,.12)' },
        { label: '空气湿度', value: v(s?.humidity, 0), unit: '%', meta: s ? `适宜 ${t.humidityMin}–${t.humidityMax}%` : '等待上报', icon: ICONS.humidity, color: '#63c7ff', bg: 'rgba(99,199,255,.12)' },
        { label: '土壤墒情', value: v(s?.soilMoisture, 0), unit: '%', meta: `下限 ${t.soilMoistureMin}%`, icon: ICONS.soil, color: '#b18cff', bg: 'rgba(177,140,255,.12)' },
        { label: '光照强度', value: s ? Math.round(s.light).toLocaleString('zh-CN') : '--', unit: 'lux', meta: `光补偿点 ${t.lightThreshold} lux`, icon: ICONS.light, color: '#ffc857', bg: 'rgba(255,200,87,.12)' }
      ];
    });

    const businessCenters = computed(() => {
      if (!overview.value) return [];
      const role = me.value?.role;
      return BUSINESS_CENTERS.filter((c) => {
        if (c.key === 'users') return role === 'ADMIN';
        if (role === 'USER') return ['env', 'adopt', 'mall'].includes(c.key);
        return true;
      }).map((c) => {
        let stat = '';
        if (c.key === 'env') stat = `${overview.value.env.onlineCount} 个监测点在线`;
        if (c.key === 'iot') stat = `${overview.value.iot.deviceCount} 台设备 · ${overview.value.iot.activeRules} 条规则`;
        if (c.key === 'adopt') stat = `${overview.value.business.activeAdoptions} 单进行中`;
        if (c.key === 'mall') stat = `${overview.value.business.productCount} 款在售 · ${overview.value.business.orderCount} 单`;
        if (c.key === 'farm') stat = `${overview.value.farm.logsWeek} 条本周记录`;
        return { ...c, stat };
      });
    });

    /* ---------------- 工具 ---------------- */

    function pushToast(text, kind = 'ok') {
      const id = Date.now() + Math.random();
      toasts.value.push({ id, text, kind });
      setTimeout(() => { toasts.value = toasts.value.filter((t) => t.id !== id); }, 4600);
      if (toasts.value.length > 4) toasts.value.shift();
    }

    /* ---------------- 顶栏模式 / AI 助手 / 演示台 ---------------- */

    function applyPresentation(on) {
      presentation.value = on;
      document.body.classList.toggle('presentation', on);
      try { localStorage.setItem('agri-presentation', on ? 'on' : 'off'); } catch { /* 忽略 */ }
      setTimeout(handleResize, 260);
    }

    function togglePresentation() {
      applyPresentation(!presentation.value);
      pushToast(presentation.value ? '大屏模式已开启：字号与图表已放大，适合投影录屏' : '已退出大屏模式');
    }

    function applyContrast(on) {
      contrastMode.value = on;
      document.body.classList.toggle('contrast', on);
      try { localStorage.setItem('agri-contrast', on ? 'on' : 'off'); } catch { /* 忽略 */ }
      setTimeout(handleResize, 200);
    }

    function toggleContrast() {
      applyContrast(!contrastMode.value);
      if (overviewChart) renderOverviewChart();
      pushToast(contrastMode.value ? '高对比模式已开启（纯黑底白字）' : '已恢复白色 + 绿色清爽主题');
    }

    async function loadSystemStatus() {
      try {
        const status = await api('/api/system/status');
        aiOffline.value = !!status.aiOffline;
        systemMode.value = status.mode || 'AI_MODE';
        aiConfigured.value = !!status.aiConfigured;
        aiModel.value = status.aiModel || '';
        aiDegraded.value = !!status.aiDegraded;
        aiError.value = status.aiError || '';
      } catch { /* 忽略状态获取失败 */ }
    }

    async function toggleAiOffline() {
      if (!me.value || me.value.role !== 'ADMIN') {
        pushToast('仅管理员可切换断网演练', 'warn');
        return;
      }
      try {
        const result = await api('/api/system/ai-offline', {
          method: 'PUT',
          body: JSON.stringify({ offline: !aiOffline.value })
        });
        aiOffline.value = result.aiOffline;
        systemMode.value = result.mode;
        pushToast(result.aiOffline ? '已模拟外网中断：AI 熔断，本地规则引擎接管' : 'AI 服务已恢复，重新接管智能研判', result.aiOffline ? 'warn' : 'ok');
      } catch (error) {
        pushToast(error.message, 'crit');
      }
    }

    async function loadAgentMessages() {
      try {
        const result = await api('/api/agent/messages?limit=60');
        agentMessages.value = result.messages || [];
        scrollAgent();
      } catch (error) {
        pushToast(error.message, 'crit');
      }
    }

    function scrollAgent() {
      nextTick(() => {
        if (agentBodyEl.value) agentBodyEl.value.scrollTop = agentBodyEl.value.scrollHeight;
      });
    }

    async function openAgent() {
      agentOpen.value = true;
      await loadAgentMessages();
    }

    async function sendAgent() {
      const text = agentInput.value.trim();
      if (!text || agentSending.value) return;
      agentInput.value = '';
      agentSending.value = true;
      const temp = {
        id: `tmp-${Date.now()}`, role: 'user', username: me.value?.username || '我',
        content: text, createdAt: new Date().toISOString()
      };
      agentMessages.value.push(temp);
      scrollAgent();
      try {
        const result = await api('/api/agent/chat', { method: 'POST', body: JSON.stringify({ question: text }) });
        await loadAgentMessages();
        if (result.fallback) pushToast('大模型暂时不可用，已使用本地规则作答', 'warn');
      } catch (error) {
        agentMessages.value = agentMessages.value.filter((m) => m.id !== temp.id);
        pushToast(error.message, 'crit');
      } finally {
        agentSending.value = false;
        scrollAgent();
      }
    }

    function askPreset(preset) {
      agentInput.value = preset;
      sendAgent();
    }

    function openDemo() {
      demoOpen.value = true;
      demoResult.value = null;
      if (!thresholdCrops.value.some((c) => c.cropType === demoForm.cropType) && thresholdCrops.value.length) {
        demoForm.cropType = thresholdCrops.value[0].cropType;
      }
      const crop = demoCrop.value;
      if (crop && !(crop.varieties || []).includes(demoForm.variety)) {
        demoForm.variety = crop.varieties?.[0] || '';
      }
      applyDemoOptimal();
    }

    function onDemoCropChange() {
      const crop = demoCrop.value;
      demoForm.variety = crop?.varieties?.[0] || '';
      applyDemoOptimal();
    }

    function applyDemoOptimal() {
      const o = demoOptimal.value;
      if (!o.tempMin && !o.tempMax) return;
      demoForm.temperature = Math.round(((o.tempMin + o.tempMax) / 2) * 2) / 2;
      demoForm.humidity = Math.round((o.humidityMin + o.humidityMax) / 2);
      demoForm.soilMoisture = Math.min(100, (o.soilMoistureMin || 50) + 5);
      demoForm.lightIntensity = Math.max(2000, (o.lightMin || 10000) + 2000);
      demoResult.value = null;
    }

    function applyDemoPreset(name) {
      const t = demoThreshold.value;
      if (!t) return;
      const mid = (a, b) => Math.round(((a + b) / 2) * 2) / 2;
      const presets = {
        ideal: {
          temperature: mid(demoOptimal.value.tempMin ?? t.tempMin, demoOptimal.value.tempMax ?? t.tempMax),
          humidity: Math.round(((demoOptimal.value.humidityMin ?? t.humidityMin) + (demoOptimal.value.humidityMax ?? t.humidityMax)) / 2),
          soilMoisture: Math.min(100, (demoOptimal.value.soilMoistureMin ?? t.soilMoistureMin) + 5),
          lightIntensity: Math.max(2000, (demoOptimal.value.lightMin ?? t.lightThreshold) + 2000)
        },
        heat: {
          temperature: Math.min(55, t.tempMax + 13),
          humidity: Math.max(0, t.humidityMin - 34),
          soilMoisture: Math.min(100, t.soilMoistureMin + 54),
          lightIntensity: 76000
        },
        cold: {
          temperature: Math.max(-5, t.tempMin - 8),
          humidity: Math.min(100, t.humidityMax - 2),
          soilMoisture: Math.min(100, t.soilMoistureMin + 5),
          lightIntensity: 3000
        },
        muggy: {
          temperature: t.tempMax + 3,
          humidity: Math.min(100, t.humidityMax + 5),
          soilMoisture: t.soilMoistureMin,
          lightIntensity: 12000
        }
      };
      Object.assign(demoForm, presets[name]);
      demoResult.value = null;
    }

    async function runDemo() {
      demoLoading.value = true;
      try {
        demoResult.value = await api('/api/demo/simulate', {
          method: 'POST',
          body: JSON.stringify({ ...demoForm })
        });
      } catch (error) {
        pushToast(error.message, 'crit');
      } finally {
        demoLoading.value = false;
      }
    }

    async function loadAiJudge(force = false) {
      if (!selectedDeviceId.value) return;
      aiJudgeLoading.value = true;
      try {
        aiJudge.value = await api(`/api/ai/judge?deviceId=${encodeURIComponent(selectedDeviceId.value)}${force ? '&refresh=1' : ''}`);
      } catch (error) {
        aiJudge.value = null;
      } finally {
        aiJudgeLoading.value = false;
      }
    }

    async function submitAiFeedback(action) {
      if (!aiJudge.value) return;
      let note = '';
      if (action !== 'accept') {
        note = window.prompt(action === 'correct' ? '请填写修正后的建议（将沉淀至 AI 微调数据集）' : '请填写驳回原因', '') || '';
        if (!note.trim()) return;
      }
      try {
        await api('/api/ai/feedback', {
          method: 'POST',
          body: JSON.stringify({
            deviceId: aiJudge.value.deviceId, cropType: aiJudge.value.cropType, variety: aiJudge.value.variety,
            level: aiJudge.value.level, advice: aiJudge.value.advice,
            confidence: aiJudge.value.confidenceScore, mode: aiJudge.value.mode,
            action, note
          })
        });
        pushToast('反馈已提交，沉淀至 AI 微调数据集');
      } catch (error) {
        pushToast(error.message, 'crit');
      }
    }

    async function openAudit() {
      auditOpen.value = true;
      try {
        maintenance.value = await api('/api/system/maintenance');
        await loadAudit();
      } catch (error) {
        pushToast(error.message, 'crit');
      }
    }

    async function runBackup() {
      auditBusy.value = true;
      try {
        maintenance.value = await api('/api/system/backup', { method: 'POST', body: '{}' });
        maintenance.value = await api('/api/system/maintenance');
        pushToast('数据库备份完成');
        await loadAudit();
      } catch (error) {
        pushToast(error.message, 'crit');
      } finally {
        auditBusy.value = false;
      }
    }

    async function runCleanup() {
      if (!window.confirm('将按保留策略清理历史环境数据、告警与审计日志，确认继续？')) return;
      auditBusy.value = true;
      try {
        const result = await api('/api/system/cleanup', { method: 'POST', body: '{}' });
        pushToast(`清理完成 · 环境 ${result.deleted.envData} 条 / 告警 ${result.deleted.alerts} 条`);
        await loadAudit();
      } catch (error) {
        pushToast(error.message, 'crit');
      } finally {
        auditBusy.value = false;
      }
    }

    function openDeviceCreate() {
      const crop = thresholdCrops.value.find((c) => c.cropType === demoForm.cropType) || thresholdCrops.value[0];
      Object.assign(deviceForm, {
        deviceId: '', name: '', zone: 'A 区', cropType: crop?.cropType || '热带香蕉',
        variety: crop?.varieties?.[0] || '', editing: false
      });
      deviceModal.value = true;
    }

    function openDeviceEdit() {
      const d = currentDevice.value;
      if (!d) return;
      Object.assign(deviceForm, {
        deviceId: d.id, name: d.name, zone: d.zone, cropType: d.cropType,
        variety: d.variety || '', editing: true
      });
      deviceModal.value = true;
    }

    async function saveDevice() {
      if (!deviceForm.name.trim() || !deviceForm.zone.trim()) return pushToast('请填写名称与区域', 'warn');
      saving.value = true;
      try {
        if (deviceForm.editing) {
          await api(`/api/devices/${encodeURIComponent(deviceForm.deviceId)}`, { method: 'PUT', body: JSON.stringify(deviceForm) });
        } else {
          await api('/api/devices', { method: 'POST', body: JSON.stringify(deviceForm) });
        }
        deviceModal.value = false;
        await loadEnvCore();
        pushToast(deviceForm.editing ? '监测点已更新' : '监测点已创建');
      } catch (error) {
        pushToast(error.message, 'crit');
      } finally {
        saving.value = false;
      }
    }

    async function removeDevice() {
      const d = currentDevice.value;
      if (!d || !window.confirm(`确认删除监测点「${d.name}」及其历史数据？`)) return;
      try {
        await api(`/api/devices/${encodeURIComponent(d.id)}`, { method: 'DELETE' });
        await loadEnvCore();
        pushToast('监测点已删除');
      } catch (error) {
        pushToast(error.message, 'crit');
      }
    }

    function toggleSound() {
      soundEnabled.value = !soundEnabled.value;
      localStorage.setItem('agri-sound', soundEnabled.value ? 'on' : 'off');
      if (soundEnabled.value) playBeep('WARNING');
    }

    function playBeep(level = 'WARNING') {
      if (!soundEnabled.value) return;
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        const ctx = new Ctx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = level === 'CRITICAL' ? 880 : 620;
        gain.gain.value = 0.08;
        osc.connect(gain).connect(ctx.destination);
        osc.start();
        if (level === 'CRITICAL') {
          osc.frequency.setValueAtTime(660, ctx.currentTime + 0.18);
          osc.frequency.setValueAtTime(880, ctx.currentTime + 0.36);
        }
        osc.stop(ctx.currentTime + 0.5);
        osc.onended = () => ctx.close();
      } catch { /* 忽略音频不可用 */ }
    }

    const money = (v) => Number(v || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const relativeTime = (iso) => {
      if (!iso) return '';
      const diff = Math.max(0, Date.now() - new Date(iso).getTime());
      if (diff < 60000) return '刚刚';
      if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
      if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
      return `${Math.floor(diff / 86400000)} 天前`;
    };
    const shortTime = (iso) => iso ? new Date(iso).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }) : '—';
    const formatDateTime = (iso) => iso ? new Date(iso).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }) : '—';
    const dueText = (iso) => {
      if (!iso) return '';
      const diff = new Date(iso).getTime() - Date.now();
      if (diff < 0) return `已逾期 · ${shortTime(iso)}`;
      return `截止 ${shortTime(iso)}`;
    };
    const initial = (name) => (name || 'U').trim().slice(0, 1).toUpperCase();
    const roleLabel = (role) => ({ ADMIN: '管理员', FARMER: '农户', USER: '认养用户' }[role] || role || '访客');
    const roleBadgeClassOf = (role) => ({ ADMIN: 'purple', FARMER: 'info', USER: 'ok' }[role] || 'muted');
    const levelLabel = (level) => ({ NORMAL: '正常', WARNING: '预警', CRITICAL: '严重' }[level] || level);
    const levelClass = (level) => ({ NORMAL: 'ok', WARNING: 'warn', CRITICAL: 'crit' }[level] || 'muted');
    const statusLabel = (status) => ({ pending: '待处理', accepted: '已采纳', corrected: '已修正', rejected: '已忽略', resolved: '已解决' }[status] || status);
    const statusBadge = (status) => ({ pending: 'warn', accepted: 'ok', corrected: 'info', rejected: 'muted', resolved: 'ok' }[status] || 'muted');
    const adoptionLabel = (s) => ({ GROWING: '生长中', READY_TO_HARVEST: '待收获', HARVESTED: '已收获', EXPIRED: '已到期' }[s] || s);
    const adoptionBadge = (s) => ({ GROWING: 'ok', READY_TO_HARVEST: 'warn', HARVESTED: 'info', EXPIRED: 'muted' }[s] || 'muted');
    const plotStatusLabel = (s) => ({ AVAILABLE: '可认养', ADOPTED: '已认养' }[s] || s || '未知');
    const operationLabel = (t) => ({ SOWING: '播种 / 定植', FERTILIZING: '施肥', WEEDING: '除草', HARVESTING: '采收', PRUNING: '修剪' }[t] || t);
    const controlTypeLabel = (t) => ({ SWITCH: '开关量', REVERSE: '正反转', PERCENTAGE: '百分比' }[t] || t);
    const taskLabel = (s) => ({ PENDING: '待开始', IN_PROGRESS: '进行中', DONE: '已完成' }[s] || s);
    const taskBadge = (s) => ({ PENDING: 'warn', IN_PROGRESS: 'info', DONE: 'ok' }[s] || 'muted');
    const deviceName = (id) => devices.value.find((d) => d.id === id)?.name || id;

    const cmdText = (cmd) => {
      if (!cmd) return '—';
      const map = { OPEN: '开启', CLOSE: '关闭', REVERSE: '正反转切换', SET_PERCENT: '设置开度' };
      return `${map[cmd.action] || cmd.action}${cmd.value != null && cmd.action === 'SET_PERCENT' ? ` ${cmd.value}%` : ''}`;
    };
    const conditionText = (t) => {
      const map = { temp: '温度', humidity: '湿度', soilMoisture: '墒情', light: '光照' };
      return `${map[t.sensor] || t.sensor} ${t.op} ${t.value}`;
    };
    const actionText = (a) => {
      const map = { OPEN: '开启 100%', CLOSE: '关闭', SET_PERCENT: `开度 ${a.value ?? 0}%`, REVERSE: '切换正反转' };
      return map[a.action] || a.action;
    };

    /* ---------------- 数据加载 ---------------- */

    async function loadMe() {
      const data = await api('/api/auth/me');
      if (!data.authenticated) {
        window.location.replace('/login.html');
        return null;
      }
      me.value = data.user;
      return data.user;
    }

    async function loadOverview() {
      overview.value = await api('/api/overview');
      await nextTick();
      renderOverviewChart();
    }

    function renderOverviewChart() {
      if (view.value !== 'overview' || !overviewChartEl.value || !overview.value) return;
      if (!window.echarts) return;
      if (overviewChart && overviewChart.getDom() !== overviewChartEl.value) {
        overviewChart.dispose();
        overviewChart = null;
      }
      if (!overviewChart) overviewChart = window.echarts.init(overviewChartEl.value);
      const hourly = overview.value.hourly || [];
      const contrast = document.body.classList.contains('contrast');
      const axisLabel = contrast ? '#7a9788' : '#5f7a6b';
      const splitLine = contrast ? 'rgba(148,200,170,.1)' : 'rgba(22,101,52,.09)';
      const tempColor = contrast ? '#3ee08f' : '#16a34a';
      const humidColor = contrast ? '#63c7ff' : '#0284c7';
      const soilColor = contrast ? '#b18cff' : '#7c3aed';
      overviewChart.setOption({
        backgroundColor: 'transparent',
        tooltip: { trigger: 'axis', backgroundColor: contrast ? 'rgba(6,18,12,.94)' : 'rgba(255,255,255,.97)', borderColor: contrast ? 'rgba(94,226,158,.3)' : 'rgba(22,163,74,.28)', textStyle: { color: contrast ? '#eef8f2' : '#16352a', fontSize: 12 } },
        legend: { data: ['温度', '湿度', '墒情'], textStyle: { color: axisLabel, fontSize: 11 }, top: 0, right: 0, itemWidth: 12, itemHeight: 8 },
        grid: { left: 42, right: 18, top: 36, bottom: 28 },
        xAxis: {
          type: 'category', boundaryGap: false, data: hourly.map((h) => h.hour),
          axisLine: { lineStyle: { color: contrast ? 'rgba(148,200,170,.25)' : 'rgba(22,101,52,.2)' } },
          axisLabel: { color: axisLabel, fontSize: 10 }
        },
        yAxis: {
          type: 'value', name: '°C / %', nameTextStyle: { color: axisLabel, fontSize: 10 },
          splitLine: { lineStyle: { color: splitLine } },
          axisLabel: { color: axisLabel, fontSize: 10 }
        },
        series: [
          { name: '温度', type: 'line', smooth: true, data: hourly.map((h) => h.temp), symbol: 'circle', symbolSize: 5, lineStyle: { width: 2.4, color: tempColor }, itemStyle: { color: tempColor }, areaStyle: { color: contrast ? 'rgba(62,224,143,.12)' : 'rgba(22,163,74,.1)' } },
          { name: '湿度', type: 'line', smooth: true, data: hourly.map((h) => h.humidity), symbol: 'circle', symbolSize: 4, lineStyle: { width: 2, color: humidColor }, itemStyle: { color: humidColor } },
          { name: '墒情', type: 'line', smooth: true, data: hourly.map((h) => h.soil), symbol: 'circle', symbolSize: 4, lineStyle: { width: 2, color: soilColor }, itemStyle: { color: soilColor } }
        ]
      });
      overviewChart.resize();
    }

    async function loadEnvCore() {
      const [deviceRes, latestRes, alertRes, thresholdRes] = await Promise.all([
        api('/api/devices'),
        api('/api/sensors/latest'),
        api('/api/alerts?limit=80'),
        api('/api/thresholds')
      ]);
      devices.value = deviceRes.devices || [];
      sensors.value = latestRes.sensors || [];
      alerts.value = alertRes.alerts || [];
      thresholds.value = thresholdRes;
      if (!selectedDeviceId.value || !devices.value.some((d) => d.id === selectedDeviceId.value)) {
        selectedDeviceId.value = devices.value[0]?.id || '';
      }
      await loadHistory();
      loadAiJudge().catch(() => {});
    }

    async function loadHistory() {
      if (!selectedDeviceId.value) return;
      const minutes = live.value ? 60 : range.value;
      const [history, forecast] = await Promise.all([
        api(`/api/sensors/history?deviceId=${encodeURIComponent(selectedDeviceId.value)}&minutes=${minutes}`),
        api(`/api/sensors/forecast?deviceId=${encodeURIComponent(selectedDeviceId.value)}&hours=6`).catch(() => ({ points: [] }))
      ]);
      historyPoints.value = history.points || [];
      forecastPoints.value = forecast.points || [];
      await nextTick();
      initEnvCharts();
      updateCharts();
    }

    function initEnvCharts() {
      if (charts.trend && charts.trend.getDom() !== trendEl.value) { charts.trend.dispose(); charts.trend = null; }
      if (charts.gauge && charts.gauge.getDom() !== gaugeEl.value) { charts.gauge.dispose(); charts.gauge = null; }
      if (charts.light && charts.light.getDom() !== lightEl.value) { charts.light.dispose(); charts.light = null; }
      if (trendEl.value && !charts.trend) charts.trend = createTrendChart(trendEl.value);
      if (gaugeEl.value && !charts.gauge) charts.gauge = createGaugeChart(gaugeEl.value);
      if (lightEl.value && !charts.light) charts.light = createLightChart(lightEl.value);
    }

    function updateCharts() {
      if (view.value !== 'env') return;
      updateTrendChart(charts.trend, historyPoints.value, currentThreshold.value, forecastPoints.value);
      updateLightChart(charts.light, historyPoints.value);
      if (currentSensor.value) {
        updateGaugeChart(charts.gauge, currentSensor.value.soilMoisture, currentThreshold.value.soilMoistureMin);
      }
    }

    async function loadIot() {
      const [deviceRes, ruleRes, logRes] = await Promise.all([
        api('/api/iot/devices'),
        api('/api/iot/rules').catch(() => ({ rules: [] })),
        api('/api/iot/logs?limit=40').catch(() => ({ logs: [] }))
      ]);
      iotDevices.value = (deviceRes.devices || []).map((d) => ({
        ...d,
        slider: Number(d.status?.value || 0)
      }));
      iotRules.value = ruleRes.rules || [];
      iotLogs.value = logRes.logs || [];
    }

    async function loadIotLogs() {
      const data = await api('/api/iot/logs?limit=40');
      iotLogs.value = data.logs || [];
      pushToast('控制审计已刷新');
    }

    async function loadAdopt() {
      const [plotRes, adoptRes] = await Promise.all([
        api('/api/plots'),
        api('/api/adoptions')
      ]);
      plots.value = plotRes.plots || [];
      adoptions.value = adoptRes.orders || [];
    }

    async function loadMall() {
      const [productRes, cartRes] = await Promise.all([api('/api/products'), api('/api/cart')]);
      products.value = productRes.products || [];
      cart.value = cartRes;
    }

    async function loadOrders() {
      const data = await api('/api/orders');
      mallOrders.value = data.orders || [];
    }

    function orderStatusLabel(status) {
      return { PAID: '已支付', SHIPPED: '已发货', COMPLETED: '已完成', CANCELLED: '已取消' }[status] || status;
    }

    function openPlotCreate() {
      const crop = thresholdCrops.value[0];
      Object.assign(plotForm, {
        plotId: null, code: '', name: '', zone: 'E 区', area: 60,
        cropType: crop?.cropType || '热带香蕉', variety: crop?.varieties?.[0] || '',
        status: 'AVAILABLE', pricePerSeason: 1000, imageUrl: '/images/plots/p1.jpg', editing: false
      });
      plotModal.value = true;
    }

    function openPlotEdit(p) {
      Object.assign(plotForm, {
        plotId: p.plotId, code: p.code, name: p.name, zone: p.zone, area: p.area,
        cropType: p.cropType, variety: p.variety || '', status: p.status,
        pricePerSeason: p.pricePerSeason, imageUrl: p.imageUrl || '', editing: true
      });
      plotModal.value = true;
    }

    async function savePlot() {
      if (!plotForm.code.trim() || !plotForm.name.trim()) return pushToast('请填写地块编号与名称', 'warn');
      saving.value = true;
      try {
        if (plotForm.editing) {
          await api(`/api/plots/${plotForm.plotId}`, { method: 'PUT', body: JSON.stringify(plotForm) });
        } else {
          await api('/api/plots', { method: 'POST', body: JSON.stringify(plotForm) });
        }
        plotModal.value = false;
        pushToast(plotForm.editing ? '地块已更新' : '地块已创建');
        await loadAdopt();
      } catch (error) {
        pushToast(error.message, 'crit');
      } finally {
        saving.value = false;
      }
    }

    async function setAdoptionStatus(order, status) {
      try {
        await api(`/api/adoptions/${order.orderId}/status`, { method: 'PUT', body: JSON.stringify({ status }) });
        pushToast('订单状态已更新');
        await loadAdopt();
      } catch (error) {
        pushToast(error.message, 'crit');
      }
    }

    function openProductCreate() {
      Object.assign(productForm, {
        productId: null, name: '', category: '鲜果', price: 0, stockCount: 0,
        isPresale: false, status: 'ON_SALE', harvestDate: '', plotId: null,
        imageUrl: '', description: '', editing: false
      });
      productModal.value = true;
    }

    function openProductEdit(p) {
      Object.assign(productForm, {
        productId: p.productId, name: p.name, category: p.category || '鲜果',
        price: p.price, stockCount: p.stockCount, isPresale: !!p.isPresale,
        status: p.status, harvestDate: p.harvestDate || '', plotId: p.plotId || null,
        imageUrl: p.imageUrl || '', description: p.description || '', editing: true
      });
      productModal.value = true;
    }

    async function saveProduct() {
      if (!productForm.name.trim() || !Number(productForm.price)) return pushToast('请填写商品名称与价格', 'warn');
      saving.value = true;
      try {
        if (productForm.editing) {
          await api(`/api/products/${productForm.productId}`, { method: 'PUT', body: JSON.stringify(productForm) });
        } else {
          await api('/api/products', { method: 'POST', body: JSON.stringify(productForm) });
        }
        productModal.value = false;
        pushToast(productForm.editing ? '商品已更新' : '商品已创建');
        await loadMall();
      } catch (error) {
        pushToast(error.message, 'crit');
      } finally {
        saving.value = false;
      }
    }

    async function quickProductStatus(product) {
      const status = product.status === 'ON_SALE' ? 'OFFLINE' : 'ON_SALE';
      try {
        await api(`/api/products/${product.productId}`, { method: 'PUT', body: JSON.stringify({ status }) });
        pushToast(status === 'ON_SALE' ? '商品已上架' : '商品已下架');
        await loadMall();
      } catch (error) {
        pushToast(error.message, 'crit');
      }
    }

    async function setOrderStatus(order, status) {
      try {
        await api(`/api/orders/${order.orderId}/status`, { method: 'PUT', body: JSON.stringify({ status }) });
        pushToast(`订单${orderStatusLabel(status)}`);
        await loadOrders();
        await loadMall();
      } catch (error) {
        pushToast(error.message, 'crit');
      }
    }

    async function loadFarm() {
      const params = farmFilterPlot.value ? `?plotId=${encodeURIComponent(farmFilterPlot.value)}` : '';
      const [logRes, taskRes, plotRes] = await Promise.all([
        api(`/api/farm/logs${params}`),
        api('/api/farm/tasks'),
        api('/api/plots')
      ]);
      farmLogs.value = logRes.logs || [];
      farmTasks.value = taskRes.tasks || [];
      plots.value = plotRes.plots || [];
    }

    async function loadUsers() {
      const [userRes, auditRes] = await Promise.all([api('/api/users'), api('/api/audit?limit=80')]);
      users.value = userRes.users || [];
      auditEntries.value = auditRes.entries || [];
    }

    async function loadAudit() {
      const data = await api('/api/audit?limit=80');
      auditEntries.value = data.entries || [];
      pushToast('审计日志已刷新');
    }

    async function loadNotifications() {
      try {
        const data = await api('/api/notifications');
        notifications.value = data.notifications || [];
        unreadCount.value = data.unread || 0;
      } catch { /* 通知失败不阻塞 */ }
    }

    /* ---------------- 视图切换 ---------------- */

    async function switchView(key) {
      view.value = key;
      sidebarOpen.value = false;
      window.scrollTo({ top: 0, behavior: 'smooth' });
      try {
        if (key === 'overview') await loadOverview();
        if (key === 'env') { await loadEnvCore(); await nextTick(); initEnvCharts(); updateCharts(); }
        if (key === 'iot') await loadIot();
        if (key === 'adopt') await loadAdopt();
        if (key === 'mall') { await loadMall(); await loadOrders(); }
        if (key === 'farm') await loadFarm();
        if (key === 'users') await loadUsers();
      } catch (error) {
        pushToast(error.message, 'crit');
      }
    }

    /* ---------------- 环境监测交互 ---------------- */

    async function onDeviceChange() {
      live.value = true;
      range.value = 60;
      aiJudge.value = null;
      try { await loadHistory(); loadAiJudge().catch(() => {}); } catch (error) { pushToast(error.message, 'crit'); }
    }

    async function setRange(minutes) {
      live.value = false;
      range.value = minutes;
      try { await loadHistory(); } catch (error) { pushToast(error.message, 'crit'); }
    }

    async function backToLive() {
      live.value = true;
      range.value = 60;
      try { await loadHistory(); pushToast('已恢复实时推送'); } catch (error) { pushToast(error.message, 'crit'); }
    }

    async function submitFeedback(alert, action) {
      try {
        const result = await api(`/api/alerts/${alert.id}/feedback`, {
          method: 'POST',
          body: JSON.stringify({ action })
        });
        const index = alerts.value.findIndex((a) => a.id === alert.id);
        if (index >= 0) alerts.value.splice(index, 1, result.alert);
        pushToast('反馈已提交，沉淀至 AI 微调数据集');
      } catch (error) {
        pushToast(error.message, 'crit');
      }
    }

    function openThresholds() {
      const crop = currentThreshold.value;
      Object.assign(thresholdForm, {
        cropType: crop.cropType || currentDevice.value?.cropType || '热带香蕉',
        tempMax: crop.tempMax, tempMin: crop.tempMin,
        humidityMin: crop.humidityMin, humidityMax: crop.humidityMax,
        soilMoistureMin: crop.soilMoistureMin, lightThreshold: crop.lightThreshold
      });
      thresholdModal.value = true;
    }

    async function saveThresholds() {
      saving.value = true;
      try {
        const result = await api('/api/thresholds', { method: 'PUT', body: JSON.stringify(thresholdForm) });
        thresholds.value = { crops: result.crops };
        thresholdModal.value = false;
        updateCharts();
        pushToast(`${thresholdForm.cropType} 阈值已保存并实时生效`);
      } catch (error) {
        pushToast(error.message, 'crit');
      } finally {
        saving.value = false;
      }
    }

    /* ---------------- 设备控制 ---------------- */

    async function sendCommand(device, action, value) {
      try {
        const result = await api(`/api/iot/devices/${encodeURIComponent(device.deviceId)}/command`, {
          method: 'POST',
          body: JSON.stringify({ action, value })
        });
        updateIotDevice(result.device);
        pushToast(`${device.name} · ${cmdText({ action, value })} 指令已下发${result.simulated ? '（模拟总线）' : ''}`);
        loadIotLogs().catch(() => {});
      } catch (error) {
        pushToast(error.message, 'crit');
      }
    }

    async function batchControl(action) {
      if (!selectedIot.value.length) return;
      try {
        const result = await api('/api/iot/batch', {
          method: 'POST',
          body: JSON.stringify({ deviceIds: selectedIot.value, action })
        });
        (result.results || []).forEach((r) => { if (r.device) updateIotDevice(r.device); });
        const ok = (result.results || []).filter((r) => r.ok).length;
        pushToast(`批量${action === 'OPEN' ? '开启' : '关闭'}完成 · 成功 ${ok}/${result.results.length}`);
        loadIotLogs().catch(() => {});
      } catch (error) {
        pushToast(error.message, 'crit');
      }
    }

    function updateIotDevice(device) {
      if (!device) return;
      const index = iotDevices.value.findIndex((d) => d.deviceId === device.deviceId);
      if (index >= 0) {
        iotDevices.value.splice(index, 1, { ...iotDevices.value[index], ...device, slider: Number(device.status?.value || 0) });
      }
    }

    function openRuleDialog() {
      Object.assign(ruleForm, {
        name: '', deviceId: iotDevices.value[0]?.deviceId || '',
        triggerDeviceId: devices.value[0]?.id || '', sensor: 'temp', op: '>', value: 35,
        action: 'OPEN', actionValue: 100
      });
      ruleModal.value = true;
    }

    async function saveRule() {
      if (!ruleForm.deviceId) return pushToast('请选择执行设备', 'warn');
      if (!ruleForm.name.trim()) return pushToast('请填写规则名称', 'warn');
      saving.value = true;
      try {
        const payload = {
          deviceId: ruleForm.deviceId,
          name: ruleForm.name.trim(),
          trigger: { sensor: ruleForm.sensor, op: ruleForm.op, value: Number(ruleForm.value), deviceId: ruleForm.triggerDeviceId },
          action: { action: ruleForm.action, value: Number(ruleForm.actionValue) || 100 },
          isActive: true
        };
        await api('/api/iot/rules', { method: 'POST', body: JSON.stringify(payload) });
        ruleModal.value = false;
        await loadIot();
        pushToast('自动化规则已创建');
      } catch (error) {
        pushToast(error.message, 'crit');
      } finally {
        saving.value = false;
      }
    }

    async function toggleRule(rule) {
      try {
        await api(`/api/iot/rules/${rule.ruleId}`, {
          method: 'PUT',
          body: JSON.stringify({ isActive: !rule.isActive })
        });
        rule.isActive = !rule.isActive;
        pushToast(`规则「${rule.name}」已${rule.isActive ? '启用' : '停用'}`);
      } catch (error) {
        pushToast(error.message, 'crit');
      }
    }

    async function deleteRule(rule) {
      if (!window.confirm(`确认删除规则「${rule.name}」？`)) return;
      try {
        await api(`/api/iot/rules/${rule.ruleId}`, { method: 'DELETE' });
        iotRules.value = iotRules.value.filter((r) => r.ruleId !== rule.ruleId);
        pushToast('规则已删除', 'warn');
      } catch (error) {
        pushToast(error.message, 'crit');
      }
    }

    /* ---------------- 认养 ---------------- */

    function openAdopt(plot) {
      adoptDialog.value = plot;
      adoptMonths.value = 3;
    }

    async function confirmAdopt() {
      if (!adoptDialog.value) return;
      saving.value = true;
      try {
        await api('/api/adoptions', {
          method: 'POST',
          body: JSON.stringify({ plotId: adoptDialog.value.plotId, months: adoptMonths.value })
        });
        adoptDialog.value = null;
        await loadAdopt();
        pushToast('认养成功，已生成电子合约');
      } catch (error) {
        pushToast(error.message, 'crit');
      } finally {
        saving.value = false;
      }
    }

    async function openTimeline(order) {
      timelineModal.value = { order, data: null };
      try {
        const data = await api(`/api/adoptions/${encodeURIComponent(order.orderId)}/timeline`);
        timelineModal.value = { order, data };
      } catch (error) {
        pushToast(error.message, 'crit');
      }
    }

    async function harvest(order) {
      const self = window.confirm('点击“确定”表示自行采摘，点击“取消”改为快递配送。');
      try {
        await api(`/api/adoptions/${encodeURIComponent(order.orderId)}/harvest`, {
          method: 'POST',
          body: JSON.stringify({ method: self ? 'SELF' : 'DELIVERY' })
        });
        await loadAdopt();
        pushToast(self ? '已提交自行采摘申请' : '已提交快递配送申请');
      } catch (error) {
        pushToast(error.message, 'crit');
      }
    }

    /* ---------------- 商城 ---------------- */

    async function addToCart(product) {
      try {
        await api('/api/cart', { method: 'POST', body: JSON.stringify({ productId: product.productId, qty: 1 }) });
        await loadMall();
        pushToast(`已将「${product.name}」加入购物车`);
      } catch (error) {
        pushToast(error.message, 'crit');
      }
    }

    async function openCart() {
      await loadMall();
      cartOpen.value = true;
    }

    async function changeCartQty(item, qty) {
      if (qty < 1) return removeCartItem(item);
      try {
        await api(`/api/cart/${item.id}`, { method: 'PUT', body: JSON.stringify({ qty }) });
        await loadMall();
      } catch (error) {
        pushToast(error.message, 'crit');
      }
    }

    async function removeCartItem(item) {
      try {
        await api(`/api/cart/${item.id}`, { method: 'DELETE' });
        await loadMall();
      } catch (error) {
        pushToast(error.message, 'crit');
      }
    }

    async function checkoutOrder() {
      if (!checkout.receiver.trim() || !checkout.phone.trim() || !checkout.address.trim()) {
        return pushToast('请完整填写收货信息', 'warn');
      }
      saving.value = true;
      try {
        const result = await api('/api/orders', { method: 'POST', body: JSON.stringify(checkout) });
        cartOpen.value = false;
        await loadMall();
        await loadOrders();
        mallTab.value = 'orders';
        pushToast(`订单 ${result.order.orderId} 支付成功`);
      } catch (error) {
        pushToast(error.message, 'crit');
      } finally {
        saving.value = false;
      }
    }

    async function openTrace(code) {
      if (!code) return pushToast('该商品暂无溯源码', 'warn');
      traceModal.value = { product: { name: '', traceCode: code }, logs: [], farm: {} };
      try {
        traceModal.value = await api(`/api/trace/${encodeURIComponent(code)}`);
      } catch (error) {
        pushToast(error.message, 'crit');
      }
    }

    /* ---------------- 农事 ---------------- */

    function openLogForm() {
      Object.assign(logForm, {
        plotId: plots.value[0]?.plotId || null,
        operationType: 'FERTILIZING',
        operationTime: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16),
        description: '',
        imagesText: ''
      });
      logModal.value = true;
    }

    async function saveLog() {
      if (!logForm.plotId) return pushToast('请选择地块', 'warn');
      if (!logForm.description.trim()) return pushToast('请填写农事描述', 'warn');
      saving.value = true;
      try {
        const images = logForm.imagesText.split('\n').map((s) => s.trim()).filter(Boolean);
        await api('/api/farm/logs', {
          method: 'POST',
          body: JSON.stringify({
            plotId: logForm.plotId,
            operationType: logForm.operationType,
            operationTime: logForm.operationTime ? new Date(logForm.operationTime).toISOString() : new Date().toISOString(),
            description: logForm.description.trim(),
            images
          })
        });
        logModal.value = false;
        await loadFarm();
        pushToast('农事日志已归档');
      } catch (error) {
        pushToast(error.message, 'crit');
      } finally {
        saving.value = false;
      }
    }

    async function updateTask(task, status) {
      try {
        const result = await api(`/api/farm/tasks/${task.taskId}`, { method: 'PUT', body: JSON.stringify({ status }) });
        const index = farmTasks.value.findIndex((t) => t.taskId === task.taskId);
        if (index >= 0) farmTasks.value.splice(index, 1, result.task);
        pushToast(`任务已标记为「${taskLabel(status)}」`);
      } catch (error) {
        pushToast(error.message, 'crit');
      }
    }

    /* ---------------- 用户 ---------------- */

    function openUserForm(user) {
      Object.assign(userForm, user ? {
        id: user.id, username: user.username, name: user.name, role: user.role,
        phone: user.phone || '', password: '', status: user.status || 'ACTIVE'
      } : {
        id: null, username: '', name: '', role: 'USER', phone: '', password: '', status: 'ACTIVE'
      });
      userModal.value = true;
    }

    async function saveUser() {
      if (!userForm.username.trim()) return pushToast('请填写账号', 'warn');
      if (!userForm.id && !userForm.password) return pushToast('请设置初始密码', 'warn');
      saving.value = true;
      try {
        if (userForm.id) {
          await api(`/api/users/${userForm.id}`, {
            method: 'PUT',
            body: JSON.stringify({
              name: userForm.name, role: userForm.role, phone: userForm.phone,
              status: userForm.status, password: userForm.password || undefined
            })
          });
        } else {
          await api('/api/users', {
            method: 'POST',
            body: JSON.stringify({
              username: userForm.username, password: userForm.password, name: userForm.name,
              role: userForm.role, phone: userForm.phone
            })
          });
        }
        userModal.value = false;
        await loadUsers();
        pushToast('用户信息已保存');
      } catch (error) {
        pushToast(error.message, 'crit');
      } finally {
        saving.value = false;
      }
    }

    async function deleteUser(user) {
      if (!window.confirm(`确认删除用户「${user.name}（${user.username}）」？`)) return;
      try {
        await api(`/api/users/${user.id}`, { method: 'DELETE' });
        users.value = users.value.filter((u) => u.id !== user.id);
        pushToast('用户已删除', 'warn');
      } catch (error) {
        pushToast(error.message, 'crit');
      }
    }

    /* ---------------- 通知 ---------------- */

    async function toggleNotifications() {
      notifOpen.value = !notifOpen.value;
      if (notifOpen.value) await loadNotifications();
    }

    async function readNotification(n) {
      if (n.isRead) return;
      try {
        await api(`/api/notifications/${n.id}/read`, { method: 'POST' });
        n.isRead = true;
        unreadCount.value = Math.max(0, unreadCount.value - 1);
      } catch { /* 忽略 */ }
    }

    async function readAllNotifications() {
      try {
        await api('/api/notifications/read-all', { method: 'POST' });
        notifications.value = notifications.value.map((n) => ({ ...n, isRead: true }));
        unreadCount.value = 0;
      } catch { /* 忽略 */ }
    }

    /* ---------------- 实时通道 ---------------- */

    function handleRealtime(message) {
      const { type, data } = message;
      if (type === 'connected') return;
      if (type === 'system_update') {
        aiOffline.value = !!data.aiOffline;
        systemMode.value = data.mode || (aiOffline.value ? 'LOCAL_RULE_MODE' : 'AI_MODE');
        return;
      }
      if (type === 'agent_message' && agentOpen.value) {
        loadAgentMessages();
        return;
      }
      if (type === 'sensor_update') {
        const sensor = data.sensor;
        if (!sensor) return;
        const index = sensors.value.findIndex((s) => s.deviceId === sensor.deviceId);
        if (index >= 0) sensors.value.splice(index, 1, sensor); else sensors.value.push(sensor);
        if (view.value === 'env' && sensor.deviceId === selectedDeviceId.value && live.value) {
          historyPoints.value = [...historyPoints.value, {
            t: sensor.createdAt, temp: sensor.temp, humidity: sensor.humidity,
            soilMoisture: sensor.soilMoisture, light: sensor.light
          }].slice(-360);
          updateCharts();
        }
        return;
      }
      if (type === 'new_alert') {
        playBeep(data.level);
        alerts.value = [data, ...alerts.value].slice(0, 80);
        if (view.value === 'overview' && overview.value) {
          overview.value.alerts.pending += 1;
          overview.value.alerts.recent = [data, ...overview.value.alerts.recent].slice(0, 6);
          if (data.level === 'CRITICAL') overview.value.alerts.critical += 1;
        }
        pushToast(`新告警 · ${data.deviceName || data.deviceId}：${String(data.advice).slice(0, 42)}…`, data.level === 'CRITICAL' ? 'crit' : 'warn');
        return;
      }
      if (type === 'alert_feedback') {
        const index = alerts.value.findIndex((a) => a.id === data.alert.id);
        if (index >= 0) alerts.value.splice(index, 1, data.alert);
        return;
      }
      if (type === 'iot_update') {
        updateIotDevice(data.device);
        return;
      }
      if (type === 'rule_triggered') {
        pushToast(`自动化触发 · ${data.rule.name} → ${data.device.name}`, 'warn');
        return;
      }
      if (type === 'adoption_update') {
        if (view.value === 'adopt') loadAdopt().catch(() => {});
        return;
      }
      if (type === 'order_update' && view.value === 'mall') {
        loadOrders().catch(() => {});
        return;
      }
      if (type === 'product_update' && view.value === 'mall') {
        loadMall().catch(() => {});
      }
    }

    function connectWS() {
      if (unmounted) return;
      const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
      try {
        socket = new WebSocket(`${protocol}://${window.location.host}/ws`);
      } catch {
        scheduleReconnect();
        return;
      }
      socket.onopen = () => {
        clearTimeout(wsRetry);
        wsAttempts = 0;
        wsConnected.value = true;
      };
      socket.onmessage = (event) => {
        try { handleRealtime(JSON.parse(event.data)); } catch { /* 忽略非法消息 */ }
      };
      socket.onclose = (event) => {
        wsConnected.value = false;
        if (event.code === 1008) {
          window.location.replace('/login.html');
          return;
        }
        scheduleReconnect();
      };
      socket.onerror = () => { if (socket) socket.close(); };
    }

    function scheduleReconnect() {
      if (unmounted) return;
      clearTimeout(wsRetry);
      const delay = Math.min(20000, 1000 * 2 ** wsAttempts) + Math.round(Math.random() * 400);
      wsAttempts = Math.min(wsAttempts + 1, 5);
      wsRetry = setTimeout(connectWS, delay);
    }

    /* ---------------- 生命周期 ---------------- */

    function tickClock() {
      const now = new Date();
      clockTime.value = now.toLocaleTimeString('zh-CN', { hour12: false });
      clockDate.value = now.toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' });
    }

    function handleResize() {
      Object.values(charts).forEach((chart) => chart && chart.resize());
      if (overviewChart) overviewChart.resize();
    }

    async function logout() {
      try {
        await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
      } finally {
        window.location.replace('/login.html');
      }
    }

    onMounted(async () => {
      applyPresentation(localStorage.getItem('agri-presentation') === 'on');
      applyContrast(localStorage.getItem('agri-contrast') === 'on');
      loadSystemStatus();
      tickClock();
      clockTimer = setInterval(tickClock, 1000);
      try {
        await loadMe();
        await loadNotifications();
        await loadOverview();
        await loadEnvCore();
      } catch (error) {
        pushToast(`初始化失败：${error.message}`, 'crit');
      } finally {
        loading.value = false;
      }
      await nextTick();
      renderOverviewChart();
      connectWS();
      pollTimer = setInterval(() => {
        if (view.value === 'overview') loadOverview().catch(() => {});
        if (view.value === 'env') {
          api('/api/sensors/latest').then((res) => { sensors.value = res.sensors || []; updateCharts(); }).catch(() => {});
        }
      }, 20000);
      window.addEventListener('resize', handleResize);
    });

    onBeforeUnmount(() => {
      unmounted = true;
      clearInterval(clockTimer);
      clearInterval(pollTimer);
      clearTimeout(wsRetry);
      window.removeEventListener('resize', handleResize);
      if (socket) socket.close();
      Object.values(charts).forEach((chart) => chart && chart.dispose());
      if (overviewChart) overviewChart.dispose();
    });

    watch([view, overview, loading], async () => {
      if (view.value === 'overview' && !loading.value && overview.value) {
        await nextTick();
        renderOverviewChart();
      }
    });

    return {
      me, loading, saving, wsConnected, sidebarOpen, clockTime, clockDate,
      presentation, contrastMode, aiOffline, systemMode, aiConfigured, aiModel, aiDegraded, aiError,
      agentOpen, agentMessages, agentInput, agentSending, agentBodyEl, agentPresets,
      demoOpen, demoLoading, demoResult, demoForm, demoThreshold, demoFields, demoOutCount,
      demoCrop, demoVarietyMeta, demoOptimal,
      view, overview, devices, sensors, alerts, alertFilter, thresholds,
      selectedDeviceId, range, live, rangeOptions, historyPoints, forecastPoints,
      iotDevices, iotRules, iotLogs, selectedIot,
      plots, adoptions, adoptDialog, adoptMonths, adoptTotal, timelineModal,
      products, cart, cartOpen, mallTab, mallOrders, checkout, traceModal,
      farmLogs, farmTasks, farmFilterPlot, logModal, logForm,
      users, auditEntries, userModal, userForm, ruleModal, ruleForm,
      thresholdModal, thresholdForm, thresholdCrops,
      notifications, unreadCount, notifOpen, toasts,
      overviewChartEl, trendEl, gaugeEl, lightEl,
      navGroups, pageTitle, pageSub, canManage, canManageThresholds, roleBadgeClass,
      pendingAlerts, filteredAlerts, currentSensor, currentThreshold, pendingTasks,
      rangeLabel, availablePlots, overviewKpis, envKpis, businessCenters,
      isAdmin, adoptStats, mallStats, plotModal, plotForm, productModal, productForm,
      openPlotCreate, openPlotEdit, savePlot, setAdoptionStatus,
      openProductCreate, openProductEdit, saveProduct, quickProductStatus,
      setOrderStatus, orderStatusLabel,
      switchView, onDeviceChange, setRange, backToLive, submitFeedback,
      openThresholds, saveThresholds, sendCommand, batchControl,
      openRuleDialog, saveRule, toggleRule, deleteRule, loadIotLogs,
      openAdopt, confirmAdopt, openTimeline, harvest,
      addToCart, openCart, changeCartQty, removeCartItem, checkoutOrder, openTrace, loadOrders,
      openLogForm, saveLog, updateTask, loadFarm,
      openUserForm, saveUser, deleteUser, loadAudit,
      toggleNotifications, readNotification, readAllNotifications, loadNotifications,
      money, relativeTime, shortTime, formatDateTime, dueText, initial, roleLabel,
      roleBadgeClassOf, levelLabel, levelClass, statusLabel, statusBadge,
      adoptionLabel, adoptionBadge, plotStatusLabel, operationLabel, controlTypeLabel,
      taskLabel, taskBadge, deviceName, cmdText, conditionText, actionText, logout,
      applyPresentation, togglePresentation, applyContrast, toggleContrast, toggleAiOffline,
      soundEnabled, toggleSound, auditOpen, maintenance, auditBusy, openAudit, runBackup, runCleanup,
      aiJudge, aiJudgeLoading, loadAiJudge, submitAiFeedback,
      deviceModal, deviceForm, openDeviceCreate, openDeviceEdit, saveDevice, removeDevice,
      openAgent, sendAgent, askPreset, loadAgentMessages,
      openDemo, onDemoCropChange, applyDemoPreset, applyDemoOptimal, runDemo, demoFieldStatus
    };
  }
}).mount('#app');
