#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 music.db 打成 web/public/data.js（window.__XLV__），供 React 版寻律 2.0 使用"""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import mkapp

OUT = os.path.join(HERE, 'web', 'public', 'data.js')


def main():
    dirs, files, tracks, miss, n_ex = mkapp.build_data()
    py = mkapp.build_py()
    t2s_path = os.path.join(HERE, 't2s.json')
    t2s = json.load(open(t2s_path, encoding='utf-8')) if os.path.exists(t2s_path) else {}
    payload = {'data': {'d': dirs, 'f': files, 't': tracks}, 'py': py, 't2s': t2s}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    js = 'window.__XLV__=' + json.dumps(payload, ensure_ascii=False, separators=(',', ':')) + ';\n'
    open(OUT, 'w', encoding='utf-8').write(js)
    print('目录 %d, 文件 %d, 曲目 %d, data.js %.2f MB' % (len(dirs), len(files), len(tracks), len(js) / 1048576))


if __name__ == '__main__':
    main()
