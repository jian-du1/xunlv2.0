package app.dsh.xunlv;

import android.content.Context;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * 多音源库存储：每个库一个 JSON 文件 + 一份 index.json 元数据。
 * 内置库不在这里（编译在 APK 里，永远可用）。
 */
public class LibStore {

    private static File dir(Context c) {
        File d = new File(c.getFilesDir(), "libs");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    private static File libFile(Context c, String id) {
        return new File(dir(c), safe(id) + ".json");
    }

    private static File indexFile(Context c) {
        return new File(dir(c), "index.json");
    }

    static String safe(String id) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < id.length() && i < 64; i++) {
            char ch = id.charAt(i);
            b.append(Character.isLetterOrDigit(ch) || ch == '-' || ch == '_' ? ch : '_');
        }
        return b.length() == 0 ? "lib" : b.toString();
    }

    static boolean save(Context c, String id, String json) {
        try {
            File f = libFile(c, id);
            File tmp = new File(f.getAbsolutePath() + ".tmp");
            FileOutputStream os = new FileOutputStream(tmp);
            os.write(json.getBytes("UTF-8"));
            os.flush();
            os.close();
            if (f.exists()) f.delete();
            if (!tmp.renameTo(f)) return false;
            // 更新元数据
            String meta = metaOf(json);
            String idx = list(c);
            String entry = meta.length() > 2 ? meta : "{}";
            if (idx.contains("\"" + safe(id) + "\"")) {
                idx = replaceEntry(idx, safe(id), entry);
            } else {
                idx = idx.equals("[]") || idx.length() < 3
                        ? "[" + entry + "]" : idx.substring(0, idx.length() - 1) + "," + entry + "]";
            }
            FileOutputStream io = new FileOutputStream(indexFile(c));
            io.write(idx.getBytes("UTF-8"));
            io.flush();
            io.close();
            return true;
        } catch (Throwable t) {
            return false;
        }
    }

    static String load(Context c, String id) {
        try {
            File f = libFile(c, id);
            if (!f.exists()) return "";
            FileInputStream in = new FileInputStream(f);
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
            in.close();
            return new String(bo.toByteArray(), "UTF-8");
        } catch (Throwable t) {
            return "";
        }
    }

    static boolean remove(Context c, String id) {
        try {
            File f = libFile(c, id);
            if (f.exists()) f.delete();
            String idx = list(c);
            idx = dropEntry(idx, safe(id));
            FileOutputStream io = new FileOutputStream(indexFile(c));
            io.write(idx.getBytes("UTF-8"));
            io.flush();
            io.close();
            return true;
        } catch (Throwable t) {
            return false;
        }
    }

    static String info(Context c, String id) {
        String meta = metaOf(load(c, id));
        return meta.length() > 2 ? meta : "{}";
    }

    static String list(Context c) {
        try {
            File f = indexFile(c);
            if (!f.exists()) return "[]";
            FileInputStream in = new FileInputStream(f);
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
            in.close();
            String s = new String(bo.toByteArray(), "UTF-8").trim();
            return s.length() < 2 ? "[]" : s;
        } catch (Throwable t) {
            return "[]";
        }
    }

    /** 从库 JSON 开头取出 "meta":{...} 这一小段 */
    private static String metaOf(String json) {
        if (json == null) return "{}";
        int i = json.indexOf("\"meta\"");
        if (i < 0 || i > 4096) return "{}";
        int s = json.indexOf('{', i);
        if (s < 0) return "{}";
        int depth = 0;
        for (int j = s; j < json.length() && j < s + 4096; j++) {
            char ch = json.charAt(j);
            if (ch == '{') depth++;
            else if (ch == '}') {
                depth--;
                if (depth == 0) return json.substring(s, j + 1);
            }
        }
        return "{}";
    }

    private static String dropEntry(String idx, String id) {
        String key = "\"id\":\"" + id + "\"";
        int i = idx.indexOf(key);
        if (i < 0) return idx;
        int s = idx.lastIndexOf('{', i);
        int e = idx.indexOf('}', i);
        if (s < 0 || e < 0) return idx;
        String out = idx.substring(0, s) + idx.substring(e + 1);
        out = out.replace("{,", "{").replace(",}", "}").replace(",,", ",");
        return out;
    }

    private static String replaceEntry(String idx, String id, String entry) {
        String key = "\"id\":\"" + id + "\"";
        int i = idx.indexOf(key);
        if (i < 0) return idx;
        int s = idx.lastIndexOf('{', i);
        int e = idx.indexOf('}', i);
        if (s < 0 || e < 0) return idx;
        return idx.substring(0, s) + entry + idx.substring(e + 1);
    }
}
