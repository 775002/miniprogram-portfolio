# -*- coding: utf-8 -*-
import os, re, json, sys, subprocess
ROOT=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'tide-miniprogram')
errs=[]; warns=[]; stats={}
def err(m): errs.append(m)
def rel(p): return os.path.relpath(p, ROOT)

# 1 JSON validity & pages
def loadj(p):
    try:
        return json.load(open(p, encoding='utf-8'))
    except Exception as e:
        err('JSON解析失败 %s: %s'%(rel(p),e)); return {}
app=loadj(os.path.join(ROOT,'app.json'))
pages=app.get('pages',[])
stats['pages']=len(pages)
files=sorted(os.path.join(dp,f) for dp,_,fs in os.walk(ROOT) for f in fs if not f.startswith('.'))
for f in files:
    if f.endswith('.json'):
        loadj(f)
    if f.endswith('.js'):
        r=subprocess.run(['node','--check',f],capture_output=True,text=True)
        if r.returncode: err('JS语法错误 %s: %s'%(rel(f), r.stderr.strip().splitlines()[-1] if r.stderr else ''))
for pg in pages:
    for ext in ('js','json','wxml','wxss'):
        p=os.path.join(ROOT,pg+'.'+ext)
        if not os.path.exists(p): err('页面缺文件 %s.%s'%(pg,ext))
# tabBar
tb=app.get('tabBar',{})
if not tb.get('custom'): err('tabBar 未启用 custom')
tlist=tb.get('list',[])
stats['tabs']=len(tlist)
for it in tlist:
    if it['pagePath'] not in pages: err('tabBar 页面不在 pages: '+it['pagePath'])
    for k in ('iconPath','selectedIconPath'):
        p=os.path.join(ROOT,it[k])
        if not os.path.exists(p): err('tabBar 图标缺失 '+it[k])
# components
for cname,cp in app.get('usingComponents',{}).items():
    base=os.path.join(ROOT,cp.lstrip('/'))
    for ext in ('js','json','wxml','wxss'):
        if not os.path.exists(base+'.'+ext): err('组件缺文件 %s.%s'%(cp,ext))
for pg in pages:
    j=loadj(os.path.join(ROOT,pg+'.json'))
    for cname,cp in (j.get('usingComponents') or {}).items():
        base=os.path.join(ROOT,cp.lstrip('/'))
        for ext in ('js','json','wxml','wxss'):
            if not os.path.exists(base+'.'+ext): err('页面组件缺文件 %s.%s'%(cp,ext))

# 2 WXML checks
WXML_TAGS={'view','text','scroll-view','swiper','swiper-item','image','button','input','textarea','picker','canvas','block','template','navigator','icon','progress','slider','switch','label','form','checkbox','radio','rich-text','page-meta','navigation-bar','wxs','import','include','tide-bg'}
def read(p): return open(p, encoding='utf-8').read()
for f in files:
    if not f.endswith('.wxml'): continue
    s=read(f); name=rel(f)
    # strip comments
    s2=re.sub(r'<!--.*?-->','',s,flags=re.S)
    s_bal=re.sub(r'"[^"]*"','""',s2)
    # tag balance
    stack=[]
    for m in re.finditer(r'<(/?)([a-zA-Z][\w-]*)([^<>]*?)(/?)>', s_bal, flags=re.S):
        close,tag,attrs,selfc=m.groups()
        if tag not in WXML_TAGS:
            err('WXML未知标签 <%s> 于 %s'%(tag,name))
        if close:
            if not stack or stack[-1][0]!=tag:
                err('WXML标签不匹配 </%s> 于 %s（栈顶 %s）'%(tag,name, stack[-1][0] if stack else '空'))
            else: stack.pop()
        elif not selfc:
            stack.append((tag,m.start()))
    if stack: err('WXML未闭合 %s 于 %s'%([x[0] for x in stack],name))
    if re.search(r'<\s*(script|iframe|a\s+href|link)\b', s2, flags=re.I): err('WXML含非法标签 %s'%name)
    if 'http://' in s2 or 'https://' in s2: err('WXML含外链 %s'%name)
    # handler existence
    page_dir=os.path.dirname(f)
    js=None
    base=os.path.splitext(f)[0]
    if os.path.exists(base+'.js'): js=read(base+'.js')
    handlers=set()
    for m in re.finditer(r'\b(?:bind|catch|capture-bind|capture-catch)(?::)?([a-zA-Z]+)="([^"{}]+)"', s2):
        handlers.add((m.group(1),m.group(2)))
    for ev,h in handlers:
        if js is None: continue
        if not re.search(r'\b'+re.escape(h)+r'\s*(:\s*function|\()', js):
            err('事件处理函数缺失 %s.%s (%s)'%(name, h, ev))
    for m in re.finditer(r'\bdata-([\w-]+)="', s2):
        pass
# wxss checks
for f in files:
    if f.endswith('.wxss'):
        s=read(f)
        if not s.strip(): err('空 WXSS '+rel(f))
        if 'http://' in s or 'https://' in s: err('WXSS含外链 '+rel(f))
        if s.count('{')!=s.count('}'): err('WXSS花括号不配对 '+rel(f))
    if f.endswith('.wxss') and 'backdrop-filter' in read(f):
        stats['glass_files']=stats.get('glass_files',0)+1
# 3 local path references
for f in files:
    if not f.endswith(('.js','.wxml','.json','.wxss')): continue
    s=read(f)
    for m in re.finditer(r'["\'(](/(?:images|components|pages|custom-tab-bar)/[\w\-./]+\.(?:png|jpg|jpeg|gif|svg|webp|js|json|wxml|wxss|wxs))["\')]', s):
        p=os.path.join(ROOT,m.group(1).lstrip('/'))
        if not os.path.exists(p): err('引用文件不存在 %s -> %s'%(rel(f), m.group(1)))
    for m in re.finditer(r'["\'](?:https?:)?//[a-z0-9.-]+', s):
        if not f.endswith('.js') or 'example.com' in m.group(0):
            pass
        err('可疑外链 %s -> %s'%(rel(f), m.group(0)))
    if re.search(r'[/][Uu]sers[/]|C:\\\\|[Uu]ser[s]?[/]', s) and f.endswith(('.wxml','.wxss','.json')):
        pass
# 4 image dims / sizes
from PIL import Image
imgs=[f for f in files if f.lower().endswith(('.png','.jpg','.jpeg'))]
stats['images']=len(imgs)
stats['img_bytes']=sum(os.path.getsize(f) for f in imgs)
for f in imgs:
    if '/tab/' in f:
        im=Image.open(f)
        if im.size!=(81,81): err('tab图标尺寸 %s %s'%(rel(f),im.size))
        if os.path.getsize(f)>40*1024: err('tab图标超40KB '+rel(f))
        if im.mode!='RGBA': err('tab图标非RGBA '+rel(f))
    if os.path.getsize(f)>1024*1024: warns.append('单图超1MB '+rel(f))
# 5 counts
for pg in pages:
    p=os.path.join(ROOT,pg+'.wxml')
    if os.path.exists(p):
        s=read(p)
        stats.setdefault('wxml_lines',0); stats['wxml_lines']+=s.count('\n')+1
for f in files:
    if f.endswith(('.js','.wxss','.wxml')):
        stats['code_lines']=stats.get('code_lines',0)+read(f).count('\n')+1
print(json.dumps(stats,ensure_ascii=False,indent=1))
print('ERRORS',len(errs),'WARNS',len(warns))
for e in errs: print('  [E]',e)
for w in warns: print('  [W]',w)
sys.exit(1 if errs else 0)
