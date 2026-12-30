const store = require('../../utils/store');
const util = require('../../utils/util');
const qr = require('../../utils/qr');

Page({
  data: {
    order: null,
    isNew: false,
    statusText: '',
    statusClass: 'ok',
    ticketNo: '',
    qrReady: false,
    showSuccess: false
  },

  onLoad(q) {
    const order = store.findOrder(q.id);
    if (!order) {
      util.toast('订单不存在');
      const self = this;
      setTimeout(function () {
        wx.switchTab({ url: '/pages/trips/trips' });
      }, 800);
      return;
    }

    let statusText = '待出行';
    let statusClass = 'ok';
    if (order.status === 'canceled') { statusText = '已退票'; statusClass = 'mute'; }
    else if (order.status === 'finished') { statusText = '已完成'; statusClass = 'mute'; }

    order.passengers = (order.passengers || []).map(function (p) {
      return Object.assign({}, p, { initial: (p.name || '乘').charAt(0) });
    });

    const self = this;
    this.setData({
      order: order,
      isNew: q.new === '1',
      statusText: statusText,
      statusClass: statusClass,
      ticketNo: order.id.slice(-10),
      showSuccess: q.new === '1'
    }, function () {
      // wx:if 的节点渲染是异步的，等一帧再取 canvas
      setTimeout(function () { self.drawQr(); }, 120);
    });

    wx.setNavigationBarTitle({ title: '电子客票' });
  },

  onReady() {
    // 兜底：部分机型 setData 回调早于布局完成
    const self = this;
    setTimeout(function () { self.drawQr(); }, 260);
  },

  drawQr() {
    const order = this.data.order;
    if (!order) return;
    const self = this;
    wx.createSelectorQuery()
      .select('#qr')
      .fields({ node: true, size: true })
      .exec(function (res) {
        const info = res && res[0];
        if (!info || !info.node) return;
        qr.draw(info.node, info.width, order.id + '|' + order.trainCode);
        self.setData({ qrReady: true });
      });
  },

  copyNo() {
    wx.setClipboardData({
      data: this.data.order.id,
      success: function () { util.toast('订单号已复制'); }
    });
  },

  changeTicket() {
    const o = this.data.order;
    if (o.status === 'canceled') { util.toast('已退票的订单无法改签'); return; }
    wx.showModal({
      title: '改签说明',
      content: '开车前 30 分钟以上可办理改签；\n改签仅限同区间、同席别，多退少补；\n每张车票仅可改签一次。\n\n演示版将在下一步开放线上改签。',
      showCancel: false,
      confirmText: '知道了',
      confirmColor: '#2E6BE6'
    });
  },

  refund() {
    const o = this.data.order;
    if (o.status === 'canceled') { util.toast('该订单已退票'); return; }
    const self = this;
    wx.showModal({
      title: '确认退票',
      content: '退票将收取票面 5% 的手续费\n预计退款 ¥' + util.money(o.price * o.count * 0.95) + '\n\n退款将原路返回，1-3 个工作日到账。',
      confirmText: '确认退票',
      confirmColor: '#E5484D',
      success: function (r) {
        if (!r.confirm) return;
        store.updateOrder(o.id, { status: 'canceled' });
        util.vibrate('medium');
        wx.showToast({ title: '退票成功', icon: 'success' });
        setTimeout(function () {
          wx.switchTab({ url: '/pages/trips/trips' });
        }, 900);
      }
    });
  },

  backTrips() {
    wx.switchTab({ url: '/pages/trips/trips' });
  },

  onShareAppMessage() {
    return {
      title: '我的火车票 · ' + (this.data.order ? this.data.order.trainCode : ''),
      path: '/pages/index/index'
    };
  }
});
