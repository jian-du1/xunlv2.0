#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""139 云盘分享库 并发爬取 + SQLite 索引"""
import json, os, sys, time, sqlite3, threading, queue
import urllib.request

API = 'https://share-kd-njs.yun.139.com/yun-share/richlifeApp/devapp/IOutLink/getOutLinkInfoV6'
UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36'
HDR = {'User-Agent': UA, 'Content-Type': 'application/json',
       'Origin': 'https://yun.139.com', 'Referer': 'https://yun.139.com/'}

HERE = os.path.dirname(os.path.abspath(__file__))
LINK = os.environ.get('LINK', '2uETPeEvKcMpi')
PWD = os.environ.get('PWD', '')
CACHE = os.path.abspath(os.environ.get('CACHE', os.path.join(HERE, 'cache')))
WORKERS = int(os.environ.get('WORKERS', '8'))


def fetch_dir(pca, retry=3):
    """返回 (caLst, coLst)"""
    for a in range(retry):
        body = {"getOutLinkInfoReq": {"account": "", "linkID": LINK, "passwd": PWD,
                                      "caSrt": 0, "coSrt": 0, "srtDr": 1,
                                      "bNum": 1, "pCaID": pca, "eNum": 200}}
        req = urllib.request.Request(API, data=json.dumps(body).encode(), headers=HDR, method='POST')
        try:
            j = json.loads(urllib.request.urlopen(req, timeout=40).read().decode())
            if j.get('resultCode') == '0' and j.get('data') is not None:
                d = j['data']
                return d.get('caLst') or [], d.get('coLst') or []
            if j.get('resultCode') in ('0',):
                return [], []
        except Exception:
            pass
        time.sleep(1 + a * 2)
    return None, None


def cached_dir(pca):
    p = os.path.join(CACHE, pca + '.json')
    if os.path.exists(p):
        try:
            d = json.load(open(p, encoding='utf-8'))
            return d['ca'], d['co']
        except Exception:
            pass
    ca, co = fetch_dir(pca)
    if ca is None:
        return None, None
    os.makedirs(CACHE, exist_ok=True)
    json.dump({'ca': ca, 'co': co}, open(p, 'w', encoding='utf-8'), ensure_ascii=False)
    return ca, co


def main():
    os.makedirs(CACHE, exist_ok=True)
    q = queue.Queue()
    q.put(('root', ''))
    seen = set()
    rows = []          # (type, name, id, parent_path, size, ext, mtime)
    lock = threading.Lock()
    done = [0]
    failed = []

    def worker():
        while True:
            try:
                pca, path = q.get(timeout=20)
            except queue.Empty:
                return
            ca, co = cached_dir(pca)
            with lock:
                done[0] += 1
                if da_fail(ca):
                    failed.append(pca)
                if done[0] % 50 == 0:
                    print('  进度 %d 目录, 队列 %d, 已知条目 %d' % (done[0], q.qsize(), len(rows)), flush=True)
            if ca is None:
                q.task_done(); continue
            for c in ca:
                rows.append(('dir', c.get('caName', ''), c.get('caID', ''), path, 0, '', c.get('udTime', '')))
                if c.get('caID') and c.get('caID') not in seen:
                    seen.add(c.get('caID'))
                    q.put((c['caID'], path + '/' + c.get('caName', '')))
            for f in co:
                rows.append(('file', f.get('coName', ''), f.get('coID', ''), path,
                             int(f.get('coSize') or 0), (f.get('coSuffix') or '').lower(), f.get('udTime', '')))
            q.task_done()

    def da_fail(x):
        return x is None

    ths = [threading.Thread(target=worker, daemon=True) for _ in range(WORKERS)]
    t0 = time.time()
    for t in ths: t.start()
    for t in ths: t.join()
    print('爬取完成: %d 条目, 用时 %.0fs, 失败目录 %d' % (len(rows), time.time() - t0, len(failed)))

    import subprocess
    subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build.py')])
    if failed:
        open('failed.txt', 'w').write('\n'.join(failed))
        print('失败目录已记录到 failed.txt，可重跑补齐')


if __name__ == '__main__':
    main()
