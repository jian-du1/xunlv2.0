#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
寻律 XunLv · 139云盘发烧音源库检索器

  python3 zhao.py 陈百强 一生何求      # 命令行搜索
  python3 zhao.py -w                  # 网页版 http://127.0.0.1:8848
  python3 zhao.py -d 3 陈百强          # 解析第3条的下载直链
"""
import json, os, re, sqlite3, sys, time, unicodedata, urllib.parse, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
DB = os.path.join(HERE, 'music.db')
CFG = os.path.join(HERE, 'session.json')
LINK = os.environ.get('LINK', '2uETPeEvKcMpi')
SHARE_URL = 'https://yun.139.com/shareweb/#/w/i/' + LINK
API_DL = 'https://share-kd-njs.yun.139.com/yun-share/richlifeApp/devapp/IOutLink/dlFromOutLinkV3'
UA = ('Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36')
PORT = int(os.environ.get('PORT', '8848'))
CACHE_DIR = os.path.join(HERE, 'cache')
AUDIO = {'flac', 'dsf', 'dff', 'wav', 'ape', 'm4a', 'mp3', 'aac', 'ogg', 'iso', 'wv', 'aiff', 'cue', 'mka', 'alac'}


def q(sql, args=()):
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    try:
        return con.execute(sql, args).fetchall()
    finally:
        con.close()


_EX = None


def excluded():
    """exclude.json 里的目录子树（含子孙），搜索时整体屏蔽"""
    global _EX
    if _EX is not None:
        return _EX
    _EX = set()
    try:
        cfg = json.load(open(os.path.join(HERE, 'exclude.json'), encoding='utf-8'))
        roots = [r['caid'] for r in cfg.get('roots') or []]
    except Exception:
        roots = []
    if roots:
        _EX = set(roots)
        changed = True
        while changed:
            changed = False
            for r in q("select fid,parent from items where type='dir'"):
                if r['parent'] in _EX and r['fid'] not in _EX:
                    _EX.add(r['fid'])
                    changed = True
    return _EX


def not_ex_sql(col='parent'):
    ex = excluded()
    if not ex:
        return '', []
    return " and %s not in (%s)" % (col, ','.join('?' * len(ex))), list(ex)


def norm(s):
    s = unicodedata.normalize('NFKC', s or '').lower()
    return re.sub(r'[\s_\-\.·,，、（）()\[\]【】《》「」『』:：!！?？\"“”‘’]+', '', s)


def human(n):
    n = float(n or 0)
    for u in ('B', 'KB', 'MB', 'GB', 'TB'):
        if n < 1024 or u == 'TB':
            return ('%.0f B' % n) if u == 'B' else ('%.1f %s' % (n, u))
        n /= 1024


def apath(parent, fid):
    return (str(parent) + '/' + fid) if parent else fid


def _tok_clause(t):
    """中文按名字，英文/拼音按 名字+全拼+首字母"""
    if re.fullmatch(r'[a-zA-Z0-9]+', t):
        p = t.lower()
        return '(name LIKE ? OR py LIKE ? OR ini LIKE ? OR folder LIKE ?)', ['%' + t + '%', '%' + p + '%', '%' + p + '%', '%' + t + '%']
    return '(name LIKE ? OR folder LIKE ?)', ['%' + t + '%', '%' + t + '%']


CATS = {'fmt': {1: '单轨无损', 2: '整轨镜像', 3: '压缩音频', 4: '视频'},
        'spec': {1: 'DSD', 2: 'Hi-Res', 3: 'CD'},
        'region': {1: '华语', 2: '欧美', 3: '日本', 4: '韩国', 5: 'ACG', 6: '古典', 7: '爵士'},
        'kind': {1: '专辑', 2: '单曲', 3: '演唱会', 4: '试音碟', 5: '合集精选', 6: '原声'}}


def cat_filter(rows, want):
    """want: 形如 ['DSD','华语','演唱会'] 的标签列表"""
    if not want:
        return rows
    cond = {}
    for w in want:
        for k, m in CATS.items():
            for v, name in m.items():
                if name == w:
                    cond.setdefault(k, set()).add(v)
    out = []
    for r in rows:
        ok = True
        for k, vs in cond.items():
            if int(r.get('cat_' + k) or 0) not in vs:
                ok = False
                break
        if ok:
            r.setdefault('_kind', 'file')
            r.setdefault('_n', 0)
            out.append(r)
    return out


def search(words, limit=60, with_dirs=True):
    toks = [w for w in re.split(r'\s+', words.strip()) if w]
    if not toks:
        return []

    def run(kind, cols='name'):
        cs, args = [], []
        for t in toks:
            c, a = _tok_clause(t)
            cs.append(c)
            args += a
        ex_sql, ex_args = not_ex_sql('fid' if kind == 'dir' else 'parent')
        sql = "SELECT * FROM items WHERE type='%s' AND %s%s" % (kind, ' AND '.join(cs), ex_sql)
        return q(sql, args + ex_args)

    files = run('file')
    dirs = run('dir') if with_dirs else []
    if not files and not dirs:
        # 退一步：任意词命中文件夹路径
        like = '%' + toks[0] + '%'
        ef, ea = not_ex_sql('parent')
        ed, ea2 = not_ex_sql('fid')
        files = q("SELECT * FROM items WHERE type='file' AND folder LIKE ?" + ef + " LIMIT 800", [like] + ea)
        dirs = q("SELECT * FROM items WHERE type='dir' AND name LIKE ?" + ed + " LIMIT 200", [like] + ea2)

    ntok = [norm(t) for t in toks]
    cnt = {}
    for r in files:
        f = r['folder']
        cnt[f] = cnt.get(f, 0) + 1

    out = []
    def quality(field, token):
        if not field or not token: return 0
        if field == token: return 18
        if field.startswith(token): return 14
        pos = field.find(token)
        return (11 if pos < 4 else 8) if pos >= 0 else 0

    phrase = norm(words)
    for r in dirs:
        nn = norm(r['name'])
        nf = norm(r['folder'])
        pn, pi = norm(r['py']), norm(r['ini'])
        score = 0
        for t in ntok:
            v = max(quality(nn, t), quality(pn, t), quality(pi, t) * 0.92)
            if not v: v = quality(nf, t) * 0.55
            score += v
        if phrase and phrase in nn: score += 10
        p = (r['folder'] + '/' + r['name']).lstrip('/')
        out.append(dict(r, _s=score + 4, _kind='dir', _n=cnt.get(p, 0)))

    for r in files:
        if r['ext'] and r['ext'] not in AUDIO:
            continue
        nn, nf = norm(r['name']), norm(r['folder'])
        pn, pi = norm(r['py']), norm(r['ini'])
        s = 0
        name_hits = path_hits = 0
        for t in ntok:
            v = max(quality(nn, t), quality(pn, t), quality(pi, t) * 0.92)
            if v:
                name_hits += 1
                s += v
            else:
                v = quality(nf, t)
                if not v: break
                path_hits += 1
                s += v * 0.55
        else:
            if phrase and phrase in nn: s += 12
            elif phrase and phrase in nf: s += 3
            if name_hits == len(ntok): s += 5
            elif name_hits: s += 2
            s -= min(3, path_hits * 0.8)
            s += max(0, 5 - len(nn) / 18.0)
            if r['ext'] in ('dsf', 'dff'): s += 2
            elif r['ext'] in ('flac', 'wav', 'ape', 'wv'): s += 1
            out.append(dict(r, _s=s, _kind='file', _n=0))

    out.sort(key=lambda x: (-x['_s'], x['name'].lower()))
    return out[:limit]


def load_session():
    if os.path.exists(CFG):
        try:
            return json.load(open(CFG, encoding='utf-8'))
        except Exception:
            return {}
    return {}


def save_session(d):
    json.dump(d, open(CFG, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    os.chmod(CFG, 0o600)


def dl_headers():
    h = {'User-Agent': UA, 'Content-Type': 'application/json',
         'Origin': 'https://yun.139.com', 'Referer': SHARE_URL}
    for k, v in (load_session().get('headers') or {}).items():
        if k.lower() in ('hcy-cool-flag', 'accept'):
            continue          # 带上会让服务端把响应整体加密
        h[k] = v
    return h


def account():
    """Authorization: Basic base64(pc:手机号:token) -> 手机号"""
    import base64
    a = dl_headers().get('Authorization', '')
    try:
        raw = base64.b64decode(a.split()[1]).decode('utf-8', 'replace')
        parts = raw.split(':')
        if len(parts) >= 2 and re.fullmatch(r'\d{5,15}', parts[1]):
            return parts[1]
    except Exception:
        pass
    return ''


def resolve(fid, parent=''):
    body = {"dlFromOutLinkReqV3": {"linkID": LINK, "account": account(),
                                   "coIDLst": {"item": [apath(parent, fid)]}}}
    req = urllib.request.Request(API_DL, data=json.dumps(body).encode(), headers=dl_headers(), method='POST')
    raw = urllib.request.urlopen(req, timeout=30).read().decode('utf-8', 'replace')
    try:
        j = json.loads(raw)
    except Exception:
        return None, '接口返回异常: ' + raw[:200]
    if j.get('resultCode') == '0' and j.get('data'):
        u = j['data'].get('redrUrl') or (j['data'].get('extInfo') or {}).get('url')
        return (u, None) if u else (None, '未取到直链: ' + raw[:300])
    if j.get('resultCode') in ('200000401', '200000734', '200001001', '200001002', '200001003'):
        return None, '需要登录：点右上角「登录」把 Cookie 贴进来'
    return None, '接口错误 %s %s' % (j.get('resultCode'), j.get('desc', ''))


# ---------------- 命令行 ----------------
def cli(argv):
    if not argv or argv[0] in ('-h', '--help'):
        print(__doc__)
        return
    if argv[0] in ('-w', '--web'):
        return serve()
    cats, words2 = [], []
    for a in argv:
        if a.startswith('-'):
            continue
        if any(a in m.values() for m in CATS.values()):
            cats.append(a)
        else:
            words2.append(a)
    kw = ' '.join(words2)
    res = cat_filter([dict(r) for r in search(kw, 200)], cats)[:40] if kw else []
    if cats and not kw:
        rows = q("select * from items where type='file' and ext in "
                 "('dsf','dff','flac','wav','ape','iso','mp3','m4a','mkv','mp4') order by size desc limit 3000")
        res = cat_filter([dict(r) for r in rows], cats)[:40]
    if not res:
        print('没找到:', kw, '\n提示：只搜歌手或只搜歌名/专辑，例如 陈百强 / 一生何求 / chenbaiqiang')
        return
    print('「%s」命中 %d 条\n' % (kw, len(res)))
    for i, r in enumerate(res, 1):
        if r['_kind'] == 'dir':
            print('%2d. [专辑] %s  (%d 首)' % (i, r['name'][:60], r['_n']))
        else:
            print('%2d. %-50s %-4s %8s' % (i, r['name'][:50], (r['ext'] or '?').upper(), human(r['size'])))
        print('     %s' % (r['folder'] or '/'))
    print('\n解析直链: python3 zhao.py -d <序号> %s' % kw)


def cli_download(kw, idx):
    res = search(kw, 60)
    if not res or not (1 <= idx <= len(res)):
        print('序号无效')
        return
    r = res[idx - 1]
    if r['_kind'] == 'dir':
        print('这是专辑目录，用网页版点开看曲目：python3 zhao.py -w')
        return
    print('解析:', r['name'])
    u, err = resolve(r['fid'], r['parent'])
    print(err if err else u)


# ---------------- 网页 ----------------
INDEX_HTML = r'''<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>寻律 · 发烧音源检索</title>
<style>
:root{--bg:#0d1117;--card:#161b22;--line:#242c37;--fg:#e6edf3;--dim:#8b949e;--acc:#4ea1ff;--ok:#3fb950;--warn:#d29922;--bad:#f85149}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;padding-bottom:40px}
header{position:sticky;top:0;background:rgba(13,17,23,.95);backdrop-filter:blur(10px);padding:12px 14px 10px;border-bottom:1px solid var(--line);z-index:9}
h1{font-size:15px;margin:0 0 8px;font-weight:600}
h1 small{color:var(--dim);font-weight:400;margin-left:8px}
.bar{display:flex;gap:8px}
input[type=search]{flex:1;background:var(--card);border:1px solid var(--line);color:var(--fg);border-radius:10px;padding:11px 12px;font-size:16px;outline:none;min-width:0}
input[type=search]:focus{border-color:var(--acc)}
.btn{background:var(--card);border:1px solid var(--line);color:var(--fg);border-radius:10px;padding:10px 12px;font-size:14px;cursor:pointer;white-space:nowrap}
.btn:active{opacity:.7}
.btn.pri{background:#173a63;border-color:#2b5c94;color:#d6e8ff}
.btn.sm{padding:7px 9px;font-size:13px}
.stat{color:var(--dim);font-size:12px;margin-top:8px}
.dot{width:7px;height:7px;border-radius:50%;display:inline-block;margin-right:5px;background:#555}
.dot.on{background:var(--ok)}.dot.off{background:var(--warn)}
main{padding:10px 12px}
.item{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:11px 12px;margin-bottom:9px}
.name{font-size:15px;font-weight:600;word-break:break-all;line-height:1.35}
.meta{color:var(--dim);font-size:12px;margin-top:5px;display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.tag{background:#1d2a3d;color:#8fbfff;border-radius:5px;padding:1px 6px;font-size:11px}
.tag.dir{background:#2d2317;color:#e3b341}
.acts{display:flex;gap:7px;margin-top:9px}
.acts .btn{flex:1;text-align:center}
.folder{color:#6e7681;font-size:11px;margin-top:6px;word-break:break-all;display:none}
.item.open .folder{display:block}
.sub{margin-top:9px;border-top:1px dashed var(--line);padding-top:8px;display:none}
.sub.on{display:block}
.sub .row{display:flex;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid #1b222c;font-size:13px}
.sub .row:last-child{border-bottom:0}
.sub .row b{flex:1;font-weight:500;word-break:break-all}
.sub .row span{color:var(--dim);font-size:11px;white-space:nowrap}
.panel{display:none;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px;margin:10px 12px}
.panel.on{display:block}
.panel textarea{width:100%;height:92px;background:#0b0f14;color:var(--fg);border:1px solid var(--line);border-radius:8px;padding:8px;font:12px/1.45 monospace;margin:8px 0}
.hint{color:var(--dim);font-size:12.5px;line-height:1.65}
.toast{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);background:#1f6feb;color:#fff;padding:10px 16px;border-radius:20px;font-size:13px;opacity:0;transition:.25s;pointer-events:none;max-width:88vw;text-align:center;z-index:99}
.toast.on{opacity:1}
.toast.err{background:#8b2c2c}
</style></head><body>
<header>
  <h1>寻律 <small id="cnt">加载中…</small></h1>
  <div class="bar">
    <input id="k" type="search" placeholder="歌名 / 歌手 / 专辑（可拼音）" autocomplete="off" enterkeyhint="search">
    <button class="btn" id="paste">登录</button>
  </div>
  <div class="stat"><i class="dot" id="dot"></i><span id="sess">未登录</span></div>
</header>

<div class="panel" id="panel">
  <div class="hint">手机浏览器登录 <b>yun.139.com</b> 后，把 <b>Cookie</b> 或 <b>Authorization</b> 贴进来（只存本机 session.json，不上传）。也可以直接粘整段请求头，每行一个 <code>Key: Value</code>。</div>
  <textarea id="hdr" placeholder="Cookie: ...&#10;Authorization: ..."></textarea>
  <div style="display:flex;gap:8px"><button class="btn pri" id="save" style="flex:1">保存</button><button class="btn" id="clr">清除</button></div>
</div>

<main id="list"><div class="hint" style="padding:8px">输入关键词开始。例：<b>陈百强 一生何求</b>、<b>王菲</b>、<b>chenbaiqiang</b></div></main>
<div class="toast" id="toast"></div>
<script>
const $=s=>document.querySelector(s);
let last=[];
const esc=s=>(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function toast(t,err){const e=$('#toast');e.textContent=t;e.className='toast on'+(err?' err':'');clearTimeout(e._t);e._t=setTimeout(()=>e.className='toast',2200)}
async function go(id,btn){
  const old=btn&&btn.textContent; if(btn){btn.textContent='…';btn.disabled=true}
  try{
    const r=await fetch('/api/dl?id='+id+'&json=1').then(r=>r.json());
    if(r.url){location.href=r.url;return}
    toast(r.err||'解析失败',1);
    if((r.err||'').indexOf('登录')>=0)$('#panel').classList.add('on');
  }catch(e){toast('网络错误',1)}
  if(btn){btn.textContent=old;btn.disabled=false}
}
function fmt(n){n=+n||0;const u=['B','KB','MB','GB','TB'];let i=0;while(n>=1024&&i<u.length-1){n/=1024;i++}return (i?n.toFixed(1):Math.round(n))+u[i]}
async function boot(){
  const r=await fetch('/api/status').then(r=>r.json()).catch(()=>({}));
  $('#cnt').textContent=(r.files!=null? r.files.toLocaleString()+' 首/曲目':'索引缺失')+(r.dirs? ' · '+r.dirs.toLocaleString()+' 专辑':'');
  $('#dot').className='dot '+(r.logged?'on':'off');
  $('#sess').textContent=r.logged?'已登录，可直接下载':'未登录（可搜索，下载需登录）';
  if(r.headers)$('#hdr').value=r.headers;
}
function fileRow(it){
  return `<div class="row"><b>${esc(it.name)}</b><span>${(it.ext||'?').toUpperCase()} · ${fmt(it.size)}</span>
  <button class="btn sm pri" data-dl="${it.id}">下载</button></div>`;
}
async function run(){
  const q=$('#k').value.trim();
  if(!q){$('#list').innerHTML='<div class="hint" style="padding:8px">输入关键词开始</div>';return}
  $('#list').innerHTML='<div class="hint" style="padding:8px">搜索中…</div>';
  const r=await fetch('/api/search?q='+encodeURIComponent(q)).then(r=>r.json());
  last=r.items||[];
  if(!last.length){$('#list').innerHTML='<div class="hint" style="padding:8px">没找到，换个词试试</div>';return}
  $('#list').innerHTML=last.map((it,i)=>{
    if(it._kind==='dir'){
      return `<div class="item" data-i="${i}">
        <div class="name">${esc(it.name)}</div>
        <div class="meta"><span class="tag dir">专辑/目录</span><span>${it._n? it._n+' 个文件':'空'}</span></div>
        <div class="acts"><button class="btn pri" data-act="dir" data-i="${i}">看曲目</button>
          <button class="btn" data-act="copy" data-i="${i}">复制路径</button></div>
        <div class="folder">${esc(it.folder||'/')}</div><div class="sub" id="sub${i}"></div></div>`;
    }
    return `<div class="item" data-i="${i}">
      <div class="name">${esc(it.name)}</div>
      <div class="meta"><span class="tag">${(it.ext||'?').toUpperCase()}</span><span>${fmt(it.size)}</span></div>
      <div class="acts"><button class="btn pri" data-act="dl" data-i="${i}">下载</button>
        <button class="btn" data-act="copy" data-i="${i}">复制路径</button>
        <button class="btn" data-act="open" data-i="${i}">看目录</button></div>
      <div class="folder">${esc(it.folder||'/')}</div><div class="sub" id="sub${i}"></div></div>`;
  }).join('');
}
document.addEventListener('click',async e=>{
  const d=e.target.closest('[data-dl]');
  if(d){go(d.dataset.dl,d);return}
  const b=e.target.closest('button[data-act]');
  if(b){
    const i=+b.dataset.i,it=last[i],sub=$('#sub'+i);
    if(b.dataset.act==='dl'){go(it.id,b);return}
    if(b.dataset.act==='copy'){const p=((it.folder||'')+'/'+it.name).replace(/^\//,'');navigator.clipboard.writeText(p).then(()=>toast('路径已复制'),()=>toast('复制失败',1));return}
    if(b.dataset.act==='dir'||b.dataset.act==='open'){
      if(sub.classList.contains('on')){sub.classList.remove('on');return}
      const r=await fetch('/api/dir?id='+it.id).then(r=>r.json());
      const kids=(r.items||[]);
      sub.innerHTML=kids.length? kids.map(k=>k.type==='dir'
        ? `<div class="row"><b>📁 ${esc(k.name)}</b><span>${k.n} 个</span></div>`
        : fileRow(k)).join('') : '<div class="hint">空目录</div>';
      sub.classList.add('on');return;
    }
  }
  const it=e.target.closest('.item');
  if(it) it.classList.toggle('open');
});
let t;$('#k').addEventListener('input',()=>{clearTimeout(t);t=setTimeout(run,200)});
$('#k').addEventListener('keydown',e=>{if(e.key==='Enter'){clearTimeout(t);run()}});
$('#paste').onclick=()=>$('#panel').classList.toggle('on');
$('#save').onclick=async()=>{
  const txt=$('#hdr').value.trim(),h={};
  txt.split(/\n+/).forEach(l=>{const m=l.match(/^\s*([\w-]+)\s*:\s*(.+)$/);if(m)h[m[1]]=m[2].trim()});
  if(!Object.keys(h).length&&txt)h['Cookie']=txt;
  await fetch('/api/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({headers:h})});
  toast('已保存');$('#panel').classList.remove('on');boot();
};
$('#clr').onclick=async()=>{await fetch('/api/session',{method:'POST',body:'{}'});$('#hdr').value='';toast('已清除');boot()};
boot();
</script></body></html>'''


class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *a):
        pass

    def _send(self, code, body, ctype='application/json; charset=utf-8'):
        if isinstance(body, str):
            body = body.encode()
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        p, qs = u.path, urllib.parse.parse_qs(u.query)
        if p in ('/', '/index.html'):
            return self._send(200, INDEX_HTML, 'text/html; charset=utf-8')
        try:
            if p == '/api/status':
                nf = q("select count(*) c from items where type='file'")[0]['c']
                nd = q("select count(*) c from items where type='dir'")[0]['c']
                s = load_session()
                hh = json.dumps(s.get('headers') or {}, ensure_ascii=False, indent=1) if s.get('headers') else ''
                return self._send(200, json.dumps({'files': nf, 'dirs': nd, 'logged': bool(hh), 'headers': hh}))
            if p == '/api/search':
                kw = (qs.get('q') or [''])[0]
                items = search(kw, 80)
                return self._send(200, json.dumps({'items': items}, ensure_ascii=False))
            if p == '/api/dir':
                iid = (qs.get('id') or ['0'])[0]
                rows = q('select * from items where id=?', (iid,))
                if not rows:
                    return self._send(404, '{"items":[]}')
                r = rows[0]
                if r['type'] == 'file':
                    path = r['folder']
                else:
                    path = r['folder'] + '/' + r['name']
                kids = q("select * from items where folder=? order by type desc, name", (path,))
                out = []
                for k in kids:
                    if k['type'] == 'dir':
                        pk = (k['folder'] + '/' + k['name']).lstrip('/')
                        n = q("select count(*) c from items where folder like ?", (pk + '/%',))[0]['c']
                        out.append({'type': 'dir', 'name': k['name'], 'n': n})
                    else:
                        out.append({'type': 'file', 'id': k['id'], 'name': k['name'],
                                    'ext': k['ext'], 'size': k['size']})
                return self._send(200, json.dumps({'items': out}, ensure_ascii=False))
            if p == '/api/dl':
                iid = (qs.get('id') or ['0'])[0]
                rows = q('select * from items where id=?', (iid,))
                if not rows:
                    return self._send(404, json.dumps({'err': 'no item'}))
                r = rows[0]
                url, err = resolve(r['fid'], r['parent'])
                if qs.get('json'):
                    return self._send(200, json.dumps({'url': url, 'err': err}, ensure_ascii=False))
                if err:
                    return self._send(502, json.dumps({'err': err}, ensure_ascii=False))
                self.send_response(302)
                self.send_header('Location', url)
                self.send_header('Content-Length', '0')
                self.end_headers()
                return
        except BrokenPipeError:
            return
        except Exception as ex:
            return self._send(500, json.dumps({'err': str(ex)}, ensure_ascii=False))
        self._send(404, '{"err":"404"}')

    def do_POST(self):
        p = urllib.parse.urlparse(self.path).path
        n = int(self.headers.get('Content-Length') or 0)
        raw = self.rfile.read(n).decode('utf-8', 'replace') if n else '{}'
        if p == '/api/session':
            try:
                d = json.loads(raw or '{}')
            except Exception:
                d = {}
            h = d.get('headers') or {}
            if h.get('Cookie'):
                save_session({'headers': {'Cookie': h['Cookie']}, 'cookie': h['Cookie']})
            elif h:
                save_session({'headers': h})
            elif os.path.exists(CFG):
                os.remove(CFG)
            return self._send(200, '{"ok":true}')
        self._send(404, '{"err":"404"}')


def _auto_rebuild():
    """爬虫在跑时，每 90 秒把新缓存并入索引"""
    import subprocess, threading
    last = 0
    while True:
        try:
            files = [os.path.join(CACHE_DIR, f) for f in os.listdir(CACHE_DIR)]
            newest = max([os.path.getmtime(f) for f in files] or [0])
            if newest > last:
                subprocess.run([sys.executable, os.path.join(HERE, 'build.py')],
                               capture_output=True, timeout=180)
                last = newest
        except Exception:
            pass
        time.sleep(90)


def serve():
    if not os.path.exists(DB):
        print('还没有索引，先跑: python3 crawl.py 然后 python3 build.py')
        return
    import threading
    if os.path.isdir(CACHE_DIR):
        threading.Thread(target=_auto_rebuild, daemon=True).start()
    print('寻律已启动 → http://127.0.0.1:%d' % PORT)
    ThreadingHTTPServer(('0.0.0.0', PORT), H).serve_forever()


if __name__ == '__main__':
    a = sys.argv[1:]
    if a and a[0] == '-d':
        cli_download(a[2] if len(a) > 2 else '', int(a[1]))
    else:
        cli(a)
