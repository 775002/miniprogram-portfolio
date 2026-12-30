var api = require('../../common/api.js');

Page({
  data: {
    loading: true,
    recipes: [],
    featured: {},
    posts: [],
    openId: '',
    playing: false,
    done: false,
    progress: 0,
    activeStep: 0,
    cartCount: 0
  },

  onLoad: function () {
    this.load();
  },

  onHide: function () {
    this.stopPlay(true);
  },

  onUnload: function () {
    this.stopPlay(true);
  },

  load: function () {
    var that = this;
    api.getKitchen().then(function (res) {
      that.setData({
        loading: false,
        recipes: res.recipes,
        featured: res.featured,
        posts: res.posts,
        cartCount: res.cartCount
      });
    });
  },

  /* 主推视频：点一下，四步依次亮起，进度条同步走完 */
  togglePlay: function () {
    if (this.data.playing) {
      this.stopPlay(false);
      return;
    }
    var that = this;
    var total = 4000;
    var step = 50;
    var elapsed = 0;
    this._timer = setInterval(function () {
      elapsed += step;
      var pct = Math.min(100, elapsed / total * 100);
      var idx = Math.min(3, Math.floor(pct / 25));
      if (pct >= 100) {
        that.stopPlay(false);
        that.setData({ done: true, progress: 100, activeStep: 3 });
        return;
      }
      that.setData({ progress: pct, activeStep: idx });
    }, step);
    this.setData({ playing: true, done: false, progress: 0, activeStep: 0 });
  },

  stopPlay: function (silent) {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
    if (silent) {
      if (this.data.playing) this.setData({ playing: false });
      return;
    }
    if (this.data.playing) this.setData({ playing: false });
  },

  toggleStep: function (e) {
    var id = e.currentTarget.dataset.id;
    this.setData({ openId: this.data.openId === id ? '' : id });
  },

  goDetail: function (e) {
    var pid = e.currentTarget.dataset.pid;
    if (!pid) return;
    wx.navigateTo({ url: '/pages/detail/detail?id=' + pid });
  },

  goCart: function () {
    wx.switchTab({ url: '/pages/cart/cart' });
  },

  onShareAppMessage: function () {
    return { title: '厨房窍门：草莓别急着洗，冬笋冷水下锅', path: '/pages/kitchen/kitchen' };
  }
});
