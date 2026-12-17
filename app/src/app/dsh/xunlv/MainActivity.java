package app.dsh.xunlv;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

/** XunLv 2.0 host: a WebView whose assets are served from a virtual https origin. */
public class MainActivity extends Activity {
    static final String HOST = "xunlv.local";
    static final String ORIGIN = "https://xunlv.local/";
    private static final int REQ_WALLPAPER = 41;

    WebView web;
    volatile boolean webBack = false;
    private int lastImeCss = -1;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        // 键盘弹出时保持 WebView 尺寸与位置不变（背景图、底部 tab 不被顶上去），
        // 由输入法直接覆盖底部；Android 11+ 用 adjustNothing，旧系统退回 adjustPan。
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING);
        } else {
            getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_PAN);
        }
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setBackgroundDrawableResource(android.R.color.black);
        applyImmersive();
        try {
            WebView w = new WebView(this);
            WebSettings s = w.getSettings();
            s.setJavaScriptEnabled(true);
            s.setDomStorageEnabled(true);
            s.setDatabaseEnabled(true);
            s.setAllowFileAccess(false);
            s.setAllowContentAccess(false);
            s.setUseWideViewPort(true);
            s.setLoadWithOverviewMode(true);
            s.setSupportZoom(false);
            s.setBuiltInZoomControls(false);
            s.setDisplayZoomControls(false);
            s.setCacheMode(WebSettings.LOAD_NO_CACHE);
            w.setBackgroundColor(0xFF0A0E14);
            w.setOverScrollMode(View.OVER_SCROLL_NEVER);
            w.setWebViewClient(new WebViewClient() {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebView v, String url) {
                    if (url != null && url.startsWith(ORIGIN)) {
                        try {
                            return AssetServer.serve(MainActivity.this, Uri.parse(url).getPath());
                        } catch (Throwable ignored) {
                        }
                    }
                    return null;
                }

                @Override
                public boolean shouldOverrideUrlLoading(WebView v, String url) {
                    if (url == null) return true;
                    if (url.startsWith(ORIGIN)) return false;
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                    } catch (Throwable ignored) {
                    }
                    return true;
                }
            });
            w.setWebChromeClient(new WebChromeClient());
            w.addJavascriptInterface(new Bridge(this), "XunLv");
            web = w;
            setContentView(w);
            installImeWatcher(getWindow().getDecorView());
            w.loadUrl(ORIGIN);
        } catch (Throwable t) {
            Toast.makeText(this, "无法启动：" + t, Toast.LENGTH_LONG).show();
        }
    }

    private void applyImmersive() {
        Window win = getWindow();
        win.setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN,
                WindowManager.LayoutParams.FLAG_FULLSCREEN);
        // 让内容铺进刘海/挖孔区域（API 28+ 的 layoutInDisplayCutoutMode = SHORT_EDGES）
        try {
            WindowManager.LayoutParams lp = win.getAttributes();
            java.lang.reflect.Field f = lp.getClass().getField("layoutInDisplayCutoutMode");
            f.setInt(lp, 1);
            win.setAttributes(lp);
        } catch (Throwable ignored) {
        }
        // Android 11+ 关闭 decor 的系统栏留白，内容真正全屏
        try {
            java.lang.reflect.Method m = Window.class.getMethod("setDecorFitsSystemWindows", boolean.class);
            m.invoke(win, false);
        } catch (Throwable ignored) {
        }
        // HIDE_NAVIGATION | FULLSCREEN | LAYOUT_STABLE | LAYOUT_HIDE_NAVIGATION
        // | LAYOUT_FULLSCREEN | IMMERSIVE_STICKY
        win.getDecorView().setSystemUiVisibility(
                0x2 | 0x4 | 0x100 | 0x200 | 0x400 | 0x1000);
    }

    /** 键盘弹起高度（CSS px）汇报给网页，让设置弹层/输入框收缩避让。 */
    private void reportIme(int imePx) {
        float density = getResources().getDisplayMetrics().density;
        if (density <= 0) density = 1f;
        int css = Math.round(imePx / density);
        if (css < 80) css = 0;
        if (css == lastImeCss) return;
        lastImeCss = css;
        if (web != null) Events.send(web, "ime", XlvJson.obj("height", String.valueOf(css)));
    }

    /**
     * 监听 WindowInsets 里的 IME 高度（ADJUST_NOTHING 下窗口不变矮，不能靠 resize 判断）。
     * 旧 android.jar 没有 WindowInsets 类型，这里用反射兼容 API 20+。
     */
    private void installImeWatcher(final View target) {
        try {
            final Class<?> listenerClass = Class.forName("android.view.View$OnApplyWindowInsetsListener");
            final Class<?> insetsClass = Class.forName("android.view.WindowInsets");
            Object listener = java.lang.reflect.Proxy.newProxyInstance(
                    listenerClass.getClassLoader(), new Class<?>[]{listenerClass},
                    new java.lang.reflect.InvocationHandler() {
                        @Override
                        public Object invoke(Object proxy, java.lang.reflect.Method method, Object[] args) throws Throwable {
                            if ("onApplyWindowInsets".equals(method.getName()) && args != null && args.length >= 2) {
                                int imePx = 0;
                                try {
                                    Object insets = args[1];
                                    if (insets != null) {
                                        try {
                                            Class<?> typeClass = Class.forName("android.view.WindowInsets$Type");
                                            int mask = ((Integer) typeClass.getMethod("ime").invoke(null)).intValue();
                                            Object ib = insetsClass.getMethod("getInsets", int.class)
                                                    .invoke(insets, Integer.valueOf(mask));
                                            imePx = ib.getClass().getField("bottom").getInt(ib);
                                        } catch (Throwable t) {
                                            imePx = ((Integer) insetsClass.getMethod("getSystemWindowInsetBottom")
                                                    .invoke(insets)).intValue();
                                        }
                                    }
                                } catch (Throwable ignored) {
                                }
                                reportIme(imePx);
                                return args[1];
                            }
                            return null;
                        }
                    });
            java.lang.reflect.Method set = View.class.getMethod("setOnApplyWindowInsetsListener", listenerClass);
            set.invoke(target, listener);
        } catch (Throwable ignored) {
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) applyImmersive();
    }

    String appVersion() {
        try {
            PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
            return pi.versionName == null ? "2.0" : pi.versionName;
        } catch (Throwable t) {
            return "2.0";
        }
    }

    void startLogin() {
        try {
            startActivity(new Intent(this, LoginActivity.class));
        } catch (Throwable ignored) {
        }
    }

    void requestWallpaper() {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("image/*");
                    startActivityForResult(Intent.createChooser(i, "选择背景图片"), REQ_WALLPAPER);
                } catch (Throwable t) {
                    Toast.makeText(MainActivity.this, "打不开相册", Toast.LENGTH_SHORT).show();
                }
            }
        });
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_WALLPAPER) {
            final Uri picked = (resultCode == RESULT_OK && data != null) ? data.getData() : null;
            new Thread(new Runnable() {
                @Override
                public void run() {
                    boolean ok = picked != null && Wallpaper.saveFromUri(MainActivity.this, picked);
                    Events.send(web, "wallpaper", XlvJson.obj("ok", ok ? "true" : "false"));
                }
            }).start();
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    private void handleBack() {
        if (web != null && webBack) {
            web.loadUrl("javascript:(function(){try{window.__xunlvBack&&window.__xunlvBack()}catch(e){}})()");
            return;
        }
        finish();
    }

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

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
        applyImmersive();
        if (web != null) Events.send(web, "resume", "{}");
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) web.onPause();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.loadUrl("about:blank");
            web.stopLoading();
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
