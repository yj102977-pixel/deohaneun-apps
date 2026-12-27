package com.deohaneun.churchcall;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.HashSet;
import java.util.Set;

/**
 * Native Android Background Service for Staff Phones (v2 — VibratorManager + Fresh Vibration Channel).
 */
public class CallWatchService extends Service {
    private static final String WORKER_URL = "https://churchcall-push.yj102977.workers.dev";
    private static final String CH_BG = "churchcall_bg_status";
    private static final String CH_ALERT = "churchcall_live_alert_v2";

    private volatile boolean running = false;
    private volatile String roomKey = "churchcall-1xxiq6qpjoimr";
    private volatile String deviceId = "android-staff";
    private Thread pollThread;
    private final Set<String> seenIds = new HashSet<>();
    private boolean initialized = false;

    @Override
    public void onCreate() {
        super.onCreate();
        createChannels();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null) {
            String rk = intent.getStringExtra("roomKey");
            String dev = intent.getStringExtra("deviceId");
            if (rk != null && !rk.isEmpty() && !rk.equals(roomKey)) {
                roomKey = rk;
                seenIds.clear();
                initialized = false;
            }
            if (dev != null && !dev.isEmpty()) deviceId = dev;
        }

        Notification fg = buildForegroundNotification();
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                startForeground(1001, fg, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            } else {
                startForeground(1001, fg);
            }
        } catch (Exception ignored) {}

        if (!running) {
            running = true;
            pollThread = new Thread(this::pollLoop, "ChurchCallWatcher");
            pollThread.start();
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        if (pollThread != null) pollThread.interrupt();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void createChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm == null) return;

        NotificationChannel bg = new NotificationChannel(
            CH_BG, "실시간 호출 수신 대기", NotificationManager.IMPORTANCE_LOW
        );
        bg.setDescription("화면이 꺼져도 목사님 호출을 즉시 수신합니다.");
        nm.createNotificationChannel(bg);

        NotificationChannel alert = new NotificationChannel(
            CH_ALERT, "목사님 실시간 호출 알림 (진동)", NotificationManager.IMPORTANCE_HIGH
        );
        alert.setDescription("목사님 호출 시 잠금화면 팝업과 강한 진동·알림음을 울립니다.");
        alert.enableVibration(true);
        alert.setVibrationPattern(new long[]{0, 320, 120, 320, 120, 480});
        alert.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION_COMMUNICATION_INSTANT)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        alert.setSound(soundUri, attrs);
        nm.createNotificationChannel(alert);
    }

    private Notification buildForegroundNotification() {
        Intent open = new Intent(this, MainActivity.class);
        PendingIntent pi = PendingIntent.getActivity(
            this, 0, open,
            Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT : PendingIntent.FLAG_UPDATE_CURRENT
        );
        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, CH_BG)
            : new Notification.Builder(this);
        return b.setContentTitle("더하는교회호출 · 실시간 수신 대기 중")
            .setContentText("화면이 꺼져도 목사님 호출을 진동·알림으로 즉시 받습니다.")
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentIntent(pi)
            .setOngoing(true)
            .build();
    }

    private void pollLoop() {
        while (running) {
            try {
                String urlStr = WORKER_URL + "/room/state?roomKey=" + URLEncoder.encode(roomKey, "UTF-8")
                    + "&role=staff&deviceId=" + URLEncoder.encode(deviceId + "-native", "UTF-8");
                HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
                conn.setConnectTimeout(5000);
                conn.setReadTimeout(5000);
                conn.setRequestProperty("User-Agent", "Mozilla/5.0 ChurchCallAndroid/1.1");
                if (conn.getResponseCode() == 200) {
                    BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), "UTF-8"));
                    StringBuilder sb = new StringBuilder();
                    String line;
                    while ((line = br.readLine()) != null) sb.append(line);
                    br.close();

                    JSONObject json = new JSONObject(sb.toString());
                    JSONArray alerts = json.optJSONArray("alerts");
                    if (alerts != null) {
                        for (int i = 0; i < alerts.length(); i++) {
                            JSONObject a = alerts.getJSONObject(i);
                            String id = a.optString("id", "");
                            String status = a.optString("status", "");
                            if ("waiting".equals(status) && !id.isEmpty() && !seenIds.contains(id)) {
                                seenIds.add(id);
                                if (initialized) {
                                    fireHighPriorityCallAlert(
                                        a.optString("emoji", "🔔"),
                                        a.optString("title", "목사님 호출"),
                                        a.optString("note", a.optString("subtitle", "지금 확인해 주세요.")),
                                        a.optBoolean("isUrgent", false),
                                        id
                                    );
                                }
                            }
                        }
                        initialized = true;
                    }
                }
                conn.disconnect();
            } catch (Exception ignored) {}

            try {
                Thread.sleep(3000);
            } catch (InterruptedException e) {
                break;
            }
        }
    }

    private void fireHighPriorityCallAlert(String emoji, String title, String detail, boolean urgent, String callId) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm == null) return;

        Intent open = new Intent(this, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(
            this, callId.hashCode(), open,
            Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT : PendingIntent.FLAG_UPDATE_CURRENT
        );

        String head = (urgent ? "🚨 [긴급] " : "") + "더하는교회호출 · " + emoji + " " + title;
        String body = (detail != null && !detail.isEmpty()) ? ("목사님 호출 — " + detail) : "목사님 호출이 도착했습니다.";

        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, CH_ALERT)
            : new Notification.Builder(this);
        b.setContentTitle(head)
            .setContentText(body)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentIntent(pi)
            .setAutoCancel(true)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setCategory(Notification.CATEGORY_CALL)
            .setPriority(Notification.PRIORITY_MAX);

        nm.notify(2000 + (Math.abs(callId.hashCode()) % 500), b.build());

        try {
            Vibrator vib = null;
            if (Build.VERSION.SDK_INT >= 31) {
                VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                if (vm != null) vib = vm.getDefaultVibrator();
            }
            if (vib == null) {
                vib = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (vib != null && vib.hasVibrator()) {
                long[] pat = urgent ? new long[]{0, 320, 120, 320, 120, 480} : new long[]{0, 260, 110, 300};
                VibrationEffect eff = VibrationEffect.createWaveform(pat, -1);
                if (Build.VERSION.SDK_INT >= 33) {
                    VibrationAttributes attrs = new VibrationAttributes.Builder()
                        .setUsage(VibrationAttributes.USAGE_COMMUNICATION_REQUEST)
                        .build();
                    vib.vibrate(eff, attrs);
                } else if (Build.VERSION.SDK_INT >= 26) {
                    AudioAttributes aa = new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_NOTIFICATION_COMMUNICATION_INSTANT)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build();
                    vib.vibrate(eff, aa);
                } else {
                    vib.vibrate(pat, -1);
                }
            }
        } catch (Exception ignored) {}
    }
}
