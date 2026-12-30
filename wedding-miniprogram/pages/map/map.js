const app = getApp();
const WEDDING = require('../../config');
const util = require('../../utils/util');

const HOTEL = WEDDING.hotel;

Page({
  data: {
    statusBarHeight: 20,
    latitude: HOTEL.latitude,
    longitude: HOTEL.longitude,
    scale: 15,
    hotel: HOTEL,
    markers: [],
    distanceText: '定位中…',
    driveText: '',
    locating: true,
    traffic: WEDDING.traffic,
    activeTraffic: 'drive',
    trafficData: WEDDING.traffic[0],
    schedule: WEDDING.schedule,
    activeStep: 0
  },

  onLoad() {
    this.setData({
      statusBarHeight: app.globalData.statusBarHeight,
      markers: [
        {
          id: 1,
          latitude: HOTEL.latitude,
          longitude: HOTEL.longitude,
          width: 46,
          height: 46,
          iconPath: '/images/tab/map-on.png',
          callout: {
            content: HOTEL.short + ' · 湖畔厅',
            color: '#2e2925',
            fontSize: 12,
            borderRadius: 10,
            padding: 8,
            bgColor: '#ffffff',
            display: 'ALWAYS',
            textAlign: 'center'
          }
        }
      ]
    });
    this.locate();
    this.markCurrentStep();
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().init(3, true);
    }
  },

  /** 高亮当前时间对应的流程节点 */
  markCurrentStep() {
    const now = new Date();
    const hhmm = util.pad2(now.getHours()) + ':' + util.pad2(now.getMinutes());
    let idx = 0;
    WEDDING.schedule.forEach((s, i) => {
      if (hhmm >= s.time) idx = i;
    });
    this.setData({ activeStep: idx });
  },

  /** 获取当前位置并计算距离 */
  locate() {
    wx.getLocation({
      type: 'gcj02',
      success: (res) => {
        const d = util.distanceKm(res.latitude, res.longitude, HOTEL.latitude, HOTEL.longitude);
        const distText = d < 1 ? Math.round(d * 1000) + ' m' : d.toFixed(1) + ' km';
        // 城市道路平均 25km/h 粗估
        const mins = Math.max(3, Math.round((d / 25) * 60));
        this.setData({
          locating: false,
          distanceText: distText,
          driveText: '驾车约 ' + mins + ' 分钟',
          myLat: res.latitude,
          myLng: res.longitude
        });
      },
      fail: () => {
        this.setData({ locating: false, distanceText: '未获取定位', driveText: '开启定位后可计算距离' });
      }
    });
  },

  /** 打开微信内置地图导航 */
  openLocation() {
    wx.openLocation({
      latitude: HOTEL.latitude,
      longitude: HOTEL.longitude,
      name: HOTEL.name,
      address: HOTEL.address,
      scale: 17,
      fail: () => util.toast('打开地图失败')
    });
  },

  /** 重新定位 */
  retryLocate() {
    wx.showLoading({ title: '定位中', mask: true });
    wx.getSetting({
      success: (res) => {
        if (res.authSetting['scope.userLocation'] === false) {
          wx.hideLoading();
          wx.showModal({
            title: '需要位置权限',
            content: '开启定位后可为你计算到婚礼场地的距离',
            confirmText: '去开启',
            success: (r) => {
              if (r.confirm) wx.openSetting();
            }
          });
          return;
        }
        wx.getLocation({
          type: 'gcj02',
          success: (loc) => {
            wx.hideLoading();
            const d = util.distanceKm(loc.latitude, loc.longitude, HOTEL.latitude, HOTEL.longitude);
            const distText = d < 1 ? Math.round(d * 1000) + ' m' : d.toFixed(1) + ' km';
            this.setData({
              distanceText: distText,
              driveText: '驾车约 ' + Math.max(3, Math.round((d / 25) * 60)) + ' 分钟',
              locating: false
            });
          },
          fail: () => {
            wx.hideLoading();
            util.toast('定位失败，请检查系统定位设置');
          }
        });
      },
      fail: () => wx.hideLoading()
    });
  },

  switchTraffic(e) {
    const key = e.currentTarget.dataset.key;
    const item = this.data.traffic.filter((t) => t.key === key)[0];
    if (!item) return;
    wx.vibrateShort && wx.vibrateShort({ type: 'light' });
    this.setData({ activeTraffic: key, trafficData: item });
  },

  callHotel() {
    wx.makePhoneCall({
      phoneNumber: HOTEL.tel,
      fail: () => util.toast('拨号已取消')
    });
  },

  copyAddress() {
    wx.setClipboardData({
      data: HOTEL.name + ' ' + HOTEL.address,
      success: () => util.toast('地址已复制')
    });
  },

  onShareAppMessage() {
    return {
      title: '婚礼地点 · ' + HOTEL.name,
      path: '/pages/map/map',
      imageUrl: '/images/share.jpg'
    };
  }
});
