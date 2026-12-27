package com.deohaneun.churchcall.pad;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

public class MainActivity extends Activity {
    private static final String PAD_URL = "https://yj102977-pixel.github.io/deohaneun-apps/call-pad/";
    private static final String PREFS = "churchcall_pad_prefs";
    private static final int REQ_OVERLAY_PERM = 7001;
    private static final int REQ_FILE_CHOOSER = 7002;
    private static final int REQ_POST_NOTIF = 7003;

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private boolean pendingStartOverlayAfterPerm = false;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (Build.VERSION.SDK_INT >= 33) {
            if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_POST_NOTIF);
            }
        }

        webView = new WebView(this);
        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setAllowFileAccess(true);
        ws.setAllowContentAccess(true);
        ws.setDatabaseEnabled(true);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setCacheMode(WebSettings.LOAD_DEFAULT);

        webView.addJavascriptInterface(new PadJsBridge(), "ChurchCallPadAndroid");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String host = uri != null ? uri.getHost() : "";
                if (host != null && (host.endsWith("github.io") || host.endsWith("workers.dev"))) {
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

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("*/*");
                    intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/pdf", "image/*"});
                    intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                    startActivityForResult(Intent.createChooser(intent, "설교원고 PDF 또는 이미지 선택"), REQ_FILE_CHOOSER);
                    return true;
                } catch (Exception e) {
                    filePathCallback = null;
                    return false;
                }
            }
        });

        setContentView(webView);
        webView.loadUrl(PAD_URL);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (pendingStartOverlayAfterPerm && Settings.canDrawOverlays(this)) {
            pendingStartOverlayAfterPerm = false;
            startOverlayService();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_OVERLAY_PERM) {
            if (Settings.canDrawOverlays(this)) {
                pendingStartOverlayAfterPerm = false;
                startOverlayService();
            } else {
                Toast.makeText(this, "다른 앱 위에 표시 권한을 허용해야 오버레이가 뜹니다.", Toast.LENGTH_LONG).show();
            }
            return;
        }
        if (requestCode == REQ_FILE_CHOOSER && filePathCallback != null) {
            Uri[] results = null;
            if (resultCode == Activity.RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int cnt = data.getClipData().getItemCount();
                    results = new Uri[cnt];
                    for (int i = 0; i < cnt; i++) {
                        results[i] = data.getClipData().getItemAt(i).getUri();
                    }
                } else if (data.getData() != null) {
                    results = new Uri[]{data.getData()};
                }
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    private void startOverlayService() {
        SharedPreferences sp = getSharedPreferences(PREFS, MODE_PRIVATE);
        if (!"1".equals(sp.getString("unlocked", "0"))) {
            Toast.makeText(this, "먼저 목사님 비밀번호 인증을 완료해 주세요.", Toast.LENGTH_SHORT).show();
            return;
        }
        Intent svc = new Intent(this, PadOverlayService.class);
        svc.putExtra("roomKey", sp.getString("roomKey", ""));
        svc.putExtra("roomCode", sp.getString("roomCode", "더하는교회-7070"));
        if (Build.VERSION.SDK_INT >= 26) {
            startForegroundService(svc);
        } else {
            startService(svc);
        }
        Toast.makeText(this, "🌿 우측 오버레이 버튼이 켜졌습니다! 이제 PDF/노트 앱을 열어 사용하세요.", Toast.LENGTH_LONG).show();
    }

    private void stopOverlayService() {
        stopService(new Intent(this, PadOverlayService.class));
        Toast.makeText(this, "다른 앱 위 오버레이를 껐습니다.", Toast.LENGTH_SHORT).show();
    }

    private class PadJsBridge {
        @JavascriptInterface
        public void syncConfig(String roomKey, String roomCode, String unlockedFlag) {
            SharedPreferences sp = getSharedPreferences(PREFS, MODE_PRIVATE);
            sp.edit()
                .putString("roomKey", roomKey != null ? roomKey : "")
                .putString("roomCode", roomCode != null ? roomCode : "더하는교회-7070")
                .putString("unlocked", unlockedFlag != null ? unlockedFlag : "0")
                .apply();
            if ("1".equals(unlockedFlag) && PadOverlayService.isRunning) {
                runOnUiThread(() -> startOverlayService());
            }
        }

        @JavascriptInterface
        public boolean isOverlayRunning() {
            return PadOverlayService.isRunning;
        }

        @JavascriptInterface
        public void toggleSystemOverlay(String roomKey, String roomCode) {
            SharedPreferences sp = getSharedPreferences(PREFS, MODE_PRIVATE);
            sp.edit()
                .putString("roomKey", roomKey != null ? roomKey : "")
                .putString("roomCode", roomCode != null ? roomCode : "더하는교회-7070")
                .apply();

            runOnUiThread(() -> {
                if (PadOverlayService.isRunning) {
                    stopOverlayService();
                    return;
                }
                if (!Settings.canDrawOverlays(MainActivity.this)) {
                    pendingStartOverlayAfterPerm = true;
                    Toast.makeText(MainActivity.this, "'더하는교회호출 패드'의 [다른 앱 위에 표시] 권한을 허용해 주세요.", Toast.LENGTH_LONG).show();
                    Intent permIntent = new Intent(
                        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + getPackageName())
                    );
                    startActivityForResult(permIntent, REQ_OVERLAY_PERM);
                } else {
                    startOverlayService();
                }
            });
        }
    }
}
