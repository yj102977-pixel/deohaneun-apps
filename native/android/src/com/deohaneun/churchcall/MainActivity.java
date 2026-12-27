package com.deohaneun.churchcall;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {
    private static final String APP_URL = "https://yj102977-pixel.github.io/deohaneun-apps/call/";
    private static final String PREFS = "churchcall_prefs";
    private WebView webView;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window win = getWindow();
        if (win != null) {
            win.setStatusBarColor(Color.parseColor("#051c12"));
            win.setNavigationBarColor(Color.parseColor("#04120c"));
        }

        if (Build.VERSION.SDK_INT >= 33) {
            if (checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 101);
            }
        }

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#04120c"));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setAllowFileAccess(false);

        webView.addJavascriptInterface(new NativeBridge(), "ChurchCallAndroid");
        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && "yj102977-pixel.github.io".equalsIgnoreCase(uri.getHost())) {
                    return false;
                }
                if (uri != null) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                        return true;
                    } catch (Exception ignored) {}
                }
                return false;
            }
        });

        setContentView(webView);
        webView.loadUrl(APP_URL);

        // Resume Staff background listener if previously configured as staff
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        if ("staff".equals(prefs.getString("role", ""))) {
            startWatchService(
                prefs.getString("roomKey", "churchcall-1xxiq6qpjoimr"),
                prefs.getString("deviceId", "android-staff")
            );
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (webView != null) {
            webView.evaluateJavascript("window.dispatchEvent(new Event('online'));", null);
        }
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && webView != null && webView.canGoBack()) {
            webView.goBack();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    private void startWatchService(String roomKey, String deviceId) {
        try {
            Intent svc = new Intent(this, CallWatchService.class);
            svc.putExtra("roomKey", roomKey);
            svc.putExtra("deviceId", deviceId);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(svc);
            } else {
                startService(svc);
            }
        } catch (Exception ignored) {}
    }

    private void stopWatchService() {
        try {
            stopService(new Intent(this, CallWatchService.class));
        } catch (Exception ignored) {}
    }

    public class NativeBridge {
        @JavascriptInterface
        public void syncConfig(String role, String roomKey, String deviceId) {
            SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
            prefs.edit()
                .putString("role", role != null ? role : "")
                .putString("roomKey", roomKey != null && !roomKey.isEmpty() ? roomKey : "churchcall-1xxiq6qpjoimr")
                .putString("deviceId", deviceId != null && !deviceId.isEmpty() ? deviceId : "android-staff")
                .apply();

            if ("staff".equals(role)) {
                startWatchService(
                    roomKey != null && !roomKey.isEmpty() ? roomKey : "churchcall-1xxiq6qpjoimr",
                    deviceId != null && !deviceId.isEmpty() ? deviceId : "android-staff"
                );
            } else {
                stopWatchService();
            }
        }
    }
}
