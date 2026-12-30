Component({
  options: { addGlobalClass: true },
  properties: {
    product: { type: Object, value: {} }
  },
  data: {
    flipped: false,
    jump: false
  },
  methods: {
    onFlip: function () {
      this.setData({ flipped: !this.data.flipped });
      if (wx.vibrateShort) wx.vibrateShort({ type: 'light' });
    },
    onAdd: function () {
      this.setData({ jump: true });
      var that = this;
      setTimeout(function () { that.setData({ jump: false }); }, 460);
      this.triggerEvent('add', { id: this.data.product.id });
    }
  }
});
