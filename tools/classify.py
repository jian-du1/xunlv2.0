#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
统一分类：给每个文件打 4 个维度的标签，写回 music.db 的 items 表。

  载体 fmt  : 1=单轨无损 2=整轨镜像 3=压缩音频 4=视频 5=附随文件 6=其他
  音质 spec : 1=DSD 2=Hi-Res 3=CD 0=未知
  地区 region: 1=华语 2=欧美 3=日本 4=韩国 5=ACG 6=古典 7=爵士 0=其他
  类型 kind : 1=专辑 2=单曲 3=演唱会 4=试音碟 5=合集精选 6=原声 7=其他

用法: python3 classify.py [--stats]
"""
import os, re, sqlite3, sys

HERE = os.path.dirname(os.path.abspath(__file__))
DB = os.path.abspath(os.environ.get('DB', os.path.join(HERE, 'music.db')))

FMT = {1: '单轨无损', 2: '整轨镜像', 3: '压缩音频', 4: '视频', 5: '附随文件', 6: '其他'}
SPEC = {1: 'DSD', 2: 'Hi-Res', 3: 'CD', 0: '未知'}
REGION = {1: '华语', 2: '欧美', 3: '日本', 4: '韩国', 5: 'ACG', 6: '古典', 7: '爵士', 0: '其他'}
KIND = {1: '专辑', 2: '单曲', 3: '演唱会', 4: '试音碟', 5: '合集精选', 6: '原声', 7: '其他'}

LOSSLESS = {'dsf', 'dff', 'flac', 'wav', 'ape', 'aiff', 'alac', 'wv'}
LOSSY = {'mp3', 'm4a', 'aac', 'ogg', 'opus', 'wma'}
VIDEO = {'mkv', 'mp4', 'avi', 'rmvb', 'flv', 'ts', 'm2ts', 'mov'}
EXTRA = {'jpg', 'jpeg', 'png', 'gif', 'bmp', 'tif', 'tiff', 'pdf', 'txt', 'cue', 'log',
         'xml', 'm3u', 'm3u8', 'lrc', 'sfv', 'md5', 'db', 'doc', 'docx', 'rtf', 'nfo',
         'html', 'mhtml', 'zip', 'rar', '7z', 'apk', 'exe', 'dmg', 'jar', 'cfg', 'srt',
         'ass', 'url', 'downloading', 'bdmv', 'mpls', 'clpi', 'bdjo', 'aca', 'textclipping'}

# 路径关键词 -> 地区（按顺序命中）
REGION_PATH = [
    ('二次元', 5), ('acg', 5), ('アニメ', 5), ('同人', 5),
    ('华语', 1), ('国语', 1), ('粤语', 1), ('港台', 1), ('中文歌', 1),
    ('国外', 2), ('欧美', 2), ('western', 2), ('qobuz', 2),
    ('古典', 6), ('classical', 6),
    ('爵士', 7), ('jazz', 7),
]

KANA = re.compile(r'[\u3040-\u30ff]')
HANGUL = re.compile(r'[\uac00-\ud7af]')
HAN = re.compile(r'[\u4e00-\u9fff]')


def classify(fname, folder, ext, size):
    low = (fname or '').lower()
    path = (folder or '').lower()
    allt = low + ' ' + path

    # ---- 载体 ----
    if ext in LOSSLESS:
        fmt = 1
    elif ext == 'iso':
        fmt = 2
    elif ext in LOSSY:
        fmt = 3
    elif ext in VIDEO:
        fmt = 4
    elif ext in EXTRA:
        fmt = 5
    else:
        fmt = 6

    # ---- 音质 ----
    if ext in ('dsf', 'dff') or 'dsd' in allt or 'sacd' in allt or ext == 'iso':
        spec = 1
    elif re.search(r'24\s*[-_]?\s*(bit|96|192)|hi-?res|96k|192k|qobuz|mqa', allt):
        spec = 2
    elif re.search(r'\bcd\b|16\s*[-_]?\s*bit|44\.1', allt):
        spec = 3
    else:
        spec = 0

    # ---- 地区 ----
    region = None
    for kw, v in REGION_PATH:
        if kw in path or kw in low:
            region = v
            break
    if region is None:
        if KANA.search(fname or '') or KANA.search(folder or ''):
            region = 3
        elif HANGUL.search(fname or ''):
            region = 4
        elif HAN.search(fname or '') or HAN.search(folder or ''):
            region = 1
        elif re.search(r'[a-z]', low):
            region = 2
        else:
            region = 0

    # ---- 类型：只看文件名 + 最近两层目录，避免被上级"合集/SACD包"带偏 ----
    parts = [p for p in (folder or '').split('/') if p]
    near = ' '.join(parts[-2:]).lower() + ' ' + low
    if re.search(r'演唱|live|concert|tour|blu-?ray|蓝光|不插电|unplugged', near):
        kind = 3
    elif re.search(r'试音|test\s*disc|audiophile|示范|hifi\s*test', near):
        kind = 4
    elif re.search(r'ost|soundtrack|原声|电影原声', near):
        kind = 6
    elif re.search(r'精选|合集|collection|greatest|best\s*of|discography|套装', near):
        kind = 5
    elif '单曲' in near:
        kind = 2
    elif region == 6:
        kind = 1
    else:
        kind = 1
    return fmt, spec, region, kind


def main():
    con = sqlite3.connect(DB)
    cols = [r[1] for r in con.execute('PRAGMA table_info(items)')]
    for c in ('cat_fmt', 'cat_spec', 'cat_region', 'cat_kind'):
        if c not in cols:
            con.execute('ALTER TABLE items ADD COLUMN %s INTEGER DEFAULT 0' % c)

    rows = con.execute("select id,name,folder,ext,size from items where type='file'").fetchall()
    upd = []
    for i, name, folder, ext, size in rows:
        f, s, r, k = classify(name, folder, (ext or '').lower(), size)
        upd.append((f, s, r, k, i))
    con.executemany('update items set cat_fmt=?,cat_spec=?,cat_region=?,cat_kind=? where id=?', upd)
    con.commit()

    if '--stats' in sys.argv:
        def show(col, names):
            print('\n--- %s' % col)
            tot = 0
            data = con.execute('select %s,count(*) from items where type="file" group by 1 order by 2 desc' % col).fetchall()
            for v, n in data:
                print('  %-8s %7d  %5.1f%%' % (names.get(v, v), n, 100.0 * n / len(rows)))
                tot += n
            print('  合计', tot)
        show('cat_fmt', FMT)
        show('cat_spec', SPEC)
        show('cat_region', REGION)
        show('cat_kind', KIND)
        # 只看音频文件里的地区分布
        print('\n--- 音频文件地区分布')
        for v, n in con.execute("select cat_region,count(*) from items where type='file' and ext in "
                                "('dsf','dff','flac','wav','ape','iso','mp3','m4a') group by 1 order by 2 desc"):
            print('  %-6s %6d' % (REGION.get(v, v), n))
    con.close()
    print('\n分类完成，共 %d 个文件' % len(rows))


if __name__ == '__main__':
    main()
