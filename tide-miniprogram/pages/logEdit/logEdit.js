var api = require('../../common/api.js');
var theme = require('../../common/theme.js');
var DATA = require('../../common/data.js');
var util = require('../../common/util.js');

Page({
  data: {
    today: '',
    date: '',
    day: null,
    types: [],
    spots: [],
    weathers: DATA.WEATHERS,
    moods: DATA.MOODS,
    speciesList: [],
    selMap: {},
    form: {
      date: '', type: 'forage', spotId: 'huandao', weather: '晴', mood: '松',
      duration: 60, species: [], note: '', title: ''
    },
    noteLen: 0,
    canSave: false,
    saving: false
  },

  onLoad: function (opt) {
    opt = opt || {};
    theme.apply(this, -1);
    var today = api.today();
    var date = opt.date && /^\d{4}-\d{2}-\d{2}$/.test(opt.date) ? opt.date : today;
    var type = opt.type || 'forage';
    var spot = opt.spot || (type === 'night' ? 'wuyuan' : (type === 'watch' ? 'zengcuo' : 'huandao'));
    var species = [];
    if (opt.species) species = [opt.species];
    var hints = { forage: '翻石头', watch: '看潮线', night: '打手电' };
    var types = DATA.TYPES.map(function (t) { return { id: t.id, name: t.name, hint: hints[t.id] || '' }; });
    var form = {
      date: date, type: type, spotId: spot, weather: '晴', mood: '松',
      duration: Math.max(15, Math.min(240, Number(opt.duration) || 60)),
      species: species, note: '', title: ''
    };
    var selMap = {};
    species.forEach(function (id) { selMap[id] = true; });
    this.setData({
      today: today,
      date: date,
      types: types,
      spots: DATA.SPOTS,
      speciesList: DATA.SPECIES,
      form: form,
      selMap: selMap,
      canSave: false
    });
    this.loadDay(date);
  },

  loadDay: function (date) {
    var self = this;
    api.getDayDetail(date).then(function (day) {
      self.setData({ day: day });
    });
  },

  pickType: function (e) {
    var self = this;
    var id = e.currentTarget.dataset.id;
    var f = this.data.form;
    f.type = id;
    if (id === 'night' && f.spotId === 'zengcuo') f.spotId = 'wuyuan';
    if (id === 'watch' && f.spotId === 'wuyuan') f.spotId = 'zengcuo';
    this.setData({ form: f });
  },

  pickSpot: function (e) {
    var f = this.data.form;
    f.spotId = e.currentTarget.dataset.id;
    this.setData({ form: f });
  },

  pickWeather: function (e) {
    var f = this.data.form;
    f.weather = e.currentTarget.dataset.v;
    this.setData({ form: f });
  },

  pickMood: function (e) {
    var f = this.data.form;
    f.mood = e.currentTarget.dataset.v;
    this.setData({ form: f });
  },

  stepDuration: function (e) {
    var d = Number(e.currentTarget.dataset.d);
    var f = this.data.form;
    f.duration = util.clamp(f.duration + d, 15, 240);
    this.setData({ form: f });
  },

  onDate: function (e) {
    var date = e.detail.value;
    var f = this.data.form;
    f.date = date;
    this.setData({ form: f, date: date });
    this.loadDay(date);
  },

  toggleSpecies: function (e) {
    var id = e.currentTarget.dataset.id;
    var f = this.data.form;
    var i = f.species.indexOf(id);
    if (i >= 0) f.species.splice(i, 1); else f.species.push(id);
    var map = {};
    f.species.forEach(function (s) { map[s] = true; });
    this.setData({ form: f, selMap: map });
  },

  onTitle: function (e) {
    var f = this.data.form;
    f.title = e.detail.value || '';
    this.setData({ form: f });
  },

  onNote: function (e) {
    var f = this.data.form;
    f.note = e.detail.value || '';
    this.setData({ form: f, noteLen: f.note.length, canSave: f.note.trim().length >= 4 });
  },

  save: function () {
    var self = this;
    if (this.data.saving) return;
    if (!this.data.canSave) {
      wx.showToast({ title: '至少写一句再收进手账', icon: 'none' });
      return;
    }
    this.setData({ saving: true });
    api.addLog(this.data.form).then(function () {
      wx.showToast({ title: '已收进手账', icon: 'none' });
      setTimeout(function () {
        wx.switchTab({ url: '/pages/journal/journal' });
      }, 420);
    }).catch(function () {
      self.setData({ saving: false });
      wx.showToast({ title: '没保存成功，再试一次', icon: 'none' });
    });
  }
});
