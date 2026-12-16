#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""从 tools/cache/ 重建 SQLite 索引（无需联网，可随时重建）"""
import json, os, sqlite3, sys, re
from pypinyin import lazy_pinyin, Style

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.abspath(os.environ.get('CACHE', os.path.join(HERE, 'cache')))
DB = os.path.abspath(os.environ.get('DB', os.path.join(HERE, 'music.db')))


def py(s):
    s = (s or '')[:120]
    full = ''.join(lazy_pinyin(s)).lower()
    ini = ''.join(lazy_pinyin(s, style=Style.FIRST_LETTER)).lower()
    return full, ini


def main():
    if not os.path.isdir(CACHE):
        raise SystemExit('缓存目录不存在: %s（先运行 crawl.py，或设置 CACHE）' % CACHE)

    children = {}
    for f in os.listdir(CACHE):
        if not f.endswith('.json'):
            continue
        try:
            with open(os.path.join(CACHE, f), encoding='utf-8') as fp:
                d = json.load(fp)
        except Exception:
            continue
        children[f[:-5]] = (d.get('ca') or [], d.get('co') or [])

    rows, seen, q = [], set(), [('root', '')]
    while q:
        pca, path = q.pop()
        ca, co = children.get(pca, ([], []))
        for c in ca:
            cid, name = c.get('caID'), c.get('caName', '')
            if not cid or cid in seen:
                continue
            seen.add(cid)
            f_, i_ = py(name)
            rows.append(('dir', name, cid, path, 0, '', c.get('udTime', ''), c.get('ctTime', ''), f_, i_, pca))
            q.append((cid, path + '/' + name))
        for f_ in co:
            rows.append(('file', f_.get('coName', ''), f_.get('coID', ''), path,
                         int(f_.get('coSize') or 0), (f_.get('coSuffix') or '').lower(),
                         f_.get('udTime', ''), f_.get('ctTime', ''), *py(f_.get('coName', '')), pca))

    os.makedirs(os.path.dirname(DB), exist_ok=True)
    tmp = DB + '.tmp'
    if os.path.exists(tmp):
        os.remove(tmp)

    # 复制旧库结构和业务表，避免重建 items 时丢失 tracks 等数据。
    if os.path.exists(DB):
        src = sqlite3.connect(DB)
        dst = sqlite3.connect(tmp)
        try:
            src.backup(dst)
        finally:
            dst.close()
            src.close()

    con = sqlite3.connect(tmp)
    try:
        con.execute("""CREATE TABLE IF NOT EXISTS items(
            id INTEGER PRIMARY KEY, type TEXT, name TEXT, fid TEXT, folder TEXT,
            size INTEGER, ext TEXT, mtime TEXT, ctime TEXT, py TEXT, ini TEXT, parent TEXT)""")
        cols = [r[1] for r in con.execute('PRAGMA table_info(items)')]
        extra_cols = [c for c in ('cat_fmt', 'cat_spec', 'cat_region', 'cat_kind') if c in cols]
        saved = {}
        if extra_cols:
            fields = ','.join(['type', 'fid'] + extra_cols)
            for r in con.execute('SELECT %s FROM items' % fields):
                saved[(r[0], r[1])] = tuple(r[2:])
        con.execute('DELETE FROM items')
        con.executemany("""INSERT INTO items(type,name,fid,folder,size,ext,mtime,ctime,py,ini,parent)
            VALUES(?,?,?,?,?,?,?,?,?,?,?)""", rows)
        if extra_cols and saved:
            assignments = ','.join('%s=?' % c for c in extra_cols)
            updates = []
            for typ, name, fid, *_ in rows:
                old = saved.get((typ, fid))
                if old is not None:
                    updates.append((*old, typ, fid))
            if updates:
                con.executemany('UPDATE items SET %s WHERE type=? AND fid=?' % assignments, updates)
        con.execute('CREATE INDEX IF NOT EXISTS i_name ON items(name)')
        con.execute('CREATE INDEX IF NOT EXISTS i_type ON items(type)')
        con.commit()
        nf = con.execute("select count(*) from items where type='file'").fetchone()[0]
        nd = con.execute("select count(*) from items where type='dir'").fetchone()[0]
        has_tracks = con.execute("select 1 from sqlite_master where type='table' and name='tracks'").fetchone()
        nt = con.execute('select count(*) from tracks').fetchone()[0] if has_tracks else 0
    except Exception:
        con.rollback()
        con.close()
        if os.path.exists(tmp):
            os.remove(tmp)
        raise
    con.close()
    os.replace(tmp, DB)
    print('索引重建完成: 目录 %d, 文件 %d (来自 %d 个缓存目录)，保留曲目索引 %d 条' %
          (nd, nf, len(children), nt))


if __name__ == '__main__':
    main()
