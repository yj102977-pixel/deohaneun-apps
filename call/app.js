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
  let nativePushSubscriberCount = 0;
  let subscribedRoomKey = '';
  let keepAliveAudioEl = null;
  let keepAliveBlobUrl = null;
  let swRegistration = null;
  let lastCloudActivityTs = Date.now();
  let wakeLockSentinel = null;
  let sseSource = null;
  let cloudReconnectTimer = null;
  let seenWaitingAlertIds = new Set();
  let initialLoadCompleted = false;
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
      navigator.serviceWorker.register('./sw.js')
        .then((reg) => {
          swRegistration = reg;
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

  function loadCachedAlerts() {
    try {
      const raw = safeStorageGet('churchcall_alerts_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.slice(0, 60);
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

  function isIOSBrowserNotInstalled() {
    const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    const isStandalone = window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
    return isIOS && !isStandalone;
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
        subscribedRoomKey = nextRoomKey;
        nativePushSubscriberCount = Number(data.subscribers || 1);
        updateAutoPushStatusUI();
        if (showFeedback) {
          showToast('🔔 공식 잠금화면 푸시(APNs/FCM) 자동 등록 완료! 앱을 꺼도 알림이 옵니다.');
        }
        return true;
      }
    } catch (err) {
      console.warn('Web Push registration note:', err);
    }
    updateAutoPushStatusUI();
    return false;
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
    const settingsStatus = $('settingsAutoPushStatus');
    const settingsBtn = $('settingsEnableAutoPushBtn');
    const iosNeedsInstall = isIOSBrowserNotInstalled();

    if (staffBtn) {
      staffBtn.classList.toggle('active', bgKeepAliveEnabled || nativePushSubscribed);
      if (nativePushSubscribed) {
        staffBtn.textContent = '🔔 공식푸시 ON';
      } else if (!bgKeepAliveEnabled) {
        staffBtn.textContent = '🔓 잠금수신 꺼짐';
      } else if (bgKeepAliveRunning) {
        staffBtn.textContent = '🔒 잠금수신 ON';
      } else {
        staffBtn.textContent = '🔔 공식푸시 켜기';
      }
    }

    if (settingsStatus) {
      const pushLabel = nativePushSubscribed
        ? `애플·안드로이드 공식 푸시 연결됨 ✅ (앱 완전 종료 시에도 수신)`
        : iosNeedsInstall
          ? '아이폰 Safari 공유(□↑) → 홈 화면에 추가 후 열면 자동 활성화 📱'
          : perm === 'denied'
            ? '기기 설정에서 알림 차단됨 ⚠️'
            : '아래 버튼 1번 탭하면 자동 활성화';
      const bgLabel = bgKeepAliveRunning ? '실시간 대기 유지 중 ✅' : bgKeepAliveEnabled ? '직원용 화면 탭 시 자동 시작' : '꺼짐';
      settingsStatus.innerHTML =
        `• 공식 잠금 푸시: <b>${pushLabel}</b><br/>` +
        `• 백그라운드 수신: <b>${bgLabel}</b><br/>` +
        `• 별도 앱 설치·구독 없이 이 앱 자체에서 바로 잠금화면 알림과 소리가 울립니다.`;
    }
    if (settingsBtn) {
      settingsBtn.textContent = nativePushSubscribed
        ? '✅ 공식 잠금화면 푸시 작동 중 (테스트 전송)'
        : iosNeedsInstall
          ? '📱 홈 화면에 추가 후 공식 푸시 자동 활성화'
          : '🔔 공식 잠금화면 푸시 지금 켜기';
    }
  }

  async function showSystemLockNotification(title, body, tag, isUrgent = false) {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const opts = {
      body,
      icon: './icon.svg',
      badge: './icon.svg',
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
    const hint = $('unlockAudioHint');
    if (hint) hint.style.display = 'none';
    if (role === 'staff' && bgKeepAliveEnabled && !bgKeepAliveRunning) {
      startBackgroundKeepAlive();
    }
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
    connectCloudSSE();
    updateConnectionBadges(true);
    renderAllViews();
  }

  function closeExistingStream() {
    if (sseSource) {
      sseSource.close();
      sseSource = null;
    }
    clearTimeout(cloudReconnectTimer);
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

  function connectCloudSSE() {
    closeExistingStream();
    const syncTopic = `${deriveCloudTopicBase(roomCode)}-sync`;
    const url = `https://ntfy.sh/${encodeURIComponent(syncTopic)}/sse?since=12h`;

    try {
      const es = new EventSource(url);
      sseSource = es;

      es.onopen = () => {
        lastCloudActivityTs = Date.now();
        updateConnectionBadges(true);
        setTimeout(() => { initialLoadCompleted = true; }, 900);
      };

      es.onmessage = (ev) => {
        lastCloudActivityTs = Date.now();
        try {
          const envelope = JSON.parse(ev.data);
          if (envelope.event !== 'message' || !envelope.message) return;
          applyCloudEvent(JSON.parse(envelope.message));
        } catch {}
      };

      es.onerror = () => {
        updateConnectionBadges(false);
        clearTimeout(cloudReconnectTimer);
        cloudReconnectTimer = setTimeout(() => {
          if (transportMode === 'cloud') connectCloudSSE();
        }, 3000);
      };
    } catch {
      updateConnectionBadges(false);
    }
  }

  async function pollMissedCloudEvents() {
    if (transportMode !== 'cloud') return;
    const syncTopic = `${deriveCloudTopicBase(roomCode)}-sync`;
    try {
      const resp = await fetch(`https://ntfy.sh/${encodeURIComponent(syncTopic)}/json?poll=1&since=30m`, { cache: 'no-store' });
      if (!resp.ok) return;
      const text = await resp.text();
      const lines = text.split('\n').filter(Boolean);
      for (const line of lines) {
        try {
          const env = JSON.parse(line);
          if (env.event === 'message' && env.message) {
            applyCloudEvent(JSON.parse(env.message));
          }
        } catch (_) {}
      }
      lastCloudActivityTs = Date.now();
      updateConnectionBadges(true);
    } catch (_) {}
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

  function applyCloudEvent(ev) {
    if (!ev || !ev.kind) return;

    if (ev.kind === 'call' && ev.alert) {
      const exists = state.alerts.find((a) => a.id === ev.alert.id);
      if (!exists) {
        state.alerts.unshift(ev.alert);
        state.alerts = state.alerts.slice(0, 60);
        saveCachedAlerts();
        if (initialLoadCompleted && role === 'staff' && ev.alert.status === 'waiting' && !seenWaitingAlertIds.has(ev.alert.id)) {
          seenWaitingAlertIds.add(ev.alert.id);
          triggerStaffAlertEffects(ev.alert);
        } else {
          seenWaitingAlertIds.add(ev.alert.id);
        }
      }
    } else if (ev.kind === 'respond' && ev.callID) {
      const target = state.alerts.find((a) => a.id === ev.callID);
      if (target) {
        if (ev.action === 'ack') {
          target.status = 'acknowledged';
          target.responderName = ev.responderName || '담당 직원';
          target.acknowledgedAt = ev.at || new Date().toISOString();
          if (initialLoadCompleted && role === 'pastor') {
            showToast(`✋ ${target.responderName}님이 [${target.title}] 호출을 확인했어요!`);
          }
        } else if (ev.action === 'complete') {
          target.status = 'completed';
          if (!target.responderName) target.responderName = ev.responderName || '담당 직원';
          target.completedAt = ev.at || new Date().toISOString();
        } else if (ev.action === 'cancel') {
          target.status = 'cancelled';
          target.completedAt = ev.at || new Date().toISOString();
        }
        saveCachedAlerts();
      }
    } else if (ev.kind === 'buttons_sync' && Array.isArray(ev.buttons)) {
      state.buttons = ev.buttons;
      saveCachedButtons();
    } else if (ev.kind === 'clear_completed') {
      state.alerts = state.alerts.filter((a) => a.status === 'waiting' || a.status === 'acknowledged');
      saveCachedAlerts();
    }

    renderAllViews();
  }

  async function publishCloudEvent(payload, humanPushNotification = null) {
    const topicBase = deriveCloudTopicBase(roomCode);
    const syncTopic = `${topicBase}-sync`;

    const resp = await fetch(`https://ntfy.sh/${encodeURIComponent(syncTopic)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      body: JSON.stringify(payload)
    });
    if (!resp.ok) throw new Error('실시간 클라우드 전송 실패 (인터넷 연결을 확인해 주세요)');

    if (humanPushNotification) {
      fetch(`https://ntfy.sh/${encodeURIComponent(topicBase)}`, {
        method: 'POST',
        headers: {
          Title: humanPushNotification.title,
          Priority: humanPushNotification.isUrgent ? 'urgent' : 'high',
          Tags: humanPushNotification.isUrgent ? 'rotating_light,bell' : 'bell'
        },
        body: humanPushNotification.body
      }).catch(() => {});
    }
  }

  function updateConnectionBadges(isOnline) {
    const dot = $('connLiveDot');
    const lbl = $('connModeLabel');
    const sub = $('connStatusSub');
    const banner = $('settingsConnBanner');
    updateAutoPushStatusUI();

    if (dot) dot.classList.toggle('online', isOnline);
    if (transportMode === 'local') {
      if (lbl) lbl.textContent = isOnline ? '교회 Wi-Fi' : '재연결 중';
      if (sub) sub.textContent = isOnline ? `로컬 실시간 · ${state.serverHostLabel || '연결됨'}` : '교회 Wi-Fi 재연결 중...';
      if (banner) banner.innerHTML = '<b>🌿 교회 Wi-Fi 로컬 실시간 연결됨</b><br/>0.1초 즉시 동기화 중입니다.';
    } else {
      if (lbl) lbl.textContent = isOnline ? `방 ${roomCode.slice(0, 7)}` : '연결 중';
      if (sub) sub.textContent = isOnline ? `폰 실시간 채널 · ${roomCode}` : '실시간 채널 연결 중...';
      if (banner) banner.innerHTML = `<b>📱 폰 단독 실시간 클라우드 모드</b><br/>같은 방 코드(<b>${escapeHtml(roomCode)}</b>)를 쓰는 목사님 폰·직원 폰 전체가 LTE/5G에서도 즉시 연동됩니다.`;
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
        // Also fire official Cloudflare APNs/FCM lock-screen push to staff phones!
        sendNativeWebPushToRoom({ title: pushTitle, body: pushBody, tag: callTag, urgent: isUrgent });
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
        applyCloudEvent({ kind: 'call', alert: alertObj });
        await Promise.allSettled([
          publishCloudEvent({ kind: 'call', alert: alertObj }),
          sendNativeWebPushToRoom({ title: pushTitle, body: pushBody, tag: alertObj.id, urgent: isUrgent })
        ]);
      }
      showToast(`${emoji} [${title}] 직원들에게 호출·잠금푸시를 보냈습니다!`);
    } catch (e) {
      showToast(e.message);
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
        const ev = { kind: 'respond', callID, action, responderName: responder, at: new Date().toISOString() };
        applyCloudEvent(ev);
        await publishCloudEvent(ev);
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
        await publishCloudEvent({ kind: 'buttons_sync', buttons: state.buttons }).catch(() => {});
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
        await publishCloudEvent({ kind: 'buttons_sync', buttons: state.buttons }).catch(() => {});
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
        applyCloudEvent({ kind: 'clear_completed' });
        await publishCloudEvent({ kind: 'clear_completed' }).catch(() => {});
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

    if (transportMode === 'local') {
      connectLocalSSE();
    }
    switchTab('call');
  }

  function renderAllViews() {
    const waitingCount = (state.alerts || []).filter((a) => a.status === 'waiting').length;
    const badge = $('tabCallBadge');
    if (badge) {
      badge.style.display = waitingCount > 0 ? 'grid' : 'none';
      badge.textContent = String(waitingCount);
    }

    if (role === 'pastor') renderPastorScreen();
    if (role === 'staff') renderStaffScreen();
    renderMonitorScreen();
    renderSettingsScreen();
  }

  function renderPastorScreen() {
    const pill = $('pastorStaffCountPill');
    pill.textContent = transportMode === 'local'
      ? `직원 ${state.connectedStaffCount || 0}명 연결됨`
      : `방 [${roomCode}] 실시간`;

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
    if (!filtered.length) {
      list.innerHTML = '<div class="empty-staff-box"><div class="empty-staff-icon">📋</div><div class="empty-staff-title">표시할 호출 내역이 없습니다</div><div class="empty-staff-sub">호출이 발생하면 이곳에서 전체 진행 상황을 폰으로 바로 확인할 수 있습니다.</div></div>';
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
    $('staffLockPushBtn').addEventListener('click', () => {
      if (bgKeepAliveEnabled && bgKeepAliveRunning) {
        bgKeepAliveEnabled = false;
        safeStorageSet('churchcall_bg_keepalive', 'off');
        stopBackgroundKeepAlive();
        showToast('잠금화면 백그라운드 대기를 껐습니다.');
      } else {
        enableAutomaticLockScreenAlerts(true);
      }
    });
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
        connectCloudSSE();
      }
      if (role === 'staff') registerNativeWebPush(false);
      updateConnectionBadges(true);
      renderAllViews();
      showToast(`🌿 방 코드 [${roomCode}] 연결 완료!`);
    });

    $('settingsEnableAutoPushBtn').addEventListener('click', async () => {
      if (nativePushSubscribed) {
        playChime(false);
        const res = await sendNativeWebPushToRoom({
          title: '더하는교회호출 · 🔔 공식 잠금푸시 테스트',
          body: '화면이 꺼져 있거나 앱을 닫아도 이렇게 푸시가 도착합니다!',
          tag: `test-${Date.now()}`,
          urgent: false
        });
        showToast(res && res.sent > 0 ? `✅ 공식 푸시 발송 성공 (${res.sent}대 수신)!` : '✅ 테스트 푸시를 전송했습니다!');
        return;
      }
      await enableAutomaticLockScreenAlerts(true);
    });

    // Wake-up & network-recovery watchdog: catches any missed call instantly when screen unlocks or network returns
    const handleWakeSync = () => {
      if (document.visibilityState === 'visible') {
        if (transportMode === 'cloud') {
          pollMissedCloudEvents();
          if (Date.now() - lastCloudActivityTs > 25000) connectCloudSSE();
        }
        if (role === 'staff' && bgKeepAliveEnabled && !bgKeepAliveRunning && audioUnlocked) {
          startBackgroundKeepAlive();
        }
      }
    };
    document.addEventListener('visibilitychange', handleWakeSync);
    window.addEventListener('pageshow', handleWakeSync);
    window.addEventListener('online', () => {
      if (transportMode === 'cloud') {
        connectCloudSSE();
        pollMissedCloudEvents();
      }
    });
    // Background heartbeat every 25s keeps Staff connected even if SSE dropped quietly
    setInterval(() => {
      if (role === 'staff' && transportMode === 'cloud') {
        pollMissedCloudEvents();
      }
    }, 25000);

    $('settingsResetBtnsBtn').addEventListener('click', async () => {
      if (transportMode === 'local') {
        await fetch('/api/buttons/reset', { method: 'POST' });
      } else {
        state.buttons = DEFAULT_BUTTONS.map((b) => ({ ...b }));
        saveCachedButtons();
        renderAllViews();
        await publishCloudEvent({ kind: 'buttons_sync', buttons: state.buttons }).catch(() => {});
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

  detectTransportAndConnect();
})();
