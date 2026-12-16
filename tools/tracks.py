#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ISO 曲目索引：把分享里的 cue / xml / tracklist txt 拉下来解析，
建立「曲名 -> 所在 ISO（专辑） + 第几轨」的索引，写进 music.db 的 tracks 表。

需要登录态：session.json 里的请求头（App「网页登录」抓到的那份）。
用法：
    python3 tracks.py            # 增量抓取并解析
    python3 tracks.py --rebuild  # 重建 tracks 表
"""
import base64, json, os, re, sqlite3, sys, threading, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
DB = os.path.abspath(os.environ.get('DB', os.path.join(HERE, 'music.db')))
CFG = os.path.join(HERE, 'session.json')
CACHE = os.path.abspath(os.environ.get('TEXTCACHE', os.path.join(HERE, 'textcache')))
LINK = os.environ.get('LINK', '2uETPeEvKcMpi')
API_DL = 'https://share-kd-njs.yun.139.com/yun-share/richlifeApp/devapp/IOutLink/dlFromOutLinkV3'
UA = ('Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36')
WANT_EXT = ('cue', 'xml', 'txt', 'm3u', 'log') if '--with-txt' in sys.argv else ('cue', 'xml')
WORKERS = int(os.environ.get('WORKERS', '8'))


def headers():
    h = {'User-Agent': UA, 'Content-Type': 'application/json',
         'Origin': 'https://yun.139.com', 'Referer': 'https://yun.139.com/shareweb/'}
    if os.path.exists(CFG):
        s = json.load(open(CFG, encoding='utf-8'))
        h.update(s.get('headers') or {})
        if s.get('cookie') and 'Cookie' not in h:
            h['Cookie'] = s['cookie']
    return h


def q(sql, args=()):
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    try:
        return con.execute(sql, args).fetchall()
    finally:
        con.close()


def account():
    """从 Authorization: Basic base64(pc:手机号:token) 里取账号"""
    a = headers().get('Authorization', '')
    try:
        raw = base64.b64decode(a.split()[1]).decode('utf-8', 'replace')
        parts = raw.split(':')
        if len(parts) >= 2 and re.fullmatch(r'\d{5,15}', parts[1]):
            return parts[1]
    except Exception:
        pass
    return ''


def get_direct(fid, parent):
    body = {"dlFromOutLinkReqV3": {"linkID": LINK, "account": account(),
                                   "coIDLst": {"item": [(parent + '/' + fid) if parent else fid]}}}
    req = urllib.request.Request(API_DL, data=json.dumps(body).encode(), headers=headers(), method='POST')
    raw = urllib.request.urlopen(req, timeout=30).read().decode('utf-8', 'replace')
    m = re.search(r'"redrUrl":"([^"]+)"', raw)
    if m:
        return m.group(1).replace('\\/', '/').replace('\\u0026', '&')
    return None


def fetch_text(fid, parent, name):
    os.makedirs(CACHE, exist_ok=True)
    safe = re.sub(r'[^\w.\-]+', '_', name)[:80] + '_' + fid[:8] + '.txt'
    p = os.path.join(CACHE, safe)
    if os.path.exists(p):
        return open(p, encoding='utf-8', errors='replace').read()
    url = get_direct(fid, parent)
    if not url:
        return None
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    data = urllib.request.urlopen(req, timeout=60).read()
    txt = None
    for enc in ('utf-8', 'gbk', 'shift_jis', 'big5', 'latin-1'):
        try:
            txt = data.decode(enc)
            break
        except Exception:
            continue
    if txt is None:
        txt = data.decode('utf-8', 'replace')
    open(p, 'w', encoding='utf-8').write(txt)
    return txt


def parse_cue(txt):
    """返回 [(轨号, 曲名, 时长秒 或 None)]"""
    out, cur = [], None
    for line in txt.splitlines():
        s = line.strip()
        m = re.match(r'TRACK\s+(\d+)\s+AUDIO', s, re.I)
        if m:
            if cur:
                out.append(cur)
            cur = [int(m.group(1)), None, None]
            continue
        m = re.match(r'TITLE\s+"?(.*?)"?$', s, re.I)
        if m and cur and cur[1] is None:
            cur[1] = m.group(1).strip()
            continue
        m = re.match(r'INDEX\s+01\s+(\d+):(\d+):(\d+)', s, re.I)
        if m and cur:
            cur[2] = int(m.group(1)) * 60 + int(m.group(2))
    if cur:
        out.append(cur)
    return [(a, b, c) for a, b, c in out]


def parse_xml(txt):
    """sacd_extract 的 master TOC / 常见 xml：抽 <track ...><title>名</title>"""
    out = []
    for m in re.finditer(r'<track[^>]*>(.*?)</track>', txt, re.S | re.I):
        blk = m.group(1)
        t = re.search(r'<title>\s*(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?\s*</title>', blk, re.S | re.I)
        if t:
            name = re.sub(r'<[^>]+>', '', t.group(1)).strip()
            if name:
                out.append((len(out) + 1, name, None))
            continue
        t = re.search(r'<name>\s*(.*?)\s*</name>', blk, re.S | re.I)
        if t:
            out.append((len(out) + 1, t.group(1).strip(), None))
    if not out:  # 退化：任意 <title>
        for t in re.findall(r'<title>\s*(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?\s*</title>', txt, re.S | re.I):
            name = re.sub(r'<[^>]+>', '', t).strip()
            if name and len(name) > 1:
                out.append((len(out) + 1, name, None))
    return out


def parse_txt(txt):
    """tracklist 文本：01. 曲名 / 1 曲名 / 01 - 曲名"""
    out = []
    for line in txt.splitlines():
        s = line.strip()
        m = re.match(r'^(\d{1,2})[\s.、\-_]+(.{2,80})$', s)
        if m:
            name = m.group(2).strip()
            if re.search(r'\.(flac|dsf|dff|wav|iso|ape)$', name, re.I):
                continue
            out.append((int(m.group(1)), name, None))
    return out if len(out) >= 3 else []


def main():
    rebuild = '--rebuild' in sys.argv
    con = sqlite3.connect(DB)
    con.execute("""CREATE TABLE IF NOT EXISTS tracks(id INTEGER PRIMARY KEY, name TEXT,
                   iso_name TEXT, iso_fid TEXT, iso_parent TEXT, iso_size INTEGER,
                   track_no INTEGER, dur INTEGER, src TEXT, folder TEXT)""")
    con.execute('CREATE UNIQUE INDEX IF NOT EXISTS uq_track ON tracks(name,iso_fid,track_no)')
    if rebuild:
        con.execute('DELETE FROM tracks')
        con.commit()

    done = set(r[0] for r in con.execute('select iso_fid from tracks'))
    rows = q("select name,folder,fid,parent,size,ext from items where type='file' and ext in (%s)"
             % ','.join('?' * len(WANT_EXT)), WANT_EXT)
    print('待处理文本文件 %d 个，并发 %d' % (len(rows), WORKERS))
    n_ok = 0
    lock = threading.Lock()
    conn = sqlite3.connect(DB, check_same_thread=False)

    def work(r):
        nonlocal n_ok
        try:
            txt = fetch_text(r['fid'], r['parent'], r['name'])
        except Exception as ex:
            print('  ! 下载失败', r['name'], ex)
            return
        if not txt:
            return
        ext = (r['ext'] or '').lower()
        tracks = parse_cue(txt) if ext == 'cue' else (parse_xml(txt) if ext == 'xml' else parse_txt(txt))
        if not tracks:
            return
        iso = q("select name,fid,parent,size from items where type='file' and folder=? "
                "and ext in ('iso','flac','ape','wav','dff') order by size desc limit 1", (r['folder'],))
        if not iso:
            return
        iso = iso[0]
        with lock:
            for no, name, dur in tracks:
                if not name:
                    continue
                conn.execute("INSERT OR IGNORE INTO tracks(name,iso_name,iso_fid,iso_parent,iso_size,track_no,dur,src,folder)"
                             " VALUES(?,?,?,?,?,?,?,?,?)",
                             (name, iso['name'], iso['fid'], iso['parent'], iso['size'], no, dur, ext, r['folder']))
            conn.commit()
            n_ok += 1
            if n_ok % 20 == 0:
                print('  已解析 %d 个文件' % n_ok, flush=True)

    with ThreadPoolExecutor(max_workers=WORKERS) as ex:
        list(ex.map(work, rows))

    total = conn.execute('select count(*) from tracks').fetchone()[0]
    conn.commit()
    print('曲目索引完成：%d 个来源文件，共 %d 条曲目' % (n_ok, total))


if __name__ == '__main__':
    main()
