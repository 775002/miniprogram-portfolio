const app = getApp();
const WEDDING = require('../../config');
const audio = require('../../utils/audio');
const util = require('../../utils/util');

// 花瓣配色：封面是深色婚纱照，用浅色花瓣；内容页是米白纸面，改用陶土色系才看得见
const COVER_PETAL = [
  'rgba(255, 245, 242, 0.92)',
  'rgba(246, 219, 210, 0.86)',
  'rgba(255, 255, 255, 0.96)',
  'rgba(232, 198, 188, 0.8)'
];
const PAGE_PETAL = [
  '#BC7A65',
  '#CE9481',
  '#A86350',
  '#DEB0A1'
];

Page({
  data: {
    statusBarHeight: 20,
    opened: false,
    coverGone: false,
    musicOn: false,
    wedding: WEDDING,
    cd: { d: '000', h: '00', m: '00', s: '00' },
    scrollTop: 0,
    headerSolid: false,
    schedulePreview: WEDDING.schedule.slice(0, 3)
  },

  onLoad() {
    this.setData({ statusBarHeight: app.globalData.statusBarHeight });
    this.updateCountdown();
    this.cdTimer = setInterval(() => this.updateCountdown(), 1000);
    this.unsubAudio = audio.subscribe((state) => {
      this.setData({ musicOn: state === 'playing' });
    });
  },

  onReady() {
    this.initPetals();
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().init(0, this.data.opened);
    }
    this.setData({ musicOn: audio.isPlaying() });
    // 从其他页面切回来，恢复花瓣雨
    if (this.data.opened && !this.petalActive) this.initPetals();
  },

  onHide() {
    // 切到别的页面时暂停，回来再继续，避免后台空转耗电
    this.petalActive = false;
  },

  onUnload() {
    clearInterval(this.cdTimer);
    this.petalActive = false;
    if (this.unsubAudio) this.unsubAudio();
  },

  /* ---------------- 倒计时 ---------------- */
  updateCountdown() {
    const cd = util.countdown(WEDDING.dateISO);
    const pad3 = (n) => (n < 100 ? ('00' + n).slice(-3) : '' + n);
    this.setData({
      cd: {
        d: pad3(cd.days),
        h: util.pad2(cd.hours),
        m: util.pad2(cd.minutes),
        s: util.pad2(cd.seconds)
      }
    });
  },

  /* ---------------- 花瓣粒子 ---------------- */
  initPetals() {
    if (this.petalActive) return;
    const query = wx.createSelectorQuery();
    query
      .select('#petal')
      .fields({ node: true, size: true })
      .exec((res) => {
        const info = res && res[0];
        if (!info || !info.node) return;
        const canvas = info.node;
        const ctx = canvas.getContext('2d');
        const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
        const dpr = Math.min(win.pixelRatio || 2, 2);
        const W = info.width;
        const H = info.height;
        if (!W || !H) return;

        canvas.width = W * dpr;
        canvas.height = H * dpr;
        ctx.scale(dpr, dpr);

        const make = (initial) => ({
          x: Math.random() * (W + 60) - 30,
          y: initial ? Math.random() * H : -24 - Math.random() * 60,
          r: 4 + Math.random() * 7,
          vy: 0.3 + Math.random() * 0.75,
          sway: Math.random() * Math.PI * 2,
          swaySpeed: 0.008 + Math.random() * 0.018,
          rot: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.025,
          alpha: 0.45 + Math.random() * 0.5
        });

        const petals = [];
        for (let i = 0; i < 18; i++) petals.push(make(true));

        this.petalActive = true;
        const loop = () => {
          if (!this.petalActive) return;
          // soft = 已进入内容页：花瓣更少、更淡、飘得更慢，避免干扰阅读
          const soft = !!this.petalSoft;
          const palette = soft ? PAGE_PETAL : COVER_PETAL;
          const fade = soft ? 0.62 : 1;
          const speed = soft ? 0.85 : 1;
          const grow = soft ? 1.1 : 1;
          try {
            ctx.clearRect(0, 0, W, H);
            for (let i = 0; i < petals.length; i++) {
              const p = petals[i];
              p.y += p.vy * speed;
              p.sway += p.swaySpeed;
              p.x += Math.sin(p.sway) * 0.7;
              p.rot += p.vr;
              if (p.y > H + 30 || p.x < -50 || p.x > W + 50) {
                petals[i] = make(false);
                continue;
              }
              ctx.save();
              ctx.translate(p.x, p.y);
              ctx.rotate(p.rot);
              if (grow !== 1) ctx.scale(grow, grow);
              ctx.globalAlpha = p.alpha * fade;
              ctx.fillStyle = palette[i % palette.length];
              ctx.beginPath();
              ctx.moveTo(0, -p.r);
              ctx.bezierCurveTo(p.r * 0.95, -p.r * 0.85, p.r * 0.9, p.r * 0.45, 0, p.r);
              ctx.bezierCurveTo(-p.r * 0.9, p.r * 0.45, -p.r * 0.95, -p.r * 0.85, 0, -p.r);
              ctx.fill();
              ctx.restore();
            }
            canvas.requestAnimationFrame(loop);
          } catch (e) {
            this.petalActive = false;
          }
        };
        loop();
      });
  },

  /* ---------------- 交互 ---------------- */
  openInvite() {
    if (this.data.opened) return;
    wx.vibrateShort && wx.vibrateShort({ type: 'medium' });
    audio.play();
    this.setData({ opened: true });
    app.globalData.invitationOpened = true;

    setTimeout(() => {
      // 关键：不再停止花瓣，而是切到内容页的柔和模式
      this.petalSoft = true;
      this.setData({ coverGone: true });
      const tb = typeof this.getTabBar === 'function' ? this.getTabBar() : null;
      if (tb) tb.init(0, true);
    }, 760);
  },

  toggleMusic() {
    const on = audio.toggle();
    this.setData({ musicOn: on });
    wx.vibrateShort && wx.vibrateShort({ type: 'light' });
    if (!on) util.toast('音乐已暂停');
  },

  onScroll(e) {
    const top = e.detail.scrollTop;
    const solid = top > 60;
    if (solid !== this.data.headerSolid) {
      this.setData({ headerSolid: solid, scrollTop: top });
    } else {
      this.data.scrollTop = top;
    }
  },

  callPhone(e) {
    const phone = e.currentTarget.dataset.phone;
    if (!phone) return;
    wx.makePhoneCall({
      phoneNumber: phone,
      fail: () => util.toast('拨号已取消')
    });
  },

  goPhotos() {
    wx.switchTab({ url: '/pages/photos/photos' });
  },

  goMoments() {
    wx.switchTab({ url: '/pages/moments/moments' });
  },

  goMap() {
    wx.switchTab({ url: '/pages/map/map' });
  },

  goGuest() {
    wx.switchTab({ url: '/pages/guest/guest' });
  },

  copyAddress() {
    wx.setClipboardData({
      data: WEDDING.hotel.name + ' ' + WEDDING.hotel.address,
      success: () => util.toast('地址已复制')
    });
  },

  onShareAppMessage() {
    return {
      title: `${WEDDING.groom.name} & ${WEDDING.bride.name} 的婚礼邀请`,
      path: '/pages/index/index',
      imageUrl: '/images/share.jpg'
    };
  },

  onShareTimeline() {
    return {
      title: `${WEDDING.groom.name} & ${WEDDING.bride.name} · 2026.05.20`
    };
  }
});
