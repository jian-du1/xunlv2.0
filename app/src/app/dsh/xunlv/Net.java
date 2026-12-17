package app.dsh.xunlv;

import android.content.Context;
import android.util.Base64;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** Network helpers: generic JSON POST, cloud-share API proxy and download link resolution. */
final class Net {
    static final String UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36"
            + " (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36";
    static final String API_BASE = "https://share-kd-njs.yun.139.com/yun-share";
    static final String SHARE_URL = "https://yun.139.com/shareweb/#/w/i/2uETPeEvKcMpi";

    private static final String RESOLVE_PATH = "/richlifeApp/devapp/IOutLink/dlFromOutLinkV3";

    private Net() {
    }

    private static HttpURLConnection open(String url, String headersText, int readSeconds) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setRequestMethod("POST");
        c.setConnectTimeout(20000);
        c.setReadTimeout(readSeconds * 1000);
        c.setDoOutput(true);
        c.setRequestProperty("User-Agent", UA);
        c.setRequestProperty("Content-Type", "application/json; charset=utf-8");
        c.setRequestProperty("Accept-Encoding", "identity");
        if (headersText != null) {
            for (String line : headersText.split("\n")) {
                int i = line.indexOf(':');
                if (i <= 0) continue;
                String k = line.substring(0, i).trim();
                String v = line.substring(i + 1).trim();
                if (k.isEmpty() || v.isEmpty()) continue;
                String lk = k.toLowerCase(Locale.ROOT);
                if (lk.equals("accept-encoding") || lk.equals("content-length")
                        || lk.equals("host") || lk.equals("connection")) continue;
                try {
                    c.setRequestProperty(k, v);
                } catch (Throwable ignored) {
                }
            }
        }
        return c;
    }

    private static String readAll(InputStream in) throws IOException {
        if (in == null) return "";
        BufferedReader br = new BufferedReader(new InputStreamReader(in, "UTF-8"));
        StringBuilder sb = new StringBuilder();
        char[] buf = new char[8192];
        int n;
        while ((n = br.read(buf)) > 0) sb.append(buf, 0, n);
        br.close();
        return sb.toString();
    }

    static String postJson(String url, String headersText, String body) throws IOException {
        HttpURLConnection c = open(url, headersText, 120);
        byte[] data = body == null ? new byte[0] : body.getBytes(StandardCharsets.UTF_8);
        OutputStream os = c.getOutputStream();
        os.write(data);
        os.flush();
        os.close();
        int code = c.getResponseCode();
        String text = readAll(code >= 400 ? c.getErrorStream() : c.getInputStream());
        if (code >= 400) throw new IOException("HTTP " + code + " " + snippet(text));
        return text;
    }

    static String postShareApi(Context context, String apiPath, String body) throws IOException {
        String h = AuthStore.filter(context, 0);
        HttpURLConnection c = open(API_BASE + apiPath, h, 60);
        c.setRequestProperty("Origin", "https://yun.139.com");
        c.setRequestProperty("Referer", SHARE_URL);
        byte[] data = body == null ? new byte[0] : body.getBytes(StandardCharsets.UTF_8);
        OutputStream os = c.getOutputStream();
        os.write(data);
        os.flush();
        os.close();
        int code = c.getResponseCode();
        return readAll(code >= 400 ? c.getErrorStream() : c.getInputStream());
    }

    /** Resolves a CDN url for one file; tries progressively looser header sets. */
    static String resolveDownload(Context context, String filePath, String linkId) throws Exception {
        if (linkId == null || !linkId.matches("[A-Za-z0-9_-]{1,128}")) throw new Exception("分享 linkID 无效");
        Exception last = null;
        for (int mode = 0; mode < 3; mode++) {
            try {
                String url = resolveOnce(context, filePath, linkId, mode);
                if (url != null && url.length() > 0) return url;
            } catch (Exception e) {
                String msg = String.valueOf(e.getMessage());
                if (msg.contains("需要登录")) throw e;
                last = e;
            }
        }
        throw last != null ? last : new Exception("解析失败");
    }

    private static String resolveOnce(Context context, String filePath, String linkId, int mode) throws Exception {
        String account = AuthStore.account(context);
        String body = "{\"dlFromOutLinkReqV3\":{\"linkID\":" + XlvJson.q(linkId)
                + ",\"account\":" + XlvJson.q(account)
                + ",\"coIDLst\":{\"item\":[" + XlvJson.q(filePath) + "]}}}";
        String h = AuthStore.filter(context, mode);
        HttpURLConnection c = open(API_BASE + RESOLVE_PATH, h, 30);
        c.setRequestProperty("Origin", "https://yun.139.com");
        c.setRequestProperty("Referer", "https://yun.139.com/shareweb/#/w/i/" + linkId);
        OutputStream os = c.getOutputStream();
        os.write(body.getBytes(StandardCharsets.UTF_8));
        os.flush();
        os.close();
        int code = c.getResponseCode();
        String raw = readAll(code >= 400 ? c.getErrorStream() : c.getInputStream());
        if (raw.startsWith("\"")) throw new Exception("响应被加密 (mode " + mode + ")");
        String resultCode = XlvJson.field(raw, "resultCode");
        if (resultCode == null) throw new Exception("响应里没有 resultCode：" + snippet(raw));
        if ("0".equals(resultCode)) {
            String url = XlvJson.field(raw, "redrUrl");
            if (url == null || url.isEmpty()) throw new Exception("接口没给直链：" + snippet(raw));
            return url;
        }
        if ("200000401".equals(resultCode) || "200001001".equals(resultCode)
                || "200001002".equals(resultCode) || "200000734".equals(resultCode)
                || "200001003".equals(resultCode)) {
            throw new Exception("需要登录：先登录云盘并在设置里保存凭证");
        }
        throw new Exception("接口错误 " + resultCode + " " + XlvJson.field(raw, "desc") + " | " + snippet(raw));
    }

    private static String snippet(String s) {
        if (s == null) return "";
        return s.length() > 160 ? s.substring(0, 160) : s;
    }

    /** Extracts account from raw auth text (used when only the header text is available). */
    static String accountOf(String authText) {
        try {
            for (String line : authText.split("\n")) {
                int i = line.indexOf(':');
                if (i <= 0) continue;
                if (!line.substring(0, i).trim().equalsIgnoreCase("Authorization")) continue;
                String v = line.substring(i + 1).trim();
                String b64 = v.indexOf(' ') > 0 ? v.substring(v.lastIndexOf(' ') + 1) : v;
                String raw = new String(Base64.decode(b64, Base64.DEFAULT), "UTF-8");
                String[] parts = raw.split(":");
                if (parts.length >= 2 && parts[1].matches("\\d{5,15}")) return parts[1];
            }
        } catch (Throwable ignored) {
        }
        return "";
    }
}
