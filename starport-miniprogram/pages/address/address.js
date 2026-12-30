const api = require('../../common/api.js');
const data = require('../../common/data.js');
const theme = require('../../common/theme.js');

var CITY_NAMES = data.CITIES.map(function (c) { return c.name; });

function emptyForm() {
  return {
    id: '',
    name: '',
    phone: '',
    city: '广州市',
    detail: '',
    tag: '其他',
    isDefault: false
  };
}

Page({
  data: {
    pickMode: false,
    list: [],
    loading: true,
    cities: CITY_NAMES,
    cityIndex: 0,
    tags: ['家', '公司', '学校', '其他'],
    showEditor: false,
    form: emptyForm(),
    saving: false
  },

  onLoad(query) {
    if (query && query.pick === '1') {
      this.setData({ pickMode: true });
      wx.setNavigationBarTitle({ title: '选择地址' });
    }
  },

  onShow() {
    theme.apply(this);
    this.load();
  },

  load() {
    var self = this;
    api.getAddresses().then(function (list) {
      self.setData({ list: list, loading: false });
    }).catch(function () {
      self.setData({ loading: false });
    });
  },

  choose(e) {
    var id = e.currentTarget.dataset.id;
    var target = null;
    for (var i = 0; i < this.data.list.length; i++) {
      if (this.data.list[i].id === id) target = this.data.list[i];
    }
    if (!target) return;
    if (!this.data.pickMode) return;
    var ch = this.getOpenerEventChannel();
    if (ch && ch.emit) ch.emit('select', target);
    wx.navigateBack();
  },

  openAdd() {
    this.setData({ showEditor: true, form: emptyForm(), cityIndex: 0 });
  },

  openEdit(e) {
    var id = e.currentTarget.dataset.id;
    var target = null;
    for (var i = 0; i < this.data.list.length; i++) {
      if (this.data.list[i].id === id) target = this.data.list[i];
    }
    if (!target) return;
    var idx = 0;
    for (var j = 0; j < CITY_NAMES.length; j++) {
      if (CITY_NAMES[j] === target.city) idx = j;
    }
    this.setData({
      showEditor: true,
      cityIndex: idx,
      form: {
        id: target.id,
        name: target.name,
        phone: target.phone,
        city: target.city,
        detail: target.detail,
        tag: target.tag,
        isDefault: target.isDefault
      }
    });
  },

  closeEditor() {
    this.setData({ showEditor: false });
  },

  noop() {},

  onInput(e) {
    var field = e.currentTarget.dataset.field;
    var patch = {};
    patch['form.' + field] = e.detail.value;
    this.setData(patch);
  },

  onCity(e) {
    var idx = Number(e.detail.value) || 0;
    this.setData({ cityIndex: idx, 'form.city': CITY_NAMES[idx] });
  },

  onTag(e) {
    this.setData({ 'form.tag': e.currentTarget.dataset.tag });
  },

  onDefault(e) {
    this.setData({ 'form.isDefault': e.detail.value });
  },

  save() {
    if (this.data.saving) return;
    var f = this.data.form;
    if (!f.name.trim()) {
      wx.showToast({ title: '请填写联系人', icon: 'none' });
      return;
    }
    if (!/^1\d{10}$/.test(f.phone.trim())) {
      wx.showToast({ title: '请填写 11 位手机号', icon: 'none' });
      return;
    }
    if (!f.detail.trim()) {
      wx.showToast({ title: '请填写详细地址', icon: 'none' });
      return;
    }
    var self = this;
    this.setData({ saving: true });
    api.saveAddress(f).then(function () {
      self.setData({ saving: false, showEditor: false });
      wx.showToast({ title: '已保存', icon: 'none' });
      self.load();
    }).catch(function (err) {
      self.setData({ saving: false });
      wx.showToast({ title: (err && err.message) || '保存失败', icon: 'none' });
    });
  },

  remove(e) {
    var self = this;
    var id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '删除这位联系人？',
      content: '删除后不影响已经寄出的订单。',
      confirmText: '删除',
      confirmColor: '#FF5D6C',
      success: function (res) {
        if (!res.confirm) return;
        api.removeAddress(id).then(function () {
          wx.showToast({ title: '已删除', icon: 'none' });
          self.load();
        });
      }
    });
  },

  setDefault(e) {
    var self = this;
    var id = e.currentTarget.dataset.id;
    api.setDefaultAddress(id).then(function () {
      wx.showToast({ title: '已设为默认', icon: 'none' });
      self.load();
    });
  }
});
