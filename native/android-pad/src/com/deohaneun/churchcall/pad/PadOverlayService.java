package com.deohaneun.churchcall.pad;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.animation.AccelerateInterpolator;
import android.view.animation.OvershootInterpolator;
import android.widget.GridLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * True Android OS-Level System-Wide Floating Overlay Service
 * - Floats a draggable emerald Liquid Glass "🌿 호출" handle on the right edge OVER ANY APP
 *   (Samsung Notes, Adobe Acrobat PDF, Hancom Docs, Bible App, Chrome, etc.)
 * - Syncs Pastor's custom buttons & Staff ack status live from Cloudflare ChurchCallRoom!
 */
public class PadOverlayService extends Service {
    public static volatile boolean isRunning = false;

    private static final String WORKER_HTTP = "https://churchcall-push.yj102977.workers.dev";
    private static final String CHANNEL_ID = "deohaneun_pad_overlay_ch";
    private static final String PREFS = "churchcall_pad_prefs";
    private static final String ACTION_STOP = "com.deohaneun.churchcall.pad.STOP_OVERLAY";

    private WindowManager wm;
    private View handleView;
    private WindowManager.LayoutParams handleParams;
    private View panelView;
    private WindowManager.LayoutParams panelParams;
    private boolean panelVisible = false;

    private TextView handleStatusText;
    private TextView panelStatusText;
    private GridLayout buttonsGrid;

    private String roomKey = "";
    private String roomCode = "더하는교회-7070";
    private final List<CallBtn> buttons = new ArrayList<>();
    private int staffCount = 0;
    private String activeCallSummary = "";

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService netExec = Executors.newSingleThreadExecutor();
    private final Runnable pollRunnable = new Runnable() {
        @Override
        public void run() {
            if (!isRunning) return;
            fetchRoomStateAsync();
            mainHandler.postDelayed(this, 8000);
        }
    };

    private static class CallBtn {
        String id, label, subtitle, emoji, color;
        boolean isUrgent;
        CallBtn(String id, String label, String subtitle, String emoji, String color, boolean isUrgent) {
            this.id = id;
            this.label = label;
            this.subtitle = subtitle;
            this.emoji = emoji;
            this.color = color;
            this.isUrgent = isUrgent;
        }
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        isRunning = true;
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        loadDefaultButtons();
        startForegroundNotification();
        createHandleOverlay();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        SharedPreferences sp = getSharedPreferences(PREFS, MODE_PRIVATE);
        if (intent != null && intent.hasExtra("roomKey")) {
            roomKey = intent.getStringExtra("roomKey");
            roomCode = intent.getStringExtra("roomCode");
        } else {
            roomKey = sp.getString("roomKey", "");
            roomCode = sp.getString("roomCode", "더하는교회-7070");
        }
        if (roomKey == null || roomKey.isEmpty()) {
            roomKey = deriveRoomKey(roomCode);
        }
        mainHandler.removeCallbacks(pollRunnable);
        mainHandler.post(pollRunnable);
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        isRunning = false;
        mainHandler.removeCallbacks(pollRunnable);
        hidePanel();
        if (handleView != null && wm != null) {
            try { wm.removeView(handleView); } catch (Exception ignored) {}
            handleView = null;
        }
        netExec.shutdownNow();
        super.onDestroy();
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private void loadDefaultButtons() {
        buttons.clear();
        buttons.add(new CallBtn("btn-ac-on", "에어컨 켜기", "냉방 가동", "❄️", "cyan", false));
        buttons.add(new CallBtn("btn-ac-off", "에어컨 끄기", "냉방 종료", "🌬️", "blue", false));
        buttons.add(new CallBtn("btn-water", "물 부탁해요", "생수·따뜻한 물", "💧", "mint", false));
        buttons.add(new CallBtn("btn-light", "조명 조절", "본당·강대상", "💡", "amber", false));
        buttons.add(new CallBtn("btn-mic-up", "마이크 볼륨 업", "소리 크게", "🔊", "violet", true));
        buttons.add(new CallBtn("btn-mic-down", "마이크 볼륨 다운", "소리 작게", "🔉", "violet", true));
        buttons.add(new CallBtn("btn-mic", "마이크 확인", "음향 체크", "🎤", "blue", true));
        buttons.add(new CallBtn("btn-heater", "히터 켜기", "난방 가동", "🔥", "rose", false));
        buttons.add(new CallBtn("btn-slide", "화면·자막 확인", "방송실", "📺", "mint", false));
        buttons.add(new CallBtn("btn-visit", "잠깐 들어와 주세요", "목사실", "🚪", "rose", true));
    }

    private static String deriveRoomKey(String code) {
        String clean = (code == null || code.trim().isEmpty() ? "더하는교회-7070" : code.trim()).toLowerCase(Locale.ROOT);
        long h1 = 2166136261L;
        long h2 = 33554467L;
        for (int i = 0; i < clean.length(); i++) {
            int c = clean.charAt(i);
            h1 = ((h1 ^ c) * 16777619L) & 0xFFFFFFFFL;
            h2 = ((h2 ^ (c + i * 31)) * 2246822519L) & 0xFFFFFFFFL;
        }
        return "churchcall-" + Long.toString(h1, 36) + Long.toString(h2, 36);
    }

    private void startForegroundNotification() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm != null) {
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID,
                "더하는교회호출 패드 오버레이",
                NotificationManager.IMPORTANCE_LOW
            );
            nm.createNotificationChannel(ch);
        }
        Intent openIntent = new Intent(this, MainActivity.class);
        PendingIntent openPi = PendingIntent.getActivity(this, 0, openIntent, PendingIntent.FLAG_IMMUTABLE);

        Intent stopIntent = new Intent(this, PadOverlayService.class);
        stopIntent.setAction(ACTION_STOP);
        PendingIntent stopPi = PendingIntent.getService(this, 1, stopIntent, PendingIntent.FLAG_IMMUTABLE);

        Notification.Builder nb = Build.VERSION.SDK_INT >= 26
            ? new Notification.Builder(this, CHANNEL_ID)
            : new Notification.Builder(this);

        Notification notif = nb
            .setContentTitle("🌿 더하는교회호출 패드 오버레이 실행 중")
            .setContentText("PDF·노트 화면 우측의 초록색 [호출] 버튼으로 바로 호출할 수 있습니다.")
            .setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentIntent(openPi)
            .addAction(new Notification.Action.Builder((Icon) null, "오버레이 끄기", stopPi).build())
            .setOngoing(true)
            .build();

        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(7701, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(7701, notif);
        }
    }

    private GradientDrawable roundedBox(int fillArgb, int strokeArgb, int radiusDp, int strokeDp) {
        GradientDrawable gd = new GradientDrawable();
        gd.setShape(GradientDrawable.RECTANGLE);
        gd.setColor(fillArgb);
        gd.setCornerRadius(dp(radiusDp));
        if (strokeDp > 0) gd.setStroke(dp(strokeDp), strokeArgb);
        return gd;
    }

    private void createHandleOverlay() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setPadding(dp(11), dp(12), dp(11), dp(12));
        box.setBackground(roundedBox(Color.parseColor("#E6059669"), Color.parseColor("#CCAAFFD8"), 22, 2));
        box.setElevation(dp(10));

        TextView iconTv = new TextView(this);
        iconTv.setText("🌿");
        iconTv.setTextSize(20);
        iconTv.setGravity(Gravity.CENTER);

        TextView labelTv = new TextView(this);
        labelTv.setText("호출");
        labelTv.setTextColor(Color.WHITE);
        labelTv.setTextSize(13);
        labelTv.setTypeface(null, Typeface.BOLD);
        labelTv.setGravity(Gravity.CENTER);

        handleStatusText = new TextView(this);
        handleStatusText.setTextColor(Color.parseColor("#0F172A"));
        handleStatusText.setTextSize(10);
        handleStatusText.setTypeface(null, Typeface.BOLD);
        handleStatusText.setGravity(Gravity.CENTER);
        handleStatusText.setPadding(dp(6), dp(2), dp(6), dp(2));
        handleStatusText.setBackground(roundedBox(Color.parseColor("#FEF08A"), 0, 10, 0));
        handleStatusText.setVisibility(View.GONE);

        box.addView(iconTv);
        box.addView(labelTv);
        box.addView(handleStatusText);

        int overlayType = Build.VERSION.SDK_INT >= 26
            ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            : WindowManager.LayoutParams.TYPE_PHONE;

        handleParams = new WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            overlayType,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        );
        handleParams.gravity = Gravity.TOP | Gravity.END;
        handleParams.x = dp(10);
        handleParams.y = dp(240);

        // Free 2D drag anywhere on screen + Moti spring squash/rebound on press!
        box.setOnTouchListener(new View.OnTouchListener() {
            private int startX, startY;
            private float touchX, touchY;
            private boolean dragged;

            @Override
            public boolean onTouch(View v, MotionEvent event) {
                switch (event.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        startX = handleParams.x;
                        startY = handleParams.y;
                        touchX = event.getRawX();
                        touchY = event.getRawY();
                        dragged = false;
                        v.animate().scaleX(0.91f).scaleY(0.91f).setDuration(85).start();
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        int dx = Math.round(touchX - event.getRawX()); // END gravity -> inverted X
                        int dy = Math.round(event.getRawY() - touchY);
                        if (Math.hypot(dx, dy) > dp(8)) dragged = true;
                        if (dragged) {
                            handleParams.x = Math.max(dp(6), startX + dx);
                            handleParams.y = Math.max(dp(44), startY + dy);
                            try { wm.updateViewLayout(handleView, handleParams); } catch (Exception ignored) {}
                        }
                        return true;
                    case MotionEvent.ACTION_UP:
                    case MotionEvent.ACTION_CANCEL:
                        v.animate().scaleX(1f).scaleY(1f).setDuration(300)
                            .setInterpolator(new OvershootInterpolator(1.7f)).start();
                        if (!dragged && event.getAction() == MotionEvent.ACTION_UP) {
                            togglePanel();
                        }
                        return true;
                }
                return false;
            }
        });

        handleView = box;
        handleView.setAlpha(0f);
        handleView.setScaleX(0.55f);
        handleView.setScaleY(0.55f);
        wm.addView(handleView, handleParams);
        handleView.animate()
            .alpha(1f).scaleX(1f).scaleY(1f)
            .setDuration(420)
            .setInterpolator(new OvershootInterpolator(1.55f))
            .start();
    }

    private void togglePanel() {
        if (panelVisible) hidePanel();
        else showPanel();
    }

    private void showPanel() {
        if (panelVisible) return;
        fetchRoomStateAsync();

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(14), dp(14), dp(14), dp(14));
        root.setBackground(roundedBox(Color.parseColor("#EB062218"), Color.parseColor("#996EE7B7"), 24, 2));
        root.setElevation(dp(16));

        // Header row
        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);

        LinearLayout titleCol = new LinearLayout(this);
        titleCol.setOrientation(LinearLayout.VERTICAL);
        LinearLayout.LayoutParams tLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        titleCol.setLayoutParams(tLp);

        TextView titleTv = new TextView(this);
        titleTv.setText("🌿 목사님 호출 (실시간 연동)");
        titleTv.setTextColor(Color.WHITE);
        titleTv.setTextSize(15);
        titleTv.setTypeface(null, Typeface.BOLD);

        panelStatusText = new TextView(this);
        panelStatusText.setTextColor(Color.parseColor("#A7F3D0"));
        panelStatusText.setTextSize(11.5f);
        updateStatusLabels();

        titleCol.addView(titleTv);
        titleCol.addView(panelStatusText);

        TextView closeBtn = new TextView(this);
        closeBtn.setText("✕");
        closeBtn.setTextColor(Color.WHITE);
        closeBtn.setTextSize(16);
        closeBtn.setTypeface(null, Typeface.BOLD);
        closeBtn.setGravity(Gravity.CENTER);
        closeBtn.setPadding(dp(11), dp(6), dp(11), dp(6));
        closeBtn.setBackground(roundedBox(Color.parseColor("#33FFFFFF"), 0, 12, 0));
        closeBtn.setOnClickListener(v -> hidePanel());

        head.addView(titleCol);
        head.addView(closeBtn);
        root.addView(head);

        // Scrollable 2-Column Buttons Grid
        ScrollView sv = new ScrollView(this);
        LinearLayout.LayoutParams svLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            dp(370)
        );
        svLp.topMargin = dp(10);
        sv.setLayoutParams(svLp);

        buttonsGrid = new GridLayout(this);
        buttonsGrid.setColumnCount(2);
        sv.addView(buttonsGrid);
        root.addView(sv);

        rebuildPanelButtons();

        // Bottom Utility Row
        LinearLayout foot = new LinearLayout(this);
        foot.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams fLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        fLp.topMargin = dp(10);
        foot.setLayoutParams(fLp);

        TextView openAppBtn = new TextView(this);
        openAppBtn.setText("⚙️ 패드 설정 열기");
        openAppBtn.setTextColor(Color.parseColor("#D1FAE5"));
        openAppBtn.setTextSize(12);
        openAppBtn.setTypeface(null, Typeface.BOLD);
        openAppBtn.setGravity(Gravity.CENTER);
        openAppBtn.setPadding(dp(10), dp(8), dp(10), dp(8));
        openAppBtn.setBackground(roundedBox(Color.parseColor("#26FFFFFF"), 0, 12, 0));
        LinearLayout.LayoutParams b1Lp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        b1Lp.rightMargin = dp(6);
        openAppBtn.setLayoutParams(b1Lp);
        openAppBtn.setOnClickListener(v -> {
            hidePanel();
            Intent i = new Intent(this, MainActivity.class);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        });

        TextView stopOverlayBtn = new TextView(this);
        stopOverlayBtn.setText("오버레이 숨기기");
        stopOverlayBtn.setTextColor(Color.parseColor("#FDA4AF"));
        stopOverlayBtn.setTextSize(12);
        stopOverlayBtn.setTypeface(null, Typeface.BOLD);
        stopOverlayBtn.setGravity(Gravity.CENTER);
        stopOverlayBtn.setPadding(dp(10), dp(8), dp(10), dp(8));
        stopOverlayBtn.setBackground(roundedBox(Color.parseColor("#33F43F5E"), 0, 12, 0));
        stopOverlayBtn.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        stopOverlayBtn.setOnClickListener(v -> stopSelf());

        foot.addView(openAppBtn);
        foot.addView(stopOverlayBtn);
        root.addView(foot);

        int overlayType = Build.VERSION.SDK_INT >= 26
            ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            : WindowManager.LayoutParams.TYPE_PHONE;

        panelParams = new WindowManager.LayoutParams(
            dp(336),
            WindowManager.LayoutParams.WRAP_CONTENT,
            overlayType,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH,
            PixelFormat.TRANSLUCENT
        );
        panelParams.gravity = Gravity.CENTER_VERTICAL | Gravity.END;
        panelParams.x = dp(12);

        root.setOnTouchListener((v, ev) -> {
            if (ev.getAction() == MotionEvent.ACTION_OUTSIDE) {
                hidePanel();
                return true;
            }
            return false;
        });

        panelView = root;
        panelView.setAlpha(0f);
        panelView.setTranslationX(dp(72));
        panelView.setScaleX(0.91f);
        panelView.setScaleY(0.91f);
        wm.addView(panelView, panelParams);
        panelVisible = true;
        panelView.animate()
            .alpha(1f).translationX(0f).scaleX(1f).scaleY(1f)
            .setDuration(360)
            .setInterpolator(new OvershootInterpolator(1.25f))
            .start();
    }

    private void hidePanel() {
        if (panelView == null || wm == null) {
            panelVisible = false;
            return;
        }
        final View closingView = panelView;
        panelView = null;
        buttonsGrid = null;
        panelStatusText = null;
        panelVisible = false;

        closingView.animate()
            .alpha(0f)
            .translationX(dp(58))
            .scaleX(0.93f)
            .scaleY(0.93f)
            .setDuration(180)
            .setInterpolator(new AccelerateInterpolator(1.3f))
            .withEndAction(() -> {
                try { wm.removeView(closingView); } catch (Exception ignored) {}
            })
            .start();
    }

    private int colorForTile(String colorKey) {
        if ("cyan".equals(colorKey)) return Color.parseColor("#5514B8A6");
        if ("blue".equals(colorKey)) return Color.parseColor("#550EA5E9");
        if ("amber".equals(colorKey)) return Color.parseColor("#55F59E0B");
        if ("violet".equals(colorKey)) return Color.parseColor("#558B5CF6");
        if ("rose".equals(colorKey)) return Color.parseColor("#66F43F5E");
        return Color.parseColor("#5510B981");
    }

    private void rebuildPanelButtons() {
        if (buttonsGrid == null) return;
        buttonsGrid.removeAllViews();
        int tileW = dp(148);
        for (CallBtn b : buttons) {
            LinearLayout tile = new LinearLayout(this);
            tile.setOrientation(LinearLayout.VERTICAL);
            tile.setPadding(dp(11), dp(11), dp(11), dp(11));
            tile.setBackground(roundedBox(colorForTile(b.color), Color.parseColor("#66A7F3D0"), 16, 1));

            GridLayout.LayoutParams glp = new GridLayout.LayoutParams();
            glp.width = tileW;
            glp.setMargins(dp(4), dp(4), dp(4), dp(4));
            tile.setLayoutParams(glp);

            TextView emo = new TextView(this);
            emo.setText((b.emoji != null ? b.emoji : "🔔") + (b.isUrgent ? " 🚨" : ""));
            emo.setTextSize(19);

            TextView lbl = new TextView(this);
            lbl.setText(b.label);
            lbl.setTextColor(Color.WHITE);
            lbl.setTextSize(13.5f);
            lbl.setTypeface(null, Typeface.BOLD);

            tile.addView(emo);
            tile.addView(lbl);

            if (b.subtitle != null && !b.subtitle.isEmpty()) {
                TextView sub = new TextView(this);
                sub.setText(b.subtitle);
                sub.setTextColor(Color.parseColor("#CCECFDF5"));
                sub.setTextSize(10.5f);
                tile.addView(sub);
            }

            tile.setOnTouchListener((v, ev) -> {
                if (ev.getAction() == MotionEvent.ACTION_DOWN) {
                    v.animate().scaleX(0.92f).scaleY(0.92f).setDuration(80).start();
                } else if (ev.getAction() == MotionEvent.ACTION_UP || ev.getAction() == MotionEvent.ACTION_CANCEL) {
                    v.animate().scaleX(1f).scaleY(1f).setDuration(280)
                        .setInterpolator(new OvershootInterpolator(1.6f)).start();
                }
                return false;
            });
            tile.setOnClickListener(v -> sendCallAsync(b));
            tile.setAlpha(0f);
            tile.setTranslationY(dp(14));
            tile.setScaleX(0.92f);
            tile.setScaleY(0.92f);
            int idx = buttonsGrid.getChildCount();
            buttonsGrid.addView(tile);
            tile.animate()
                .alpha(1f).translationY(0f).scaleX(1f).scaleY(1f)
                .setStartDelay(Math.min(260, idx * 24L))
                .setDuration(320)
                .setInterpolator(new OvershootInterpolator(1.25f))
                .start();
        }
    }

    private void updateStatusLabels() {
        if (handleStatusText != null) {
            if (activeCallSummary != null && !activeCallSummary.isEmpty()) {
                handleStatusText.setText(activeCallSummary);
                handleStatusText.setVisibility(View.VISIBLE);
            } else {
                handleStatusText.setVisibility(View.GONE);
            }
        }
        if (panelStatusText != null) {
            String base = staffCount > 0
                ? ("🟢 직원 " + staffCount + "명 실시간 연결 · 방 " + roomCode)
                : ("📡 방 " + roomCode + " · 푸시 대기 중");
            if (activeCallSummary != null && !activeCallSummary.isEmpty()) {
                base += " · " + activeCallSummary;
            }
            panelStatusText.setText(base);
        }
    }

    private void fetchRoomStateAsync() {
        netExec.execute(() -> {
            HttpURLConnection conn = null;
            try {
                String urlStr = WORKER_HTTP + "/room/state?roomKey=" + URLEncoder.encode(roomKey, "UTF-8") + "&role=pastor";
                conn = (HttpURLConnection) new URL(urlStr).openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(6000);
                conn.setReadTimeout(6000);
                conn.setRequestProperty("User-Agent", "Mozilla/5.0");
                if (conn.getResponseCode() != 200) return;

                BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8));
                StringBuilder sb = new StringBuilder();
                String line;
                while ((line = br.readLine()) != null) sb.append(line);
                br.close();

                JSONObject json = new JSONObject(sb.toString());
                if (!json.optBoolean("ok", false)) return;

                int nextStaff = json.optInt("connectedStaffCount", 0);
                List<CallBtn> parsedBtns = new ArrayList<>();
                JSONArray arr = json.optJSONArray("buttons");
                if (arr != null && arr.length() > 0) {
                    for (int i = 0; i < arr.length(); i++) {
                        JSONObject o = arr.optJSONObject(i);
                        if (o == null) continue;
                        parsedBtns.add(new CallBtn(
                            o.optString("id", "btn-" + i),
                            o.optString("label", "호출"),
                            o.optString("subtitle", ""),
                            o.optString("emoji", "🔔"),
                            o.optString("color", "mint"),
                            o.optBoolean("isUrgent", false)
                        ));
                    }
                }

                String nextSummary = "";
                JSONArray alerts = json.optJSONArray("alerts");
                if (alerts != null) {
                    int waitingCnt = 0;
                    String ackedBy = "";
                    for (int i = 0; i < alerts.length(); i++) {
                        JSONObject a = alerts.optJSONObject(i);
                        if (a == null) continue;
                        String st = a.optString("status", "");
                        if ("acknowledged".equals(st) && ackedBy.isEmpty()) {
                            ackedBy = a.optString("responderName", "확인됨");
                        } else if ("waiting".equals(st)) {
                            waitingCnt++;
                        }
                    }
                    if (!ackedBy.isEmpty()) nextSummary = "✋ " + ackedBy;
                    else if (waitingCnt > 0) nextSummary = "⏳ 대기 " + waitingCnt;
                }

                final String finalSummary = nextSummary;
                mainHandler.post(() -> {
                    staffCount = nextStaff;
                    activeCallSummary = finalSummary;
                    if (!parsedBtns.isEmpty()) {
                        buttons.clear();
                        buttons.addAll(parsedBtns);
                        rebuildPanelButtons();
                    }
                    updateStatusLabels();
                });
            } catch (Exception ignored) {
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    private void sendCallAsync(CallBtn btn) {
        try {
            Vibrator vib = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (vib != null) {
                if (Build.VERSION.SDK_INT >= 26) {
                    vib.vibrate(VibrationEffect.createOneShot(38, VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    vib.vibrate(38);
                }
            }
        } catch (Exception ignored) {}

        hidePanel();

        netExec.execute(() -> {
            HttpURLConnection conn = null;
            try {
                SimpleDateFormat iso = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
                iso.setTimeZone(TimeZone.getTimeZone("UTC"));
                String nowIso = iso.format(new Date());

                JSONObject alert = new JSONObject();
                alert.put("id", "call-" + UUID.randomUUID().toString().substring(0, 10));
                alert.put("buttonID", btn.id);
                alert.put("title", btn.label);
                alert.put("subtitle", btn.subtitle);
                alert.put("emoji", btn.emoji);
                alert.put("color", btn.color);
                alert.put("isUrgent", btn.isUrgent);
                alert.put("senderName", "목사님");
                alert.put("note", "");
                alert.put("createdAt", nowIso);
                alert.put("status", "waiting");

                JSONObject body = new JSONObject();
                body.put("roomKey", roomKey);
                body.put("alert", alert);
                body.put("pushTitle", (btn.isUrgent ? "🚨 [긴급] " : "") + "더하는교회호출 · " + btn.emoji + " " + btn.label);
                body.put("pushBody", "목사님 호출" + (btn.subtitle.isEmpty() ? "" : " (" + btn.subtitle + ")"));

                conn = (HttpURLConnection) new URL(WORKER_HTTP + "/room/call").openConnection();
                conn.setRequestMethod("POST");
                conn.setDoOutput(true);
                conn.setConnectTimeout(7000);
                conn.setReadTimeout(7000);
                conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                conn.setRequestProperty("User-Agent", "Mozilla/5.0");

                try (OutputStream os = conn.getOutputStream()) {
                    os.write(body.toString().getBytes(StandardCharsets.UTF_8));
                }

                int code = conn.getResponseCode();
                mainHandler.post(() -> {
                    if (code >= 200 && code < 300) {
                        activeCallSummary = "⏳ 대기 1";
                        updateStatusLabels();
                        Toast.makeText(PadOverlayService.this, btn.emoji + " [" + btn.label + "] 호출 전송됨!", Toast.LENGTH_SHORT).show();
                    } else {
                        Toast.makeText(PadOverlayService.this, "호출 전송 실패 (" + code + ")", Toast.LENGTH_SHORT).show();
                    }
                });
            } catch (Exception e) {
                mainHandler.post(() -> Toast.makeText(PadOverlayService.this, "네트워크 오류 — 연결을 확인해 주세요.", Toast.LENGTH_SHORT).show());
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }
}
