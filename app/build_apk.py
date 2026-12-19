#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""寻律 XunLv APK 打包：manifest(AXML) + assets + dex + 签名"""
import os, shutil, subprocess, sys, zipfile, glob

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
# Android SDK 精简件（android.jar / r8.jar / apksig.jar）与 JDK 目录，可用环境变量指定
SDK = os.environ.get('SDK_DIR', os.path.join(ROOT, 'sdk'))
JDK = os.environ.get('JAVA_DIR', '')
B = os.path.join(HERE, 'build')
PKG = 'app.dsh.xunlv'
LABEL = '寻律 2.0'
VCODE, VNAME = 79, '2.3.16'
MIN_SDK, TARGET_SDK = 24, 30


def run(cmd, **kw):
    p = subprocess.run(cmd, capture_output=True, text=True, **kw)
    if p.returncode:
        print('FAIL', ' '.join(cmd)[:160])
        print(p.stdout[-2000:], p.stderr[-2000:])
        sys.exit(1)
    return p.stdout


def manifest(path, package=PKG, label=LABEL, code=VCODE, version=VNAME):
    sys.path.insert(0, HERE)
    import axml
    x = axml.Axml()
    for an in ('name', 'exported', 'versionCode', 'versionName', 'minSdkVersion',
               'targetSdkVersion', 'label', 'icon', 'allowBackup', 'hardwareAccelerated',
               'configChanges'):
        x.add_attr(an)
    A = axml.ANDROID_NS

    def start(n, attrs=()): return x.start_element(None, n, list(attrs))
    def end(n): return x.end_element(None, n)

    ch = [x.start_ns('android', A)]
    ch.append(start('manifest', [(None, 'package', package),
                                 (A, 'versionCode', code), (A, 'versionName', version)]))
    ch.append(start('uses-sdk', [(A, 'minSdkVersion', MIN_SDK), (A, 'targetSdkVersion', TARGET_SDK)]))
    ch.append(end('uses-sdk'))
    ch.append(start('uses-permission', [(A, 'name', 'android.permission.INTERNET')]))
    ch.append(end('uses-permission'))
    # Android 13+ 下载完成通知需要；低版本自动忽略
    ch.append(start('uses-permission', [(A, 'name', 'android.permission.POST_NOTIFICATIONS')]))
    ch.append(end('uses-permission'))
    ch.append(start('application', [(A, 'label', label), (A, 'icon', ('ref', 0x7F010000)),
                                    (A, 'allowBackup', 'true'),
                                    (A, 'hardwareAccelerated', 'true')]))
    # configChanges: orientation|screenSize|screenLayout|keyboardHidden|uiMode|smallestScreenSize
    # 旋转/分屏/深色切换时不重建 Activity，避免 WebView 重载
    ch.append(start('activity', [(A, 'name', PKG + '.MainActivity'), (A, 'exported', True),
                                 (A, 'configChanges', 0xFA0),
                                 ]))
    ch.append(start('intent-filter'))
    ch.append(start('action', [(A, 'name', 'android.intent.action.MAIN')]))
    ch.append(end('action'))
    ch.append(start('category', [(A, 'name', 'android.intent.category.LAUNCHER')]))
    ch.append(end('category'))
    ch += [end('intent-filter'), end('activity')]
    ch.append(start('activity', [(A, 'name', PKG + '.LoginActivity'), (A, 'exported', 'false')]))
    ch.append(end('activity'))
    ch += [end('application'), end('manifest')]
    ch.append(x.end_ns('android', A))
    data = x.build(ch)
    open(path, 'wb').write(data)
    return len(data)


def make_icon():
    sys.path.insert(0, HERE)
    import make_icon as mi
    return mi.render(192)


def main():
    os.makedirs(B, exist_ok=True)
    # 先重建前端与索引，保证打进 APK 的 assets 永远是最新
    web = os.path.join(HERE, 'web')
    if os.path.isdir(web):
        data = os.path.join(web, 'public', 'data.json')
        # 索引源（music.db / exclude / 拼音表 / 构建脚本）有更新时重新生成，避免一直用旧索引
        index_sources = [
            os.environ.get('XLV_DB') or os.path.join(ROOT, 'tools', 'music.db'),
            os.environ.get('XLV_EXCLUDE') or os.path.join(ROOT, 'tools', 'exclude.json'),
            os.path.join(HERE, 't2s.json'),
            os.path.join(HERE, 'build_index.py'),
        ]
        stale = (not os.path.exists(data)) or any(
            os.path.exists(s) and os.path.getmtime(s) > os.path.getmtime(data) for s in index_sources)
        if stale:
            run([sys.executable, os.path.join(HERE, 'build_index.py')])
        run(['pnpm', 'build'], cwd=web)
    print('1/5 manifest', manifest(os.path.join(B, 'AndroidManifest.xml')))
    sys.path.insert(0, HERE)
    import arsc
    icon_png = make_icon()
    res_arsc = os.path.join(B, 'resources.arsc')
    open(res_arsc, 'wb').write(arsc.build_arsc(PKG, 'res/mipmap/ic_launcher.png'))
    print('  icon', os.path.getsize(icon_png), 'bytes; resources.arsc', os.path.getsize(res_arsc))

    cls = os.path.join(B, 'classes')
    shutil.rmtree(cls, ignore_errors=True)
    src = [p for p in glob.glob(os.path.join(HERE, 'src', '**', '*.java'), recursive=True)]
    run([os.path.join(JDK, 'javac') if JDK else 'javac', '--release', '8', '-cp', os.path.join(SDK, 'android.jar'),
         '-d', cls] + src)
    stub = os.path.join(cls, 'android', 'webkit', 'JavascriptInterface.class')
    if os.path.exists(stub):
        os.remove(stub)

    dexdir = os.path.join(B, 'dex')
    shutil.rmtree(dexdir, ignore_errors=True)
    os.makedirs(dexdir)
    classes = [p for p in glob.glob(os.path.join(cls, '**', '*.class'), recursive=True)]
    run([os.path.join(JDK, 'java') if JDK else 'java', '-cp', os.path.join(SDK, 'r8.jar'),
         'com.android.tools.r8.D8', '--release', '--min-api', str(MIN_SDK),
         '--lib', os.path.join(SDK, 'android.jar'), '--output', dexdir] + classes)
    print('2/5 dex', os.path.getsize(os.path.join(dexdir, 'classes.dex')), 'bytes')

    raw = os.path.join(B, 'xunlv-unsigned.apk')
    if os.path.exists(raw):
        os.remove(raw)
    with zipfile.ZipFile(raw, 'w', zipfile.ZIP_DEFLATED) as z:
        z.write(os.path.join(B, 'AndroidManifest.xml'), 'AndroidManifest.xml', zipfile.ZIP_STORED)
        z.write(os.path.join(dexdir, 'classes.dex'), 'classes.dex', zipfile.ZIP_DEFLATED)
        z.write(res_arsc, 'resources.arsc', zipfile.ZIP_STORED)
        z.write(icon_png, 'res/mipmap/ic_launcher.png', zipfile.ZIP_DEFLATED)
        z.write(os.path.join(HERE, 'assets', 'index.html'), 'assets/index.html', zipfile.ZIP_DEFLATED)
        for extra in glob.glob(os.path.join(HERE, 'assets', '**', '*'), recursive=True):
            if os.path.isfile(extra) and not extra.endswith('index.html'):
                z.write(extra, 'assets/' + os.path.relpath(extra, os.path.join(HERE, 'assets')).replace(os.sep, '/'),
                        zipfile.ZIP_DEFLATED)
    print('3/5 zip %.2f MB' % (os.path.getsize(raw) / 1048576))

    aligned = os.path.join(B, 'xunlv-aligned.apk')
    zipalign = os.path.join(SDK, 'zipalign')
    run([zipalign if os.path.exists(zipalign) else 'zipalign', '-p', '-f', '4', raw, aligned])

    ks = os.path.join(B, 'zhaoyin.p12')  # 沿用已安装版本的签名，才能覆盖升级
    if not os.path.exists(ks):
        run([os.path.join(JDK, 'keytool') if JDK else 'keytool', '-genkeypair', '-keystore', ks, '-storetype', 'PKCS12',
             '-alias', 'zhaoyin', '-storepass', 'zhaoyin123', '-keypass', 'zhaoyin123',
             '-dname', 'CN=XunLv', '-validity', '10000', '-keyalg', 'RSA', '-keysize', '2048',
             '-noprompt'])

    out = os.path.join(B, 'xunlv.apk')
    run([os.path.join(JDK, 'java') if JDK else 'java', '-cp', os.path.join(SDK, 'apksig.jar'),
         os.path.join(HERE, 'Sign.java'), aligned, out, ks, 'zhaoyin', 'zhaoyin123'],
        cwd=B) if False else None
    # Sign.java 需要编译
    signcls = os.path.join(B, 'signc')
    os.makedirs(signcls, exist_ok=True)
    run([os.path.join(JDK, 'javac') if JDK else 'javac', '-cp', os.path.join(SDK, 'apksig.jar'),
         '-d', signcls, os.path.join(HERE, 'Sign.java')])
    p = run([os.path.join(JDK, 'java') if JDK else 'java', '-cp', signcls + ':' + os.path.join(SDK, 'apksig.jar'),
             'Sign', aligned, out, ks, 'zhaoyin', 'zhaoyin123'])
    print('4/5 sign', p.strip()[:200])
    sdcard = '/sdcard/Download/DSH-Go'
    if os.path.isdir(sdcard):
        try:
            shutil.copyfile(out, os.path.join(sdcard, '寻律-%s-test.apk' % VNAME))
            print('   copied to %s' % os.path.join(sdcard, '寻律-%s-test.apk' % VNAME))
        except Exception as e:
            print('   copy apk failed:', e)
    print('5/5 完成: %s  %.2f MB' % (out, os.path.getsize(out) / 1048576))


if __name__ == '__main__':
    main()
