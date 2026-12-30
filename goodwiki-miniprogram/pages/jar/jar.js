const store = require('../../utils/store.js');
const U = require('../../utils/util.js');

Page({
  data: {
    count: 0,
    items: [],
    dots: [],
    shaking: false,
    subText: '还没有收下第一件'
  },

  onShow() {
    this.load();
  },

  load() {
    const list = store.collectedStories();
    const count = list.length;

    const dots = this.makeDots(count);
    const items = list.map(function (s, i) {
      return {
        id: s.id,
        title: s.title,
        catName: s.catName,
        dateText: s.dateText,
        idx: count - i
      };
    });

    this.setData({
      count: count,
      items: items,
      dots: dots,
      subText: count
        ? '每一颗光，都是一条被你留下来的佳事'
        : '读到心动的那一条，就把它收进来'
    });
  },

  /** 罐子里的光点：确定性伪随机，同一个数量永远长在同一个位置 */
  makeDots(count) {
    const n = Math.min(count, 34);
    const dots = [];
    for (let i = 0; i < n; i++) {
      const a = (U.hash('dot' + i + 'x') % 1000) / 1000;
      const b = (U.hash('dot' + i + 'y') % 1000) / 1000;
      const c = (U.hash('dot' + i + 'z') % 1000) / 1000;
      dots.push({
        x: Math.round(8 + a * 74),
        y: Math.round(30 + b * 56),
        w: Math.round(18 + c * 20),
        o: (0.55 + c * 0.45).toFixed(2),
        d: (i % 9) * 0.35
      });
    }
    return dots;
  },

  shake() {
    if (this.data.count === 0) {
      U.toast('罐子还空着，先去收一条');
      return;
    }
    if (this.data.shaking) return;

    U.haptic('medium');
    this.setData({ shaking: true });

    const items = this.data.items;
    const pick = items[Math.floor(Math.random() * items.length)];

    setTimeout(() => {
      this.setData({ shaking: false });
      wx.navigateTo({ url: '/pages/detail/detail?id=' + pick.id });
    }, 640);
  },

  take(e) {
    const id = e.currentTarget.dataset.id;
    const r = store.toggleCollect(id);
    U.haptic('light');
    this.load();
    U.toast(r.on ? '又收回来了' : '已取出');
  },

  clearAll() {
    const self = this;
    wx.showModal({
      title: '把罐子倒空？',
      content: '只是一个动作，那些事还在原地。',
      confirmText: '倒掉',
      confirmColor: '#C0703F',
      success(res) {
        if (!res.confirm) return;
        store.collectIds().slice().forEach(function (id) {
          store.toggleCollect(id);
        });
        self.load();
        U.toast('罐子空了');
      }
    });
  },

  goDetail(e) {
    wx.navigateTo({ url: '/pages/detail/detail?id=' + e.currentTarget.dataset.id });
  },

  goExplore() {
    wx.switchTab({ url: '/pages/explore/explore' });
  },

  onShareAppMessage() {
    return {
      title: '我的拾光罐里，收着 ' + this.data.count + ' 件好事',
      path: '/pages/index/index',
      imageUrl: '/images/share.jpg'
    };
  }
});
