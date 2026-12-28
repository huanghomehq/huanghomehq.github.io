package com.huanghome.kiwiplay;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Kiwi Play as a contained app: one full-screen web view showing the Kiwi Play site.
 * - Content comes from the site, so updates still arrive over Wi-Fi; the site's offline copy
 *   (service worker) keeps it working with no internet once it has been opened on Wi-Fi.
 * - Speech goes through the tablet's own text-to-speech engine (see tts-polyfill.js).
 * - Links outside Kiwi Play are blocked, the back button goes back inside the app and never closes it,
 *   and the screen stays on while it is open.
 */
public class MainActivity extends Activity {
    static final String ORIGIN = "https://huanghomehq.github.io";
    static final String HOME = ORIGIN + "/kiwi-play/";

    private WebView web;
    private TextToSpeech tts;
    private volatile boolean ttsReady = false;
    private final Map<String, Voice> voicesByName = new HashMap<>();
    private final Handler main = new Handler(Looper.getMainLooper());
    private String polyfill = "";
    private String[] queuedSpeak = null;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        WebView.setWebContentsDebuggingEnabled(true);

        polyfill = readAsset("tts-polyfill.js");
        startTts();

        web = new WebView(this);
        web.setBackgroundColor(Color.WHITE);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);               // the tablet's font-size setting must not break the layout
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setUserAgentString(s.getUserAgentString() + " KiwiPlayApp/1");

        web.addJavascriptInterface(new TtsBridge(), "KiwiTTS");
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            WebViewCompat.addDocumentStartJavaScript(web, polyfill, Collections.singleton(ORIGIN));
        }

        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                // The grown-ups' Gemini button: open Google's Gemini in the tablet's browser.
                if ("gemini.google.com".equals(u.getHost())) {
                    try { startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW, u)); } catch (Exception ignored) {}
                    return true;
                }
                // Stay inside Kiwi Play: anything else is simply ignored (no browser, no app store).
                return !(ORIGIN.equals(u.getScheme() + "://" + u.getHost()) && u.getPath() != null && u.getPath().startsWith("/kiwi-play"));
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                // Older web views without document-start scripts: inject as early as possible.
                if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) view.evaluateJavascript(polyfill, null);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) view.evaluateJavascript(polyfill, null);
                if (ttsReady) view.evaluateJavascript("window.__kiwiTtsVoicesChanged && window.__kiwiTtsVoicesChanged()", null);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) showOfflineHelp();
            }
        });

        if (savedInstanceState != null) web.restoreState(savedInstanceState);
        else web.loadUrl(HOME);
        hideSystemBars();
    }

    /** Shown only if the app has never been opened on Wi-Fi (no offline copy yet). */
    private void showOfflineHelp() {
        String html = "<html><body style='font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#F3F7F5;color:#2B3B39;text-align:center'>"
                + "<div><div style='font-size:90px'>&#128246;</div><h2>Connect to Wi-Fi once</h2>"
                + "<p>Kiwi Play saves itself on the tablet the first time it opens with internet.<br>After that it works anywhere, even on a plane.</p>"
                + "<p><a href='" + HOME + "' style='display:inline-block;padding:16px 28px;background:#2F6F6A;color:#fff;border-radius:14px;text-decoration:none;font-size:20px'>Try again</a></p></div></body></html>";
        web.loadDataWithBaseURL(HOME, html, "text/html", "utf-8", null);
    }

    // ---------- the tablet's text-to-speech ----------

    private void startTts() {
        tts = new TextToSpeech(getApplicationContext(), status -> {
            if (status != TextToSpeech.SUCCESS) return;
            try { tts.setLanguage(Locale.US); } catch (Exception ignored) {}
            refreshVoices();
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { js("window.__kiwiTtsEvent && window.__kiwiTtsEvent('start','" + id + "')"); }
                @Override public void onDone(String id) { js("window.__kiwiTtsEvent && window.__kiwiTtsEvent('end','" + id + "')"); }
                @Override @Deprecated public void onError(String id) { js("window.__kiwiTtsEvent && window.__kiwiTtsEvent('error','" + id + "')"); }
                @Override public void onError(String id, int code) { js("window.__kiwiTtsEvent && window.__kiwiTtsEvent('error','" + id + "')"); }
                @Override public void onStop(String id, boolean interrupted) { js("window.__kiwiTtsEvent && window.__kiwiTtsEvent('end','" + id + "')"); }
            });
            ttsReady = true;
            js("window.__kiwiTtsVoicesChanged && window.__kiwiTtsVoicesChanged()");
            String[] q = queuedSpeak; queuedSpeak = null;
            if (q != null) doSpeak(q[0], q[1], Float.parseFloat(q[2]), Float.parseFloat(q[3]), q[4]);
        });
    }

    private void refreshVoices() {
        voicesByName.clear();
        if (Build.VERSION.SDK_INT < 21) return;
        try {
            Set<Voice> vs = tts.getVoices();
            if (vs != null) for (Voice v : vs) voicesByName.put(v.getName(), v);
        } catch (Exception ignored) {}
    }

    private void doSpeak(String id, String text, float rate, float pitch, String voiceName) {
        if (!ttsReady) { queuedSpeak = new String[]{id, text, String.valueOf(rate), String.valueOf(pitch), voiceName}; return; }
        try {
            if (voiceName != null && !voiceName.isEmpty() && Build.VERSION.SDK_INT >= 21) {
                Voice v = voicesByName.get(voiceName);
                if (v != null) tts.setVoice(v);
            }
            tts.setSpeechRate(rate);
            tts.setPitch(pitch);
            Bundle p = new Bundle();
            p.putString(TextToSpeech.Engine.KEY_PARAM_UTTERANCE_ID, id);
            tts.speak(text, TextToSpeech.QUEUE_ADD, p, id);
        } catch (Exception e) {
            js("window.__kiwiTtsEvent && window.__kiwiTtsEvent('error','" + id + "')");
        }
    }

    private void js(String code) { main.post(() -> { if (web != null) web.evaluateJavascript(code, null); }); }

    private class TtsBridge {
        @JavascriptInterface public void speak(String id, String text, float rate, float pitch, String voiceName) { doSpeak(id, text, rate, pitch, voiceName); }
        @JavascriptInterface public void stop() { try { if (tts != null) tts.stop(); } catch (Exception ignored) {} }
        @JavascriptInterface public boolean ready() { return ttsReady; }
        @JavascriptInterface public String getVoices() {
            JSONArray out = new JSONArray();
            if (!ttsReady || Build.VERSION.SDK_INT < 21) return out.toString();
            if (voicesByName.isEmpty()) refreshVoices();
            String def = null;
            try { Voice d = tts.getDefaultVoice(); if (d != null) def = d.getName(); } catch (Exception ignored) {}
            for (Voice v : voicesByName.values()) {
                try {
                    Locale l = v.getLocale();
                    if (l == null) continue;
                    JSONObject o = new JSONObject();
                    o.put("name", v.getName());
                    o.put("lang", l.toLanguageTag());
                    o.put("local", !v.isNetworkConnectionRequired());
                    o.put("quality", v.getQuality());
                    o.put("isDefault", v.getName().equals(def));
                    out.put(o);
                } catch (Exception ignored) {}
            }
            return out.toString();
        }
    }

    // ---------- contained, full screen ----------

    @Override
    public void onBackPressed() {
        // Back goes up one level inside Kiwi Play (like the house button) and never closes the app.
        if (web == null) return;
        web.evaluateJavascript("(function(){var b=document.querySelector('#pause')||document.querySelector('#home')||document.querySelector('#back');if(b){b.click();return 1;}return 0;})()", null);
    }

    private void hideSystemBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        }
    }

    @Override public void onWindowFocusChanged(boolean hasFocus) { super.onWindowFocusChanged(hasFocus); if (hasFocus) hideSystemBars(); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); hideSystemBars(); }
    @Override protected void onPause() { if (tts != null) tts.stop(); if (web != null) web.onPause(); super.onPause(); }
    @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); if (web != null) web.saveState(out); }
    @Override protected void onDestroy() { if (tts != null) tts.shutdown(); if (web != null) web.destroy(); super.onDestroy(); }

    private String readAsset(String name) {
        try (InputStream in = getAssets().open(name)) {
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] buf = new byte[8192]; int n;
            while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
            return b.toString(StandardCharsets.UTF_8.name());
        } catch (Exception e) { return ""; }
    }

    @SuppressWarnings("unused")
    private boolean online() {
        ConnectivityManager cm = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
        NetworkInfo ni = cm != null ? cm.getActiveNetworkInfo() : null;
        return ni != null && ni.isConnected();
    }
}
