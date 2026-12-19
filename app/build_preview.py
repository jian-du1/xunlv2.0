"""Build the web-only preview using the verified 2.3.16 shell and music index."""
import hashlib
import os
from pathlib import Path
import struct
import subprocess
import sys
import zipfile

import arsc
from build_apk import manifest, PKG

APP = Path(__file__).resolve().parent
BUILD = APP / 'build' / 'preview'
PACKAGE = PKG + '.preview'
VERSION = '2.3.17-preview.1'
BASE_SHA256 = '3de0023e89370fc5a0dea0cdb320bf9ef1b65615e8153f7d568b7ef9746cc192'


def stored(z, name, data):
    # Android requires uncompressed resources to start on a 4-byte boundary.
    entry = zipfile.ZipInfo(name)
    pad = -(z.fp.tell() + 30 + len(name.encode())) % 4
    if pad:
        entry.extra = struct.pack('<HH', 0xd935, pad + 2) + struct.pack('<H', 4) + bytes(pad)
    z.writestr(entry, data)


def main(base, apksig, key):
    if hashlib.sha256(base.read_bytes()).hexdigest() != BASE_SHA256:
        sys.exit('Expected the official xunlv-2.3.16.apk')
    if not key.is_file() or not os.environ.get('XLV_SIGN_PASSWORD'):
        sys.exit('Provide the preview keystore and XLV_SIGN_PASSWORD')
    BUILD.mkdir(exist_ok=True, parents=True)
    xml = BUILD / 'AndroidManifest.xml'
    manifest(xml, PACKAGE, '寻律预览版', 80, VERSION)
    icon = 'res/mipmap/ic_launcher.png'
    raw = BUILD / 'unsigned.apk'
    out = BUILD / f'xunlv-{VERSION}.apk'
    with zipfile.ZipFile(base) as src, zipfile.ZipFile(raw, 'w', zipfile.ZIP_DEFLATED) as z:
        stored(z, 'AndroidManifest.xml', xml.read_bytes())
        stored(z, 'resources.arsc', arsc.build_arsc(PACKAGE, icon))
        for name in ('classes.dex', icon, 'assets/data.json'):
            z.writestr(name, src.read(name))
        z.write(APP / 'assets' / 'index.html', 'assets/index.html')
    subprocess.run(['javac', '-cp', apksig, '-d', BUILD, APP / 'Sign.java'], check=True)
    subprocess.run(['java', '-cp', os.pathsep.join(map(str, (BUILD, apksig))),
                    'Sign', raw, out, key, 'preview'], check=True)
    print(out, hashlib.sha256(out.read_bytes()).hexdigest())


if __name__ == '__main__':
    if len(sys.argv) != 4:
        sys.exit('Usage: build_preview.py xunlv-2.3.16.apk apksig.jar preview.p12')
    main(*(Path(arg) for arg in sys.argv[1:]))
