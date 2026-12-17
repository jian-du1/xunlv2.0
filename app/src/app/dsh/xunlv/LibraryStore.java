package app.dsh.xunlv;

import android.content.Context;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

/** Multi-library JSON storage with sidecar metadata (plain text, no JSON lib needed). */
final class LibraryStore {
    private LibraryStore() {
    }

    private static File dir(Context c) {
        File d = new File(c.getFilesDir(), "libraries");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    static String safeId(String id) {
        if (id == null) return "lib";
        String s = id.replaceAll("[^A-Za-z0-9_.-]", "_");
        return s.isEmpty() ? "lib" : s;
    }

    private static File dataFile(Context c, String id) {
        return new File(dir(c), safeId(id) + ".json");
    }

    private static File metaFile(Context c, String id) {
        return new File(dir(c), safeId(id) + ".meta");
    }

    private static String readAll(File f) throws Exception {
        try (FileInputStream in = new FileInputStream(f)) {
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] b = new byte[8192];
            int n;
            while ((n = in.read(b)) > 0) buf.write(b, 0, n);
            return buf.toString("UTF-8");
        }
    }

    static boolean save(Context c, String id, String name, int files, int dirs, String linkId, String json) {
        try {
            byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
            File tmp = new File(dir(c), safeId(id) + ".tmp");
            try (FileOutputStream o = new FileOutputStream(tmp)) {
                o.write(bytes);
            }
            File target = dataFile(c, id);
            if (target.exists()) target.delete();
            if (!tmp.renameTo(target)) return false;
            String meta = XlvJson.obj(
                    "id", XlvJson.q(id),
                    "name", XlvJson.q(name == null ? id : name),
                    "files", String.valueOf(files),
                    "dirs", String.valueOf(dirs),
                    "linkId", XlvJson.q(linkId == null ? "" : linkId),
                    "ts", String.valueOf(System.currentTimeMillis()));
            try (FileOutputStream mo = new FileOutputStream(metaFile(c, id))) {
                mo.write(meta.getBytes(StandardCharsets.UTF_8));
            }
            return true;
        } catch (Throwable t) {
            return false;
        }
    }

    static String load(Context c, String id) {
        File f = dataFile(c, id);
        if (!f.exists()) return "";
        try {
            return readAll(f);
        } catch (Throwable t) {
            return "";
        }
    }

    static boolean delete(Context c, String id) {
        dataFile(c, id).delete();
        metaFile(c, id).delete();
        return true;
    }

    static String listJson(Context c) {
        StringBuilder arr = new StringBuilder("[");
        boolean first = true;
        try {
            File[] files = dir(c).listFiles();
            if (files != null) {
                for (File f : files) {
                    String n = f.getName();
                    if (n.endsWith(".meta") || !n.endsWith(".json")) continue;
                    String id = n.substring(0, n.length() - 5);
                    try {
                        File mf = new File(dir(c), id + ".meta");
                        String meta;
                        if (mf.exists()) {
                            meta = readAll(mf).trim();
                        } else {
                            // 旧版 2.x 的库没有 sidecar：从数据里取 meta 并补写
                            String data = readAll(f);
                            String nm = XlvJson.field(data, "name");
                            String fc = XlvJson.field(data, "files");
                            String dc = XlvJson.field(data, "dirs");
                            String ts = XlvJson.field(data, "ts");
                            String linkId = XlvJson.field(data, "linkId");
                            meta = XlvJson.obj(
                                    "id", XlvJson.q(id),
                                    "name", XlvJson.q(nm == null ? id : nm),
                                    "files", fc == null ? "0" : fc,
                                    "dirs", dc == null ? "0" : dc,
                                    "ts", ts == null ? "0" : ts,
                                    "linkId", XlvJson.q(linkId == null ? "" : linkId));
                            try (FileOutputStream mo = new FileOutputStream(mf)) {
                                mo.write(meta.getBytes(StandardCharsets.UTF_8));
                            }
                        }
                        if (meta.isEmpty()) continue;
                        if (!first) arr.append(',');
                        first = false;
                        arr.append(meta);
                    } catch (Throwable ignored) {
                    }
                }
            }
        } catch (Throwable ignored) {
        }
        return arr.append(']').toString();
    }

    static String info(Context c, String id) {
        try {
            File f = metaFile(c, id);
            if (!f.exists()) return "{}";
            return readAll(f);
        } catch (Throwable t) {
            return "{}";
        }
    }
}
