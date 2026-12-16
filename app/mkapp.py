#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 music.db 打成 assets/index.html（内嵌索引 + 拼音表）"""
import json, os, sqlite3, sys
from pypinyin import lazy_pinyin

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DB = os.path.abspath(os.environ.get('DB', os.path.join(ROOT, 'tools', 'music.db')))
EXCLUDE = os.environ.get('EXCLUDE', os.path.join(ROOT, 'tools', 'exclude.json'))
OUT = os.path.join(HERE, 'assets', 'index.html')


def excluded_caids(con):
    """按 exclude.json 的 roots 递归收集要屏蔽的目录 caID（含整棵子树）"""
    try:
        cfg = json.load(open(EXCLUDE, encoding='utf-8'))
    except Exception:
        return set()
    ex = set(r['caid'] for r in cfg.get('roots') or [])
    if not ex:
        return ex
    changed = True
    while changed:
        changed = False
        for r in con.execute("select fid,parent from items where type='dir'"):
            if r['parent'] in ex and r['fid'] not in ex:
                ex.add(r['fid'])
                changed = True
    return ex


def build_data():
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    ex = excluded_caids(con)
    dirs_rows = [r for r in con.execute("select name,folder,fid from items where type='dir'")
                 if r['fid'] not in ex]
    file_rows = [r for r in con.execute("select name,folder,fid,size,ext,cat_fmt,cat_spec,cat_region,cat_kind,parent "
                                        "from items where type='file'")
                 if r['parent'] not in ex]
    con.close()

    # 目录：自身路径 -> 索引
    selfpath, dmap = [], {}
    for r in dirs_rows:
        p = (r['folder'] + '/' + r['name'])
        selfpath.append(p)
        dmap[p] = len(selfpath) - 1

    dirs = []
    for i, r in enumerate(dirs_rows):
        parent = dmap.get(r['folder'], -1)
        dirs.append([r['name'], r['fid'], parent])

    tracks = []
    files = []
    miss = 0
    for r in file_rows:
        di = dmap.get(r['folder'])
        if di is None:
            miss += 1
            continue
        # 位布局：kind[0-3] region[4-6] spec[7-9] fmt[10-13]
        cat = ((int(r['cat_fmt'] or 0) << 10) | (int(r['cat_spec'] or 0) << 7)
               | (int(r['cat_region'] or 0) << 4) | int(r['cat_kind'] or 0))
        files.append([r['name'], di, int(r['size'] or 0), (r['ext'] or '').lower(), r['fid'], cat])
    # 曲目表（有 cue/xml 解析结果时才有）
    try:
        con2 = sqlite3.connect(DB)
        con2.row_factory = sqlite3.Row
        tr = con2.execute("select name,iso_fid,track_no,dur,iso_name from tracks").fetchall()
        con2.close()
        fid2idx = {f[4]: i for i, f in enumerate(files)}
        for r in tr:
            i = fid2idx.get(r['iso_fid'])
            if i is not None and r['name']:
                tracks.append([r['name'], i, int(r['track_no'] or 0), int(r['dur'] or 0)])
    except Exception:
        tracks = []
    return dirs, files, tracks, miss, len(ex)


def build_py():
    chars = []
    for hi in range(0xB0, 0xF8):
        for lo in range(0xA1, 0xFF):
            try:
                ch = bytes([hi, lo]).decode('gb2312')
            except Exception:
                continue
            chars.append(ch)
    for ch in "·—…（）《》【】、，。！？：；“”‘’":
        if ch not in chars:
            chars.append(ch)
    m = {}
    for ch in chars:
        p = lazy_pinyin(ch)
        p = ''.join(p).lower()
        p = ''.join(c for c in p if 'a' <= c <= 'z')
        if p:
            m[ch] = p
    return m


def main():
    dirs, files, tracks, miss, n_ex = build_data()
    py = build_py()
    tpl = open(os.path.join(HERE, 'template.html'), encoding='utf-8').read()
    t2s_path = os.path.join(HERE, 't2s.json')
    t2s = open(t2s_path, encoding='utf-8').read() if os.path.exists(t2s_path) else '{}'
    data = json.dumps({'d': dirs, 'f': files, 't': tracks}, ensure_ascii=False, separators=(',', ':'))
    pytab = json.dumps(py, ensure_ascii=False, separators=(',', ':'))
    html = tpl.replace('__DATA__', data).replace('__PY__', pytab).replace('__T2S__', t2s)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    open(OUT, 'w', encoding='utf-8').write(html)
    print('目录 %d, 文件 %d, 曲目 %d, 丢失目录归属 %d, 屏蔽目录 %d' % (len(dirs), len(files), len(tracks), miss, n_ex))
    print('index.html %.2f MB (数据 %.2f MB, 拼音表 %d 字)' % (len(html) / 1048576, len(data) / 1048576, len(py)))


if __name__ == '__main__':
    main()
