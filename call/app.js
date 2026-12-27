/* ==========================================================================
   더하는교회호출 — Phone-First All-in-One Real-Time Pastor & Staff Controller
   3-Tab Liquid Glass Mobile App: [호출] · [현황·기록] · [설정·공유]
   ========================================================================== */

(() => {
  'use strict';

  const TABS = ['call', 'monitor', 'settings'];
  const EMOJIS = [
    '❄️', '🌬️', '💧', '☕', '🍵', '💡',
    '🔊', '🔉', '🎤', '🔥', '📺', '🚪',
    '🙏', '📖', '🎵', '🔔', '🚗', '📞',
    '🧴', '🧻', '🪑', '📋', '🔌', '📢'
  ];

  const DEFAULT_BUTTONS = [
    { id: 'btn-ac-on', label: '에어컨 켜기', subtitle: '냉방 가동 · 온도 낮춤', emoji: '❄️', color: 'cyan', isUrgent: false, sortOrder: 0 },
    { id: 'btn-ac-off', label: '에어컨 끄기', subtitle: '냉방 종료 · 추움', emoji: '🌬️', color: 'blue', isUrgent: false, sortOrder: 1 },
    { id: 'btn-water', label: '물 부탁해요', subtitle: '생수 · 따뜻한 물', emoji: '💧', color: 'mint', isUrgent: false, sortOrder: 2 },
    { id: 'btn-light', label: '조명 조절', subtitle: '본당 · 강대상 조명', emoji: '💡', color: 'amber', isUrgent: false, sortOrder: 3 },
    { id: 'btn-mic-up', label: '마이크 볼륨 업', subtitle: '마이크 소리 크게 · 방송실', emoji: '🔊', color: 'violet', isUrgent: true, sortOrder: 4 },
    { id: 'btn-mic-down', label: '마이크 볼륨 다운', subtitle: '마이크 소리 작게 · 하울링 방지', emoji: '🔉', color: 'violet', isUrgent: true, sortOrder: 5 },
    { id: 'btn-mic', label: '마이크 확인', subtitle: '음향 · 잡음/배터리 체크', emoji: '🎤', color: 'blue', isUrgent: true, sortOrder: 6 },
    { id: 'btn-heater', label: '히터 켜기', subtitle: '난방 가동 · 따뜻하게', emoji: '🔥', color: 'rose', isUrgent: false, sortOrder: 7 },
    { id: 'btn-slide', label: '화면·자막 확인', subtitle: '프로젝터 · 방송실', emoji: '📺', color: 'mint', isUrgent: false, sortOrder: 8 },
    { id: 'btn-visit', label: '잠깐 들어와 주세요', subtitle: '목사실 · 긴급 논의', emoji: '🚪', color: 'rose', isUrgent: true, sortOrder: 9 }
  ];

  const $ = (id) => document.getElementById(id);

  // Official Cloudflare Workers RFC 8291 + VAPID Web Push Server (Apple APNs + Google FCM)
  const PUSH_WORKER_URL = 'https://churchcall-push.yj102977.workers.dev';
  const VAPID_PUBLIC_KEY = 'BOcgS_T8FVQN3_3aB4rZAORbM7KmkWDnNoa_WM6LWoC9ctpJ9roHb08pD6F5Q2dlwKsQt-5MVAD7r9DK6Baijvo';

  let transportMode = 'cloud'; // 'local' | 'cloud'
  let role = '';               // '' | 'pastor' | 'staff'
  let activeTab = 'call';      // 'call' | 'monitor' | 'settings'
  let monitorFilter = 'all';   // 'all' | 'active' | 'done'
  let editButtonsMode = false;
  let editingButtonId = null;
  let selectedEmoji = '🔔';
  let selectedColor = 'mint';
  let soundEnabled = true;
  let audioUnlocked = false;
  let bgKeepAliveEnabled = safeStorageGet('churchcall_bg_keepalive') !== 'off';
  let bgKeepAliveRunning = false;
  let nativePushSubscribed = false;
  let nativePushProvider = '';
  let nativePushSubscriberCount = 0;
  let subscribedRoomKey = '';
  let keepAliveAudioEl = null;
  let keepAliveBlobUrl = null;
  let swRegistration = null;
  let lastCloudActivityTs = Date.now();
  let wakeLockSentinel = null;
  let sseSource = null;
  let cloudWs = null;
  let cloudWsConnected = false;
  let cloudPingTimer = null;
  let cloudFallbackPollTimer = null;
  let cloudReconnectTimer = null;
  let cloudReconnectAttempt = 0;
  let lastAppliedRev = -1;
  let seenWaitingAlertIds = new Set();
  let seenAckedAlertIds = new Set();
  let initialLoadCompleted = false;
  let bootCompleted = false;
  let audioCtx = null;
  let deferredInstallPrompt = null;

  let roomCode = (safeStorageGet('churchcall_room_code') || '더하는교회-7070').trim();
  let staffName = (safeStorageGet('churchcall_staff_name') || '').trim();
  let deviceId = (safeStorageGet('churchcall_device_id') || '').trim();
  if (!deviceId) {
    deviceId = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
      ? crypto.randomUUID()
      : `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    safeStorageSet('churchcall_device_id', deviceId);
  }

  let state = {
    churchName: '더하는교회호출',
    buttons: loadCachedButtons(),
    alerts: loadCachedAlerts(),
    connectedStaffCount: 0,
    serverHostLabel: ''
  };

  if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          swRegistration = reg;
          reg.update().catch(() => {});
          syncAppBadge();
          if (role === 'staff' && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            registerNativeWebPush(false);
          }
          updateAutoPushStatusUI();
        })
        .catch(() => {});
    });
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if ($('installPwaBtn')) $('installPwaBtn').style.display = 'inline-flex';
  });

  // ========================================================================
  // Utilities & Safe Storage
  // ========================================================================

  function safeStorageGet(k) {
    try { return typeof localStorage !== 'undefined' ? localStorage.getItem(k) : null; } catch { return null; }
  }
  function safeStorageSet(k, v) {
    try { if (typeof localStorage !== 'undefined') localStorage.setItem(k, v); } catch {}
  }

  function loadCachedButtons() {
    try {
      const raw = safeStorageGet('churchcall_buttons_v2');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) return parsed;
      }
    } catch {}
    return DEFAULT_BUTTONS.map((b) => ({ ...b }));
  }

  function saveCachedButtons() {
    safeStorageSet('churchcall_buttons_v2', JSON.stringify(state.buttons));
  }

  function getKstDateKey(input) {
    const ms = input ? (typeof input === 'number' ? input : new Date(input).getTime()) : Date.now();
    if (!Number.isFinite(ms)) return '';
    const kst = new Date(ms + 9 * 3600 * 1000);
    const y = kst.getUTCFullYear();
    const m = String(kst.getUTCMonth() + 1).padStart(2, '0');
    const d = String(kst.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function prunePreviousDayCompleted(alerts) {
    const todayKey = getKstDateKey(Date.now());
    return (alerts || []).filter((a) => {
      if (!a) return false;
      if (a.status === 'waiting' || a.status === 'acknowledged') return true;
      return getKstDateKey(a.completedAt || a.createdAt) === todayKey;
    });
  }

  function loadCachedAlerts() {
    try {
      const raw = safeStorageGet('churchcall_alerts_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return prunePreviousDayCompleted(parsed).slice(0, 60);
      }
    } catch {}
    return [];
  }

  function saveCachedAlerts() {
    safeStorageSet('churchcall_alerts_v1', JSON.stringify(state.alerts.slice(0, 60)));
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function makeUID(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function formatRelativeTime(iso) {
    const t = new Date(iso).getTime();
    if (!t) return '';
    const diff = Math.max(0, Math.floor((Date.now() - t) / 1000));
    if (diff < 10) return '방금 전';
    if (diff < 60) return `${diff}초 전`;
    if (diff < 3600) return `${Math.floor(diff / 60)}분 전`;
    const d = new Date(t);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function formatClockTime(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $('glassToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function deriveCloudTopicBase(code) {
    const clean = (code || '더하는교회-7070').trim().toLowerCase();
    let h1 = 2166136261 >>> 0;
    let h2 = 33554467 >>> 0;
    for (let i = 0; i < clean.length; i++) {
      const c = clean.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
      h2 = Math.imul(h2 ^ (c + i * 31), 2246822519) >>> 0;
    }
    return `churchcall-${h1.toString(36)}${h2.toString(36)}`;
  }

  // ========================================================================
  // Automatic Lock-Screen Notifications & Background Keep-Alive (Zero External App!)
  // ========================================================================

  function buildSilentWavBlobUrl() {
    if (keepAliveBlobUrl) return keepAliveBlobUrl;
    // 2 seconds of 8kHz 8-bit silent PCM WAV (~16 KB) so iOS/Android keep SSE & chime alive with screen off!
    const sampleRate = 8000;
    const numSamples = sampleRate * 2;
    const buf = new ArrayBuffer(44 + numSamples);
    const v = new DataView(buf);
    const w = (off, s) => { for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); };
    w(0, 'RIFF');
    v.setUint32(4, 36 + numSamples, true);
    w(8, 'WAVE');
    w(12, 'fmt ');
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, sampleRate, true);
    v.setUint32(28, sampleRate, true);
    v.setUint16(32, 1, true);
    v.setUint16(34, 8, true);
    w(36, 'data');
    v.setUint32(40, numSamples, true);
    new Uint8Array(buf, 44).fill(128); // 8-bit unsigned PCM silence = 128
    keepAliveBlobUrl = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
    return keepAliveBlobUrl;
  }

  function startBackgroundKeepAlive() {
    if (!bgKeepAliveEnabled || role !== 'staff') return;
    if (!keepAliveAudioEl) {
      keepAliveAudioEl = document.createElement('audio');
      keepAliveAudioEl.loop = true;
      keepAliveAudioEl.playsInline = true;
      keepAliveAudioEl.setAttribute('playsinline', '');
      keepAliveAudioEl.setAttribute('webkit-playsinline', '');
      keepAliveAudioEl.volume = 0.001;
      keepAliveAudioEl.src = buildSilentWavBlobUrl();
    }
    keepAliveAudioEl.play().then(() => {
      bgKeepAliveRunning = true;
      if ('mediaSession' in navigator) {
        try {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: '더하는교회호출 · 실시간 수신 대기 중',
            artist: `방 코드: ${roomCode} (화면이 꺼져도 알림 수신)`
          });
          navigator.mediaSession.playbackState = 'playing';
        } catch (_) {}
      }
      updateAutoPushStatusUI();
    }).catch(() => {
      updateAutoPushStatusUI();
    });
  }

  function stopBackgroundKeepAlive() {
    bgKeepAliveRunning = false;
    if (keepAliveAudioEl) {
      try { keepAliveAudioEl.pause(); } catch (_) {}
    }
    if ('mediaSession' in navigator) {
      try { navigator.mediaSession.playbackState = 'none'; } catch (_) {}
    }
    updateAutoPushStatusUI();
  }

  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = atob(base64);
    const out = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; i++) out[i] = rawData.charCodeAt(i);
    return out;
  }

  function isNativeAndroidApp() {
    return typeof window !== 'undefined' && Boolean(window.ChurchCallAndroid);
  }

  function syncNativeBridge() {
    if (typeof window !== 'undefined' && window.ChurchCallAndroid && typeof window.ChurchCallAndroid.syncConfig === 'function') {
      try {
        window.ChurchCallAndroid.syncConfig(role || '', deriveCloudTopicBase(roomCode), deviceId);
      } catch (_) {}
    }
  }

  function isIOSDevice() {
    return /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  }

  function isKakaoInApp() {
    return /KAKAOTALK/i.test(navigator.userAgent || '');
  }

  function isIOSNonSafariBrowser() {
    return isIOSDevice() && /CriOS|FxiOS|EdgiOS|KAKAOTALK|NAVER|Line/i.test(navigator.userAgent || '');
  }

  function isIOSBrowserNotInstalled() {
    const isStandalone = window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
    return isIOSDevice() && !isStandalone;
  }

  async function registerNativeWebPush(showFeedback = false) {
    if (role !== 'staff') return false;
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      updateAutoPushStatusUI();
      return false;
    }
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      updateAutoPushStatusUI();
      return false;
    }

    try {
      const reg = swRegistration || await navigator.serviceWorker.ready;
      swRegistration = reg;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
        });
      }

      const nextRoomKey = deriveCloudTopicBase(roomCode);
      // If switching rooms, cleanly detach from the old room
      if (subscribedRoomKey && subscribedRoomKey !== nextRoomKey) {
        fetch(`${PUSH_WORKER_URL}/unsubscribe`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomKey: subscribedRoomKey, deviceId })
        }).catch(() => {});
      }

      const resp = await fetch(`${PUSH_WORKER_URL}/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomKey: nextRoomKey,
          deviceId,
          staffName: staffName || '직원',
          subscription: sub.toJSON()
        })
      });
      if (resp.ok) {
        const data = await resp.json().catch(() => ({}));
        nativePushSubscribed = true;
        nativePushProvider = data.provider || 'Web Push';
        subscribedRoomKey = nextRoomKey;
        nativePushSubscriberCount = Number(data.subscribers || 1);
        updateAutoPushStatusUI();
        if (showFeedback) {
          showToast(`🔔 ${nativePushProvider} 공식 PWA 푸시 등록 완료! 앱을 꺼도 알림이 옵니다.`);
        }
        return true;
      }
    } catch (err) {
      console.warn('Web Push registration note:', err);
      if (showFeedback) {
        showToast('⚠️ 푸시 등록 오류: ' + (err && err.message ? err.message : '브라우저 권한을 확인해 주세요.'));
      }
    }
    updateAutoPushStatusUI();
    return false;
  }

  async function sendDirectSelfPushTest() {
    if (!nativePushSubscribed) {
      const ok = await enableAutomaticLockScreenAlerts(true);
      if (!ok && !nativePushSubscribed) return;
    }
    showToast('🚀 Apple APNs / Google FCM 공식 푸시 서버로 테스트 전송 중...');
    try {
      const resp = await fetch(`${PUSH_WORKER_URL}/test-push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomKey: deriveCloudTopicBase(roomCode),
          deviceId
        })
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data.ok) {
        showToast(`✅ ${data.provider || '공식 푸시'} 전송 성공 (HTTP ${data.status})! 상단 알림 배너를 확인하세요.`);
        setTimeout(syncAppBadge, 1500);
      } else {
        showToast(`⚠️ 푸시 테스트 응답 (${data.status || resp.status}): ${data.detail || data.error || '재등록 필요'}`);
      }
    } catch (err) {
      showToast('❌ 푸시 테스트 연결 실패: ' + (err && err.message ? err.message : '네트워크 확인'));
    }
  }

  async function unregisterNativeWebPush() {
    nativePushSubscribed = false;
    const oldRoom = subscribedRoomKey || deriveCloudTopicBase(roomCode);
    subscribedRoomKey = '';
    try {
      await fetch(`${PUSH_WORKER_URL}/unsubscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomKey: oldRoom, deviceId })
      });
    } catch (_) {}
    updateAutoPushStatusUI();
  }

  async function sendNativeWebPushToRoom({ title, body, tag, urgent }) {
    try {
      const resp = await fetch(`${PUSH_WORKER_URL}/notify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomKey: deriveCloudTopicBase(roomCode),
          title,
          body,
          tag,
          urgent: Boolean(urgent)
        })
      });
      if (resp.ok) {
        const data = await resp.json().catch(() => ({}));
        if (typeof data.total === 'number') nativePushSubscriberCount = data.total;
        return data;
      }
    } catch (_) {}
    return null;
  }

  async function enableAutomaticLockScreenAlerts(showFeedback = false) {
    unlockAudio();
    bgKeepAliveEnabled = true;
    safeStorageSet('churchcall_bg_keepalive', 'on');

    let perm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try {
        perm = await Notification.requestPermission();
      } catch (_) {}
    }

    let pushOk = false;
    if (role === 'staff') {
      startBackgroundKeepAlive();
      if (perm === 'granted') {
        pushOk = await registerNativeWebPush(false);
      }
    }
    updateAutoPushStatusUI();

    if (showFeedback) {
      if (pushOk) {
        showToast('🔔 공식 잠금화면 푸시 ON! 화면이 꺼지거나 앱을 닫아도 즉시 알림이 옵니다.');
      } else if (isIOSBrowserNotInstalled()) {
        showToast('📱 아이폰은 Safari 공유(□↑) → [홈 화면에 추가] 후 열면 앱을 꺼도 공식 푸시가 자동 켜집니다!');
      } else if (perm === 'denied') {
        showToast('기기 설정에서 알림 허용을 켜주시면 잠금화면 푸시가 즉시 작동합니다.');
      } else {
        showToast('🔒 백그라운드 실시간 수신이 활성화되었습니다!');
      }
    }
  }

  function updateAutoPushStatusUI() {
    const perm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
    const staffBtn = $('staffLockPushBtn');
    const directPushBtn = $('staffDirectPushTestBtn');
    const settingsStatus = $('settingsAutoPushStatus');
    const settingsBtn = $('settingsEnableAutoPushBtn');
    const hint = $('unlockAudioHint');
    const iosNeedsInstall = isIOSBrowserNotInstalled();
    const iosNonSafari = isIOSNonSafariBrowser();
    const kakaoWebView = isKakaoInApp();

    if (staffBtn) {
      staffBtn.classList.toggle('active', isNativeAndroidApp() || nativePushSubscribed || bgKeepAliveRunning);
      if (isNativeAndroidApp()) {
        staffBtn.textContent = '🤖 앱 백그라운드 ON';
      } else if (nativePushSubscribed) {
        staffBtn.textContent = `🔔 ${nativePushProvider === 'Apple APNs' ? 'APNs' : nativePushProvider === 'Google FCM' ? 'FCM' : '공식'}푸시 ON`;
      } else if (bgKeepAliveRunning) {
        staffBtn.textContent = '🔒 화면켜짐 수신ON';
      } else if (iosNonSafari || kakaoWebView || iosNeedsInstall) {
        staffBtn.textContent = '📱 푸시 안내';
      } else {
        staffBtn.textContent = '🔔 잠금푸시 켜기';
      }
    }

    if (directPushBtn) {
      if (nativePushSubscribed) {
        directPushBtn.textContent = `🚀 ${nativePushProvider || '공식'} 잠금화면 푸시 테스트 보내기`;
      } else if (iosNonSafari) {
        directPushBtn.textContent = '🔗 Safari로 열어 공식 푸시 켜기 (주소 복사)';
      } else if (iosNeedsInstall) {
        directPushBtn.textContent = '📱 Safari 공유(□↑) → 홈 화면에 추가 필요';
      } else {
        directPushBtn.textContent = '🔔 지금 탭해서 PWA 공식 푸시 활성화';
      }
    }

    if (hint && role === 'staff') {
      if (isNativeAndroidApp()) {
        hint.style.display = 'none';
      } else if (nativePushSubscribed) {
        hint.style.display = 'none';
      } else if (iosNonSafari) {
        hint.style.display = 'block';
        hint.innerHTML =
          '✅ <b>지금 화면이 열려 있으면 실시간 호출이 즉시 도착합니다!</b><br/>' +
          '아이폰은 Chrome/카톡이 아닌 <b>Safari</b>에서 열어 <b>공유(□↑) → 홈 화면에 추가</b>로 실행해야 화면을 꺼도 잠금화면 푸시가 옵니다. ' +
          '<button type="button" id="copySafariUrlBtn" style="margin-top:6px;padding:4px 9px;border-radius:8px;border:1px solid rgba(167,243,208,0.65);background:rgba(16,185,129,0.28);color:#fff;font-weight:800;font-size:11.5px;cursor:pointer;">🔗 Safari용 직원 주소 복사</button>';
        const cpBtn = $('copySafariUrlBtn');
        if (cpBtn) {
          cpBtn.onclick = (e) => {
            e.stopPropagation();
            const u = new URL(window.location.href);
            u.search = '';
            u.searchParams.set('role', 'staff');
            u.searchParams.set('room', roomCode);
            navigator.clipboard?.writeText(u.toString()).catch(() => {});
            showToast('📋 복사 완료! 아이폰 Safari 주소창에 붙여넣고 [홈 화면에 추가] 해주세요.');
          };
        }
      } else if (iosNeedsInstall) {
        hint.style.display = 'block';
        hint.innerHTML =
          '✅ <b>지금 화면이 열려 있으면 실시간 호출이 즉시 도착합니다!</b><br/>' +
          '화면을 꺼도 잠금푸시를 받으려면 Safari 하단 <b>공유(□↑) → 홈 화면에 추가</b> 후 홈 아이콘으로 열어주세요.';
      } else if (kakaoWebView) {
        hint.style.display = 'block';
        hint.innerHTML =
          '✅ <b>지금 화면이 열려 있으면 실시간 호출이 즉시 도착합니다!</b><br/>' +
          '화면을 꺼도 잠금푸시를 받으려면 우측 하단 <b>⋮ → 다른 브라우저(Chrome)로 열기</b> 후 알림을 허용해 주세요.';
      } else if (perm === 'denied') {
        hint.style.display = 'block';
        hint.innerHTML = '⚠️ 브라우저 알림이 차단되어 있습니다. 사이트 설정에서 알림을 허용해 주세요. (열어둔 상태 실시간 수신은 정상 작동)';
      } else {
        hint.style.display = 'block';
        hint.innerHTML = '🔔 <b>여기를 탭하면</b> 화면을 꺼도 오는 <b>공식 잠금화면 푸시(APNs/FCM)</b>와 알림음이 바로 켜집니다!';
      }
    }

    if (settingsStatus) {
      const pushLabel = nativePushSubscribed
        ? `애플·안드로이드 공식 푸시 연결됨 ✅ (앱 완전 종료 시에도 수신)`
        : iosNonSafari
          ? '아이폰 Chrome/카톡에서는 Apple 정책상 잠금푸시 불가 → Safari로 열어 홈 화면에 추가 필요 📱'
          : iosNeedsInstall
            ? '아이폰 Safari 공유(□↑) → 홈 화면에 추가 후 열면 자동 활성화 📱'
            : kakaoWebView
              ? '카카오톡 인앱 브라우저 → Chrome/Safari로 열면 공식 푸시 지원 📱'
              : perm === 'denied'
                ? '기기 설정에서 알림 차단됨 ⚠️'
                : '아래 버튼 1번 탭하면 자동 활성화';
      const rtLabel = cloudWsConnected
        ? 'Cloudflare 초고속 실시간 연결됨 ✅ (0.1초 즉시 수신)'
        : 'Cloudflare 실시간 자동 동기화 대기 중';
      settingsStatus.innerHTML =
        `• 실시간 호출 통신: <b>${rtLabel}</b><br/>` +
        `• 공식 잠금 푸시: <b>${pushLabel}</b><br/>` +
        `• 현재 방 등록 직원: <b>실시간 접속 ${state.connectedStaffCount || 0}명 · 잠금푸시 ${nativePushSubscriberCount || 0}대</b>`;
    }
    if (settingsBtn) {
      settingsBtn.textContent = nativePushSubscribed
        ? '✅ 공식 잠금화면 푸시 작동 중 (테스트 전송)'
        : iosNonSafari
          ? '🔗 Safari에서 열기용 직원 주소 복사'
          : iosNeedsInstall
            ? '📱 Safari 공유(□↑) → 홈 화면에 추가 필요'
            : '🔔 공식 잠금화면 푸시 지금 켜기';
    }
  }

  async function showSystemLockNotification(title, body, tag, isUrgent = false) {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const opts = {
      body,
      icon: './icon-192.png',
      badge: './icon-192.png',
      tag: tag || 'churchcall',
      renotify: true,
      requireInteraction: true,
      vibrate: isUrgent ? [260, 100, 260, 100, 400] : [200, 90, 240],
      data: { url: './?role=staff' }
    };

    try {
      const reg = swRegistration || (navigator.serviceWorker && await navigator.serviceWorker.getRegistration());
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, opts);
        return;
      }
    } catch (_) {}

    try {
      new Notification(title, opts);
    } catch (_) {}
  }

  function unlockAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    audioUnlocked = true;
    if (role === 'staff' && bgKeepAliveEnabled && !bgKeepAliveRunning) {
      startBackgroundKeepAlive();
    }
    updateAutoPushStatusUI();
  }

  function playChime(isUrgent = false) {
    if (!soundEnabled) return;
    unlockAudio();
    if (!audioCtx) return;

    const now = audioCtx.currentTime;
    const notes = isUrgent
      ? [
          { f: 880, t: 0.00, d: 0.22 },
          { f: 1174.66, t: 0.16, d: 0.22 },
          { f: 880, t: 0.36, d: 0.22 },
          { f: 1174.66, t: 0.52, d: 0.36 }
        ]
      : [
          { f: 659.25, t: 0.00, d: 0.32 },
          { f: 880.00, t: 0.18, d: 0.45 }
        ];

    notes.forEach((n) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = isUrgent ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(n.f, now + n.t);
      gain.gain.setValueAtTime(0.0001, now + n.t);
      gain.gain.exponentialRampToValueAtTime(isUrgent ? 0.35 : 0.25, now + n.t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.03);
    });
  }

  function playTapFeedback() {
    unlockAudio();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.07);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  function triggerStaffAlertEffects(alert) {
    const flash = $('flashOverlay');
    if (flash) {
      flash.classList.remove('flash-active', 'flash-urgent');
      void flash.offsetWidth;
      flash.classList.add(alert.isUrgent ? 'flash-urgent' : 'flash-active');
    }
    if (navigator.vibrate) {
      navigator.vibrate(alert.isUrgent ? [240, 100, 240, 100, 380] : [180, 90, 220]);
    }
    playChime(Boolean(alert.isUrgent));
    showSystemLockNotification(
      `${alert.isUrgent ? '🚨 [긴급] ' : ''}더하는교회호출 · ${alert.emoji} ${alert.title}`,
      `${alert.senderName || '목사님'} 호출${alert.note ? ' · ' + alert.note : (alert.subtitle ? ' · ' + alert.subtitle : '')}`,
      alert.id,
      Boolean(alert.isUrgent)
    );
  }

  // ========================================================================
  // Dual Transport (Church Wi-Fi SSE + Standalone LTE/5G Cloud SSE)
  // ========================================================================

  async function detectTransportAndConnect() {
    const isFile = ['file:', 'content:', 'blob:', 'data:'].includes(window.location.protocol) || window.location.hostname.endsWith('.github.io');
    if (!isFile) {
      const ctrl = new AbortController();
      const tm = setTimeout(() => ctrl.abort(), 1200);
      try {
        const res = await fetch('/api/state', { signal: ctrl.signal, cache: 'no-store' });
        clearTimeout(tm);
        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.buttons)) {
            transportMode = 'local';
            applyServerState(data, true);
            connectLocalSSE();
            updateConnectionBadges(true);
            return;
          }
        }
      } catch {
        clearTimeout(tm);
      }
    }

    transportMode = 'cloud';
    connectCloudRealtime();
    updateConnectionBadges(true);
    renderAllViews();
  }

  function closeExistingStream() {
    if (sseSource) {
      sseSource.close();
      sseSource = null;
    }
    if (cloudWs) {
      try { cloudWs.onclose = null; cloudWs.onerror = null; cloudWs.close(); } catch (_) {}
      cloudWs = null;
    }
    cloudWsConnected = false;
    clearInterval(cloudPingTimer);
    cloudPingTimer = null;
    clearInterval(cloudFallbackPollTimer);
    cloudFallbackPollTimer = null;
    clearTimeout(cloudReconnectTimer);
    cloudReconnectTimer = null;
  }

  function connectLocalSSE() {
    closeExistingStream();
    const roleParam = role || 'staff';
    const es = new EventSource(`/api/events?role=${encodeURIComponent(roleParam)}`);
    sseSource = es;

    es.addEventListener('state', (ev) => {
      try {
        const parsed = JSON.parse(ev.data);
        applyServerState(parsed, !initialLoadCompleted);
        initialLoadCompleted = true;
        updateConnectionBadges(true);
      } catch {}
    });

    es.onopen = () => updateConnectionBadges(true);
    es.onerror = () => updateConnectionBadges(false);
  }

  function connectCloudRealtime() {
    closeExistingStream();
    const roomKey = deriveCloudTopicBase(roomCode);
    const activeRole = role || 'staff';

    // 1. Immediately hydrate strongly-consistent room state via HTTP
    pollCloudRoomState(true);

    // 2. Open Cloudflare Durable Object Hibernatable WebSocket (<50ms real-time broadcast!)
    const wsBase = PUSH_WORKER_URL.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:');
    const wsUrl = `${wsBase}/ws?roomKey=${encodeURIComponent(roomKey)}&role=${encodeURIComponent(activeRole)}&deviceId=${encodeURIComponent(deviceId)}&name=${encodeURIComponent(staffName || '')}`;

    try {
      const ws = new WebSocket(wsUrl);
      cloudWs = ws;

      ws.onopen = () => {
        cloudWsConnected = true;
        cloudReconnectAttempt = 0;
        lastCloudActivityTs = Date.now();
        updateConnectionBadges(true);
        clearInterval(cloudPingTimer);
        cloudPingTimer = setInterval(() => {
          if (cloudWs && cloudWs.readyState === WebSocket.OPEN) {
            try { cloudWs.send('ping'); } catch (_) {}
          }
        }, 25000);
      };

      ws.onmessage = (ev) => {
        lastCloudActivityTs = Date.now();
        if (ev.data === 'pong') return;
        try {
          const msg = JSON.parse(ev.data);
          if (msg && msg.type === 'state') {
            applyCloudSnapshot(msg, !initialLoadCompleted);
            initialLoadCompleted = true;
            updateConnectionBadges(true);
          }
        } catch (_) {}
      };

      const scheduleReconnect = () => {
        cloudWsConnected = false;
        clearInterval(cloudPingTimer);
        cloudPingTimer = null;
        updateConnectionBadges(false);
        const delay = Math.min(8000, 1500 * Math.pow(1.5, Math.min(4, cloudReconnectAttempt++)));
        clearTimeout(cloudReconnectTimer);
        cloudReconnectTimer = setTimeout(() => {
          if (transportMode === 'cloud') connectCloudRealtime();
        }, delay);
      };

      ws.onerror = () => {
        try { ws.close(); } catch (_) {}
      };
      ws.onclose = scheduleReconnect;
    } catch (_) {
      cloudWsConnected = false;
      updateConnectionBadges(false);
    }

    // 3. Belt-and-suspenders HTTP sync: fast 2.5s poll when WS is down, gentle 18s check when WS is open
    cloudFallbackPollTimer = setInterval(() => {
      if (transportMode !== 'cloud') return;
      if (!cloudWsConnected) {
        pollCloudRoomState(false);
      } else if (Date.now() - lastCloudActivityTs > 18000) {
        pollCloudRoomState(false);
      }
    }, 2500);
  }

  async function pollCloudRoomState(isInitial = false) {
    if (transportMode !== 'cloud') return;
    const roomKey = deriveCloudTopicBase(roomCode);
    const activeRole = role || 'staff';
    try {
      const resp = await fetch(
        `${PUSH_WORKER_URL}/room/state?roomKey=${encodeURIComponent(roomKey)}&role=${encodeURIComponent(activeRole)}&deviceId=${encodeURIComponent(deviceId)}`,
        { cache: 'no-store' }
      );
      if (!resp.ok) return;
      const data = await resp.json();
      if (data && data.ok) {
        lastCloudActivityTs = Date.now();
        if (typeof data.pushSubscribers === 'number') {
          nativePushSubscriberCount = data.pushSubscribers;
        }
        applyCloudSnapshot(data, isInitial && !initialLoadCompleted);
        initialLoadCompleted = true;
        updateConnectionBadges(true);
      }
    } catch (_) {}
  }

  function applyCloudSnapshot(snap, suppressEffects = false) {
    if (!snap) return;
    const prevWaiting = new Set(seenWaitingAlertIds);
    const prevAcked = new Set(seenAckedAlertIds);

    if (typeof snap.rev === 'number') {
      if (snap.rev < lastAppliedRev && Array.isArray(snap.alerts) && snap.alerts.length === 0) {
        return;
      }
      lastAppliedRev = snap.rev;
    }

    if (Array.isArray(snap.alerts)) {
      state.alerts = prunePreviousDayCompleted(snap.alerts).slice(0, 60);
      saveCachedAlerts();
    }
    if (Array.isArray(snap.buttons) && snap.buttons.length > 0) {
      state.buttons = snap.buttons;
      saveCachedButtons();
    }
    if (typeof snap.connectedStaffCount === 'number') {
      state.connectedStaffCount = snap.connectedStaffCount;
    }
    if (typeof snap.pushSubscribers === 'number') {
      nativePushSubscriberCount = snap.pushSubscribers;
    }

    const newestWaiting = state.alerts.find((a) => a.status === 'waiting');
    const newlyAcked = state.alerts.find((a) => a.status === 'acknowledged' && !prevAcked.has(a.id));

    state.alerts.forEach((a) => {
      if (a.status === 'waiting') seenWaitingAlertIds.add(a.id);
      if (a.status === 'acknowledged') seenAckedAlertIds.add(a.id);
    });

    if (!suppressEffects && role === 'staff' && newestWaiting && !prevWaiting.has(newestWaiting.id)) {
      triggerStaffAlertEffects(newestWaiting);
    }
    if (!suppressEffects && role === 'pastor' && newlyAcked && prevWaiting.has(newlyAcked.id)) {
      playTapFeedback();
      showToast(`✋ ${newlyAcked.responderName || '직원'}님이 [${newlyAcked.title}] 호출을 확인했어요!`);
    }

    renderAllViews();
  }

  function applyServerState(newState, suppressChime) {
    if (!newState) return;
    const prevWaiting = new Set(seenWaitingAlertIds);

    state = {
      ...state,
      ...newState,
      buttons: Array.isArray(newState.buttons) ? newState.buttons : state.buttons,
      alerts: Array.isArray(newState.alerts) ? newState.alerts : state.alerts
    };
    saveCachedButtons();
    saveCachedAlerts();

    const newestWaiting = state.alerts.find((a) => a.status === 'waiting');
    state.alerts.forEach((a) => {
      if (a.status === 'waiting') seenWaitingAlertIds.add(a.id);
    });

    if (!suppressChime && role === 'staff' && newestWaiting && !prevWaiting.has(newestWaiting.id)) {
      triggerStaffAlertEffects(newestWaiting);
    }
    renderAllViews();
  }

  async function postCloudRoom(path, bodyObj) {
    const resp = await fetch(`${PUSH_WORKER_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomKey: deriveCloudTopicBase(roomCode), ...bodyObj })
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) {
      throw new Error(data.error || '실시간 서버 전송에 실패했습니다. 인터넷 연결을 확인해 주세요.');
    }
    return data;
  }

  function updateConnectionBadges(isOnline) {
    const dot = $('connLiveDot');
    const lbl = $('connModeLabel');
    const sub = $('connStatusSub');
    const banner = $('settingsConnBanner');
    updateAutoPushStatusUI();

    const effectiveOnline = Boolean(isOnline || cloudWsConnected || (Date.now() - lastCloudActivityTs < 35000));
    if (dot) dot.classList.toggle('online', effectiveOnline);
    if (transportMode === 'local') {
      if (lbl) lbl.textContent = effectiveOnline ? '교회 Wi-Fi' : '재연결 중';
      if (sub) sub.textContent = effectiveOnline ? `로컬 실시간 · ${state.serverHostLabel || '연결됨'}` : '교회 Wi-Fi 재연결 중...';
      if (banner) banner.innerHTML = '<b>🌿 교회 Wi-Fi 로컬 실시간 연결됨</b><br/>0.1초 즉시 동기화 중입니다.';
    } else {
      if (lbl) lbl.textContent = effectiveOnline ? `실시간 · 직원${state.connectedStaffCount || 0}` : '재연결 중';
      if (sub) sub.textContent = effectiveOnline
        ? `Cloudflare 실시간 · 방 [${roomCode}] · 직원 ${state.connectedStaffCount || 0}명`
        : 'Cloudflare 실시간 채널 재연결 중...';
      if (banner) banner.innerHTML = `<b>⚡ Cloudflare 실시간 직통 서버 연결됨</b><br/>같은 방 코드(<b>${escapeHtml(roomCode)}</b>)를 쓰는 목사님·직원 폰이 0.1초 실시간 동기화됩니다. (접속 직원 ${state.connectedStaffCount || 0}명 · 잠금푸시 ${nativePushSubscriberCount || 0}대)`;
    }
  }

  // ========================================================================
  // Actions
  // ========================================================================

  async function sendPastorCall({ buttonID = null, title, subtitle = '', emoji = '🔔', color = 'mint', isUrgent = false, note = '' }) {
    playTapFeedback();
    if (navigator.vibrate) navigator.vibrate(45);

    const payload = {
      buttonID,
      title,
      subtitle,
      emoji,
      color,
      isUrgent: Boolean(isUrgent),
      senderName: '목사님',
      note
    };

    try {
      const pushTitle = isUrgent ? `🚨 [긴급] 더하는교회호출 · ${emoji} ${title}` : `더하는교회호출 · ${emoji} ${title}`;
      const pushBody = `목사님 호출${note ? ' — ' + note : (subtitle ? ' (' + subtitle + ')' : '')}`;
      const callTag = `call_${Date.now()}`;

      if (transportMode === 'local') {
        const res = await fetch('/api/call', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (!res.ok) throw new Error('호출 전송 실패');
        sendNativeWebPushToRoom({ title: pushTitle, body: pushBody, tag: callTag, urgent: isUrgent });
        showToast(`${emoji} [${title}] 직원들에게 호출을 보냈습니다!`);
      } else {
        const alertObj = {
          id: makeUID('call'),
          ...payload,
          createdAt: new Date().toISOString(),
          status: 'waiting',
          responderName: null,
          acknowledgedAt: null,
          completedAt: null
        };
        seenWaitingAlertIds.add(alertObj.id);
        state.alerts.unshift(alertObj);
        state.alerts = state.alerts.slice(0, 60);
        saveCachedAlerts();
        renderAllViews();

        const res = await postCloudRoom('/room/call', {
          alert: alertObj,
          pushTitle,
          pushBody
        });
        applyCloudSnapshot(res, true);

        const online = Number(res.connectedStaffCount || 0);
        const pushed = Number(res.pushSent || 0);
        if (online > 0 || pushed > 0) {
          showToast(`✅ ${emoji} [${title}] 전달 완료! (실시간 ${online}명 · 잠금푸시 ${pushed}대)`);
        } else {
          showToast(`⚠️ [${title}] 전송됨 — 현재 직원 폰이 0대 연결 상태입니다. 직원 폰에서 [직원용] 화면을 열어주세요!`);
        }
      }
    } catch (e) {
      showToast('❌ ' + (e && e.message ? e.message : '호출 전송 오류'));
    }
  }

  async function respondToCall(callID, action) {
    unlockAudio();
    const responder = (staffName || ($('staffNameInput') && $('staffNameInput').value.trim()) || '담당 직원').trim();
    try {
      if (transportMode === 'local') {
        const res = await fetch('/api/respond', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ callID, action, responderName: responder })
        });
        if (!res.ok) throw new Error('응답 전송 실패');
      } else {
        const at = new Date().toISOString();
        const res = await postCloudRoom('/room/respond', { callID, action, responderName: responder, at });
        applyCloudSnapshot(res, true);
      }
      if (action === 'ack') showToast(`✋ "${responder}" 확인 완료! 목사님께 전달되었습니다.`);
      else if (action === 'complete') showToast('✅ 처리 완료로 기록되었습니다.');
      else if (action === 'cancel') showToast('호출을 취소했습니다.');
    } catch (e) {
      showToast(e.message);
    }
  }

  async function saveCustomButton() {
    const label = $('btnLabelInput').value.trim();
    if (!label) { showToast('호출 버튼 이름을 입력해 주세요.'); return; }
    const req = {
      id: editingButtonId || null,
      label,
      subtitle: $('btnSubtitleInput').value.trim(),
      emoji: selectedEmoji || '🔔',
      color: selectedColor || 'mint',
      isUrgent: $('btnUrgentCheck').checked
    };

    try {
      if (transportMode === 'local') {
        const res = await fetch('/api/buttons', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(req)
        });
        if (!res.ok) throw new Error('버튼 저장 실패');
      } else {
        if (editingButtonId) {
          const idx = state.buttons.findIndex((b) => b.id === editingButtonId);
          if (idx >= 0) state.buttons[idx] = { ...state.buttons[idx], ...req, id: editingButtonId };
        } else {
          state.buttons.push({ ...req, id: makeUID('btn'), sortOrder: state.buttons.length });
        }
        saveCachedButtons();
        renderAllViews();
        await postCloudRoom('/room/buttons', { buttons: state.buttons }).catch(() => {});
      }
      $('buttonEditorModal').style.display = 'none';
      showToast(editingButtonId ? '호출 버튼을 수정했습니다.' : `🌿 [${label}] 새 호출 버튼이 추가되었습니다!`);
    } catch (e) {
      showToast(e.message);
    }
  }

  async function deleteCustomButton(id) {
    try {
      if (transportMode === 'local') {
        await fetch(`/api/buttons/${encodeURIComponent(id)}`, { method: 'DELETE' });
      } else {
        state.buttons = state.buttons.filter((b) => b.id !== id);
        saveCachedButtons();
        renderAllViews();
        await postCloudRoom('/room/buttons', { buttons: state.buttons }).catch(() => {});
      }
      $('buttonEditorModal').style.display = 'none';
      showToast('호출 버튼을 삭제했습니다.');
    } catch (e) {
      showToast(e.message);
    }
  }

  async function clearCompletedHistory() {
    try {
      if (transportMode === 'local') {
        await fetch('/api/alerts/completed', { method: 'DELETE' });
      } else {
        const res = await postCloudRoom('/room/clear-completed', {});
        applyCloudSnapshot(res, true);
      }
      showToast('완료된 호출 기록을 정리했습니다.');
    } catch (e) {
      showToast(e.message);
    }
  }

  async function shareInviteLink(targetRole) {
    const label = targetRole === 'pastor' ? '목사님용' : '직원용';
    const isHttp = window.location.protocol === 'http:' || window.location.protocol === 'https:';
    let shareURL = '';
    if (isHttp) {
      const u = new URL(window.location.href);
      u.search = '';
      u.searchParams.set('role', targetRole);
      if (transportMode === 'cloud') u.searchParams.set('room', roomCode);
      shareURL = u.toString();
    }

    const msg = shareURL
      ? `[더하는교회호출 · ${label}]\n아래 링크를 열어 바로 사용하세요 (방 코드: ${roomCode})\n${shareURL}`
      : `[더하는교회호출 · ${label}]\n더하는교회호출 앱에서 역할을 [${label}]으로 고르고 방 코드 [${roomCode}]를 입력해 주세요.`;

    if (navigator.share) {
      try {
        await navigator.share({ title: `더하는교회호출 (${label})`, text: msg, url: shareURL || undefined });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(msg);
      showToast(`📋 ${label} 초대 링크와 방 코드가 복사되었습니다!`);
    } catch {
      showToast(`방 코드 [${roomCode}]를 공유해 주세요.`);
    }
  }

  // ========================================================================
  // Navigation & Rendering (3-Tab Phone App)
  // ========================================================================

  function switchTab(tabName) {
    if (!role) return;
    const idx = TABS.indexOf(tabName);
    if (idx < 0) return;
    activeTab = tabName;

    $('screen-role').classList.remove('active');
    $('screen-pastor').classList.toggle('active', tabName === 'call' && role === 'pastor');
    $('screen-staff').classList.toggle('active', tabName === 'call' && role === 'staff');
    $('screen-monitor').classList.toggle('active', tabName === 'monitor');
    $('screen-settings').classList.toggle('active', tabName === 'settings');

    document.querySelectorAll('.tab-item').forEach((btn) => {
      const act = btn.dataset.tab === tabName;
      btn.classList.toggle('active', act);
      btn.setAttribute('aria-selected', String(act));
    });
    const cap = $('tabActiveCapsule');
    if (cap) cap.style.transform = `translateX(${idx * 100}%)`;

    $('mainArea').scrollTo({ top: 0, behavior: 'smooth' });
    renderAllViews();
  }

  function selectRole(nextRole, persistRole = true) {
    role = nextRole;
    if (persistRole && nextRole) safeStorageSet('churchcall_role', nextRole);

    if (!role) {
      $('bottomTabBar').style.display = 'none';
      $('screen-role').classList.add('active');
      $('screen-pastor').classList.remove('active');
      $('screen-staff').classList.remove('active');
      $('screen-monitor').classList.remove('active');
      $('screen-settings').classList.remove('active');
      $('churchTitleHeader').textContent = '더하는교회호출';
      return;
    }

    $('bottomTabBar').style.display = 'grid';
    $('churchTitleHeader').textContent = role === 'pastor' ? '더하는교회호출 · 목사님' : '더하는교회호출 · 직원';
    $('tabCallLabel').textContent = role === 'pastor' ? '목사님 호출' : '호출 수신';

    if (role === 'staff') {
      enableAutomaticLockScreenAlerts(false);
    } else {
      stopBackgroundKeepAlive();
      if (nativePushSubscribed) unregisterNativeWebPush();
    }

    if (bootCompleted) {
      if (transportMode === 'local') {
        connectLocalSSE();
      } else if (role) {
        connectCloudRealtime();
      }
    }
    syncNativeBridge();
    switchTab('call');
  }

  function syncAppBadge() {
    if (typeof navigator === 'undefined') return;
    // Always clear both window & service-worker badges on iOS/Android so red "1" never sticks
    if (typeof navigator.clearAppBadge === 'function') {
      navigator.clearAppBadge().catch(() => {});
    }
    if (typeof navigator.setAppBadge === 'function') {
      navigator.setAppBadge(0).catch(() => {});
    }
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({ type: 'clear_badge' });
      }
      if (swRegistration && swRegistration.active) {
        swRegistration.active.postMessage({ type: 'clear_badge' });
      }
    } catch (_) {}
  }

  function renderAllViews() {
    const pruned = prunePreviousDayCompleted(state.alerts || []);
    if (pruned.length !== (state.alerts || []).length) {
      state.alerts = pruned;
      saveCachedAlerts();
    }
    const waitingCount = (state.alerts || []).filter((a) => a.status === 'waiting').length;
    const badge = $('tabCallBadge');
    if (badge) {
      badge.style.display = waitingCount > 0 ? 'grid' : 'none';
      badge.textContent = String(waitingCount);
    }
    syncAppBadge();

    if (role === 'pastor') renderPastorScreen();
    if (role === 'staff') renderStaffScreen();
    renderMonitorScreen();
    renderSettingsScreen();
  }

  function renderPastorScreen() {
    const pill = $('pastorStaffCountPill');
    const onlineCnt = Number(state.connectedStaffCount || 0);
    const pushCnt = Number(nativePushSubscriberCount || 0);
    pill.textContent = transportMode === 'local'
      ? `직원 ${onlineCnt}명 연결됨`
      : (onlineCnt > 0 || pushCnt > 0)
        ? `직원 ${onlineCnt}명 접속 · 푸시 ${pushCnt}대`
        : `⚠️ 연결 직원 0명 (방 ${roomCode})`;

    const activeStack = $('pastorActiveStack');
    const activeCalls = (state.alerts || []).filter((a) => a.status === 'waiting' || a.status === 'acknowledged');
    activeStack.innerHTML = '';

    activeCalls.forEach((call) => {
      const card = document.createElement('div');
      card.className = `pastor-live-card ${call.status}`;
      const statusText = call.status === 'waiting'
        ? `⏳ 직원 확인 대기 중 · ${formatRelativeTime(call.createdAt)}`
        : `✋ ${escapeHtml(call.responderName || '직원')}님이 확인했어요! (처리 중)`;
      card.innerHTML = `
        <div class="live-card-emoji">${escapeHtml(call.emoji)}</div>
        <div class="live-card-info">
          <div class="live-card-title">${escapeHtml(call.title)} ${call.isUrgent ? '🚨' : ''}</div>
          <div class="live-card-status">${statusText}</div>
        </div>
        <button class="glass-chip subtle cancel-call-btn" type="button">취소</button>
      `;
      card.querySelector('.cancel-call-btn').addEventListener('click', () => respondToCall(call.id, 'cancel'));
      activeStack.appendChild(card);
    });

    const grid = $('pastorCallGrid');
    grid.innerHTML = '';
    (state.buttons || []).forEach((btn) => {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = `call-tile tone-${btn.color || 'mint'} ${editButtonsMode ? 'editing-mode' : ''}`;
      tile.innerHTML = `
        <div class="tile-top">
          <span class="tile-emoji">${escapeHtml(btn.emoji || '🔔')}</span>
          ${btn.isUrgent && !editButtonsMode ? '<span class="tile-urgent-tag">긴급</span>' : ''}
        </div>
        <div>
          <div class="tile-label">${escapeHtml(btn.label)}</div>
          ${btn.subtitle ? `<div class="tile-sub">${escapeHtml(btn.subtitle)}</div>` : ''}
        </div>
        ${editButtonsMode ? '<span class="tile-edit-badge">✎ 수정</span>' : ''}
      `;
      tile.addEventListener('click', () => {
        if (editButtonsMode) openButtonEditor(btn);
        else sendPastorCall({
          buttonID: btn.id,
          title: btn.label,
          subtitle: btn.subtitle,
          emoji: btn.emoji,
          color: btn.color,
          isUrgent: btn.isUrgent
        });
      });
      grid.appendChild(tile);
    });
  }

  function renderStaffScreen() {
    if ($('staffNameInput') && document.activeElement !== $('staffNameInput')) {
      $('staffNameInput').value = staffName;
    }

    const activeAlerts = (state.alerts || []).filter((a) => a.status === 'waiting' || a.status === 'acknowledged');
    const waitingCount = activeAlerts.filter((a) => a.status === 'waiting').length;
    $('staffPendingCountPill').textContent = `${waitingCount}건 대기`;

    const stack = $('staffActiveAlerts');
    stack.innerHTML = '';

    if (!activeAlerts.length) {
      stack.innerHTML = `
        <div class="empty-staff-box">
          <div class="empty-staff-icon">🌿</div>
          <div class="empty-staff-title">현재 대기 중인 호출이 없습니다</div>
          <div class="empty-staff-sub">목사님 폰에서 버튼을 누르면 이곳에 즉시 알림이 표시됩니다.</div>
        </div>
      `;
      return;
    }

    activeAlerts.forEach((a) => {
      const isAcked = a.status === 'acknowledged';
      const card = document.createElement('div');
      card.className = `incoming-alert-card ${a.isUrgent ? 'urgent' : ''} ${isAcked ? 'acked' : ''}`;
      card.innerHTML = `
        <div class="inc-top">
          <div class="inc-emoji">${escapeHtml(a.emoji)}</div>
          <div class="inc-meta">
            <div class="inc-title-row">
              <span class="inc-title">${escapeHtml(a.title)}</span>
              ${a.isUrgent ? '<span class="tile-urgent-tag">🚨 긴급</span>' : ''}
            </div>
            ${a.note || a.subtitle ? `<div class="inc-sub">${escapeHtml(a.note || a.subtitle)}</div>` : ''}
            <div class="inc-time">${escapeHtml(a.senderName || '목사님')} · ${formatRelativeTime(a.createdAt)}</div>
          </div>
        </div>
        ${isAcked ? `<div class="inc-responder-pill">✋ ${escapeHtml(a.responderName || '직원')}님이 담당·처리 중</div>` : ''}
        <div class="inc-actions ${isAcked ? 'single' : ''}">
          ${!isAcked ? '<button class="primary-glass-btn ack-btn" type="button">✋ 제가 갈게요 (확인)</button>' : ''}
          <button class="${isAcked ? 'primary-glass-btn' : 'secondary-glass-btn'} done-btn" type="button">✅ 처리 완료</button>
        </div>
      `;
      const ackBtn = card.querySelector('.ack-btn');
      if (ackBtn) ackBtn.addEventListener('click', () => respondToCall(a.id, 'ack'));
      card.querySelector('.done-btn').addEventListener('click', () => respondToCall(a.id, 'complete'));
      stack.appendChild(card);
    });
  }

  function renderMonitorScreen() {
    const all = state.alerts || [];
    const waiting = all.filter((a) => a.status === 'waiting').length;
    const acked = all.filter((a) => a.status === 'acknowledged').length;
    const done = all.filter((a) => a.status === 'completed').length;

    $('statWaitingNum').textContent = String(waiting);
    $('statAckNum').textContent = String(acked);
    $('statDoneNum').textContent = String(done);

    const filtered = all.filter((a) => {
      if (monitorFilter === 'active') return a.status === 'waiting' || a.status === 'acknowledged';
      if (monitorFilter === 'done') return a.status === 'completed' || a.status === 'cancelled';
      return true;
    });

    const list = $('monitorFeedList');
    list.innerHTML = '';
    const todayKst = getKstDateKey(Date.now());
    const resetBanner = document.createElement('div');
    resetBanner.style.cssText = 'font-size:11.5px;color:rgba(167,243,208,0.82);text-align:center;margin-bottom:4px;';
    resetBanner.textContent = `📅 오늘(${todayKst}) 00:00~24:00 기록 · 완료 목록은 매일 자정(00시) 자동 초기화`;
    list.appendChild(resetBanner);

    if (!filtered.length) {
      list.innerHTML += '<div class="empty-staff-box"><div class="empty-staff-icon">📋</div><div class="empty-staff-title">오늘 표시할 호출 내역이 없습니다</div><div class="empty-staff-sub">호출이 발생하면 이곳에서 오늘(00~24시) 전체 진행 상황을 바로 확인할 수 있습니다.</div></div>';
      return;
    }

    const statusLabelMap = {
      waiting: '⏳ 확인 대기',
      acknowledged: '✋ 처리 중',
      completed: '✅ 완료됨',
      cancelled: '취소됨'
    };

    filtered.forEach((item) => {
      const card = document.createElement('div');
      card.className = `monitor-item-card status-${item.status}`;
      const respInfo = item.responderName ? ` · 담당: ${escapeHtml(item.responderName)}` : '';
      const subText = `${formatClockTime(item.createdAt)} (${formatRelativeTime(item.createdAt)})${respInfo}`;
      card.innerHTML = `
        <div class="mon-top">
          <span class="mon-emoji">${escapeHtml(item.emoji)}</span>
          <div class="mon-info">
            <div class="mon-title">${escapeHtml(item.title)} ${item.isUrgent ? '🚨' : ''}</div>
            <div class="mon-meta">${subText}</div>
            ${item.note || item.subtitle ? `<div class="mon-meta">${escapeHtml(item.note || item.subtitle)}</div>` : ''}
          </div>
          <span class="mon-status-pill ${item.status}">${statusLabelMap[item.status] || item.status}</span>
        </div>
        ${(item.status === 'waiting' || item.status === 'acknowledged') ? `
          <div class="mon-btn-row">
            ${item.status === 'waiting' ? '<button class="mon-mini-btn ack-m" type="button">✋ 확인</button>' : ''}
            <button class="mon-mini-btn done-m" type="button">✅ 완료</button>
            <button class="mon-mini-btn subtle cancel-m" type="button">취소</button>
          </div>
        ` : ''}
      `;
      const am = card.querySelector('.ack-m');
      const dm = card.querySelector('.done-m');
      const cm = card.querySelector('.cancel-m');
      if (am) am.addEventListener('click', () => respondToCall(item.id, 'ack'));
      if (dm) dm.addEventListener('click', () => respondToCall(item.id, 'complete'));
      if (cm) cm.addEventListener('click', () => respondToCall(item.id, 'cancel'));
      list.appendChild(card);
    });
  }

  function renderSettingsScreen() {
    $('settingsRolePastorBtn').classList.toggle('active', role === 'pastor');
    $('settingsRoleStaffBtn').classList.toggle('active', role === 'staff');
    if (document.activeElement !== $('settingsRoomCodeInput')) {
      $('settingsRoomCodeInput').value = roomCode;
    }
    $('pastorCustomizeSettingsCard').style.display = role === 'pastor' ? 'block' : 'none';
    updateConnectionBadges(true);
  }

  // ========================================================================
  // Button Editor & Wake Lock
  // ========================================================================

  function initEmojiPicker() {
    const grid = $('emojiPickerGrid');
    grid.innerHTML = '';
    EMOJIS.forEach((em) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'emoji-opt';
      b.textContent = em;
      b.addEventListener('click', () => {
        selectedEmoji = em;
        grid.querySelectorAll('.emoji-opt').forEach((x) => x.classList.toggle('active', x.textContent === em));
      });
      grid.appendChild(b);
    });
  }

  function openButtonEditor(existingBtn = null) {
    editingButtonId = existingBtn ? existingBtn.id : null;
    $('btnModalTitle').textContent = existingBtn ? '호출 버튼 수정' : '새 호출 버튼 만들기';
    $('btnLabelInput').value = existingBtn ? existingBtn.label : '';
    $('btnSubtitleInput').value = existingBtn ? (existingBtn.subtitle || '') : '';
    $('btnUrgentCheck').checked = existingBtn ? Boolean(existingBtn.isUrgent) : false;
    selectedEmoji = existingBtn ? existingBtn.emoji : '☕';
    selectedColor = existingBtn ? existingBtn.color : 'mint';

    $('emojiPickerGrid').querySelectorAll('.emoji-opt').forEach((x) => {
      x.classList.toggle('active', x.textContent === selectedEmoji);
    });
    $('colorSwatchRow').querySelectorAll('.c-swatch').forEach((x) => {
      x.classList.toggle('active', x.dataset.color === selectedColor);
    });
    $('btnEditorDangerRow').style.display = existingBtn ? 'block' : 'none';
    $('buttonEditorModal').style.display = 'grid';
  }

  async function toggleWakeLock() {
    const btn = $('staffWakeLockBtn');
    if (wakeLockSentinel) {
      try { await wakeLockSentinel.release(); } catch {}
      wakeLockSentinel = null;
      btn.classList.remove('active');
      btn.textContent = '💡 화면 유지';
      showToast('화면 켜짐 유지를 해제했습니다.');
      return;
    }
    if (!('wakeLock' in navigator)) {
      showToast('이 브라우저는 화면 켜짐 유지를 지원하지 않습니다.');
      return;
    }
    try {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
      btn.classList.add('active');
      btn.textContent = '💡 화면 유지 ON';
      showToast('예배 중 화면이 꺼지지 않도록 유지합니다.');
    } catch {
      showToast('화면 켜짐 유지 권한을 허용할 수 없습니다.');
    }
  }

  // ========================================================================
  // Event Binding & Boot
  // ========================================================================

  function bindEvents() {
    document.addEventListener('pointerdown', () => {
      if (!audioUnlocked) {
        if (role === 'staff') enableAutomaticLockScreenAlerts(false);
        else unlockAudio();
      }
    }, { once: true });

    $('installPwaBtn').addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      $('installPwaBtn').style.display = 'none';
    });

    $('openChannelModalBtn').addEventListener('click', () => {
      if (role) switchTab('settings');
      else showToast(`현재 실시간 방 코드: ${roomCode}`);
    });

    $('pickPastorBtn').addEventListener('click', () => selectRole('pastor'));
    $('pickStaffBtn').addEventListener('click', () => selectRole('staff'));
    $('settingsRolePastorBtn').addEventListener('click', () => { selectRole('pastor'); showToast('🙏 목사님용 화면으로 전환했습니다.'); });
    $('settingsRoleStaffBtn').addEventListener('click', () => { selectRole('staff'); showToast('🛎️ 직원용 화면으로 전환했습니다.'); });

    // Bottom 3-Tab Bar
    document.querySelectorAll('.tab-item').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Monitor filter pills
    document.querySelectorAll('#monitorFilterPills .filter-pill').forEach((p) => {
      p.addEventListener('click', () => {
        monitorFilter = p.dataset.filter;
        document.querySelectorAll('#monitorFilterPills .filter-pill').forEach((x) => x.classList.toggle('active', x.dataset.filter === monitorFilter));
        renderMonitorScreen();
      });
    });
    $('monitorClearDoneBtn').addEventListener('click', clearCompletedHistory);

    // Pastor edit/add buttons
    $('toggleEditButtonsBtn').addEventListener('click', () => {
      editButtonsMode = !editButtonsMode;
      $('toggleEditButtonsBtn').classList.toggle('active-edit', editButtonsMode);
      $('toggleEditButtonsBtn').textContent = editButtonsMode ? '✓ 완료' : '✎ 편집';
      renderPastorScreen();
    });
    $('openAddButtonModalBtn').addEventListener('click', () => openButtonEditor(null));
    $('settingsAddBtnBtn').addEventListener('click', () => openButtonEditor(null));
    $('cancelBtnEditorBtn').addEventListener('click', () => { $('buttonEditorModal').style.display = 'none'; });
    $('saveBtnEditorBtn').addEventListener('click', saveCustomButton);
    $('deleteEditingBtn').addEventListener('click', () => { if (editingButtonId) deleteCustomButton(editingButtonId); });

    $('colorSwatchRow').querySelectorAll('.c-swatch').forEach((sw) => {
      sw.addEventListener('click', () => {
        selectedColor = sw.dataset.color;
        $('colorSwatchRow').querySelectorAll('.c-swatch').forEach((x) => x.classList.toggle('active', x.dataset.color === selectedColor));
      });
    });

    const fireQuickMsg = () => {
      const txt = $('quickMsgInput').value.trim();
      if (!txt) return;
      const urgent = $('quickMsgUrgentCheck').checked;
      sendPastorCall({
        title: txt,
        subtitle: '목사님 직접 메시지',
        emoji: urgent ? '🚨' : '💬',
        color: urgent ? 'rose' : 'mint',
        isUrgent: urgent,
        note: txt
      });
      $('quickMsgInput').value = '';
      $('quickMsgUrgentCheck').checked = false;
    };
    $('sendQuickMsgBtn').addEventListener('click', fireQuickMsg);
    $('quickMsgInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); fireQuickMsg(); } });

    // Staff controls
    $('staffNameInput').addEventListener('input', (e) => {
      staffName = e.target.value;
      safeStorageSet('churchcall_staff_name', staffName);
    });

    $('staffSoundToggleBtn').addEventListener('click', () => {
      soundEnabled = !soundEnabled;
      const btn = $('staffSoundToggleBtn');
      btn.classList.toggle('active', soundEnabled);
      btn.classList.toggle('muted-mode', !soundEnabled);
      btn.textContent = soundEnabled ? '🔔 알림음 켜짐' : '🔕 예배 무음';
      if (soundEnabled) playChime(false);
      showToast(soundEnabled ? '알림음이 켜졌습니다.' : '예배 중 무음(화면 점멸·진동) 모드로 전환했습니다.');
    });
    if ($('unlockAudioHint')) {
      $('unlockAudioHint').addEventListener('click', () => {
        if (role === 'staff' && !isIOSNonSafariBrowser() && !isIOSBrowserNotInstalled()) {
          enableAutomaticLockScreenAlerts(true);
        }
      });
    }

    $('staffLockPushBtn').addEventListener('click', () => {
      if (nativePushSubscribed) {
        showToast('🔔 공식 잠금화면 푸시(APNs/FCM)가 정상 켜져 있습니다!');
        return;
      }
      if (isIOSNonSafariBrowser()) {
        const u = new URL(window.location.href);
        u.search = '';
        u.searchParams.set('role', 'staff');
        u.searchParams.set('room', roomCode);
        navigator.clipboard?.writeText(u.toString()).catch(() => {});
        showToast('📋 복사 완료! 아이폰 Safari에 붙여넣고 [공유(□↑) → 홈 화면에 추가]로 열면 잠금푸시가 켜집니다.');
        return;
      }
      if (bgKeepAliveEnabled && bgKeepAliveRunning && isIOSBrowserNotInstalled()) {
        showToast('📱 아이폰 Safari 하단 공유(□↑) → [홈 화면에 추가] 후 열면 화면을 꺼도 공식 푸시가 옵니다!');
        return;
      }
      enableAutomaticLockScreenAlerts(true);
    });
    if ($('staffDirectPushTestBtn')) {
      $('staffDirectPushTestBtn').addEventListener('click', async () => {
        if (isIOSNonSafariBrowser()) {
          const u = new URL(window.location.href);
          u.search = '';
          u.searchParams.set('role', 'staff');
          u.searchParams.set('room', roomCode);
          navigator.clipboard?.writeText(u.toString()).catch(() => {});
          showToast('📋 복사 완료! Safari 주소창에 붙여넣고 [공유(□↑) → 홈 화면에 추가]로 열어주세요.');
          return;
        }
        if (nativePushSubscribed) {
          await sendDirectSelfPushTest();
        } else {
          await enableAutomaticLockScreenAlerts(true);
          if (nativePushSubscribed) {
            setTimeout(() => sendDirectSelfPushTest(), 500);
          }
        }
      });
    }

    $('staffWakeLockBtn').addEventListener('click', toggleWakeLock);
    $('staffTestSoundBtn').addEventListener('click', async () => {
      await enableAutomaticLockScreenAlerts(false);
      playChime(false);
      const flash = $('flashOverlay');
      flash.classList.remove('flash-active');
      void flash.offsetWidth;
      flash.classList.add('flash-active');
      showSystemLockNotification('더하는교회호출 · 🔔 알림 테스트', '화면이 꺼져도 이렇게 잠금화면 배너와 소리가 울립니다.', 'test-alert', false);
      showToast('🔔 알림음 + 잠금화면 배너 테스트 완료!');
    });

    // Settings: Room Code, Share Invites, ntfy Copy, Reset Buttons
    $('sharePastorLinkBtn').addEventListener('click', () => shareInviteLink('pastor'));
    $('shareStaffLinkBtn').addEventListener('click', () => shareInviteLink('staff'));

    $('settingsSaveRoomBtn').addEventListener('click', () => {
      const next = $('settingsRoomCodeInput').value.trim();
      if (!next) { showToast('방 코드를 입력해 주세요.'); return; }
      roomCode = next;
      safeStorageSet('churchcall_room_code', roomCode);
      if (transportMode === 'cloud') {
        initialLoadCompleted = false;
        lastAppliedRev = -1;
        seenWaitingAlertIds.clear();
        seenAckedAlertIds.clear();
        connectCloudRealtime();
      }
      if (role === 'staff') registerNativeWebPush(false);
      syncNativeBridge();
      updateConnectionBadges(true);
      renderAllViews();
      showToast(`🌿 방 코드 [${roomCode}] 연결 완료!`);
    });

    $('settingsEnableAutoPushBtn').addEventListener('click', async () => {
      if (nativePushSubscribed) {
        playChime(false);
        await sendDirectSelfPushTest();
        return;
      }
      if (isIOSNonSafariBrowser()) {
        const u = new URL(window.location.href);
        u.search = '';
        u.searchParams.set('role', 'staff');
        u.searchParams.set('room', roomCode);
        navigator.clipboard?.writeText(u.toString()).catch(() => {});
        showToast('📋 복사 완료! 아이폰 Safari 주소창에 붙여넣고 [공유(□↑) → 홈 화면에 추가]로 열어주세요.');
        return;
      }
      await enableAutomaticLockScreenAlerts(true);
    });

    // Wake-up & network-recovery watchdog: catches any missed call instantly when screen unlocks or network returns
    const handleWakeSync = () => {
      if (document.visibilityState === 'visible') {
        syncAppBadge();
        if (swRegistration) swRegistration.update().catch(() => {});
        if (transportMode === 'cloud') {
          pollCloudRoomState(false);
          if (!cloudWsConnected || Date.now() - lastCloudActivityTs > 25000) connectCloudRealtime();
        }
        if (role === 'staff' && bgKeepAliveEnabled && !bgKeepAliveRunning && audioUnlocked) {
          startBackgroundKeepAlive();
        }
      }
    };
    document.addEventListener('visibilitychange', handleWakeSync);
    window.addEventListener('pageshow', handleWakeSync);
    window.addEventListener('focus', syncAppBadge);
    window.addEventListener('online', () => {
      if (transportMode === 'cloud') {
        connectCloudRealtime();
      }
    });
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', (ev) => {
        if (ev.data && ev.data.type === 'push_wakeup' && transportMode === 'cloud') {
          pollCloudRoomState(false);
        } else if (ev.data && ev.data.type === 'push_resubscribed' && role === 'staff') {
          registerNativeWebPush(false);
        }
      });
    }

    $('settingsResetBtnsBtn').addEventListener('click', async () => {
      if (transportMode === 'local') {
        await fetch('/api/buttons/reset', { method: 'POST' });
      } else {
        state.buttons = DEFAULT_BUTTONS.map((b) => ({ ...b }));
        saveCachedButtons();
        renderAllViews();
        await postCloudRoom('/room/buttons', { buttons: state.buttons }).catch(() => {});
      }
      showToast('기본 10개 호출 버튼으로 복원했습니다.');
    });

    setInterval(() => { if (role) renderAllViews(); }, 20000);
  }

  initEmojiPicker();
  bindEvents();

  const params = new URLSearchParams(window.location.search);
  const urlRole = params.get('role');
  const urlRoom = params.get('room');
  if (urlRoom && urlRoom.trim()) {
    roomCode = urlRoom.trim();
    safeStorageSet('churchcall_room_code', roomCode);
  }
  const savedRole = safeStorageGet('churchcall_role');
  if (urlRole === 'pastor' || urlRole === 'staff') {
    selectRole(urlRole, true);
  } else if (savedRole === 'pastor' || savedRole === 'staff') {
    selectRole(savedRole, false);
  } else {
    selectRole('', false);
  }

  bootCompleted = true;
  syncAppBadge();
  detectTransportAndConnect();
})();
