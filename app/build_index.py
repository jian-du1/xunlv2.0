#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""寻律 2.0 索引构建：tools/music.db → web/public/data.json"""
import json
import os
import sqlite3

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DB = os.environ.get('XLV_DB') or os.path.join(ROOT, 'tools', 'music.db')
EXCLUDE = os.environ.get('XLV_EXCLUDE') or os.path.join(ROOT, 'tools', 'exclude.json')
T2S = os.path.join(HERE, 't2s.json')
OUT = os.path.join(HERE, 'web', 'public', 'data.json')


def excluded_ids(con):
    try:
        cfg = json.load(open(EXCLUDE, encoding='utf-8'))
    except Exception:
        return set()
    blocked = {r.get('caid') for r in (cfg.get('roots') or []) if r.get('caid')}
    if not blocked:
        return blocked
    rows = list(con.execute("select fid, parent from items where type='dir'"))
    changed = True
    while changed:
        changed = False
        for fid, parent in rows:
            if parent in blocked and fid not in blocked:
                blocked.add(fid)
                changed = True
    return blocked


def cat_bits(fmt, spec, region, kind):
    return (fmt << 10) | (spec << 7) | (region << 4) | kind


def build_index():
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    blocked = excluded_ids(con)
    dir_rows = [r for r in con.execute("select name, folder, fid from items where type='dir'")
                if r['fid'] not in blocked]
    file_rows = [r for r in con.execute(
        "select name, folder, fid, size, ext, cat_fmt, cat_spec, cat_region, cat_kind, parent "
        "from items where type='file'") if r['parent'] not in blocked]

    index_of = {}
    for row in dir_rows:
        index_of[row['folder'] + '/' + row['name']] = len(index_of)

    dirs = []
    for row in dir_rows:
        parent = index_of.get(row['folder'], -1)
        dirs.append([row['name'], row['fid'], parent])

    files = []
    for row in file_rows:
        di = index_of.get(row['folder'])
        if di is None:
            continue
        files.append([
            row['name'], di, int(row['size'] or 0), (row['ext'] or '').lower(), row['fid'],
            cat_bits(int(row['cat_fmt'] or 0), int(row['cat_spec'] or 0),
                     int(row['cat_region'] or 0), int(row['cat_kind'] or 0)),
        ])

    tracks = []
    try:
        by_fid = {f[4]: i for i, f in enumerate(files)}
        for r in con.execute("select name, iso_fid, track_no, dur from tracks"):
            idx = by_fid.get(r['iso_fid'])
            if idx is not None and r['name']:
                tracks.append([r['name'], idx, int(r['track_no'] or 0), int(r['dur'] or 0)])
    except Exception:
        tracks = []
    con.close()
    return dirs, files, tracks


def pinyin_map():
    from pypinyin import lazy_pinyin
    out = {}
    for hi in range(0xB0, 0xF8):
        for lo in range(0xA1, 0xFF):
            try:
                ch = bytes([hi, lo]).decode('gb2312')
            except Exception:
                continue
            if ch in out:
                continue
            py = ''.join(lazy_pinyin(ch)).lower()
            py = ''.join(c for c in py if 'a' <= c <= 'z')
            if py:
                out[ch] = py
    return out


def main():
    dirs, files, tracks = build_index()
    t2s = json.load(open(T2S, encoding='utf-8')) if os.path.exists(T2S) else {}
    payload = {
        'version': 1,
        'dirs': dirs,
        'files': files,
        'tracks': tracks,
        'pinyin': pinyin_map(),
        't2s': t2s,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    text = json.dumps(payload, ensure_ascii=False, separators=(',', ':'))
    tmp = OUT + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        f.write(text)
    os.replace(tmp, OUT)
    print('index: %d dirs, %d files, %d tracks, %.2f MB'
          % (len(dirs), len(files), len(tracks), len(text) / 1048576))


if __name__ == '__main__':
    main()
