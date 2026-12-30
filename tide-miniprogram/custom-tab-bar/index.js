var store = require('../common/store.js');

Component({
  data: {
    selected: 0,
    hidden: false,
    moving: false,
    list: [
      { pagePath: '/pages/index/index', text: '潮汐', icon: 'tide' },
      { pagePath: '/pages/atlas/atlas', text: '图鉴', icon: 'atlas' },
      { pagePath: '/pages/shore/shore', text: '赶海', icon: 'shore' },
      { pagePath: '/pages/journal/journal', text: '手账', icon: 'journal' },
      { pagePath: '/pages/profile/profile', text: '我的', icon: 'me' }
    ]
  },
  methods: {
    sync: function (index, hidden) {
      this.setData({ selected: index, hidden: !!hidden });
    },
    select: function (e) {
      var i = Number(e.currentTarget.dataset.i);
      var item = this.data.list[i];
      if (!item || i === this.data.selected) return;
      var self = this;
      var haptic = true;
      try { haptic = !!store.get().settings.haptic; } catch (err) { haptic = true; }
      if (haptic && wx.vibrateShort) wx.vibrateShort({ type: 'light' });
      this.setData({ selected: i, moving: true });
      if (this._mt) clearTimeout(this._mt);
      this._mt = setTimeout(function () { self.setData({ moving: false }); }, 460);
      wx.switchTab({ url: item.pagePath });
    }
  }
});
