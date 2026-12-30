// 模拟数据 - 古茗风格奶茶店

// 分类数据
const categoryList = [
  { _id: 'c1', name: '爆款推荐' },
  { _id: 'c2', name: '鲜果茶' },
  { _id: 'c3', name: '原叶鲜奶茶' },
  { _id: 'c4', name: '纯茶' },
  { _id: 'c5', name: '芝士奶盖' },
  { _id: 'c6', name: '咖啡' },
  { _id: 'c7', name: '甜点小食' }
]

// 商品数据
const goodsList = [
  // 爆款推荐
  { _id: 'g1', categoryId: 'c1', name: '古茗奶茶', desc: '经典招牌，醇香浓郁', price: 12, img: '/images/奶茶1.png', sales: 9999 },
  { _id: 'g2', categoryId: 'c1', name: '杨枝甘露', desc: '芒果椰奶西柚粒', price: 18, img: '/images/奶茶2.png', sales: 8888 },
  { _id: 'g3', categoryId: 'c1', name: '葡萄冻冻', desc: '手剥葡萄+冻冻', price: 16, img: '/images/奶茶3.png', sales: 7777 },
  { _id: 'g4', categoryId: 'c1', name: '芋泥青稞牛奶', desc: '软糯芋泥+青稞', price: 15, img: '/images/奶茶4.png', sales: 6666 },
  
  // 鲜果茶
  { _id: 'g5', categoryId: 'c2', name: '满杯橙海', desc: '鲜橙大片，维C满满', price: 15, img: '/images/奶茶5.png', sales: 5555 },
  { _id: 'g6', categoryId: 'c2', name: '多肉葡萄', desc: '手剥葡萄果肉', price: 18, img: '/images/奶茶6.png', sales: 5000 },
  { _id: 'g7', categoryId: 'c2', name: '百香双重奏', desc: '百香果+椰果', price: 14, img: '/images/奶茶7.png', sales: 4500 },
  { _id: 'g8', categoryId: 'c2', name: '芒果布蕾', desc: '新鲜芒果+布蕾', price: 17, img: '/images/奶茶8.png', sales: 4000 },
  
  // 原叶鲜奶茶
  { _id: 'g9', categoryId: 'c3', name: '云雾栀子青', desc: '栀子花香+鲜奶', price: 13, img: '/images/奶茶9.png', sales: 6000 },
  { _id: 'g10', categoryId: 'c3', name: '抹茶红豆奶', desc: '日式抹茶+红豆', price: 14, img: '/images/奶茶10.png', sales: 5200 },
  { _id: 'g11', categoryId: 'c3', name: '太妃焦糖奶绿', desc: '太妃糖风味', price: 15, img: '/images/奶茶11.png', sales: 4800 },
  { _id: 'g12', categoryId: 'c3', name: '芋泥小丸子奶茶', desc: '芋泥+小丸子', price: 16, img: '/images/奶茶12.png', sales: 5500 },
  
  // 纯茶
  { _id: 'g13', categoryId: 'c4', name: '乌龙茶', desc: '原叶现泡', price: 8, img: '/images/奶茶13.png', sales: 3000 },
  { _id: 'g14', categoryId: 'c4', name: '绿茶', desc: '清新绿茶', price: 7, img: '/images/奶茶14.png', sales: 2500 },
  { _id: 'g15', categoryId: 'c4', name: '红茶', desc: '醇厚红茶', price: 8, img: '/images/奶茶15.png', sales: 2800 },
  
  // 芝士奶盖
  { _id: 'g16', categoryId: 'c5', name: '芝士乌龙', desc: '咸香芝士奶盖', price: 15, img: '/images/奶茶16.png', sales: 4200 },
  { _id: 'g17', categoryId: 'c5', name: '芝士抹茶', desc: '日式抹茶+芝士', price: 16, img: '/images/奶茶17.png', sales: 3800 },
  { _id: 'g18', categoryId: 'c5', name: '芝士葡萄', desc: '葡萄+芝士奶盖', price: 19, img: '/images/奶茶18.png', sales: 4500 },
  
  // 咖啡
  { _id: 'g19', categoryId: 'c6', name: '生椰拿铁', desc: '厚椰乳+咖啡', price: 18, img: '/images/咖啡1.png', sales: 5000 },
  { _id: 'g20', categoryId: 'c6', name: '美式咖啡', desc: '经典美式', price: 12, img: '/images/咖啡2.png', sales: 3500 },
  { _id: 'g21', categoryId: 'c6', name: '拿铁咖啡', desc: '香醇拿铁', price: 15, img: '/images/咖啡3.png', sales: 4000 },
  
  // 甜点小食
  { _id: 'g22', categoryId: 'c7', name: '古茗蛋挞', desc: '葡式蛋挞', price: 6, img: '/images/甜点1.png', sales: 3000 },
  { _id: 'g23', categoryId: 'c7', name: '薯条', desc: '金黄酥脆', price: 10, img: '/images/甜点2.png', sales: 2500 },
  { _id: 'g24', categoryId: 'c7', name: '鸡米花', desc: '香辣可口', price: 12, img: '/images/甜点3.png', sales: 2800 }
]

// 冰度选项
const iceList = ['去冰', '少冰', '正常冰', '多冰', '热饮']

// 甜度选项
const sugarList = ['不另外加糖', '三分糖', '五分糖', '七分糖', '正常糖']

// 小料选项
const toppingList = [
  { name: '珍珠', price: 2 },
  { name: '椰果', price: 2 },
  { name: '芋圆', price: 3 },
  { name: '布丁', price: 3 },
  { name: '红豆', price: 2 },
  { name: '仙草', price: 3 },
  { name: '冻冻', price: 2 },
  { name: '麻薯', price: 3 }
]

// 杯型选项
const cupList = [
  { name: '中杯', price: 0 },
  { name: '大杯', price: 3 }
]

// 门店信息
const storeInfo = {
  name: '古茗(上海环球广场店)',
  address: '上海市浦东新区世纪大道100号环球广场3楼',
  distance: '1.6km',
  phone: '400-800-xxxx'
}

// 我的页面功能列表
const myFunctionList = [
  { icon: '💳', name: '我的钱包', desc: '余额和优惠券' },
  { icon: '🎫', name: '优惠券', desc: '5张可用' },
  { icon: '⭐', name: '积分商城', desc: '1280积分' },
  { icon: '📍', name: '地址管理', desc: '管理收货地址' },
  { icon: '🎁', name: '礼品卡', desc: '购买/绑定' },
  { icon: '👥', name: '邀请好友', desc: '邀请得好礼' }
]

// 设置功能列表
const settingList = [
  { icon: '📞', name: '联系客服' },
  { icon: '❓', name: '帮助中心' },
  { icon: '⚙️', name: '设置' },
  { icon: '📝', name: '关于我们' }
]

// 门店列表
const storeList = [
  { _id: 's1', name: '古茗(上海环球广场店)', address: '上海市浦东新区世纪大道100号环球广场3楼', distance: '1.6km', status: '营业中', openTime: '09:00-22:00' },
  { _id: 's2', name: '古茗(陆家嘴店)', address: '上海市浦东新区陆家嘴环路1000号', distance: '2.3km', status: '营业中', openTime: '08:30-22:30' },
  { _id: 's3', name: '古茗(南京东路店)', address: '上海市黄浦区南京东路300号', distance: '3.5km', status: '营业中', openTime: '09:00-22:00' },
  { _id: 's4', name: '古茗(人民广场店)', address: '上海市黄浦区人民大道200号', distance: '4.2km', status: '休息中', openTime: '09:00-22:00' },
  { _id: 's5', name: '古茗(徐家汇店)', address: '上海市徐汇区徐家汇路500号', distance: '5.8km', status: '营业中', openTime: '08:00-23:00' },
  { _id: 's6', name: '古茗(静安寺店)', address: '上海市静安区南京西路1688号', distance: '6.1km', status: '营业中', openTime: '09:00-22:00' }
]

// 周边好物
const peripheralGoods = [
  { _id: 'p1', name: '古茗保温杯', desc: '316不锈钢 500ml', price: 69, originalPrice: 99, img: '/images/甜点1.png', tag: '热销', sales: 2580 },
  { _id: 'p2', name: '古茗帆布包', desc: '环保材质 大容量', price: 39, originalPrice: 59, img: '/images/甜点2.png', tag: '新品', sales: 1890 },
  { _id: 'p3', name: '古茗吸管杯', desc: '玻璃材质 送吸管', price: 49, originalPrice: 79, img: '/images/甜点3.png', tag: '', sales: 3200 },
  { _id: 'p4', name: '古茗茶叶礼盒', desc: '精选原叶茶 4种口味', price: 128, originalPrice: 168, img: '/images/甜点1.png', tag: '限量', sales: 890 },
  { _id: 'p5', name: '古茗小熊公仔', desc: '毛绒玩具 30cm', price: 59, originalPrice: 79, img: '/images/甜点2.png', tag: '可爱', sales: 1560 },
  { _id: 'p6', name: '古茗雨伞', desc: '晴雨两用 折叠款', price: 45, originalPrice: 65, img: '/images/甜点3.png', tag: '', sales: 2100 }
]

// 优惠券列表
const couponList = [
  { _id: 'coupon1', name: '新人专享券', discount: 5, minAmount: 20, expireDate: '2026-12-31', status: 'available', type: '新人' },
  { _id: 'coupon2', name: '满30减8', discount: 8, minAmount: 30, expireDate: '2026-10-31', status: 'available', type: '满减' },
  { _id: 'coupon3', name: '周末特惠券', discount: 10, minAmount: 50, expireDate: '2026-09-30', status: 'available', type: '周末' },
  { _id: 'coupon4', name: '会员专享券', discount: 6, minAmount: 25, expireDate: '2026-11-30', status: 'available', type: '会员' },
  { _id: 'coupon5', name: '第二杯半价券', discount: 0, minAmount: 0, expireDate: '2026-10-15', status: 'available', type: '特惠' },
  { _id: 'coupon6', name: '满50减15', discount: 15, minAmount: 50, expireDate: '2026-09-20', status: 'expired', type: '满减' }
]

// 拼单列表
const groupOrderList = [
  { _id: 'g1', sponsor: '小明', goods: '古茗奶茶、杨枝甘露', peopleNum: 2, totalPeople: 4, amount: 36, remainTime: '05:32', avatar: '' },
  { _id: 'g2', sponsor: '奶茶爱好者', goods: '葡萄冻冻、芋泥青稞牛奶', peopleNum: 3, totalPeople: 5, amount: 58, remainTime: '08:15', avatar: '' },
  { _id: 'g3', sponsor: '甜甜', goods: '满杯橙海、多肉葡萄', peopleNum: 1, totalPeople: 3, amount: 28, remainTime: '12:30', avatar: '' },
  { _id: 'g4', sponsor: '阿杰', goods: '云雾栀子青、生椰拿铁', peopleNum: 2, totalPeople: 4, amount: 42, remainTime: '03:48', avatar: '' }
]

// 配送地址列表
const addressList = [
  { _id: 'addr1', name: '张三', phone: '138****8888', address: '上海市浦东新区世纪大道100号环球金融中心28楼', isDefault: true },
  { _id: 'addr2', name: '张三', phone: '138****8888', address: '上海市浦东新区张江高科技园区博云路2号浦软大厦5楼', isDefault: false }
]

module.exports = {
  categoryList,
  goodsList,
  iceList,
  sugarList,
  toppingList,
  cupList,
  storeInfo,
  myFunctionList,
  settingList,
  storeList,
  peripheralGoods,
  couponList,
  groupOrderList,
  addressList
}
