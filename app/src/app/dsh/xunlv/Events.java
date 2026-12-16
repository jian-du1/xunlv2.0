package app.dsh.xunlv;

import android.webkit.WebView;

/** Delivers native events to the page's single dispatcher. */
final class Events {
    private Events() {
    }

    static void send(final WebView web, final String name, final String payloadJson) {
        if (web == null) return;
        final String script = "javascript:(function(){try{window.__xunlvEvent&&window.__xunlvEvent("
                + XlvJson.q(name) + "," + (payloadJson == null ? "{}" : payloadJson) + ")}catch(e){}})()";
        web.post(new Runnable() {
            @Override
            public void run() {
                try {
                    web.loadUrl(script);
                } catch (Throwable ignored) {
                }
            }
        });
    }
}
