const api = require('../../common/api.js');
const theme = require('../../common/theme.js');
const util = require('../../common/util.js');

const OPEN = 132;

Page({
  data: {
    loading: true,
    month: '',
    monthTitle: '',
    groups: [],
    summary: { incomeText: '0', expenseText: '0', balanceText: '0' },
    type: 'all',
    sort: 'time',
    count: 0,
    empty: false
  },

  onLoad() {
    this.setData({ month: util.monthStr(new Date()) });
  },

  onShow() {
    theme.apply(this, 1);
    this.load();
  },

  onMonth(e) {
    this.setData({ month: e.detail.value });
    this.load();
  },

  onType(e) {
    const v = e.currentTarget.dataset.v;
    if (v === this.data.type) return;
    this.setData({ type: v });
    this.load();
  },

  toggleSort() {
    const s = this.data.sort === 'time' ? 'amount' : 'time';
    this.setData({ sort: s });
    this.load();
  },

  load() {
    const self = this;
    return api.getBills({ month: this.data.month, type: this.data.type, sort: this.data.sort }).then(function (d) {
      const groups = d.groups.map(function (g) {
        g.items = g.items.map(function (it) { it.dx = 0; return it; });
        return g;
      });
      self.setData({
        loading: false,
        monthTitle: d.monthTitle,
        groups: groups,
        summary: d.summary,
        count: d.count,
        empty: d.count === 0
      });
    });
  },

  /* ---------- 滑动手势 ---------- */
  swStart(e) {
    const t = e.touches[0];
    const ds = e.currentTarget.dataset;
    this._sw = { id: ds.id, gi: ds.gi, ii: ds.ii, sx: t.clientX, sy: t.clientY, dx: 0, axis: '' };
    this._openId = this._openId || '';
  },

  swMove(e) {
    const sw = this._sw;
    if (!sw) return;
    const t = e.touches[0];
    const dx = t.clientX - sw.sx;
    const dy = t.clientY - sw.sy;
    if (!sw.axis) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      sw.axis = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
    }
    if (sw.axis !== 'h') return;
    sw.dx = util.clamp(dx, -OPEN, OPEN);
    this.setPos(sw.gi, sw.ii, sw.dx);
  },

  swEnd() {
    const sw = this._sw;
    if (!sw) return;
    if (sw.axis === 'h') {
      let target = 0;
      if (sw.dx < -OPEN * 0.42) target = -OPEN;
      else if (sw.dx > OPEN * 0.42) target = OPEN;
      this.setPos(sw.gi, sw.ii, target);
      if (target !== 0) this._openId = sw.id; else if (this._openId === sw.id) this._openId = '';
    }
    this._sw = null;
  },

  setPos(gi, ii, dx) {
    const key = 'groups[' + gi + '].items[' + ii + '].dx';
    const o = {};
    o[key] = dx;
    this.setData(o);
  },

  /* ---------- 操作 ---------- */
  onItemTap(e) {
    const ds = e.currentTarget.dataset;
    if (this._openId) {
      // 有滑开的行：先收起
      this.closeAll();
      return;
    }
    wx.navigateTo({ url: '/pages/detail/detail?id=' + ds.id });
  },

  closeAll() {
    const patch = {};
    const gs = this.data.groups;
    for (let g = 0; g < gs.length; g++) {
      for (let i = 0; i < gs[g].items.length; i++) {
        if (gs[g].items[i].dx !== 0) patch['groups[' + g + '].items[' + i + '].dx'] = 0;
      }
    }
    this._openId = '';
    if (Object.keys(patch).length) this.setData(patch);
  },

  onEdit(e) {
    const id = e.currentTarget.dataset.id;
    this.closeAll();
    wx.navigateTo({ url: '/pages/record/record?id=' + id });
  },

  onDel(e) {
    const self = this;
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '删掉这笔账？',
      content: '删除后不可恢复，预算与统计会一起更新。',
      confirmText: '删除',
      confirmColor: '#C56F63',
      success: function (r) {
        if (!r.confirm) return;
        self.closeAll();
        api.deleteBill(id).then(function (res) {
          if (!res.ok) {
            wx.showToast({ title: res.msg || '删除失败', icon: 'none' });
            return;
          }
          if (wx.vibrateShort) wx.vibrateShort({ type: 'medium' });
          wx.showToast({ title: '已删除', icon: 'none' });
          self.load();
        });
      }
    });
  },

  onLongPress(e) {
    const self = this;
    const id = e.currentTarget.dataset.id;
    wx.showActionSheet({
      itemList: ['编辑这笔账', '删除这笔账'],
      success: function (r) {
        if (r.tapIndex === 0) self.onEdit({ currentTarget: { dataset: { id: id } } });
        else self.onDel({ currentTarget: { dataset: { id: id } } });
      }
    });
  },

  goAdd() { wx.navigateTo({ url: '/pages/record/record' }); },
  goHome() { wx.switchTab({ url: '/pages/index/index' }); }
});
