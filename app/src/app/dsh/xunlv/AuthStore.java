package app.dsh.xunlv;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Base64;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Locale;
import java.util.Set;

/** Stores the header lines captured from the 139 web login. */
final class AuthStore {
    private static final String PREFS = "xunlv";
    private static final String KEY = "headers";
    private static final Set<String> ALLOWED = new HashSet<>(Arrays.asList(
            "authorization", "cookie", "x-m4c-token", "x-m4c-account", "mcloud-sign",
            "mcloud-skey", "x-yun-api-version", "x-yun-client-info", "x-yun-module-type",
            "x-yun-svc-type", "mcloud-version", "mcloud-client", "mcloud-channel",
            "mcloud-route", "x-inner-ntwk", "x-m4c-caller", "x-m4c-src"));

    private AuthStore() {
    }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static boolean triedLegacy = false;

    static String headers(Context c) {
        String h = prefs(c).getString(KEY, "");
        if ((h == null || h.isEmpty()) && !triedLegacy) {
            triedLegacy = true;
            try {
                SharedPreferences old = c.getSharedPreferences("zy", Context.MODE_PRIVATE);
                StringBuilder sb = new StringBuilder();
                String oldAuth = old.getString("auth", "");
                if (oldAuth != null && oldAuth.length() > 8) sb.append(jsonToLines(oldAuth));
                String oldCookie = old.getString("cookie", "");
                if (oldCookie != null && oldCookie.length() > 20) sb.append("Cookie: ").append(oldCookie).append('\n');
                if (sb.length() > 0) save(c, sb.toString());
                h = prefs(c).getString(KEY, "");
            } catch (Throwable ignored) {
            }
        }
        return h == null ? "" : h;
    }

    static void save(Context c, String text) {
        prefs(c).edit().putString(KEY, text == null ? "" : text.trim()).apply();
    }

    static void clear(Context c) {
        prefs(c).edit().remove(KEY).apply();
    }

    static boolean loggedIn(Context c) {
        String h = headers(c).toLowerCase(Locale.ROOT);
        return h.contains("authorization:") || h.contains("x-m4c-token:");
    }

    /** Saves a flat {"k":"v"} JSON map as header lines (scanner, no JSON lib in the stub jar). */
    static void saveJson(Context c, String json) {
        String lines = jsonToLines(json);
        if (lines.length() > 0) save(c, lines);
    }

    static String jsonToLines(String json) {
        if (json == null) return "";
        StringBuilder out = new StringBuilder();
        int i = 0;
        while (i < json.length()) {
            int a = json.indexOf('"', i);
            if (a < 0) break;
            int b = json.indexOf('"', a + 1);
            if (b < 0) break;
            String key = json.substring(a + 1, b);
            int colon = json.indexOf(':', b + 1);
            if (colon < 0) break;
            int v0 = json.indexOf('"', colon + 1);
            if (v0 < 0) break;
            StringBuilder val = new StringBuilder();
            int k = v0 + 1;
            for (; k < json.length(); k++) {
                char ch = json.charAt(k);
                if (ch == '\\' && k + 1 < json.length()) {
                    val.append(json.charAt(++k));
                    continue;
                }
                if (ch == '"') break;
                val.append(ch);
            }
            if (key.length() > 0 && val.length() > 0 && !key.equals("auth")) {
                out.append(key).append(": ").append(val).append('\n');
            }
            i = k + 1;
        }
        return out.toString();
    }

    static void saveCookie(Context c, String cookie) {
        if (cookie == null || cookie.length() < 20) return;
        String low = cookie.toLowerCase(Locale.ROOT);
        if (!low.contains("token") && !low.contains("mcloud") && !low.contains("auth")) return;
        String cur = headers(c);
        StringBuilder sb = new StringBuilder();
        for (String line : cur.split("\n")) {
            if (!line.toLowerCase(Locale.ROOT).startsWith("cookie:")) sb.append(line).append('\n');
        }
        sb.append("Cookie: ").append(cookie).append('\n');
        save(c, sb.toString());
    }

    /** Reads account (mobile number) out of "Authorization: Basic base64(a:b:c)". */
    static String account(Context c) {
        for (String line : headers(c).split("\n")) {
            int i = line.indexOf(':');
            if (i <= 0) continue;
            if (!line.substring(0, i).trim().equalsIgnoreCase("Authorization")) continue;
            try {
                String v = line.substring(i + 1).trim();
                String b64 = v.contains(" ") ? v.substring(v.lastIndexOf(' ') + 1) : v;
                String raw = new String(Base64.decode(b64, Base64.DEFAULT), "UTF-8");
                String[] parts = raw.split(":");
                if (parts.length >= 2 && parts[1].matches("\\d{5,15}")) return parts[1];
            } catch (Throwable ignored) {
            }
        }
        return "";
    }

    /**
     * 0 = protocol whitelist, 1 = only auth/cookie, 2 = everything except headers the API
     * answers encrypted for.
     */
    static String filter(Context c, int mode) {
        StringBuilder sb = new StringBuilder();
        for (String line : headers(c).split("\n")) {
            int i = line.indexOf(':');
            if (i <= 0) continue;
            String k = line.substring(0, i).trim();
            String v = line.substring(i + 1).trim();
            if (k.isEmpty() || v.isEmpty()) continue;
            String lk = k.toLowerCase(Locale.ROOT);
            if (lk.equals("hcy-cool-flag") || lk.equals("accept") || lk.equals("content-type")) continue;
            boolean ok = mode == 0 ? ALLOWED.contains(lk)
                    : mode == 1 ? (lk.equals("authorization") || lk.equals("cookie"))
                    : true;
            if (ok) sb.append(k).append(": ").append(v).append('\n');
        }
        return sb.toString();
    }

    static String diag(Context c) {
        String h = headers(c);
        String[] lines = h.split("\n");
        StringBuilder sb = new StringBuilder("headerLines=" + (h.isEmpty() ? 0 : lines.length));
        for (int i = 0; i < Math.min(lines.length, 6); i++) {
            int j = lines[i].indexOf(':');
            sb.append(" | ").append(j > 0 ? lines[i].substring(0, j) : lines[i]);
        }
        sb.append(" | account=").append(account(c).isEmpty() ? "-" : "ok");
        return sb.toString();
    }
}
