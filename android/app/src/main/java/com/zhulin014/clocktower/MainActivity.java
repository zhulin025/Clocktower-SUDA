package com.zhulin014.clocktower;

import android.app.Activity;
import android.content.*;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.util.Log;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.regex.Pattern;
import org.json.JSONException;
import org.json.JSONObject;

@SuppressWarnings("deprecation")
public final class MainActivity extends Activity {
    private static final String TAG = "Clocktower";
    private static final String HOST = "appassets.androidplatform.net";
    private static final String INDEX = "https://" + HOST + "/game/index.html";
    private static final Pattern ASSET = Pattern.compile("/game/(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+\\.[a-z0-9]+");
    private static final int SCAN = 81;
    private final Handler main = new Handler(Looper.getMainLooper());
    private WebView view;
    private TextView loader;
    private FrameLayout root;
    private RoomChannel rooms;
    private SharedPreferences prefs;
    private String suggested = "";
    private boolean scanning, loaded;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams p = getWindow().getAttributes();
            p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_NEVER;
            getWindow().setAttributes(p);
        }
        immersive();
        prefs = getSharedPreferences("client", MODE_PRIVATE);
        try (BufferedReader in = new BufferedReader(new InputStreamReader(
            getAssets().open("game/default.json"), StandardCharsets.UTF_8))) {
            suggested = new JSONObject(in.readLine()).optString("suggested");
        } catch (Exception ignored) { /* Manual LAN address remains available. */ }
        root = new FrameLayout(this);
        root.setBackgroundColor(0xff101c20);
        setContentView(root);
        loader = new TextView(this);
        loader.setGravity(Gravity.CENTER);
        loader.setTextSize(18);
        loader.setTextColor(0xffffd382);
        loader.setBackgroundColor(0xff101c20);
        loader.setText("钟楼行动\n\n正在准备天赐庄校区…");
        root.addView(loader, -1, -1);
        try {
            view = new WebView(this);
        } catch (RuntimeException unavailable) {
            failure("系统网页组件不可用，请更新系统 WebView");
            return;
        }
        root.addView(view, 0, new FrameLayout.LayoutParams(-1, -1));
        rooms = new RoomChannel(this::deliver);
        view.setBackgroundColor(0xff101c20);
        view.setOverScrollMode(View.OVER_SCROLL_NEVER);
        view.setVerticalScrollBarEnabled(false);
        view.setHorizontalScrollBarEnabled(false);
        WebSettings options = view.getSettings();
        options.setAllowFileAccess(false);
        options.setAllowContentAccess(false);
        options.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        options.setJavaScriptEnabled(true);
        options.setDomStorageEnabled(true);
        options.setCacheMode(WebSettings.LOAD_NO_CACHE);
        options.setTextZoom(100);
        options.setSupportZoom(false);
        options.setGeolocationEnabled(false);
        options.setMediaPlaybackRequiresUserGesture(false);
        view.setWebViewClient(new LocalPage());
        view.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage event) {
                if (event.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
                    String err = event.message();
                    if (err != null) Log.e(TAG, "WebView " + event.lineNumber() + " " + err.substring(0, Math.min(180, err.length())));
                }
                return true;
            }
        });
        view.addJavascriptInterface(new Bridge(), "Clocktower");
        view.loadUrl(INDEX);
        main.postDelayed(() -> {
            if (!loaded && view != null) failure("大厅加载超时，请检查系统 WebView 版本");
        }, 20000);
    }

    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN |
            View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE |
            View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
    @Override public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) immersive();
    }
    private void failure(String reason) {
        if (isDestroyed() || isFinishing()) return;
        loader.setVisibility(View.VISIBLE);
        loader.setText(reason + "\n\n轻触重新打开");
        loader.setOnClickListener(v -> recreate());
    }
    private static String mime(String path) {
        String ext = path.substring(path.lastIndexOf('.')+1);
        switch (ext) {
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "html": return "text/html";
            case "json": return "application/json";
            case "svg": return "image/svg+xml";
            case "jpg": case "jpeg": return "image/jpeg";
            case "png": return "image/png";
            case "webp": return "image/webp";
            case "glb": return "model/gltf-binary";
            default: return "application/octet-stream";
        }
    }
    private final class LocalPage extends WebViewClient {
        // Never pass a network request through to WebView. Only packaged assets run JS.
        @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest req) {
            Uri u = req.getUrl();
            String path = u.getEncodedPath();
            if ("https".equals(u.getScheme()) && HOST.equals(u.getEncodedAuthority()) &&
                    path != null && ASSET.matcher(path).matches() && "GET".equals(req.getMethod())) {
                try {
                    InputStream bytes = getAssets().open(path.substring(1), AssetManager.ACCESS_STREAMING);
                    String type = mime(path);
                    String enc = type.startsWith("text/") || type.endsWith("json") ? "UTF-8" : null;
                    return new WebResourceResponse(type, enc, 200, "OK",
                            Collections.singletonMap("Cache-Control","no-store"), bytes);
                } catch (IOException e) { Log.e(TAG, "Missing " + path); }
            }
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }
        @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest req) {
            String url = req.getUrl().toString();
            if (req.isForMainFrame() && req.hasGesture() &&
                 ("https://x.com/zhulin014".equals(url) ||
                  "https://www.xiaohongshu.com/user/profile/5ca0cb8a00000000160214f5".equals(url))) {
                try { startActivity(new Intent(Intent.ACTION_VIEW, req.getUrl())); }
                catch (ActivityNotFoundException ignored) {}
            }
            return true;
        }
        @Override public void onReceivedError(WebView w, WebResourceRequest req, WebResourceError e) {
            if (req.isForMainFrame()) failure("无法读取内置游戏资源");
        }
        @Override public boolean onRenderProcessGone(WebView w, RenderProcessGoneDetail reason) {
            release();
            failure("图形进程已关闭");
            return true;
        }
    }
    private static boolean knownKey(String key) {
        return "settings".equals(key) || "player".equals(key) || "host".equals(key);
    }

    private final class Bridge {
        @JavascriptInterface public String seed() {
            JSONObject obj = new JSONObject();
            try {
                obj.put("suggested", suggested);
                for (String key : new String[]{"settings","player","host"})
                    obj.put(key, prefs.getString(key, null));
            } catch (JSONException ignored) {}
            return obj.toString();
        }
        @JavascriptInterface public void postMessage(String raw) {
            if (raw == null || raw.length() > 16384) return;
            try {
                JSONObject event = new JSONObject(raw);
                main.post(() -> { if (view != null) handle(event); });
            } catch (JSONException ignored) {}
        }
    }
    private void handle(JSONObject e) {
        switch (e.optString("op")) {
            case "connect": case "connectPublic": case "send": case "disconnect":
                rooms.handle(e); break;
            case "save":
                String key = e.optString("key"), data = e.optString("json");
                if (knownKey(key) && data.length() < 4096) prefs.edit().putString(key,data).apply();
                break;
            case "report":
                String phase = e.optString("phase");
                if ("lobby".equals(phase)) {
                    loaded = true;
                    loader.setVisibility(View.GONE);
                }
                if (phase.matches("lobby|loading|entered|rendered|live|result|loadFailed|modelFailed|scriptError|rejection|contextLost"))
                    Log.i(TAG,phase + " " + e.optString("detail"));
                break;
            case "copy":
                String invitation = e.optString("value");
                if (!invitation.isEmpty() && invitation.length() < 300)
                    getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("钟楼行动",invitation));
                break;
            case "tap": view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP); break;
            case "scan":
                if (!scanning) {
                    scanning = true;
                    startActivityForResult(new Intent(this,ScanActivity.class), SCAN);
                }
                break;
        }
    }

    private void deliver(JSONObject m) {
        if (view != null) view.evaluateJavascript("window.clockReceive && window.clockReceive("+ m +")", null);
    }
    private void signal(String op) {
        try { deliver(new JSONObject().put("op",op)); } catch (JSONException ignored) {}
    }
    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code,result,data);
        if (code != SCAN) return;
        scanning = false;
        try {
            JSONObject event = new JSONObject().put("op","scan");
            if (data != null && result == RESULT_OK) event.put("value",data.getStringExtra("value"));
            else if (data != null) event.put("error",data.getStringExtra("error"));
            deliver(event);
        } catch (JSONException ignored) {}
    }
    @Override public void onBackPressed() {
        if (!loaded || view == null) { finish(); return; }
        view.evaluateJavascript("!!(window.clockBack && window.clockBack())", handled -> {
            if (!"true".equals(handled) && !isDestroyed()) moveTaskToBack(true);
        });
    }
    @Override protected void onPause() {
        if (view != null) { signal("inactive"); view.onPause(); }
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        if (view != null) { view.onResume(); signal("active"); }
    }
    private void release() {
        if (rooms != null) { rooms.destroy(); rooms = null; }
        if (view != null) {
            WebView old = view;
            view = null;
            root.removeView(old);
            old.destroy();
        }
        main.removeCallbacksAndMessages(null);
    }
    @Override protected void onDestroy() {
        release();
        super.onDestroy();
    }
}
