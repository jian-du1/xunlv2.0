package app.dsh.xunlv;

import android.app.Activity;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.KeyEvent;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

/**
 * 内嵌登录页：打开移动云盘网页，用户在页面里正常登录，
 * 通过 hook XMLHttpRequest/fetch 的请求头抓取 Authorization 等鉴权头并保存。
 */
public class LoginActivity extends Activity {

    private static final String START = "https://yun.139.com/shareweb/#/w/i/2uETPeEvKcMpi";
    private WebView web;
    private final Handler ui = new Handler(Looper.getMainLooper());

    private final Runnable inject = new Runnable() {
        public void run() {
            if (web != null) {
                web.loadUrl("javascript:(function(){"
                        + "if(window.__zyHooked)return;window.__zyHooked=1;var H={};"
                        + "function put(k,v){try{if(!k)return;H[k]=v;"
                        + "if(/^authorization$/i.test(k)||/x-m4c-token/i.test(k)){"
                        + "window.ZYH.got(JSON.stringify(H));}}catch(e){}}"
                        + "var o=XMLHttpRequest.prototype.setRequestHeader;"
                        + "XMLHttpRequest.prototype.setRequestHeader=function(k,v){put(k,v);return o.apply(this,arguments)};"
                        + "var f=window.fetch;if(f){window.fetch=function(u,opt){"
                        + "try{var h=(opt&&opt.headers)||{};if(h.forEach){h.forEach(function(v,k){put(k,v)})}"
                        + "else{for(var k in h)put(k,h[k]);}}catch(e){}return f.apply(this,arguments)}};"
                        + "})()");
            }
            ui.postDelayed(this, 1500);
        }
    };

    @Override
    protected void onCreate(Bundle st) {
        super.onCreate(st);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN,
                WindowManager.LayoutParams.FLAG_FULLSCREEN);
        try {
            WebView w = new WebView(this);
            WebSettings s = w.getSettings();
            s.setJavaScriptEnabled(true);
            s.setDomStorageEnabled(true);
            s.setDatabaseEnabled(true);
            s.setAllowFileAccess(true);
            s.setUseWideViewPort(true);
            s.setLoadWithOverviewMode(true);
            w.setWebViewClient(new WebViewClient() {
                @Override
                public void onPageFinished(WebView v, String url) {
                    v.loadUrl("javascript:window.__zyHooked=0;");
                    ui.removeCallbacks(inject);
                    ui.post(inject);
                    grabCookie();
                }
            });
            w.setWebChromeClient(new WebChromeClient());
            w.addJavascriptInterface(new Hook(), "ZYH");
            web = w;
            setContentView(w);
            w.loadUrl(START);
            ui.postDelayed(inject, 1200);
        } catch (Throwable t) {
            Toast.makeText(this, "打不开登录页：" + t, Toast.LENGTH_LONG).show();
            finish();
        }
    }

    public class Hook {
        @JavascriptInterface
        public void got(final String json) {
            if (json == null || json.length() < 8) return;
            String auth = pick(json, "Authorization");
            if (auth.length() < 8) auth = pick(json, "authorization");
            if (auth.length() < 8) return;
            SharedPreferences sp = getSharedPreferences("zy", MODE_PRIVATE);
            String old = sp.getString("auth", "");
            String merged = json;
            sp.edit().putString("auth", merged).commit();
            if (!merged.equals(old)) {
                ui.post(new Runnable() {
                    public void run() {
                        Toast.makeText(LoginActivity.this, "已抓到登录态，正在保存…", Toast.LENGTH_SHORT).show();
                    }
                });
                ui.postDelayed(new Runnable() {
                    public void run() {
                        finish();
                    }
                }, 900);
            }
        }
    }

    /** 兜底：有些登录态只在 Cookie 里 */
    private void grabCookie() {
        try {
            String ck = android.webkit.CookieManager.getInstance().getCookie("https://yun.139.com");
            if (ck == null) ck = android.webkit.CookieManager.getInstance().getCookie("https://m.cloud.139.com");
            if (ck == null || ck.length() < 20) return;
            String low = ck.toLowerCase();
            if (low.indexOf("token") < 0 && low.indexOf("mcloud") < 0 && low.indexOf("auth") < 0) return;
            SharedPreferences sp = getSharedPreferences("zy", MODE_PRIVATE);
            String cur = sp.getString("cookie", "");
            if (!ck.equals(cur)) {
                sp.edit().putString("cookie", ck).commit();
                Toast.makeText(this, "已抓到 Cookie", Toast.LENGTH_SHORT).show();
            }
        } catch (Throwable ignore) { }
    }

    /** 从 {"k":"v"} 里粗暴取一个值 */
    static String pick(String json, String key) {
        int i = json.indexOf("\"" + key + "\":");
        if (i < 0) return "";
        int s = json.indexOf('"', i + key.length() + 3);
        if (s < 0) return "";
        StringBuilder b = new StringBuilder();
        for (int j = s + 1; j < json.length(); j++) {
            char c = json.charAt(j);
            if (c == '\\') { j++; if (j < json.length()) b.append(json.charAt(j)); continue; }
            if (c == '"') break;
            b.append(c);
        }
        return b.toString();
    }

    @Override
    public boolean onKeyDown(int code, KeyEvent e) {
        if (code == KeyEvent.KEYCODE_BACK) {
            if (web != null && web.canGoBack()) { web.goBack(); return true; }
            finish();
            return true;
        }
        return super.onKeyDown(code, e);
    }

    @Override
    protected void onDestroy() {
        ui.removeCallbacksAndMessages(null);
        if (web != null) { web.loadUrl("about:blank"); web.stopLoading(); web.destroy(); web = null; }
        super.onDestroy();
    }
}
