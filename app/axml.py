#!/usr/bin/env python3
"""最小 AndroidManifest.xml (AXML) 写入器 —— 不依赖 aapt。

属性值支持字符串 / int / bool / ref；android 命名空间属性带正确的资源 ID，
这样 PackageParser 才能通过资源 ID 找到它们。
"""
import struct

RES_XML_TYPE = 0x0003
RES_STRING_POOL_TYPE = 0x0001
RES_XML_START_NAMESPACE_TYPE = 0x0100
RES_XML_END_NAMESPACE_TYPE = 0x0101
RES_XML_START_ELEMENT_TYPE = 0x0102
RES_XML_END_ELEMENT_TYPE = 0x0103
RES_XML_RESOURCE_MAP_TYPE = 0x0180

TYPE_STRING = 0x03
TYPE_INT_DEC = 0x10
TYPE_INT_BOOLEAN = 0x12
TYPE_REFERENCE = 0x01
UTF8_FLAG = 0x00000100

ANDROID_NS = "http://schemas.android.com/apk/res/android"

# android.R.attr 资源 ID（只列用到的）
ATTR_IDS = {
    "theme": 0x01010000,
    "label": 0x01010001,
    "icon": 0x01010002,
    "name": 0x01010003,
    "permission": 0x01010006,
    "exported": 0x01010010,
    "debuggable": 0x0101000f,
    "screenOrientation": 0x0101001e,
    "configChanges": 0x0101001f,
    "launchMode": 0x0101001d,
    "versionCode": 0x0101021b,
    "versionName": 0x0101021c,
    "minSdkVersion": 0x0101020c,
    "targetSdkVersion": 0x01010270,
    "allowBackup": 0x01010280,
    "hardwareAccelerated": 0x010102d3,
    "supportsRtl": 0x010103af,
    "usedCleartextTraffic": 0x010104f1,
    "usesCleartextTraffic": 0x010104ec,
    "requestLegacyExternalStorage": 0x01010503,
    "extractNativeLibs": 0x010104ea,
    "compileSdkVersion": 0x01010572,
    "compileSdkVersionCodename": 0x01010573,
}


def _uleb(n):
    out = bytearray()
    while True:
        b = n & 0x7F
        n >>= 7
        if n:
            out.append(b | 0x80)
        else:
            out.append(b)
            return bytes(out)


class Axml:
    def __init__(self):
        self.strings = []           # attribute-name strings first, then the rest
        self.attr_index = {}        # name -> string index
        self.cache = {}
        self.utf8 = True

    def add(self, s):
        if s not in self.cache:
            self.cache[s] = len(self.strings)
            self.strings.append(s)
        return self.cache[s]

    def add_attr(self, name):
        if name not in self.attr_index:
            self.attr_index[name] = self.add(name)
        return self.attr_index[name]

    def string_pool(self, utf8=None):
        if utf8 is None:
            utf8 = self.utf8
        offsets = []
        data = bytearray()
        for s in self.strings:
            offsets.append(len(data))
            if utf8:
                b = s.encode("utf-8")
                data += _uleb(len(s)) + _uleb(len(b)) + b + b"\x00"
            else:
                b = s.encode("utf-16-le")
                data += struct.pack("<H", len(s)) + b + b"\x00\x00"
        while len(data) % 4:
            data += b"\x00"
        count = len(self.strings)
        header_size = 28
        strings_start = header_size + count * 4
        chunk_size = strings_start + len(data)
        head = struct.pack("<HHIIIIII", RES_STRING_POOL_TYPE, header_size, chunk_size,
                           count, 0, UTF8_FLAG if utf8 else 0, strings_start, 0)
        body = b"".join(struct.pack("<I", o) for o in offsets) + bytes(data)
        return head + body

    def resource_map(self):
        n = len(self.attr_index)
        assert self.strings[:n] == list(self.attr_index), "属性名必须占据字符串池前部"
        ids = [ATTR_IDS[s] for s in self.strings[:n]]
        size = 8 + 4 * len(ids)
        head = struct.pack("<HHI", RES_XML_RESOURCE_MAP_TYPE, 8, size)
        return head + b"".join(struct.pack("<I", i) for i in ids)

    def start_ns(self, prefix, uri):
        p, u = self.add(prefix), self.add(uri)
        return struct.pack("<HHIIIII", RES_XML_START_NAMESPACE_TYPE, 16, 24, 1, 0xFFFFFFFF, p, u)

    def end_ns(self, prefix, uri):
        p, u = self.add(prefix), self.add(uri)
        return struct.pack("<HHIIIII", RES_XML_END_NAMESPACE_TYPE, 16, 24, 1, 0xFFFFFFFF, p, u)

    def start_element(self, ns, name, attrs):
        """attrs: list of (ns_or_None, name, value) —— value 为 str/int/bool/('ref', id)"""
        nsi = 0xFFFFFFFF if ns is None else self.add(ns)
        namei = self.add(name)
        raw = bytearray()
        for ans, aname, aval in sorted(attrs, key=lambda a: ATTR_IDS.get(a[1], 0)):
            ansi = 0xFFFFFFFF if ans is None else self.add(ans)
            if ans is not None:
                anamei = self.add_attr(aname)
            else:
                anamei = self.add(aname)
            if isinstance(aval, tuple) and aval and aval[0] == "ref":
                rawv = 0xFFFFFFFF
                typed = struct.pack("<HBBI", 8, 0, TYPE_REFERENCE, aval[1])
            elif isinstance(aval, bool):
                rawv = 0xFFFFFFFF
                typed = struct.pack("<HBBI", 8, 0, TYPE_INT_BOOLEAN, 0xFFFFFFFF if aval else 0)
            elif isinstance(aval, int):
                rawv = 0xFFFFFFFF
                typed = struct.pack("<HBBI", 8, 0, TYPE_INT_DEC, aval)
            else:
                si = self.add(str(aval))
                rawv = si
                typed = struct.pack("<HBBI", 8, 0, TYPE_STRING, si)
            raw += struct.pack("<III", ansi, anamei, rawv) + typed
        ext = struct.pack("<IIHHHHHH", nsi, namei, 20, 20, len(attrs), 0, 0, 0)
        size = 16 + len(ext) + len(raw)
        head = struct.pack("<HHIII", RES_XML_START_ELEMENT_TYPE, 16, size, 1, 0xFFFFFFFF)
        return head + ext + raw

    def end_element(self, ns, name):
        nsi = 0xFFFFFFFF if ns is None else self.add(ns)
        return struct.pack("<HHIIIII", RES_XML_END_ELEMENT_TYPE, 16, 24, 1, 0xFFFFFFFF, nsi, self.add(name))

    def build(self, body_chunks):
        pool = self.string_pool()
        rmap = self.resource_map()
        payload = pool + rmap + b"".join(body_chunks)
        head = struct.pack("<HHI", RES_XML_TYPE, 8, 8 + len(payload))
        return head + payload


AND = "{android}"


def A(name):
    return (ANDROID_NS, name)


if __name__ == "__main__":
    import sys
    out = sys.argv[1] if len(sys.argv) > 1 else "AndroidManifest.xml"
    print("this module is used by build_apk.py")
