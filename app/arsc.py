#!/usr/bin/env python3
"""最小 resources.arsc 生成器（不依赖 aapt）。

结构：ResTable_header -> 全局字符串池 -> 一个 Package(0x7f) -> 类型池/键池
      -> TypeSpec(mipmap) -> Type(mipmap, 默认配置) -> 1 个条目指向 res/ 下的文件。
"""
import struct

RES_TABLE_TYPE = 0x0002
RES_STRING_POOL_TYPE = 0x0001
RES_TABLE_PACKAGE_TYPE = 0x0200
RES_TABLE_TYPE_SPEC_TYPE = 0x0202
RES_TABLE_TYPE_TYPE = 0x0201

UTF8_FLAG = 0x00000100
TYPE_STRING = 0x03


def uleb(n):
    out = bytearray()
    while True:
        b = n & 0x7F
        n >>= 7
        if n:
            out.append(b | 0x80)
        else:
            out.append(b)
            return bytes(out)


def string_pool(strings, utf8=True):
    data = bytearray()
    offsets = []
    for s in strings:
        offsets.append(len(data))
        b = s.encode("utf-8")
        data += uleb(len(s)) + uleb(len(b)) + b + b"\x00"
    while len(data) % 4:
        data += b"\x00"
    count = len(strings)
    strings_start = 28 + count * 4
    size = strings_start + len(data)
    head = struct.pack("<HHIIIIII", RES_STRING_POOL_TYPE, 28, size,
                       count, 0, UTF8_FLAG if utf8 else 0, strings_start, 0)
    body = b"".join(struct.pack("<I", o) for o in offsets) + bytes(data)
    return head + body


def chunk(t, header_size, payload):
    return struct.pack("<HHI", t, header_size, 8 + len(payload)) + payload


def build_arsc(package_name, file_path, type_name="mipmap", entry_name="ic_launcher",
               package_id=0x7F, type_id=1):
    values_pool = string_pool([file_path])
    type_strings = string_pool([type_name])
    key_strings = string_pool([entry_name])

    # ---- TypeSpec ----
    spec_payload = struct.pack("<BBH", type_id, 0, 0) + struct.pack("<I", 1)
    spec_payload += struct.pack("<I", 0) * 1
    spec = chunk(RES_TABLE_TYPE_SPEC_TYPE, 16, spec_payload)

    # ---- Type ----
    config = struct.pack("<I", 28) + b"\x00" * 24
    entry_count = 1
    offsets = [0]
    entry = struct.pack("<HHI", 8, 0, 0) + struct.pack("<HBBI", 8, 0, TYPE_STRING, 0)
    entries_blob = entry
    header_size = 8 + 4 + 4 + 4 + len(config)
    entries_start = header_size + 4 * entry_count
    type_payload = struct.pack("<BBH", type_id, 0, 0) + struct.pack("<I", entry_count)
    type_payload += struct.pack("<I", entries_start) + config
    type_payload += b"".join(struct.pack("<I", o) for o in offsets) + entries_blob
    typ = chunk(RES_TABLE_TYPE_TYPE, header_size, type_payload)

    # ---- Package ----
    name_bytes = package_name.encode("utf-16-le")[:254]
    name_bytes += b"\x00" * (256 - len(name_bytes))
    header_size = 288
    body_off = header_size
    type_strings_off = body_off
    key_strings_off = body_off + len(type_strings)
    pkg_payload = struct.pack("<I", package_id) + name_bytes
    pkg_payload += struct.pack("<II", type_strings_off, 1)
    pkg_payload += struct.pack("<II", key_strings_off, 1)
    pkg_payload += struct.pack("<I", 0)
    pkg_payload += type_strings + key_strings + spec + typ
    pkg = struct.pack("<HHI", RES_TABLE_PACKAGE_TYPE, header_size, 8 + len(pkg_payload)) + pkg_payload

    body = values_pool + pkg
    head = struct.pack("<HHI", RES_TABLE_TYPE, 12, 12 + len(body)) + struct.pack("<I", 1)
    return head + body
