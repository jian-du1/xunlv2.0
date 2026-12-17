package app.dsh.xunlv;

import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Environment;
import android.webkit.JavascriptInterface;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** JS bridge object exposed as window.XunLv. Network work runs on a small pool. */
public final class Bridge {
    private final MainActivity host;
    private final ExecutorService pool = Executors.newCachedThreadPool();

    Bridge(MainActivity host) {
        this.host = host;
    }

    @JavascriptInterface
    public String version() {
        return host.appVersion();
    }

    @JavascriptInterface
    public String info() {
        return XlvJson.obj(
                "version", XlvJson.q(host.appVersion()),
                "loggedIn", AuthStore.loggedIn(host) ? "true" : "false",
                "wallpaper", Wallpaper.exists(host) ? "true" : "false");
    }

    @JavascriptInterface
    public void http(final String id, final String url, final String headers, final String body) {
        pool.execute(new Runnable() {
            @Override
            public void run() {
                String event;
                try {
                    String text = Net.postJson(url, headers, body);
                    event = XlvJson.obj("id", XlvJson.q(id), "ok", "true", "body", XlvJson.q(text));
                } catch (Throwable t) {
                    event = XlvJson.obj("id", XlvJson.q(id), "ok", "false", "error", XlvJson.q(String.valueOf(t.getMessage())));
                }
                Events.send(host.web, "http", event);
            }
        });
    }

    @JavascriptInterface
    public void api(final String id, final String path, final String body) {
        pool.execute(new Runnable() {
            @Override
            public void run() {
                String event;
                try {
                    String text = Net.postShareApi(host, path, body);
                    event = XlvJson.obj("id", XlvJson.q(id), "ok", "true", "body", XlvJson.q(text));
                } catch (Throwable t) {
                    event = XlvJson.obj("id", XlvJson.q(id), "ok", "false", "error", XlvJson.q(String.valueOf(t.getMessage())));
                }
                Events.send(host.web, "api", event);
            }
        });
    }

    @JavascriptInterface
    public void download(final String id, final String path, final String name, final String linkId) {
        pool.execute(new Runnable() {
            @Override
            public void run() {
                String event;
                try {
                    String url = Net.resolveDownload(host, path, linkId);
                    enqueue(url, name);
                    event = XlvJson.obj("id", XlvJson.q(id), "ok", "true", "url", XlvJson.q(url));
                } catch (Throwable t) {
                    event = XlvJson.obj("id", XlvJson.q(id), "ok", "false", "error", XlvJson.q(String.valueOf(t.getMessage())));
                }
                Events.send(host.web, "download", event);
            }
        });
    }

    private void enqueue(String url, String name) throws Exception {
        DownloadManager dm = (DownloadManager) host.getSystemService(Context.DOWNLOAD_SERVICE);
        if (dm == null) throw new Exception("系统下载服务不可用");
        DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
        String safe = name == null ? "xunlv" : name.replaceAll("[\\\\/:*?\"<>|]", "_");
        r.setTitle(safe);
        r.setDescription("寻律 XunLv");
        r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        r.setAllowedOverMetered(true);
        r.setAllowedOverRoaming(true);
        r.setMimeType("application/octet-stream");
        r.setDestinationInExternalPublicDir(Environment.DIRECTORY_MUSIC, safe);
        dm.enqueue(r);
    }

    @JavascriptInterface
    public String auth() {
        return AuthStore.headers(host);
    }

    @JavascriptInterface
    public void setAuth(String text) {
        AuthStore.save(host, text);
    }

    @JavascriptInterface
    public void clearAuth() {
        AuthStore.clear(host);
    }

    @JavascriptInterface
    public void login() {
        host.startLogin();
    }

    @JavascriptInterface
    public void openUrl(String url) {
        if (url == null || !(url.startsWith("http://") || url.startsWith("https://"))) return;
        try {
            host.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (Throwable ignored) {
        }
    }

    @JavascriptInterface
    public String diag() {
        return AuthStore.diag(host);
    }

    @JavascriptInterface
    public String libs() {
        return LibraryStore.listJson(host);
    }

    @JavascriptInterface
    public String lib(String id) {
        return LibraryStore.load(host, id);
    }

    @JavascriptInterface
    public boolean saveLib(String id, String name, int files, int dirs, String linkId, String json) {
        return LibraryStore.save(host, id, name, files, dirs, linkId, json);
    }

    @JavascriptInterface
    public boolean delLib(String id) {
        return LibraryStore.delete(host, id);
    }

    @JavascriptInterface
    public void pickWallpaper() {
        host.requestWallpaper();
    }

    @JavascriptInterface
    public boolean hasWallpaper() {
        return Wallpaper.exists(host);
    }

    @JavascriptInterface
    public String wallpaper() {
        return Wallpaper.dataUrl(host);
    }

    @JavascriptInterface
    public void clearWallpaper() {
        Wallpaper.clear(host);
    }

    @JavascriptInterface
    public void backHandler(boolean enabled) {
        host.webBack = enabled;
    }

    @JavascriptInterface
    public void exit() {
        host.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                host.finish();
            }
        });
    }

    @JavascriptInterface
    public void toast(final String msg) {
        host.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                android.widget.Toast.makeText(host, msg, android.widget.Toast.LENGTH_SHORT).show();
            }
        });
    }
}
