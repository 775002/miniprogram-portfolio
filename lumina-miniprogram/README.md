# 灵画 LUMINA · 唯美治愈灵动绘画小程序

> 指尖落处，万物生长。五种粒子笔触、四个沉浸场景、一张今日心情画签，把心情画成天气。

## 一、导入就能用

1. 打开微信开发者工具 → 导入项目 → 选择 `lumina-miniprogram` 目录；
2. AppID 选「测试号」即可，基础库 **3.5.5** 及以上；
3. 直接编译运行。不需要 `npm install`，不依赖任何外部资源。

> 想回到初始状态：我的 → 其他 → 重置演示数据。

## 二、八个页面

| # | 页面 | 路径 | 这一屏在做什么 |
|---|------|------|----------------|
| 1 | 首页 | `pages/index/index` | 问候与日期、灵光主视觉（开始一幅画 / 今日心情）、四个场景横滑卡、五张心情画签、精选画廊、最近作品与统计 |
| 2 | 画板 | `pages/studio/studio` | **实时绘画**：Canvas 2D 粒子笔触、五种笔刷、18 色色板、粗细滑杆、四个场景、撤销 / 重做 / 清空、让画作呼吸、完成并生成成画草稿 |
| 3 | 成画 | `pages/review/review` | 成画预览、起名（可随机换名）、色彩情绪分析（冷暖 / 明度 / 色名 / 两段寄语 / 推荐 BGM）、设置情感密钥、收进画廊 |
| 4 | 作品 | `pages/art/art` | 大图展示、寄语、情感密钥解锁（答对才看到全彩动态）、让画活起来、心动、分享、相关推荐、移除自己的画 |
| 5 | 画廊 | `pages/gallery/gallery` | 八个分类 tab（全部 / 我的 / 风景 / 花卉 / 人物 / 夜色 / 静物 / 抽象）、两列作品卡、下拉刷新、空状态 |
| 6 | 今日心情 | `pages/emotion/emotion` | 抽一张情绪画签：名字、一句话、三色配色、推荐笔刷与场景，「带着它去画」 |
| 7 | 沉浸场景 | `pages/scene/scene` | 四个场景卡（宣纸·晴 / 雨夜·听雨 / 黄昏·夕照 / 星夜·萤火），可试听环境音，进入场景连带音效与底色 |
| 8 | 我的 | `pages/mine/mine` | 身份卡（头像、灵画师、学号）、三项统计、我的作品、快捷入口、环境音 / 动效强度 / 触感开关、重置演示数据 |

## 三、核心能力

- **实时笔触引擎**（`common/brush.js`）：一笔 = 点序列 + 笔刷类型 + 颜色；按住移动时按间距自动插值，同一笔任何时候重绘结果一致。五种笔刷：流云（半透明晕染）、光绘（`lighter` 叠加光晕）、水墨（大半径洇开）、星屑（十字星点）、落花（旋转花瓣）。落笔同时飞出小粒子（`sparkOf` / `drawSparks`）。
- **离屏底稿**：每完成一笔就烘焙到离屏 Canvas，主画布每帧只 `drawImage` 一次底稿 + 画当前笔画与粒子；没有离屏能力时自动退回整幅重放。
- **四个场景**：宣纸·晴 / 雨夜·听雨 / 黄昏·夕照 / 星夜·萤火 —— 同时决定画布底色、氛围粒子（光尘 / 雨丝 / 金尘 / 萤火）和循环环境音（`images/audio/*.mp3`）。
- **情绪分析**（`common/emotion.js`）：按画面主色算冷暖与明度，匹配莫兰迪 / 中国传统色名，给出两句寄语、一张情绪画签和一个推荐场景。
- **情感密钥**：成画时可给作品设一个词；他人打开作品页看到的是蒙着薄雾的锁定态，输入正确密钥才解锁全彩与「让画活起来」。
- **作品数据**：画板完成时用隐藏的 `#thumb` 小画布压一张 360×432 JPEG 封面（约 15–30KB），避免封面把本地存储撑大。
- **设置**：环境音开关、氛围动效强度（饱满 / 标准 / 安静，影响所有背景粒子数量）、触感反馈；全部落在 `common/store.js` 的 `lumina:state:v1`。

## 四、目录结构

```
lumina-miniprogram/
├── app.js / app.json / app.wxss        应用入口、页面与导航配置、设计体系
├── project.config.json / sitemap.json
├── common/
│   ├── util.js        日期、问候、颜色换算、防抖
│   ├── data.js        4 场景 / 5 笔刷 / 18 色 / 5 画签 / 8 幅示例画作 / 寄语池
│   ├── brush.js       笔触绘制引擎
│   ├── emotion.js     色彩 → 情绪分析
│   ├── store.js       本地状态唯一入口（lumina:state:v1）
│   ├── api.js         接口层（apiBase 为空走本地数据层）
│   └── theme.js       导航栏 / 窗口底色 / tabBar 选中态
├── components/aura-bg/   灵光背景（光尘与花瓣，Canvas 2D）
├── custom-tab-bar/       悬浮胶囊导航（画板页自动隐藏）
├── pages/                8 个页面（每页 js/json/wxml/wxss 四件套）
└── images/
    ├── tab/    8 枚 81×81 导航图标
    ├── art/    8 幅示例画作 + 首页主视觉 + 头像
    └── audio/  雨声 / 风铃 / 钢琴 三段环境音
```

## 五、换成真实后端

`common/api.js` 顶部只有一个常量：

```js
var CONFIG = { apiBase: '', tokenKey: 'lumina:token', latency: 120 };
```

把 `apiBase` 填成后端根地址（例如 `https://api.example.com`），所有接口就会改走 `wx.request`，自动带上 `Authorization: Bearer <token>`，页面代码一行不动。需要实现的接口路径与返回结构见 `common/api.js` 中各 `request({ path: ... })` 的注释，对应函数：`getHome / getGallery / getArt / toggleLike / getEmotion / saveWork / deleteWork / getMine / resetDemo`。

## 六、资源清单（全部在 images/ 里）

| 目录 | 文件 | 说明 |
|------|------|------|
| `images/tab/` | `home/brush/gallery/me` × `off/on` 共 8 枚 | 81×81 PNG，透明底，PIL 四倍超采样绘制 |
| `images/art/` | `g1.jpg ~ g8.jpg` | 600×760 示例画作：雨后山青、月白风清、杏花疏影、夜航船、黄昏的信、竹林小憩、摘星星的人、潮汐 |
| `images/art/` | `hero.jpg`、`avatar.jpg` | 560×560 首页主视觉、320×320 头像 |
| `images/audio/` | `rain.mp3`、`bell.mp3`、`piano.mp3` | 4–5 秒循环环境音，22.05kHz 单声道，numpy 合成后转 56kbps MP3 |

合计 21 个文件、约 287KB，工程共 74 个文件、约 456KB。

## 七、自测

`自测脚本/` 里有在 Node 中运行的两份打桩测试，不需要安装依赖：

```bash
node test_api.js      # 数据层 43 项：聚合、画廊筛选、情绪分析、笔触引擎、存取作品
node test_pages.js    # 页面与组件 76 项：八个页面 onLoad/onShow 与主要交互
```

静态自检（页面四件套、组件引用、事件方法、require、资源命中、无外链）同样全部通过。

## 八、边界说明

- 画板基于小程序 Canvas 2D（未使用 WebGL，小程序原生环境不支持通用 WebGL 上下文）；光绘的发光感用 `globalCompositeOperation = 'lighter'` 叠加多层圆形实现。
- 「让画活起来」是整幅画的呼吸缩放 + 上升光点，不是骨骼绑定动画。
- 情绪分析读的是你实际用过的笔触颜色（取最近三种），不是对画作做图像识别。
- 环境音是本地合成的小段循环音频，不依赖网络。
