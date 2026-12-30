# -*- coding: utf-8 -*-
from PIL import Image, ImageDraw, ImageFont
import os

import sys
BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.join(BASE, 'tide-miniprogram', 'images')
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), '潮间TIDELINE-资源清单.png')
FS = '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
FB = '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
FR = '/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc'
W = 1400
M = 64
INK = (6, 38, 46); SUB = (72, 110, 112); DIM = (126, 152, 151)
SEA = (14, 124, 134); CORAL = (242, 107, 79); BG = (233, 243, 238)

def f(sz, kind='s'):
    p = {'s': FS, 'b': FB, 'r': FR}[kind]
    return ImageFont.truetype(p, sz)

def rr(d, box, r, fill, outline=None, width=1):
    d.rounded_rectangle(box, radius=r, fill=fill, outline=outline, width=width)

def cover(path, w, h, bg=None):
    src = Image.open(path)
    if src.mode == 'RGBA':
        base = Image.new('RGB', src.size, bg or (238, 248, 244))
        base.paste(src, (0, 0), src)
        im = base
    else:
        im = src.convert('RGB')
    s = max(w / im.width, h / im.height)
    nw, nh = int(im.width * s + 0.5), int(im.height * s + 0.5)
    im = im.resize((nw, nh), Image.LANCZOS)
    x = (nw - w) // 2; y = (nh - h) // 2
    return im.crop((x, y, x + w, y + h))

def contain(path, w, h, bg=None):
    im = Image.open(path)
    im = im.convert('RGBA') if im.mode in ('RGBA', 'LA') or path.endswith('.png') else im.convert('RGB')
    s = min(w / im.width, h / im.height)
    nw, nh = max(1, int(im.width * s)), max(1, int(im.height * s))
    im = im.resize((nw, nh), Image.LANCZOS)
    if bg is not None:
        base = Image.new('RGB', (w, h), bg)
        if im.mode == 'RGBA':
            base.paste(im, ((w - nw) // 2, (h - nh) // 2), im)
        else:
            base.paste(im.convert('RGB'), ((w - nw) // 2, (h - nh) // 2))
        return base
    return im

TABS = [('tide', '潮汐'), ('atlas', '图鉴'), ('shore', '赶海'), ('journal', '手账'), ('me', '我的')]
SCENES = [('reef-morning.jpg', '晨雾礁石 · 赶海'), ('sunset-flat.jpg', '落日泥滩 · 观潮'), ('night-tide.jpg', '夜潮满月 · 夜观'), ('pier-wind.jpg', '海边栈桥 · 通用')]
BADGES = [('first.png', '初遇'), ('picker.png', '图鉴家'), ('night.png', '夜观'), ('keeper.png', '守潮人')]
SPECIES = [('scallop', '扇贝'), ('clam', '文蛤'), ('oyster', '牡蛎'), ('abalone', '鲍鱼'), ('whelk', '花螺'), ('hermit', '寄居蟹'), ('fiddler', '招潮蟹'), ('flatcrab', '平背蜞'),
           ('swimcrab', '梭子蟹'), ('mudskipper', '弹涂鱼'), ('goby', '虾虎鱼'), ('mullet', '鲻鱼'), ('seahorse', '海马'), ('ulva', '石莼'), ('kelp', '海带'), ('wakame', '裙带菜'),
           ('sargassum', '马尾藻'), ('starfish', '海星'), ('urchin', '海胆'), ('cucumber', '海参'), ('anemone', '海葵'), ('barnacle', '藤壶'), ('horseshoe', '中国鲎'), ('sandworm', '沙蚕')]

# 预估高度，先建大图后裁剪
img = Image.new('RGB', (W, 2360), (232, 243, 237))
d = ImageDraw.Draw(img)
# 背景渐变 & 色块
for y in range(0, 2360, 2):
    t = y / 2360.0
    c = (int(236 - 10 * t), int(246 - 5 * t), int(241 - 7 * t))
    d.rectangle([0, y, W, y + 2], fill=c)
# 装饰光斑
glow = Image.new('RGBA', (W, 2360), (0, 0, 0, 0))
gd = ImageDraw.Draw(glow)
gd.ellipse([W - 430, -180, W + 160, 320], fill=(120, 214, 203, 70))
gd.ellipse([-200, 900, 280, 1400], fill=(255, 206, 190, 55))
gd.ellipse([W - 320, 1900, W + 200, 2450], fill=(250, 222, 150, 55))
img = Image.alpha_composite(img.convert('RGBA'), glow).convert('RGB')
d = ImageDraw.Draw(img)

# 顶部
d.text((M, 46), '潮间 TIDELINE · 资源清单', font=f(40, 'r'), fill=INK)
d.text((M, 104), '全部自绘 / 自产，放在 images/ 目录，页面以 /images/… 绝对路径引用，不依赖网络', font=f(17), fill=SUB)
# 右上统计
files = []
for dp, _, fs_ in os.walk(ROOT):
    for x in fs_:
        if x.lower().endswith(('.png', '.jpg', '.jpeg')):
            files.append(os.path.join(dp, x))
tot = sum(os.path.getsize(x) for x in files)
stat = '58 张图片 · 7 个目录 · 共 %.1f MB' % (tot / 1024 / 1024)
tw = d.textlength(stat, font=f(15, 'b'))
rr(d, [W - M - tw - 36, 56, W - M, 100], 22, (255, 255, 255), (255, 255, 255), 1)
d.text((W - M - tw - 18, 67), stat, font=f(15, 'b'), fill=SEA)
d.line([M, 142, W - M, 142], fill=(6, 38, 46, 30), width=1)

y = 168
def section(y, no, title, desc, n):
    rr(d, [M, y + 4, M + 7, y + 36], 3, CORAL)
    d.text((M + 18, y), title, font=f(23, 'b'), fill=INK)
    tl = d.textlength(title, font=f(23, 'b'))
    d.text((M + 18 + tl + 16, y + 8), desc, font=f(14), fill=DIM)
    nt = '%d 张' % n
    nw = d.textlength(nt, font=f(13, 'b'))
    d.text((W - M - nw, y + 9), nt, font=f(13, 'b'), fill=SEA)
    return y + 50

# 1 底栏图标
y = section(y, 1, '底栏图标 tab/', '5 个入口 × 未选中 / 选中（81×81 PNG，透明底）', 10)
cw = (W - 2 * M - 9 * 12) // 10
for i, (key, name) in enumerate(TABS):
    for j, st in enumerate(('off', 'on')):
        x = M + (i * 2 + j) * (cw + 12)
        tile = (247, 251, 248) if st == 'off' else (10, 76, 85)
        rr(d, [x, y, x + cw, y + cw], 20, tile, (218, 236, 231) if st == 'off' else None, 1)
        ico = contain(os.path.join(ROOT, 'tab', '%s-%s.png' % (key, st)), 62, 62)
        if ico.mode == 'RGBA':
            img.paste(ico, (x + (cw - 62) // 2, y + (cw - 62) // 2 - 7), ico)
        else:
            img.paste(ico, (x + (cw - 62) // 2, y + (cw - 62) // 2 - 7))
        d.text((x, y + cw - 26), name + ' · ' + ('选中' if st == 'on' else '常态'), font=f(12), fill=(SUB if st == 'off' else (200, 238, 232)))
y += cw + 44

# 2 场景
y = section(y, 2, '场景图 scene/', '4 张 640×400 JPG，手账封面与详情大图', 4)
cw = (W - 2 * M - 3 * 16) // 4
for i, (fn, cap) in enumerate(SCENES):
    x = M + i * (cw + 16)
    im = cover(os.path.join(ROOT, 'scene', fn), cw, 190)
    rr(d, [x - 6, y - 6, x + cw + 6, y + 190 + 6], 20, (255, 255, 255))
    mask = Image.new('L', (cw, 190), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, cw, 190], radius=15, fill=255)
    img.paste(im, (x, y), mask)
    d.text((x, y + 202), cap, font=f(13), fill=SUB)
    d.text((x + cw - d.textlength(fn, font=f(11)), y + 203), fn, font=f(11), fill=DIM)
y += 246

# 3 地图 / 头像 / 徽章 / 颗粒
y = section(y, 3, '海图、头像、徽章与颗粒', '赶海示意海图 750×520 · 头像 240×240 · 徽章 200×200 ×4 · 纸面颗粒 128×128', 7)
x = M
mw, mh = 370, 257
rr(d, [x - 5, y - 5, x + mw + 5, y + mh + 5], 16, (255, 255, 255))
mask = Image.new('L', (mw, mh), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, mw, mh], radius=12, fill=255)
img.paste(cover(os.path.join(ROOT, 'map', 'coast.png'), mw, mh), (x, y), mask)
d.text((x, y + mh + 8), 'map/coast.png · 厦门岛潮间带示意', font=f(12), fill=SUB)
x += mw + 20
# 头像
rr(d, [x, y, x + 112, y + 112], 56, (255, 255, 255))
av = contain(os.path.join(ROOT, 'avatar', 'lin.png'), 104, 104)
am = Image.new('L', (104, 104), 0); ImageDraw.Draw(am).ellipse([0, 0, 103, 103], fill=255)
img.paste(av, (x + 4, y + 4), am)
d.text((x, y + 120), 'avatar/lin.png', font=f(11), fill=SUB)
d.text((x, y + 136), '林知潮 · 240×240', font=f(11), fill=DIM)
# 徽章 4
x += 112 + 28
for i, (fn, nm) in enumerate(BADGES):
    bx = x + i * 138
    rr(d, [bx - 4, y - 4, bx + 128, y + 206], 18, (247, 251, 248), (222, 238, 233), 1)
    bd = contain(os.path.join(ROOT, 'badge', fn), 112, 112)
    bm = Image.new('L', (112, 112), 0); ImageDraw.Draw(bm).ellipse([0, 0, 111, 111], fill=255)
    img.paste(bd, (bx + 6, y + 6), bm)
    d.text((bx + 6, y + 128), nm, font=f(14, 'b'), fill=INK)
    d.text((bx + 6, y + 150), fn, font=f(10), fill=DIM)
    d.text((bx + 6, y + 170), '徽章 200×200', font=f(10), fill=DIM)
x += 4 * 138 + 10
# grain
rr(d, [x, y, x + 112, y + 112], 16, (255, 255, 255), (222, 238, 233), 1)
im = Image.open(os.path.join(ROOT, 'deco', 'grain.png')).convert('RGB').resize((100, 100))
img.paste(im, (x + 6, y + 6))
d.text((x, y + 120), 'deco/grain.png', font=f(11), fill=SUB)
d.text((x, y + 136), '纸面颗粒 · 128×128', font=f(11), fill=DIM)
y += 300

# 4 潮汐曲线
tide_files = sorted(x for x in os.listdir(os.path.join(ROOT, 'tide')) if x.endswith('.png'))
y = section(y, 4, '潮汐曲线 tide/', '13 张 660×300 PNG，与演示日相差 ±6 天的日期曲线（首页/详情页 Canvas 的静态对照）', len(tide_files))
cols = 5
cw = (W - 2 * M - (cols - 1) * 14) // cols
ch = int(cw * 300 / 660)
for i, fn in enumerate(tide_files):
    r, c = divmod(i, cols)
    x = M + c * (cw + 14); yy = y + r * (ch + 34)
    rr(d, [x - 3, yy - 3, x + cw + 3, yy + ch + 3], 12, (255, 255, 255))
    mask = Image.new('L', (cw, ch), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, cw, ch], radius=9, fill=255)
    img.paste(cover(os.path.join(ROOT, 'tide', fn), cw, ch, (245, 251, 248)), (x, yy), mask)
    d.text((x + 4, yy + ch + 6), fn.replace('.png', ''), font=f(11), fill=SUB)
    wd = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'][__import__('datetime').date(int(fn[:4]), int(fn[5:7]), int(fn[8:10])).weekday()]
    if fn == '2026-12-25.png':
        d.text((x + cw - d.textlength('演示日', font=f(10, 'b')) - 4, yy + ch + 6), '演示日', font=f(10, 'b'), fill=CORAL)
y += 3 * (ch + 34) + 8

# 5 物种图鉴
y = section(y, 5, '物种图鉴 species/', '24 张 300×300 PNG，24 种潮间带常见生物标本插画（左下为文件名 id，右下为中文名）', 24)
cols = 8
gap = 14
cw = (W - 2 * M - (cols - 1) * gap) // cols
for i, (sid, nm) in enumerate(SPECIES):
    r, c = divmod(i, cols)
    x = M + c * (cw + gap); yy = y + r * (cw + 42)
    rr(d, [x - 3, yy - 3, x + cw + 3, yy + cw + 3], 18, (255, 255, 255))
    mask = Image.new('L', (cw, cw), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, cw - 1, cw - 1], radius=14, fill=255)
    img.paste(contain(os.path.join(ROOT, 'species', sid + '.png'), cw, cw), (x, yy), mask)
    d.text((x + 2, yy + cw + 8), nm, font=f(13, 'b'), fill=INK)
    d.text((x + cw - d.textlength(sid, font=f(9)) - 2, yy + cw + 10), sid, font=f(9), fill=DIM)
y += 3 * (cw + 42) + 16

# footer
d.line([M, y, W - M, y], fill=(6, 38, 46, 40), width=1)
d.text((M, y + 16), '潮间 TIDELINE · 2026 期末项目 · 图片均在 images/ 内，随源码包一起导入即可使用；潮汐曲线与场景为演示素材，不用于航海与安全决策。', font=f(13), fill=DIM)
y += 56
# 裁剪
final = img.crop((0, 0, W, y))
final.save(OUT, optimize=True)
print('ok', OUT, final.size, round(os.path.getsize(OUT) / 1024), 'KB', 'images total', round(tot / 1024), 'KB')
