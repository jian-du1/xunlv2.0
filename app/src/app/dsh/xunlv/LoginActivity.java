package app.dsh.xunlv;

import android.app.Activity;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.KeyEvent;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

/** Embedded 139 login page; hooks XHR/fetch to capture the Authorization headers. */
public class LoginActivity extends Activity {
    private WebView web;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private boolean saved = false;

    private final Runnable inject = new Runnable() {
        @Override
        public void run() {
            if (web != null) {
                web.loadUrl("javascript:" + HOOK_JS);
                ui.postDelayed(this, 1200);
            }
        }
    };

    private static final String HOOK_JS = "(function(){"
            + "if(window.__xlvLoginHook)return;window.__xlvLoginHook=1;"
            + "var got={};"
            + "function rec(k,v){if(!k||!v)return;got[k]=String(v);"
            + "if(/^authorization$/i.test(k)||/^x-m4c-token$/i.test(k)){"
            + "try{window.XunLvLogin.capture(JSON.stringify(got))}catch(e){}}}"
            + "var o=XMLHttpRequest.prototype.setRequestHeader;"
            + "XMLHttpRequest.prototype.setRequestHeader=function(k,v){rec(k,v);return o.apply(this,arguments)};"
            + "var f=window.fetch;if(f){window.fetch=function(u,opt){try{var h=(opt&&opt.headers)||{};"
            + "if(h.forEach){h.forEach(function(v,k){rec(k,v)})}else{for(var k in h)rec(k,h[k])}}catch(e){}"
            + "return f.apply(this,arguments)}};"
            + "})()";

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN,
                WindowManager.LayoutParams.FLAG_FULLSCREEN);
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
            w.setWebViewClient(new WebViewClient() {
                @Override
                public void onPageFinished(WebView v, String url) {
                    v.loadUrl("javascript:window.__xlvLoginHook=0;");
                    ui.removeCallbacks(inject);
                    ui.post(inject);
                    saveCookie();
                }
            });
            w.setWebChromeClient(new WebChromeClient());
            w.addJavascriptInterface(new LoginHook(), "XunLvLogin");
            web = w;
            setContentView(w);
            w.loadUrl(Net.SHARE_URL);
            ui.postDelayed(inject, 1200);
        } catch (Throwable t) {
            Toast.makeText(this, "打不开登录页：" + t, Toast.LENGTH_LONG).show();
            finish();
        }
    }

    private void saveCookie() {
        try {
            String ck = CookieManager.getInstance().getCookie("https://yun.139.com");
            if (ck == null) ck = CookieManager.getInstance().getCookie("https://m.cloud.139.com");
            AuthStore.saveCookie(this, ck);
        } catch (Throwable ignored) {
        }
    }

    public class LoginHook {
        @JavascriptInterface
        public void capture(final String json) {
            if (json == null || json.length() < 8 || saved) return;
            String low = json.toLowerCase();
            if (!low.contains("authorization") && !low.contains("x-m4c-token")) return;
            AuthStore.saveJson(LoginActivity.this, json);
            saved = true;
            ui.post(new Runnable() {
                @Override
                public void run() {
                    Toast.makeText(LoginActivity.this, "已获取登录凭证", Toast.LENGTH_SHORT).show();
                    ui.postDelayed(new Runnable() {
                        @Override
                        public void run() {
                            finish();
                        }
                    }, 600);
                }
            });
        }

        @JavascriptInterface
        public void cookie(String value) {
            AuthStore.saveCookie(LoginActivity.this, value);
        }
    }

    @Override
    public boolean onKeyDown(int code, KeyEvent e) {
        if (code == KeyEvent.KEYCODE_BACK) {
            if (web != null && web.canGoBack()) {
                web.goBack();
                return true;
            }
            finish();
            return true;
        }
        return super.onKeyDown(code, e);
    }

    @Override
    protected void onDestroy() {
        ui.removeCallbacksAndMessages(null);
        if (web != null) {
            web.loadUrl("about:blank");
            web.stopLoading();
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
