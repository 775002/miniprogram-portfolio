/**
 * 悬浮快捷记账按钮：可拖动、松手吸附，轻点进入记一笔
 * 说明：小程序没有系统级悬浮窗权限，这里用页面内固定层模拟，四个主页面都挂了一份。
 */
Component({
  properties: {
    bottom: { type: Number, value: 176 }
  },
  data: {
    x: 0,
    y: 0,
    in: false
  },
  lifetimes: {
    attached: function () {
      const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      this._w = info.windowWidth || 375;
      this._h = info.windowHeight || 667;
      this._moved = false;
    },
    ready: function () {
      const self = this;
      setTimeout(function () { self.setData({ in: true }); }, 120);
    }
  },
  methods: {
    tStart: function (e) {
      const t = e.touches[0];
      this._sx = t.clientX;
      this._sy = t.clientY;
      this._ox = this.data.x;
      this._oy = this.data.y;
      this._moved = false;
      this._drag = false;
    },
    tMove: function (e) {
      const t = e.touches[0];
      const dx = t.clientX - this._sx;
      const dy = t.clientY - this._sy;
      if (!this._drag && Math.abs(dx) + Math.abs(dy) < 8) return;
      this._drag = true;
      this._moved = true;
      const nx = Math.max(-(this._w - 160), Math.min(0, this._ox + dx));
      const ny = Math.max(-(this._h - 420), Math.min(0, this._oy + dy));
      this.setData({ x: nx, y: ny });
    },
    tEnd: function () {
      if (this._drag) {
        const self = this;
        setTimeout(function () { self._moved = false; }, 80);
      }
      this._drag = false;
    },
    tap: function () {
      if (this._moved) return;
      const self = this;
      if (wx.vibrateShort) wx.vibrateShort({ type: 'light' });
      wx.navigateTo({
        url: '/pages/record/record',
        complete: function () { self.setData({ x: 0, y: 0 }); }
      });
    }
  }
});
