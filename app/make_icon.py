#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 icon.svg 渲染成 APK 用的 PNG 图标（需要 cairosvg）"""
import os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
SVG = os.path.join(HERE, 'icon.svg')
OUT = os.path.join(HERE, 'build', 'res', 'mipmap', 'ic_launcher.png')


def render(size=192, out=None):
    try:
        import cairosvg
    except Exception:
        sys.exit('需要 cairosvg：pip install cairosvg')
    out = out or OUT
    os.makedirs(os.path.dirname(out), exist_ok=True)
    cairosvg.svg2png(url=SVG, write_to=out, output_width=size, output_height=size)
    return out


if __name__ == '__main__':
    size = int(sys.argv[1]) if len(sys.argv) > 1 else 192
    p = render(size)
    print('icon ->', p, os.path.getsize(p), 'bytes')
