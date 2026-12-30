const store = require('../../utils/store');
const util = require('../../utils/util');

const EMPTY = { name: '', idNo: '', type: '成人票' };

Page({
  data: {
    list: [],
    showForm: false,
    form: EMPTY,
    editingId: '',
    types: ['成人票', '儿童票', '学生票'],
    typeMap: {},
    formTitle: '添加乘客',
    canSave: false
  },

  onLoad() {
    this.load();
  },

  load() {
    const list = store.getPassengers().map(function (p) {
      return Object.assign({}, p, {
        masked: p.idNo.replace(/^(.{4}).*(.{4})$/, '$1**********$2'),
        initial: (p.name || '乘').charAt(0)
      });
    });
    this.setData({ list: list });
  },

  openAdd() {
    this.setData({
      showForm: true,
      form: Object.assign({}, EMPTY),
      editingId: '',
      formTitle: '添加乘客',
      typeMap: { '成人票': true }
    });
    util.vibrate('light');
  },

  openEdit(e) {
    const id = e.currentTarget.dataset.id;
    const p = store.getPassengers().filter(function (x) { return x.id === id; })[0];
    if (!p) return;
    const typeMap = {};
    typeMap[p.type] = true;
    this.setData({
      showForm: true,
      form: { name: p.name, idNo: p.idNo, type: p.type },
      editingId: id,
      formTitle: '编辑乘客',
      typeMap: typeMap
    });
    this.check();
  },

  closeForm() {
    this.setData({ showForm: false });
  },

  stop() {},

  onName(e) {
    this.setData({ 'form.name': e.detail.value });
    this.check();
  },

  onIdNo(e) {
    this.setData({ 'form.idNo': e.detail.value });
    this.check();
  },

  chooseType(e) {
    const type = e.currentTarget.dataset.type;
    const typeMap = {};
    typeMap[type] = true;
    this.setData({ 'form.type': type, typeMap: typeMap });
    util.vibrate('light');
  },

  check() {
    const f = this.data.form;
    const ok = f.name.trim().length >= 2 && f.idNo.trim().length >= 6;
    this.setData({ canSave: ok });
  },

  save() {
    const f = this.data.form;
    const name = f.name.trim();
    const idNo = f.idNo.trim().toUpperCase();

    if (name.length < 2) { util.toast('请输入真实姓名'); return; }
    if (!/^\d{17}[\dX]$/.test(idNo) && !/^[A-Z0-9]{6,15}$/.test(idNo)) {
      util.toast('证件号格式不正确');
      return;
    }

    if (this.data.editingId) {
      store.updatePassenger({
        id: this.data.editingId,
        name: name,
        idType: '身份证',
        idNo: idNo,
        type: f.type,
        phone: ''
      });
      util.toast('已保存', 'success');
    } else {
      const dup = store.getPassengers().some(function (p) { return p.idNo === idNo; });
      if (dup) { util.toast('该证件号已添加'); return; }
      store.addPassenger({
        id: 'p' + Date.now(),
        name: name,
        idType: '身份证',
        idNo: idNo,
        type: f.type,
        phone: ''
      });
      util.toast('已添加', 'success');
    }

    util.vibrate('medium');
    this.setData({ showForm: false });
    this.load();
  },

  remove(e) {
    const id = e.currentTarget.dataset.id;
    const self = this;
    wx.showModal({
      title: '删除乘客',
      content: '删除后需要重新添加才能购票，确定删除？',
      confirmText: '删除',
      confirmColor: '#E5484D',
      success: function (r) {
        if (!r.confirm) return;
        store.removePassenger(id);
        util.toast('已删除');
        self.load();
      }
    });
  },

  onShareAppMessage() {
    return { title: '铁路出行', path: '/pages/index/index' };
  }
});
