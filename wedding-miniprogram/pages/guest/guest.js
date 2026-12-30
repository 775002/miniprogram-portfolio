const app = getApp();
const WEDDING = require('../../config');
const util = require('../../utils/util');

const ATTEND_MAP = { yes: '欣然赴约', maybe: '尽量赶来', no: '遗憾缺席' };

Page({
  data: {
    statusBarHeight: 20,
    dietOptions: WEDDING.dietOptions,
    attendMap: ATTEND_MAP,
    form: {
      name: '',
      phone: '',
      attend: 'yes',
      guests: 1,
      diet: [],
      wish: ''
    },
    errors: { name: '', phone: '' },
    wishCount: 0,
    wishMax: 60,
    canSubmit: false,
    submitted: false,
    showSuccess: false,
    successText: '',
    wishes: [],
    likeCount: 0,
    submitting: false
  },

  onLoad() {
    const rsvp = util.getRsvp();
    const wishes = util.getWishes();
    const data = {
      statusBarHeight: app.globalData.statusBarHeight,
      wishes: wishes,
      likeCount: wishes.reduce((s, w) => s + (w.likes || 0), 0)
    };
    if (rsvp) {
      data.form = {
        name: rsvp.name || '',
        phone: rsvp.phone || '',
        attend: rsvp.attend || 'yes',
        guests: rsvp.guests || 1,
        diet: rsvp.diet || [],
        wish: rsvp.wish || ''
      };
      data.wishCount = (rsvp.wish || '').length;
      data.submitted = true;
    }
    this.setData(data);
    this.checkCanSubmit();
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().init(4, true);
    }
  },

  /* ---------------- 表单 ---------------- */
  onName(e) {
    const v = e.detail.value;
    this.setData({
      'form.name': v,
      'errors.name': v.trim() ? '' : '请填写您的称呼'
    });
    this.checkCanSubmit();
  },

  onPhone(e) {
    const v = e.detail.value.replace(/\s/g, '');
    let err = '';
    if (!v) err = '请填写手机号，方便我们联系您';
    else if (!util.isPhone(v)) err = '手机号格式不正确';
    this.setData({ 'form.phone': v, 'errors.phone': err });
    this.checkCanSubmit();
  },

  onAttend(e) {
    const v = e.currentTarget.dataset.v;
    wx.vibrateShort && wx.vibrateShort({ type: 'light' });
    const patch = { 'form.attend': v };
    if (v === 'no') patch['form.guests'] = 1;
    this.setData(patch);
    this.checkCanSubmit();
  },

  minusGuest() {
    if (this.data.form.guests <= 1) return;
    this.setData({ 'form.guests': this.data.form.guests - 1 });
    wx.vibrateShort && wx.vibrateShort({ type: 'light' });
  },

  plusGuest() {
    if (this.data.form.guests >= 8) {
      util.toast('最多可携带 8 位同伴');
      return;
    }
    this.setData({ 'form.guests': this.data.form.guests + 1 });
    wx.vibrateShort && wx.vibrateShort({ type: 'light' });
  },

  onDiet(e) {
    const item = e.currentTarget.dataset.item;
    let diet = this.data.form.diet.slice();
    if (item === '无特殊要求') {
      diet = diet.indexOf(item) > -1 ? [] : ['无特殊要求'];
    } else {
      diet = diet.filter((d) => d !== '无特殊要求');
      const idx = diet.indexOf(item);
      if (idx > -1) diet.splice(idx, 1);
      else diet.push(item);
    }
    this.setData({ 'form.diet': diet });
    wx.vibrateShort && wx.vibrateShort({ type: 'light' });
  },

  onWish(e) {
    const v = e.detail.value;
    this.setData({ 'form.wish': v, wishCount: v.length });
  },

  checkCanSubmit() {
    const f = this.data.form;
    const ok = !!f.name.trim() && util.isPhone(f.phone);
    this.setData({ canSubmit: ok });
  },

  /* ---------------- 提交 ---------------- */
  submit() {
    if (this.data.submitting) return;
    const f = this.data.form;

    if (!f.name.trim()) {
      this.setData({ 'errors.name': '请填写您的称呼' });
      wx.pageScrollTo({ scrollTop: 0, duration: 300 });
      return;
    }
    if (!util.isPhone(f.phone)) {
      this.setData({ 'errors.phone': !f.phone ? '请填写手机号，方便我们联系您' : '手机号格式不正确' });
      wx.pageScrollTo({ scrollTop: 260, duration: 300 });
      return;
    }

    this.setData({ submitting: true });
    wx.vibrateShort && wx.vibrateShort({ type: 'medium' });

    const now = new Date();
    const timeStr =
      util.pad2(now.getMonth() + 1) + '-' + util.pad2(now.getDate()) + ' ' +
      util.pad2(now.getHours()) + ':' + util.pad2(now.getMinutes());

    const defaultWish = f.attend === 'no'
      ? '虽不能到场，祝福一定送到。新婚快乐！'
      : '祝你们新婚快乐，百年好合！';

    const text = (f.wish || '').trim() || defaultWish;

    const record = {
      name: f.name.trim(),
      phone: f.phone,
      attend: f.attend,
      guests: f.guests,
      diet: f.diet,
      wish: text,
      createdAt: now.getTime()
    };
    util.saveRsvp(record);

    const wish = {
      id: 'w' + now.getTime(),
      name: record.name,
      text: text,
      time: timeStr,
      likes: 0,
      liked: false,
      avatar: record.name.slice(0, 1),
      mine: true
    };

    const wishes = [wish].concat(this.data.wishes);
    util.saveWishes(wishes);

    setTimeout(() => {
      this.setData({
        submitting: false,
        submitted: true,
        showSuccess: true,
        successText: ATTEND_MAP[f.attend] + ' · 已收到你的心意',
        wishes: wishes,
        likeCount: this.data.likeCount
      });

      setTimeout(() => {
        this.setData({ showSuccess: false });
        this.scrollToWishes();
      }, 1700);
    }, 420);
  },

  scrollToWishes() {
    wx.createSelectorQuery()
      .select('#wishes')
      .boundingClientRect((rect) => {
        if (!rect) return;
        wx.createSelectorQuery()
          .selectViewport()
          .scrollOffset((off) => {
            wx.pageScrollTo({
              scrollTop: off.scrollTop + rect.top - 90,
              duration: 480
            });
          })
          .exec();
      })
      .exec();
  },

  toggleLike(e) {
    const id = e.currentTarget.dataset.id;
    const wishes = this.data.wishes.map((w) => {
      if (w.id !== id) return w;
      const liked = !w.liked;
      return Object.assign({}, w, {
        liked: liked,
        likes: Math.max(0, (w.likes || 0) + (liked ? 1 : -1))
      });
    });
    const likeCount = wishes.reduce((s, w) => s + (w.likes || 0), 0);
    this.setData({ wishes, likeCount });
    util.saveWishes(wishes);
    wx.vibrateShort && wx.vibrateShort({ type: 'light' });
  },

  editAgain() {
    this.setData({ submitted: false });
    wx.pageScrollTo({ scrollTop: 0, duration: 300 });
  },

  onShareAppMessage() {
    return {
      title: '来给我写一句祝福吧 · ' + WEDDING.groom.name + ' & ' + WEDDING.bride.name,
      path: '/pages/guest/guest',
      imageUrl: '/images/share.jpg'
    };
  }
});
