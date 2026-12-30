const api = require('../../common/api.js');
const theme = require('../../common/theme.js');

Page({
  data: {
    theme: 'light',
    cats: [],
    active: 'code',
    cur: { name: '技术笔记', desc: '', color: '#4A63C8' },
    list: [],
    sort: 'new',
    loading: true
  },

  onLoad(q) {
    this.pendingCat = q && q.cat ? q.cat : '';
    this.loadCats();
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 1 });
    }
    theme.apply(this);
  },

  loadCats() {
    var self = this;
    return api.getCats().then(function (cats) {
      var active = self.pendingCat || self.data.active || cats[0].id;
      var exists = cats.some(function (c) { return c.id === active; });
      if (!exists) active = cats[0].id;
      self.setData({ cats: cats, active: active, cur: self.findCat(cats, active) });
      self.loadList();
    }).catch(function () {});
  },

  findCat(cats, id) {
    for (var i = 0; i < cats.length; i++) {
      if (cats[i].id === id) return cats[i];
    }
    return { name: '', desc: '', color: '#BF5636' };
  },

  loadList() {
    var self = this;
    this.setData({ loading: true });
    api.getPosts({
      cat: this.data.active,
      sort: this.data.sort,
      page: 1,
      pageSize: 40
    }).then(function (res) {
      self.setData({ list: res.list, loading: false });
    }).catch(function () {
      self.setData({ loading: false });
    });
  },

  onPick(e) {
    var id = e.currentTarget.dataset.id;
    if (id === this.data.active) return;
    this.setData({ active: id, cur: this.findCat(this.data.cats, id) });
    this.loadList();
  },

  toggleSort() {
    this.setData({ sort: this.data.sort === 'new' ? 'hot' : 'new' });
    this.loadList();
  }
});
