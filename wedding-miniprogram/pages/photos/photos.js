const app = getApp();
const WEDDING = require('../../config');
const util = require('../../utils/util');

const CATS = ['全部', '婚纱', '旅拍', '生活'];

Page({
  data: {
    statusBarHeight: 20,
    cats: CATS,
    activeCat: '全部',
    all: [],
    list: [],
    current: 0,
    activeTitle: '',
    activeDesc: '',
    activeDate: '',
    activeIndexText: ''
  },

  onLoad() {
    this.setData({
      statusBarHeight: app.globalData.statusBarHeight,
      all: WEDDING.photos
    });
    this.applyFilter('全部');
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().init(1, true);
    }
  },

  applyFilter(cat) {
    const all = this.data.all;
    const list = cat === '全部' ? all : all.filter((p) => p.cat === cat);
    this.setData({ activeCat: cat, list: list, current: 0 });
    this.syncMeta(0, list);
  },

  syncMeta(index, list) {
    const l = list || this.data.list;
    const item = l[index] || {};
    this.setData({
      current: index,
      activeTitle: item.title || '',
      activeDesc: item.desc || '',
      activeDate: item.date || '',
      activeIndexText: l.length ? index + 1 + ' / ' + l.length : '0 / 0'
    });
  },

  onCat(e) {
    const cat = e.currentTarget.dataset.cat;
    if (cat === this.data.activeCat) return;
    wx.vibrateShort && wx.vibrateShort({ type: 'light' });
    this.applyFilter(cat);
  },

  onSwiper(e) {
    this.syncMeta(e.detail.current);
  },

  onThumb(e) {
    const index = e.currentTarget.dataset.index;
    if (index === this.data.current) {
      this.preview();
      return;
    }
    this.syncMeta(index);
  },

  preview() {
    const list = this.data.list;
    if (!list.length) return;
    wx.previewImage({
      current: list[this.data.current].src,
      urls: list.map((p) => p.src)
    });
  },

  onLongPress() {
    const item = this.data.list[this.data.current];
    if (!item) return;
    wx.showLoading({ title: '保存中', mask: true });
    wx.getImageInfo({
      src: item.src,
      success: (res) => {
        wx.saveImageToPhotosAlbum({
          filePath: res.path,
          success: () => {
            wx.hideLoading();
            util.toast('已保存到相册', 'success');
          },
          fail: (err) => {
            wx.hideLoading();
            if (String(err.errMsg || '').indexOf('auth deny') > -1 || String(err.errMsg || '').indexOf('authorize') > -1) {
              wx.showModal({
                title: '需要相册权限',
                content: '请在设置中允许保存图片到相册',
                confirmText: '去设置',
                success: (r) => {
                  if (r.confirm) wx.openSetting();
                }
              });
            } else {
              util.toast('保存失败，请稍后重试');
            }
          }
        });
      },
      fail: () => {
        wx.hideLoading();
        util.toast('图片读取失败');
      }
    });
  },

  onShareAppMessage() {
    return {
      title: '我们的婚纱照 · ' + this.data.activeTitle,
      path: '/pages/photos/photos',
      imageUrl: this.data.list[0] ? this.data.list[0].src : ''
    };
  }
});
