package app.dsh.xunlv;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.Context;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;


import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.Charset;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 寻律 XunLv · 139 云盘发烧音源检索器（离线索引 + 一键下载）
 * 页面 assets/index.html 自带全部数据；这里只负责把直链解析出来并交给系统下载器。
 */
public class MainActivity extends Activity {

    private static final String API = "https://share-kd-njs.yun.139.com/yun-share"
            + "/richlifeApp/devapp/IOutLink/dlFromOutLinkV3";
    private static final String SHARE = "https://yun.139.com/shareweb/#/w/i/2uETPeEvKcMpi";
    private static final String LINK = "2uETPeEvKcMpi";
    private static final String UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36"
            + " (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36";

    private WebView web;
    private String bgB64 = null;
    private static final int REQ_PICK_IMG = 1002;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private static final int IMMERSIVE = 0x2 | 0x4 | 0x1000;   // HIDE_NAV|FULLSCREEN|IMMERSIVE_STICKY
    private static final int BG = 0xFF0D1117;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setBackgroundDrawableResource(android.R.color.black);
        goFullscreen();
        try {
            WebView w = new WebView(this);
            WebSettings s = w.getSettings();
            s.setJavaScriptEnabled(true);
            s.setDomStorageEnabled(true);
            s.setDatabaseEnabled(true);
            s.setAllowFileAccess(true);
            s.setAllowContentAccess(true);
            s.setUseWideViewPort(true);
            s.setLoadWithOverviewMode(true);
            s.setSupportZoom(false);
            s.setBuiltInZoomControls(false);
            s.setDisplayZoomControls(false);
            s.setCacheMode(WebSettings.LOAD_NO_CACHE);
            w.setBackgroundColor(BG);
            w.setOverScrollMode(View.OVER_SCROLL_NEVER);
            w.setWebViewClient(new WebViewClient() {
                @Override
                public boolean shouldOverrideUrlLoading(WebView v, String url) {
                    if (url != null && url.startsWith("http")) {
                        // 外部链接（云盘网页等）交给系统浏览器
                        try {
                            startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW,
                                    Uri.parse(url)));
                        } catch (Throwable ignore) { }
                        return true;
                    }
                    return !url.startsWith("file:///android_asset/");
                }
            });
            w.setWebChromeClient(new WebChromeClient());
            w.addJavascriptInterface(new Bridge(), "Zhao");
            web = w;
            setContentView(w);
            w.loadUrl("file:///android_asset/index.html");
        } catch (Throwable t) {
            Toast.makeText(this, "无法启动：" + t, Toast.LENGTH_LONG).show();
        }
    }

    private void goFullscreen() {
        Window win = getWindow();
        win.setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN,
                WindowManager.LayoutParams.FLAG_FULLSCREEN);
        win.getDecorView().setSystemUiVisibility(IMMERSIVE);
    }

    @Override
    public void onWindowFocusChanged(boolean f) {
        super.onWindowFocusChanged(f);
        if (f) goFullscreen();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, android.content.Intent data) {
        if (requestCode == REQ_PICK_IMG) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                deliverPickedImage(data.getData());
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    /** 相册选图 → 解码、缩小、转 JPEG base64 → 分块交给网页 */
    private void deliverPickedImage(final Uri uri) {
        new Thread(new Runnable() {
            public void run() {
                try {
                    android.graphics.BitmapFactory.Options o = new android.graphics.BitmapFactory.Options();
                    o.inJustDecodeBounds = true;
                    java.io.InputStream in = getContentResolver().openInputStream(uri);
                    android.graphics.BitmapFactory.decodeStream(in, null, o);
                    in.close();
                    int sample = 1, max = 900;
                    while (o.outWidth / (sample * 2) >= max || o.outHeight / (sample * 2) >= max) sample *= 2;
                    android.graphics.BitmapFactory.Options o2 = new android.graphics.BitmapFactory.Options();
                    o2.inSampleSize = sample;
                    in = getContentResolver().openInputStream(uri);
                    android.graphics.Bitmap bmp = android.graphics.BitmapFactory.decodeStream(in, null, o2);
                    in.close();
                    if (bmp == null) throw new Exception("解码失败");
                    int w = bmp.getWidth(), h = bmp.getHeight();
                    float k = Math.min(1f, max / (float) Math.max(w, h));
                    if (k < 1f) bmp = android.graphics.Bitmap.createScaledBitmap(bmp,
                            Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)), true);
                    java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
                    bmp.compress(android.graphics.Bitmap.CompressFormat.JPEG, 82, bo);
                    byte[] bytes = bo.toByteArray();
                    java.io.FileOutputStream fo = new java.io.FileOutputStream(new java.io.File(getFilesDir(), "bg.jpg"));
                    fo.write(bytes);
                    fo.close();
                    bgB64 = android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP);
                    ui.post(new Runnable() {
                        public void run() {
                            if (web == null) return;
                            web.loadUrl("javascript:window.__bgReady&&window.__bgReady()");
                        }
                    });
                } catch (Throwable t) {
                    ui.post(new Runnable() { public void run() {
                        Toast.makeText(MainActivity.this, "读取图片失败", Toast.LENGTH_SHORT).show();
                    }});
                }
            }
        }).start();
    }

    /** Bridge：打开系统相册选背景图 */
    public void pickImageFromUi() {
        runOnUiThread(new Runnable() {
            public void run() {
                try {
                    android.content.Intent i = new android.content.Intent(android.content.Intent.ACTION_GET_CONTENT);
                    i.setType("image/*");
                    i.addCategory(android.content.Intent.CATEGORY_OPENABLE);
                    startActivityForResult(android.content.Intent.createChooser(i, "选择背景图片"), REQ_PICK_IMG);
                } catch (Throwable t) {
                    Toast.makeText(MainActivity.this, "打不开相册", Toast.LENGTH_SHORT).show();
                }
            }
        });
    }

    /** 页面是否希望接管返回键（JS 通过 Zhao.setBackHandler(true) 声明） */
    private volatile boolean jsBack = false;

    private void handleBack() {
        if (web != null && jsBack) {
            web.loadUrl("javascript:(function(){try{window.__xunlvBack&&window.__xunlvBack()}catch(e){}})()");
            return;
        }
        finish();
    }

    /** 系统手势侧滑 / 三键返回都走这里（Android 13+ 手势返回不再触发 onKeyDown） */
    @Override
    public void onBackPressed() {
        handleBack();
    }

    @Override
    public boolean onKeyDown(int code, KeyEvent e) {
        if (code == KeyEvent.KEYCODE_BACK) {
            handleBack();
            return true;
        }
        return super.onKeyDown(code, e);
    }

    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); goFullscreen(); }
    @Override protected void onPause() { super.onPause(); if (web != null) web.onPause(); }
    @Override protected void onDestroy() {
        if (web != null) { web.loadUrl("about:blank"); web.stopLoading(); web.destroy(); web = null; }
        super.onDestroy();
    }

    /* ---------------- JS 桥 ---------------- */

    public class Bridge {

        /** 页面里调用：Zhao.dl(id, path, name, authJson)  path 形如 "caID/coID" */
        @JavascriptInterface
        public void dl(final String id, final String path, final String name, final String authJson) {
            new Thread(new Runnable() {
                public void run() {
                    String url = null, err = null;
                    String auth = (authJson != null && authJson.trim().length() > 6)
                            ? authJson : storedHeaders();
                    try {
                        url = resolveBest(path, name, auth);
                    } catch (Throwable t) {
                        err = String.valueOf(t.getMessage());
                    }
                    if (url != null) {
                        try {
                            enqueue(url, name);
                        } catch (Throwable t) {
                            err = "系统下载器拒绝：" + t.getMessage();
                            url = null;
                        }
                    }
                    final String u = url, e2 = err;
                    ui.post(new Runnable() {
                        public void run() {
                            if (web != null) {
                                String call = "javascript:(function(){try{window.__dlDone("
                                        + js(id) + "," + js(u) + "," + js(e2) + ")}catch(e){}})()";
                                web.loadUrl(call);
                            }
                        }
                    });
                }
            }).start();
        }

        /** 直接打开云盘分享页做登录 */
        @JavascriptInterface
        public void openShare() {
            ui.post(new Runnable() {
                public void run() {
                    try {
                        startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW,
                                Uri.parse(SHARE)));
                    } catch (Throwable ignore) { }
                }
            });
        }

        /** 返回当前保存的请求头文本（每行 K: V），空串表示没有 */
        @JavascriptInterface
        public String auth() {
            return storedHeaders();
        }

        /** 打开内嵌登录页，自动抓取鉴权头 */
        @JavascriptInterface
        public void openLogin() {
            ui.post(new Runnable() {
                public void run() {
                    try {
                        startActivity(new android.content.Intent(MainActivity.this,
                                LoginActivity.class));
                    } catch (Throwable ignore) { }
                }
            });
        }

        @JavascriptInterface
        public String diag() {
            String h = storedHeaders();
            String[] lines = h.split("\n");
            StringBuilder sb = new StringBuilder();
            sb.append("头数量=").append(h.length() == 0 ? 0 : lines.length);
            for (int i = 0; i < Math.min(lines.length, 6); i++) {
                int c = lines[i].indexOf(':');
                sb.append(" | ").append(c > 0 ? lines[i].substring(0, c) : lines[i]);
            }
            sb.append(" | ").append(lastDbg);
            return sb.toString();
        }

        @JavascriptInterface
        public void toast(final String msg) {
            ui.post(new Runnable() {
                public void run() { Toast.makeText(MainActivity.this, msg, Toast.LENGTH_SHORT).show(); }
            });
        }

        /* ---------- 多音源库 ---------- */

        /** 代发分享接口请求（绕开 WebView 的跨域限制）；结果回调 window.__apiDone(rid, 文本) */
        @JavascriptInterface
        public void apiPost(final String rid, final String apiPath, final String body) {
            new Thread(new Runnable() {
                public void run() {
                    String text;
                    try {
                        text = postApi(apiPath, body);
                    } catch (Throwable t) {
                        text = "__ERR__" + t.getMessage();
                    }
                    final String out = text;
                    ui.post(new Runnable() {
                        public void run() {
                            if (web != null) {
                                web.loadUrl("javascript:(function(){try{window.__apiDone("
                                        + js(rid) + "," + js(out) + ")}catch(e){}})()");
                            }
                        }
                    });
                }
            }).start();
        }

        /** 通用 HTTPS POST（可自定义 URL 与请求头，给 AI 接口用）；回调 window.__aiDone(rid, 文本) */
        @JavascriptInterface
        public void httpPost(final String rid, final String url, final String hdrLines, final String body) {
            new Thread(new Runnable() {
                public void run() {
                    String text;
                    try {
                        text = postJson(url, hdrLines, body);
                    } catch (Throwable t) {
                        text = "__ERR__" + t.getMessage();
                    }
                    final String out = text;
                    ui.post(new Runnable() {
                        public void run() {
                            if (web != null) {
                                web.loadUrl("javascript:(function(){try{window.__aiDone("
                                        + js(rid) + "," + js(out) + ")}catch(e){}})()");
                            }
                        }
                    });
                }
            }).start();
        }

        @JavascriptInterface
        public String listLibs() { return LibStore.list(getApplicationContext()); }

        @JavascriptInterface
        public boolean saveLib(String id, String json) {
            return LibStore.save(getApplicationContext(), id, json);
        }

        @JavascriptInterface
        public String loadLib(String id) { return LibStore.load(getApplicationContext(), id); }

        @JavascriptInterface
        public boolean delLib(String id) { return LibStore.remove(getApplicationContext(), id); }

        @JavascriptInterface
        public String libInfo(String id) { return LibStore.info(getApplicationContext(), id); }

        @JavascriptInterface
        public void pickImage() { pickImageFromUi(); }

        @JavascriptInterface
        public boolean hasBg() {
            return new java.io.File(getFilesDir(), "bg.jpg").exists();
        }

        @JavascriptInterface
        public String bgChunk(int index) {
            if (bgB64 == null) {
                try {
                    java.io.File f = new java.io.File(getFilesDir(), "bg.jpg");
                    if (!f.exists()) return "";
                    java.io.FileInputStream in = new java.io.FileInputStream(f);
                    java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
                    in.close();
                    bgB64 = android.util.Base64.encodeToString(bo.toByteArray(), android.util.Base64.NO_WRAP);
                } catch (Throwable t) {
                    return "";
                }
            }
            int start = index * 40000;
            if (start < 0 || start >= bgB64.length()) return "";
            return bgB64.substring(start, Math.min(bgB64.length(), start + 40000));
        }

        @JavascriptInterface
        public void clearBg() {
            bgB64 = null;
            new java.io.File(getFilesDir(), "bg.jpg").delete();
        }

        @JavascriptInterface
        public void setBackHandler(boolean on) { jsBack = on; }

        @JavascriptInterface
        public void exitApp() {
            runOnUiThread(new Runnable() { public void run() { finish(); } });
        }

        @JavascriptInterface
        public String version() { return "1.0"; }
    }

    private static final String API_BASE = "https://share-kd-njs.yun.139.com/yun-share";

    /** 通用 HTTPS POST：url 任意、头由 JS 给（每行 K: V），body 原样发 */
    private String postJson(String url, String hdrLines, String body) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setRequestMethod("POST");
        c.setConnectTimeout(20000);
        c.setReadTimeout(120000);
        c.setDoOutput(true);
        c.setRequestProperty("Content-Type", "application/json");
        c.setRequestProperty("User-Agent", UA);
        if (hdrLines != null) {
            for (String line : hdrLines.split("\n")) {
                int i = line.indexOf(':');
                if (i > 0) {
                    try { c.setRequestProperty(line.substring(0, i).trim(), line.substring(i + 1).trim()); }
                    catch (Throwable ignore) { }
                }
            }
        }
        OutputStream os = c.getOutputStream();
        os.write(body.getBytes(Charset.forName("UTF-8")));
        os.flush();
        os.close();
        int code = c.getResponseCode();
        java.io.InputStream is = code >= 400 ? c.getErrorStream() : c.getInputStream();
        StringBuilder sb = new StringBuilder();
        if (is != null) {
            BufferedReader br = new BufferedReader(new InputStreamReader(is, "UTF-8"));
            String line;
            while ((line = br.readLine()) != null) sb.append(line);
            br.close();
        }
        String out = sb.toString();
        if (code >= 400) throw new Exception("HTTP " + code + " " + (out.length() > 200 ? out.substring(0, 200) : out));
        return out;
    }

    /** 通用接口代发（给 JS 爬多库用） */
    private String postApi(String apiPath, String body) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(API_BASE + apiPath).openConnection();
        c.setRequestMethod("POST");
        c.setConnectTimeout(20000);
        c.setReadTimeout(60000);
        c.setDoOutput(true);
        c.setRequestProperty("User-Agent", UA);
        c.setRequestProperty("Content-Type", "application/json");
        c.setRequestProperty("Origin", "https://yun.139.com");
        c.setRequestProperty("Referer", SHARE);
        String hs = pickHeaders(storedHeaders(), 0);
        for (String line : hs.split("\n")) {
            int i = line.indexOf(':');
            if (i > 0) {
                try { c.setRequestProperty(line.substring(0, i).trim(), line.substring(i + 1).trim()); }
                catch (Throwable ignore) { }
            }
        }
        OutputStream os = c.getOutputStream();
        os.write(body.getBytes(Charset.forName("UTF-8")));
        os.flush();
        os.close();
        int code = c.getResponseCode();
        java.io.InputStream is = code >= 400 ? c.getErrorStream() : c.getInputStream();
        StringBuilder sb = new StringBuilder();
        if (is != null) {
            BufferedReader br = new BufferedReader(new InputStreamReader(is, "UTF-8"));
            String line;
            while ((line = br.readLine()) != null) sb.append(line);
            br.close();
        }
        return sb.toString();
    }

    /** 调 dlFromOutLinkV3 拿 CDN 直链 */
    private String lastDbg = "";
    private static final String[] KEEP = {
        "authorization", "cookie", "x-m4c-token", "x-m4c-account", "mcloud-sign",
        "mcloud-skey", "x-yun-api-version", "x-yun-client-info", "x-yun-module-type",
        "x-yun-svc-type", "mcloud-version", "mcloud-client", "mcloud-channel",
        "mcloud-route", "x-inner-ntwk", "x-m4c-caller", "x-m4c-src"
    };

    private static boolean keep(String k) {
        String lk = k.toLowerCase();
        for (String w : KEEP) if (lk.equals(w)) return true;
        return false;
    }

    /** 从 Authorization: Basic base64(pc:手机号:token) 里取手机号 —— 接口的 account 字段必须是它 */
    private static String accountOf(String authText) {
        try {
            for (String line : authText.split("\n")) {
                int i = line.indexOf(':');
                if (i <= 0) continue;
                if (!line.substring(0, i).trim().equalsIgnoreCase("Authorization")) continue;
                String v = line.substring(i + 1).trim();
                String b64 = v.indexOf(' ') > 0 ? v.substring(v.indexOf(' ') + 1) : v;
                String raw = new String(android.util.Base64.decode(b64, android.util.Base64.DEFAULT), "UTF-8");
                String[] parts = raw.split(":");
                if (parts.length >= 2 && parts[1].matches("\\d{5,15}")) return parts[1];
            }
        } catch (Throwable ignore) { }
        return "";
    }

    /** mode 0=白名单 1=只 Authorization/Cookie 2=原始全量 */
    private String pickHeaders(String authText, int mode) {
        if (authText == null) return "";
        StringBuilder b = new StringBuilder();
        for (String line : authText.split("\n")) {
            int i = line.indexOf(':');
            if (i <= 0) continue;
            String k = line.substring(0, i).trim(), v = line.substring(i + 1).trim();
            if (k.length() == 0 || v.length() == 0) continue;
            String lk = k.toLowerCase();
            // 带上 hcy-cool-flag / Accept 会让服务端把响应整体加密，必须去掉
            if (lk.equals("hcy-cool-flag") || lk.equals("accept") || lk.equals("content-type")) continue;
            boolean ok = mode == 0 ? keep(lk)
                    : mode == 1 ? (lk.equals("authorization") || lk.equals("cookie"))
                    : true;
            if (ok) b.append(k).append(": ").append(v).append('\n');
        }
        return b.toString();
    }

    private String resolveBest(String path, String name, String authJson) throws Exception {
        Exception last = null;
        for (int mode = 0; mode < 3; mode++) {
            try {
                String u = resolve(path, name, authJson, mode);
                if (u != null) return u;
            } catch (Exception e) {
                last = e;
                String m = String.valueOf(e.getMessage());
                if (m.contains("请先登录") || m.contains("需要登录")) throw e;
            }
        }
        throw last != null ? last : new Exception("解析失败");
    }

    private String resolve(String path, String name, String authJson, int mode) throws Exception {
        String acct = accountOf(authJson == null ? "" : authJson);
        String body0 = "{\"dlFromOutLinkReqV3\":{\"linkID\":\"" + LINK + "\",\"account\":\"" + esc(acct) + "\","
                + "\"coIDLst\":{\"item\":[\"" + esc(path) + "\"]}}}";
        byte[] body = body0.getBytes(Charset.forName("UTF-8"));

        HttpURLConnection c = (HttpURLConnection) new URL(API).openConnection();
        c.setRequestMethod("POST");
        c.setConnectTimeout(20000);
        c.setReadTimeout(30000);
        c.setDoOutput(true);
        c.setRequestProperty("User-Agent", UA);
        c.setRequestProperty("Content-Type", "application/json");
        c.setRequestProperty("Origin", "https://yun.139.com");
        c.setRequestProperty("Referer", SHARE);
        String hs = pickHeaders(authJson, mode);
        for (String line : hs.split("\n")) {
            int i = line.indexOf(':');
            if (i > 0) {
                try { c.setRequestProperty(line.substring(0, i).trim(), line.substring(i + 1).trim()); }
                catch (Throwable ignore) { }
            }
        }
        OutputStream os = c.getOutputStream();
        os.write(body);
        os.flush();
        os.close();

        int code = c.getResponseCode();
        java.io.InputStream is = code >= 400 ? c.getErrorStream() : c.getInputStream();
        StringBuilder sb = new StringBuilder();
        if (is != null) {
            BufferedReader br = new BufferedReader(new InputStreamReader(is, "UTF-8"));
            String line;
            while ((line = br.readLine()) != null) sb.append(line);
            br.close();
        }
        String raw = sb.toString();
        lastDbg = "m" + mode + " HTTP" + code + " len=" + raw.length();
        if (raw.startsWith("\"")) {
            throw new Exception("m" + mode + " 响应被加密（m" + mode + "）");
        }
        String rc = field(raw, "resultCode");
        if ("0".equals(rc)) {
            String u = field(raw, "redrUrl");
            if (u == null || u.length() == 0) throw new Exception("接口没给直链：" + cut(raw));
            return u;
        }
        if ("200000401".equals(rc) || "200001001".equals(rc) || "200001002".equals(rc)
                || "200000734".equals(rc) || "200001003".equals(rc)) {
            throw new Exception("需要登录：先在云盘网页登录，再把 Authorization 贴进「设置」");
        }
        throw new Exception("接口错误 HTTP" + code + " " + rc + " " + field(raw, "desc") + " | " + cut(raw));
    }

    /** 交给系统下载器，落盘到 内部存储/Music/ （媒体库可扫，播放器直接可见） */
    private void enqueue(String url, String name) throws Exception {
        DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
        DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
        r.setTitle(name);
        r.setDescription("寻律 · 139 云盘");
        r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        r.setAllowedOverMetered(true);
        r.setAllowedOverRoaming(true);
        r.setMimeType("application/octet-stream");
        String safe = name.replaceAll("[\\\\/:*?\"<>|]", "_");
        r.setDestinationInExternalPublicDir(Environment.DIRECTORY_MUSIC, safe);
        dm.enqueue(r);
    }

    /** 把本地保存的 "Authorization":"xxx" 转成 "Authorization: xxx\n..." */
    private String storedHeaders() {
        try {
            String j = getSharedPreferences("zy", MODE_PRIVATE).getString("auth", "");
            String ck = getSharedPreferences("zy", MODE_PRIVATE).getString("cookie", "");
            if ((j == null || j.length() < 8) && (ck == null || ck.length() < 10)) return "";
            StringBuilder b = new StringBuilder();
            int i = 0;
            while (true) {
                int a = j.indexOf('"', i);
                if (a < 0) break;
                int b2 = j.indexOf('"', a + 1);
                if (b2 < 0) break;
                String k = j.substring(a + 1, b2);
                int c = j.indexOf('"', b2 + 1);
                int d = c < 0 ? -1 : j.indexOf('"', c + 1);
                if (c < 0 || d < 0) break;
                String v = j.substring(c + 1, d);
                if (k.length() > 0 && v.length() > 0 && !k.equals("auth")) {
                    b.append(k).append(": ").append(v).append('\n');
                }
                i = d + 1;
            }
            if (ck != null && ck.length() > 10) b.append("Cookie: ").append(ck).append('\n');
            return b.toString();
        } catch (Throwable t) {
            return "";
        }
    }

    private static final Pattern P_STR = Pattern.compile("\"([A-Za-z0-9_]+)\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"");

    /** 极简 JSON 取值：只取顶层/任意层第一个同名字符串字段 */
    private static String field(String json, String key) {
        if (json == null) return null;
        Matcher m = P_STR.matcher(json);
        while (m.find()) {
            if (key.equals(m.group(1))) {
                return m.group(2).replace("\\/", "/").replace("\\\"", "\"");
            }
        }
        return null;
    }

    private static String cut(String s) {
        return s.length() > 160 ? s.substring(0, 160) : s;
    }

    private static String esc(String s) {
        return s == null ? "" : s.replace("\\", "\\\\").replace("\"", "\\\"");
    }

    private static String js(String s) {
        if (s == null) return "null";
        StringBuilder b = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': b.append("\\\""); break;
                case '\\': b.append("\\\\"); break;
                case '\n': b.append("\\n"); break;
                case '\r': b.append("\\r"); break;
                case '\t': b.append("\\t"); break;
                default:
                    if (c < 0x20) b.append(String.format("\\u%04x", (int) c));
                    else b.append(c);
            }
        }
        return b.append('"').toString();
    }
}
