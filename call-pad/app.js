/**
 * 더하는교회호출 패드 (ChurchCall Pad Overlay Edition)
 * - Independent Pad app synced 100% live with standard /call/ via Cloudflare ChurchCallRoom
 * - 1-Time Pastor Password Gate (shared across Phone + Pad + Android Pad APK)
 * - Built-in Sermon PDF / Image Reader with Draggable Right/Bottom Floating Call Overlay
 * - Bridges to Native Android Pad Overlay Service when running inside DeohaneunChurchCall_Pad.apk
 */
(function () {
  'use strict';

  const WORKER_HTTP = 'https://churchcall-push.yj102977.workers.dev';
  const WORKER_WS   = 'wss://churchcall-push.yj102977.workers.dev';
  const DEFAULT_ROOM_CODE = '더하는교회-7070';

  const EMOJIS = [
    '❄️', '🌬️', '💧', '☕', '🍵', '💡',
    '🔊', '🔉', '🎤', '🔥', '📺', '🚪',
    '🙏', '📖', '🎵', '🔔', '🚗', '📞'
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

  // ========================================================================
  // State
  // ========================================================================
  const state = {
    roomCode: safeGet('churchcall_room_code') || DEFAULT_ROOM_CODE,
    deviceId: safeGet('churchcall_pad_device_id') || '',
    unlocked: false,
    pinMode: 'verify', // 'setup' | 'verify' | 'change'
    handlePos: loadSavedHandlePos(), // { xRatio: 0..1, yRatio: 0..1 } anywhere on screen!
    overlayStyle: safeGet('churchcall_pad_ov_style') || 'sidebar', // 'panel' | 'sidebar' | 'wheel'
    overlayScale: Math.max(0.65, Math.min(1.35, parseFloat(safeGet('churchcall_pad_ov_scale') || '0.95') || 0.95)),
    handleScale: Math.max(0.70, Math.min(1.30, parseFloat(safeGet('churchcall_pad_fh_scale') || '1.0') || 1.0)),
    gearAngleDeg: 0,
    drawerOpen: false,
    editMode: false,
    autoCollapse: safeGet('churchcall_pad_autoclose') !== 'off',

    buttons: loadCachedButtons(),
    alerts: [],
    connectedStaffCount: 0,
    pushSubscribers: 0,
    rev: -1,

    // WebSocket
    ws: null,
    wsConnected: false,
    wsPingTimer: null,
    wsReconnectTimer: null,
    pollTimer: null,

    // PDF / Sermon Document Viewer
    pdfDoc: null,
    docType: null, // 'pdf' | 'images' | 'embed'
    docImages: [],
    docEmbedUrl: '',
    currentPage: 1,
    totalPages: 0,
    zoom: 1.0,
    paperTone: 'normal', // 'normal' | 'sepia' | 'night'
    pageTurnMode: safeGet('churchcall_pad_page_turn') || 'vertical', // 'vertical' | 'swipe-ltr' | 'swipe-rtl'

    // Button Editor
    editingBtnId: null,
    edEmoji: '☕',
    edColor: 'mint'
  };

  if (!state.deviceId) {
    state.deviceId = 'pad-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
    safeSet('churchcall_pad_device_id', state.deviceId);
  }

  // ========================================================================
  // Helpers (EXACT SAME roomKey & SHA-256 formula as standard /call/!)
  // ========================================================================
  function safeGet(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }
  function safeSet(k, v) { try { localStorage.setItem(k, v); } catch (_) {} }

  function loadSavedHandlePos() {
    try {
      const raw = safeGet('churchcall_pad_pos_xy');
      if (raw) {
        const p = JSON.parse(raw);
        if (typeof p.xRatio === 'number' && typeof p.yRatio === 'number') {
          return {
            xRatio: Math.max(0, Math.min(1, p.xRatio)),
            yRatio: Math.max(0, Math.min(1, p.yRatio))
          };
        }
      }
    } catch (_) {}
    return { xRatio: 0.98, yRatio: 0.50 }; // Default: right edge center
  }

  function saveHandlePos() {
    safeSet('churchcall_pad_pos_xy', JSON.stringify(state.handlePos));
  }

  // Real Apple Taptic Engine Haptic on iOS/iPadOS 17.4+ Safari/PWA + Android vibrate
  let appleHapticLabel = null;
  function triggerTapHaptic() {
    if (navigator.vibrate) {
      try { navigator.vibrate(40); } catch (_) {}
    }
    try {
      if (!appleHapticLabel && typeof document !== 'undefined') {
        const lbl = document.createElement('label');
        lbl.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;pointer-events:none;';
        const inp = document.createElement('input');
        inp.type = 'checkbox';
        inp.setAttribute('switch', '');
        lbl.appendChild(inp);
        document.body.appendChild(lbl);
        appleHapticLabel = lbl;
      }
      if (appleHapticLabel) appleHapticLabel.click();
    } catch (_) {}
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function loadCachedButtons() {
    try {
      const raw = safeGet('churchcall_buttons_v2');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) return parsed;
      }
    } catch (_) {}
    return DEFAULT_BUTTONS.map((b) => ({ ...b }));
  }

  function saveCachedButtons() {
    safeSet('churchcall_buttons_v2', JSON.stringify(state.buttons));
  }

  function deriveRoomKey(code) {
    const clean = (code || DEFAULT_ROOM_CODE).trim().toLowerCase();
    let h1 = 2166136261 >>> 0;
    let h2 = 33554467 >>> 0;
    for (let i = 0; i < clean.length; i++) {
      const c = clean.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
      h2 = Math.imul(h2 ^ (c + i * 31), 2246822519) >>> 0;
    }
    return `churchcall-${h1.toString(36)}${h2.toString(36)}`;
  }

  function sha256FallbackHex(text) {
    const bytes = new TextEncoder().encode(text);
    const K = [
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
    ];
    let H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const bitLen = bytes.length * 8;
    const padLen = ((bytes.length + 9 + 63) & ~63);
    const buf = new Uint8Array(padLen);
    buf.set(bytes);
    buf[bytes.length] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
    dv.setUint32(padLen - 4, bitLen >>> 0, false);
    const W = new Uint32Array(64);
    for (let off = 0; off < padLen; off += 64) {
      for (let i = 0; i < 16; i++) W[i] = dv.getUint32(off + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = ((W[i-15] >>> 7) | (W[i-15] << 25)) ^ ((W[i-15] >>> 18) | (W[i-15] << 14)) ^ (W[i-15] >>> 3);
        const s1 = ((W[i-2] >>> 17) | (W[i-2] << 15)) ^ ((W[i-2] >>> 19) | (W[i-2] << 13)) ^ (W[i-2] >>> 10);
        W[i] = (W[i-16] + s0 + W[i-7] + s1) >>> 0;
      }
      let [a,b,c,d,e,f,g,h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ ((~e) & g);
        const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H = [(H[0]+a)>>>0,(H[1]+b)>>>0,(H[2]+c)>>>0,(H[3]+d)>>>0,(H[4]+e)>>>0,(H[5]+f)>>>0,(H[6]+g)>>>0,(H[7]+h)>>>0];
    }
    return H.map((v) => v.toString(16).padStart(8, '0')).join('');
  }

  async function hashPastorPin(roomKey, pin) {
    const raw = `deohaneun-pastor:${roomKey}:${String(pin || '').trim()}`;
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
      try {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
        return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
      } catch (_) {}
    }
    return sha256FallbackHex(raw);
  }

  function showToast(msg, ms = 2500) {
    const el = $('toast');
    if (!el) return;
    if (window.Moti && typeof window.Moti.showSpringToast === 'function') {
      window.Moti.showSpringToast(el, msg, ms);
      return;
    }
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.add('hidden'), ms);
  }

  function getUnlockKey(roomKey) {
    return `churchcall_pastor_unlock_${roomKey}`;
  }

  function syncAndroidPadBridge() {
    if (window.ChurchCallPadAndroid) {
      try {
        window.ChurchCallPadAndroid.syncConfig(
          deriveRoomKey(state.roomCode),
          state.roomCode,
          state.unlocked ? '1' : '0'
        );
        updateAndroidOverlayBtnUI();
      } catch (_) {}
    }
  }

  function updateAndroidOverlayBtnUI() {
    const btn = $('androidSysOverlayBtn');
    if (!btn || !window.ChurchCallPadAndroid) return;
    btn.classList.remove('hidden');
    try {
      const running = Boolean(window.ChurchCallPadAndroid.isOverlayRunning());
      btn.classList.toggle('active', running);
      btn.textContent = running ? '🟢 다른 앱 위 오버레이 실행 중 (끄기)' : '🪟 다른 앱 위에 오버레이 띄우기';
    } catch (_) {}
  }

  // ========================================================================
  // Pastor 1-Time Password Gate (Identical to standard /call/!)
  // ========================================================================
  function setPinError(msg) {
    const el = $('pinErrorBox');
    if (!msg) { el.classList.add('hidden'); el.textContent = ''; }
    else { el.classList.remove('hidden'); el.textContent = msg; }
  }

  function showPinGate(mode) {
    state.pinMode = mode;
    setPinError('');
    $('pinGateRoomLabel').textContent = state.roomCode;
    $('pinGateRoomInput').value = state.roomCode;
    $('pinCurrentInput').value = '';
    $('pinMainInput').value = '';
    $('pinConfirmInput').value = '';

    if (mode === 'setup') {
      $('pinGateTitle').textContent = '🔐 목사님 비밀번호 최초 설정';
      $('pinGateSub').textContent = '처음 한 번만 설정해 두시면 목사님 폰과 패드에서 최초 1회 입력만으로 자동 로그인됩니다.';
      $('pinMainLabel').textContent = '새 비밀번호 (4자리 이상)';
      $('pinCurrentGroup').classList.add('hidden');
      $('pinConfirmGroup').classList.remove('hidden');
      $('pinSubmitBtn').textContent = '비밀번호 설정하고 패드 시작';
      $('pinCancelChangeBtn').classList.add('hidden');
    } else if (mode === 'change') {
      $('pinGateTitle').textContent = '🔐 목사님 비밀번호 변경';
      $('pinGateSub').textContent = '비밀번호를 변경하면 폰과 다른 기기에서 새 비밀번호로 1회 다시 인증합니다.';
      $('pinMainLabel').textContent = '새 비밀번호 (4자리 이상)';
      $('pinCurrentGroup').classList.remove('hidden');
      $('pinConfirmGroup').classList.remove('hidden');
      $('pinSubmitBtn').textContent = '비밀번호 변경하기';
      $('pinCancelChangeBtn').classList.remove('hidden');
    } else {
      $('pinGateTitle').textContent = '🔐 목사님 패드 인증 (최초 1회)';
      $('pinGateSub').textContent = '목사님이 설정하신 비밀번호를 한 번만 입력하시면 이 패드에 자동 기억됩니다.';
      $('pinMainLabel').textContent = '목사님 비밀번호';
      $('pinCurrentGroup').classList.add('hidden');
      $('pinConfirmGroup').classList.add('hidden');
      $('pinSubmitBtn').textContent = '인증하고 패드 열기';
      $('pinCancelChangeBtn').classList.add('hidden');
    }

    if (window.Moti) window.Moti.openModal($('pinGateOverlay'), 'grid');
    else $('pinGateOverlay').classList.remove('hidden');
    if (mode !== 'change') $('padWorkspace').classList.add('hidden');
    setTimeout(() => (mode === 'change' ? $('pinCurrentInput') : $('pinMainInput'))?.focus(), 80);
  }

  function enterUnlockedPad() {
    state.unlocked = true;
    if (window.Moti) window.Moti.closeModal($('pinGateOverlay'), true);
    else $('pinGateOverlay').classList.add('hidden');
    $('padWorkspace').classList.remove('hidden');
    applyDockPosition();
    updateResponsiveLayout();
    renderAllCallViews();
    const hw = $('floatingHandleWrap');
    if (hw) {
      hw.classList.remove('moti-handle-pop');
      void hw.offsetWidth;
      hw.classList.add('moti-handle-pop');
    }
    if (window.Moti && !$('slideOverStrip').classList.contains('hidden')) {
      window.Moti.staggerChildren($('soButtonsGrid'), '.call-tile', 26, 260);
    }
    connectRealtime();
    syncAndroidPadBridge();
  }

  async function checkPastorAuthAndBoot() {
    const roomKey = deriveRoomKey(state.roomCode);
    const localVer = Number(safeGet(getUnlockKey(roomKey)) || 0);
    try {
      const res = await fetch(`${WORKER_HTTP}/room/pastor-auth/status?roomKey=${encodeURIComponent(roomKey)}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('status_err');
      const data = await res.json();
      if (data && data.hasPin) {
        if (localVer > 0 && localVer === Number(data.pinVersion || 0)) {
          enterUnlockedPad();
          return;
        }
        showPinGate('verify');
        return;
      }
      // Universal 1004 gate already unlocked entry; no redundant mandatory setup unless Pastor chooses extra lock in Settings!
      enterUnlockedPad();
    } catch (_) {
      enterUnlockedPad();
    }
  }

  async function submitPinForm() {
    const roomKey = deriveRoomKey(state.roomCode);
    const pin = ($('pinMainInput').value || '').trim();
    const confirmPin = ($('pinConfirmInput').value || '').trim();
    const currPin = ($('pinCurrentInput').value || '').trim();
    setPinError('');

    if (pin.length < 4) {
      setPinError('비밀번호는 4자리 이상 입력해 주세요.');
      return;
    }

    const btn = $('pinSubmitBtn');
    btn.disabled = true;

    try {
      if (state.pinMode === 'setup') {
        if (pin !== confirmPin) { setPinError('두 비밀번호가 서로 다릅니다.'); return; }
        const pinHash = await hashPastorPin(roomKey, pin);
        const res = await fetch(`${WORKER_HTTP}/room/pastor-auth/setup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomKey, pinHash })
        });
        const data = await res.json();
        if (res.status === 409) {
          showPinGate('verify');
          setPinError('이미 설정된 비밀번호가 있습니다. 설정된 비밀번호를 입력해 주세요.');
          return;
        }
        if (!res.ok || !data.ok) throw new Error('setup_fail');
        safeSet(getUnlockKey(roomKey), String(data.pinVersion || 1));
        enterUnlockedPad();
        showToast('🔐 목사님 비밀번호가 설정되었습니다! (폰과 패드 자동 연동)');
        return;
      }

      if (state.pinMode === 'change') {
        if (!currPin) { setPinError('현재 비밀번호를 입력해 주세요.'); return; }
        if (pin !== confirmPin) { setPinError('새 비밀번호 확인이 일치하지 않습니다.'); return; }
        const [currentPinHash, newPinHash] = await Promise.all([
          hashPastorPin(roomKey, currPin),
          hashPastorPin(roomKey, pin)
        ]);
        const res = await fetch(`${WORKER_HTTP}/room/pastor-auth/change`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomKey, currentPinHash, newPinHash })
        });
        const data = await res.json();
        if (res.status === 403 || data.error === 'wrong_current_pin') {
          setPinError('현재 비밀번호가 일치하지 않습니다.');
          return;
        }
        if (!res.ok || !data.ok) throw new Error('change_fail');
        safeSet(getUnlockKey(roomKey), String(data.pinVersion || 1));
        if (window.Moti) window.Moti.closeModal($('pinGateOverlay'), true);
        else $('pinGateOverlay').classList.add('hidden');
        showToast('🔐 비밀번호를 변경했습니다!');
        return;
      }

      // verify
      const pinHash = await hashPastorPin(roomKey, pin);
      const res = await fetch(`${WORKER_HTTP}/room/pastor-auth/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomKey, pinHash })
      });
      const data = await res.json();
      if (!data.hasPin) { showPinGate('setup'); return; }
      if (!data.valid) { setPinError('비밀번호가 일치하지 않습니다.'); return; }
      safeSet(getUnlockKey(roomKey), String(data.pinVersion || 1));
      enterUnlockedPad();
      showToast('🔐 인증 완료! 다음부터는 바로 열립니다.');
    } catch (_) {
      setPinError('서버 연결에 실패했습니다. Wi-Fi 또는 데이터를 확인해 주세요.');
    } finally {
      btn.disabled = false;
    }
  }

  // ========================================================================
  // Real-Time Sync with Standard /call/ (Cloudflare ChurchCallRoom)
  // ========================================================================
  function disconnectRealtime() {
    clearInterval(state.wsPingTimer); state.wsPingTimer = null;
    clearInterval(state.pollTimer); state.pollTimer = null;
    clearTimeout(state.wsReconnectTimer); state.wsReconnectTimer = null;
    if (state.ws) {
      try { state.ws.onclose = null; state.ws.onerror = null; state.ws.close(); } catch (_) {}
      state.ws = null;
    }
    state.wsConnected = false;
  }

  function connectRealtime() {
    disconnectRealtime();
    if (!state.unlocked) return;
    const roomKey = deriveRoomKey(state.roomCode);

    pollRoomState();

    try {
      const ws = new WebSocket(`${WORKER_WS}/ws?roomKey=${encodeURIComponent(roomKey)}&role=pastor&deviceId=${encodeURIComponent(state.deviceId)}&name=${encodeURIComponent('목사님 패드')}`);
      state.ws = ws;

      ws.onopen = () => {
        state.wsConnected = true;
        updateConnectionUI();
        state.wsPingTimer = setInterval(() => {
          if (state.ws && state.ws.readyState === WebSocket.OPEN) {
            try { state.ws.send('ping'); } catch (_) {}
          }
        }, 24000);
      };

      ws.onmessage = (ev) => {
        if (ev.data === 'pong') return;
        try {
          const msg = JSON.parse(ev.data);
          if (msg && msg.type === 'state') applyRoomSnapshot(msg);
        } catch (_) {}
      };

      ws.onclose = () => {
        state.wsConnected = false;
        clearInterval(state.wsPingTimer);
        updateConnectionUI();
        state.wsReconnectTimer = setTimeout(() => connectRealtime(), 2800);
      };

      ws.onerror = () => { try { ws.close(); } catch (_) {} };
    } catch (_) {}

    state.pollTimer = setInterval(() => {
      if (!state.wsConnected) pollRoomState();
    }, 3000);
  }

  async function pollRoomState() {
    const roomKey = deriveRoomKey(state.roomCode);
    try {
      const res = await fetch(`${WORKER_HTTP}/room/state?roomKey=${encodeURIComponent(roomKey)}&role=pastor&deviceId=${encodeURIComponent(state.deviceId)}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.ok) applyRoomSnapshot(data);
    } catch (_) {}
  }

  function applyRoomSnapshot(snap) {
    if (!snap) return;
    const prevAckIds = new Set(state.alerts.filter((a) => a.status === 'acknowledged').map((a) => a.id));

    if (typeof snap.rev === 'number') state.rev = snap.rev;
    if (Array.isArray(snap.buttons) && snap.buttons.length > 0) {
      state.buttons = snap.buttons;
      saveCachedButtons();
    }
    if (Array.isArray(snap.alerts)) {
      state.alerts = snap.alerts;
    }
    if (typeof snap.connectedStaffCount === 'number') state.connectedStaffCount = snap.connectedStaffCount;
    if (typeof snap.pushSubscribers === 'number') state.pushSubscribers = snap.pushSubscribers;

    // Enforce remote Pastor PIN rotation if changed on Phone
    if (state.unlocked && snap.hasPastorPin && Number(snap.pinVersion || 0) > 0) {
      const roomKey = deriveRoomKey(state.roomCode);
      const localVer = Number(safeGet(getUnlockKey(roomKey)) || 0);
      if (localVer !== Number(snap.pinVersion)) {
        state.unlocked = false;
        showPinGate('verify');
        return;
      }
    }

    // Celebrate when Staff acknowledges a waiting call!
    const newlyAcked = state.alerts.find((a) => a.status === 'acknowledged' && !prevAckIds.has(a.id));
    if (newlyAcked) {
      showToast(`✋ ${newlyAcked.responderName || '직원'}님이 [${newlyAcked.title}] 확인했어요!`, 3200);
    }

    updateConnectionUI();
    renderAllCallViews();
  }

  async function sendCall(btnObj, customNote = '') {
    const roomKey = deriveRoomKey(state.roomCode);
    const alert = {
      id: 'call-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      buttonID: btnObj.id || null,
      title: btnObj.label || btnObj.title || '목사님 호출',
      subtitle: btnObj.subtitle || '',
      emoji: btnObj.emoji || '🔔',
      color: btnObj.color || 'mint',
      isUrgent: Boolean(btnObj.isUrgent),
      senderName: '목사님',
      note: customNote || '',
      createdAt: new Date().toISOString(),
      status: 'waiting',
      responderName: null,
      acknowledgedAt: null,
      completedAt: null
    };

    try {
      const res = await fetch(`${WORKER_HTTP}/room/call`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomKey,
          alert,
          pushTitle: `${alert.isUrgent ? '🚨 [긴급] ' : ''}더하는교회호출 · ${alert.emoji} ${alert.title}`,
          pushBody: `목사님 호출${alert.note ? ' — ' + alert.note : (alert.subtitle ? ' (' + alert.subtitle + ')' : '')}`,
          clientMeta: {
            deviceId: state.deviceId,
            deviceLabel: (function () {
              const ua = navigator.userAgent || '';
              const isPWA = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
              let os = '기기';
              if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) os = 'iPad';
              else if (/iPhone/i.test(ua)) os = 'iPhone';
              else if (/Android/i.test(ua)) os = 'Android';
              else if (/Macintosh/i.test(ua)) os = 'Mac';
              else if (/Windows/i.test(ua)) os = 'Windows';
              return `${os}${isPWA ? ' PWA' : ' Web'} (${window.screen?.width || 0}x${window.screen?.height || 0})`;
            })(),
            sourceApp: 'call-pad'
          }
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error('send_err');
      applyRoomSnapshot(data);
      triggerTapHaptic();
      showToast(`${alert.emoji} [${alert.title}] 호출 전송 완료!`);

      if (state.autoCollapse && state.drawerOpen) {
        setTimeout(() => setDrawerOpen(false), 380);
      }
    } catch (_) {
      showToast('호출 전송 실패 — 네트워크를 확인해 주세요.');
    }
  }

  async function cancelCall(callID) {
    const roomKey = deriveRoomKey(state.roomCode);
    try {
      const res = await fetch(`${WORKER_HTTP}/room/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomKey,
          callID,
          action: 'cancel',
          responderName: '목사님 패드',
          at: new Date().toISOString(),
          clientMeta: {
            deviceId: state.deviceId,
            deviceLabel: (function () {
              const ua = navigator.userAgent || '';
              const isPWA = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
              let os = '기기';
              if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) os = 'iPad';
              else if (/iPhone/i.test(ua)) os = 'iPhone';
              else if (/Android/i.test(ua)) os = 'Android';
              else if (/Macintosh/i.test(ua)) os = 'Mac';
              else if (/Windows/i.test(ua)) os = 'Windows';
              return `${os}${isPWA ? ' PWA' : ' Web'} (${window.screen?.width || 0}x${window.screen?.height || 0})`;
            })(),
            sourceApp: 'call-pad'
          }
        })
      });
      const data = await res.json();
      if (data && data.ok) applyRoomSnapshot(data);
      showToast('호출을 취소했습니다.');
    } catch (_) {}
  }

  async function syncButtonsToServer() {
    const roomKey = deriveRoomKey(state.roomCode);
    saveCachedButtons();
    renderAllCallViews();
    try {
      const res = await fetch(`${WORKER_HTTP}/room/buttons`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomKey, buttons: state.buttons })
      });
      const data = await res.json();
      if (data && data.ok) applyRoomSnapshot(data);
    } catch (_) {}
  }

  // ========================================================================
  // UI Rendering (Overlay Drawer + Floating Handle + Slide Over Strip)
  // ========================================================================
  function updateConnectionUI() {
    const dot = $('connDot');
    const txt = $('connText');
    const staffLabel = state.connectedStaffCount > 0
      ? `직원 ${state.connectedStaffCount}명 접속`
      : (state.pushSubscribers > 0 ? `푸시 ${state.pushSubscribers}대 대기` : `방 ${state.roomCode}`);
    if (dot) dot.className = 'live-dot ' + (state.wsConnected ? 'online' : '');
    if (txt) txt.textContent = state.wsConnected ? staffLabel : '연결 확인 중...';
    if ($('odStaffCount')) $('odStaffCount').textContent = staffLabel;
    if ($('soStaffBadge')) $('soStaffBadge').textContent = staffLabel;

    const statusBox = $('setStatusBox');
    if (statusBox) {
      statusBox.innerHTML =
        `• 방 코드: <b>${escapeHtml(state.roomCode)}</b> (폰과 동일 채널)<br/>` +
        `• 실시간 연결: <b>${state.wsConnected ? '🟢 Cloudflare 초고속 연결됨' : '🟡 자동 동기화 중'}</b><br/>` +
        `• 직원 연결: <b>실시간 ${state.connectedStaffCount}명 · 잠금푸시 ${state.pushSubscribers}대</b><br/>` +
        `• 동기화된 호출 버튼: <b>${state.buttons.length}개</b>`;
    }
  }

  function renderActiveCallsInto(host) {
    if (!host) return;
    const active = (state.alerts || []).filter((a) => a.status === 'waiting' || a.status === 'acknowledged').slice(0, 3);
    if (!active.length) {
      host.innerHTML = '';
      return;
    }
    host.innerHTML = active.map((a) => {
      const isAck = a.status === 'acknowledged';
      const stText = isAck ? `✋ ${escapeHtml(a.responderName || '직원')} 확인 중` : '⏳ 직원 확인 대기';
      return `
        <div class="ac-item ${isAck ? 'acked' : ''}">
          <span>${escapeHtml(a.emoji)} <b>${escapeHtml(a.title)}</b> · ${stText}</span>
          <button type="button" class="ac-cancel-btn" data-cancel-call="${escapeHtml(a.id)}">취소</button>
        </div>
      `;
    }).join('');
  }

  function renderButtonsInto(host) {
    if (!host) return;
    host.innerHTML = state.buttons.map((b) => `
      <button type="button" class="call-tile c-${escapeHtml(b.color || 'mint')}" data-btn-id="${escapeHtml(b.id)}">
        ${state.editMode ? '<span class="ct-edit-badge">✎ 수정</span>' : (b.isUrgent ? '<span class="ct-urgent">🚨</span>' : '')}
        <span class="ct-emo">${escapeHtml(b.emoji || '🔔')}</span>
        <span class="ct-label">${escapeHtml(b.label)}</span>
        ${b.subtitle ? `<span class="ct-sub">${escapeHtml(b.subtitle)}</span>` : ''}
      </button>
    `).join('');
  }

  function renderAllCallViews() {
    renderActiveCallsInto($('odActiveCalls'));
    renderActiveCallsInto($('soActiveBanner'));
    renderButtonsInto($('odButtonsGrid'));
    renderButtonsInto($('soButtonsGrid'));
    renderGearWheel();

    // Update Floating Handle & Center Gear Hub live status
    const pill = $('fhStatusPill');
    const gearLbl = $('gearCenterLabel');
    const waiting = state.alerts.filter((a) => a.status === 'waiting');
    const acked = state.alerts.filter((a) => a.status === 'acknowledged');
    if (pill) {
      if (acked.length > 0) {
        pill.textContent = `✋ ${acked[0].responderName || '확인됨'}`;
        pill.classList.remove('hidden');
      } else if (waiting.length > 0) {
        pill.textContent = `⏳ 대기 ${waiting.length}`;
        pill.classList.remove('hidden');
      } else {
        pill.classList.add('hidden');
      }
    }
    if (gearLbl) {
      if (acked.length > 0) gearLbl.textContent = `✋ ${acked[0].responderName || '확인됨'}`;
      else if (waiting.length > 0) gearLbl.textContent = `⏳ 대기 ${waiting.length}`;
      else gearLbl.textContent = '닫기 ✕';
    }
  }

  // ========================================================================
  // Overlay Style (Panel / Slim 1-Line Sidebar / Rotatable Radial Gear) & Live Sizing
  // ========================================================================
  function applyOverlayStyleAndScale() {
    document.documentElement.style.setProperty('--ov-scale', String(state.overlayScale));
    document.documentElement.style.setProperty('--fh-scale', String(state.handleScale));

    const dr = $('overlayDrawer');
    if (dr) {
      dr.classList.toggle('mode-panel', state.overlayStyle === 'panel');
      dr.classList.toggle('mode-sidebar', state.overlayStyle === 'sidebar');
    }

    document.querySelectorAll('[data-ov-style]').forEach((el) => {
      el.classList.toggle('active', el.dataset.ovStyle === state.overlayStyle);
    });
    document.querySelectorAll('[data-pick-preview-style]').forEach((el) => {
      el.classList.toggle('active', el.dataset.pickPreviewStyle === state.overlayStyle);
    });

    const ovPct = Math.round(state.overlayScale * 100);
    const fhPct = Math.round(state.handleScale * 100);
    if ($('ovScaleRange')) $('ovScaleRange').value = String(ovPct);
    if ($('ovScaleValue')) $('ovScaleValue').textContent = `${ovPct}%`;
    if ($('fhScaleRange')) $('fhScaleRange').value = String(fhPct);
    if ($('fhScaleValue')) $('fhScaleValue').textContent = `${fhPct}%`;

    applyDockPosition();
    if (state.overlayStyle === 'wheel') {
      if (state.drawerOpen) positionGearNearHandle();
      renderGearWheel();
    }
  }

  function setOverlayStyle(nextStyle, reopenIfOpen = true) {
    if (!['panel', 'sidebar', 'wheel'].includes(nextStyle)) return;
    const wasOpen = state.drawerOpen;
    if (wasOpen && reopenIfOpen) {
      // Cleanly hide previous overlay before opening new style
      $('overlayDrawer')?.classList.add('hidden');
      $('radialGearOverlay')?.classList.add('hidden');
    }
    state.overlayStyle = nextStyle;
    safeSet('churchcall_pad_ov_style', nextStyle);
    applyOverlayStyleAndScale();

    if (wasOpen && reopenIfOpen) {
      state.drawerOpen = false;
      setDrawerOpen(true);
    }
    const labels = { panel: '▦ 패널형', sidebar: '▌ 사이드바 한줄형', wheel: '⚙️ 원형 톱니바퀴형' };
    showToast(`오버레이 스타일: ${labels[nextStyle]}`, 1800);
  }

  function adjustOverlayScale(delta) {
    const next = Math.max(0.65, Math.min(1.35, +(state.overlayScale + delta).toFixed(2)));
    state.overlayScale = next;
    safeSet('churchcall_pad_ov_scale', String(next));
    applyOverlayStyleAndScale();
    showToast(`오버레이 크기 ${Math.round(next * 100)}%`, 1300);
  }

  // ---- Borderless Gesture Radial Dial (No teeth, no outer border; touch rotate + pinch/radial drag zoom) ----
  function getGearStageDiameter() {
    const vw = window.innerWidth || 1024;
    return Math.min(336 * state.overlayScale, vw * 0.92);
  }

  function positionGearNearHandle() {
    const gear = $('radialGearOverlay');
    const hw = $('floatingHandleWrap');
    if (!gear || !hw) return;

    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 768;
    const wheelD = getGearStageDiameter();
    const halfW = wheelD / 2 + 12;
    const halfH = wheelD / 2 + 38;

    const hr = hw.getBoundingClientRect();
    let cx = hr.left + hr.width / 2;
    let cy = hr.top + hr.height / 2;
    if (cx <= 0 || cy <= 0) { cx = vw * 0.75; cy = vh * 0.5; }

    cx = (vw <= halfW * 2) ? vw / 2 : Math.max(halfW, Math.min(vw - halfW, cx));
    cy = (vh - 58 <= halfH * 2) ? vh / 2 : Math.max(halfH + 46, Math.min(vh - halfH - 12, cy));

    gear.style.left = `${Math.round(cx)}px`;
    gear.style.top = `${Math.round(cy)}px`;
  }

  function renderGearWheel() {
    const host = $('gearSpokesHost');
    if (!host) return;

    const list = state.buttons.slice(0, 12);
    const n = Math.max(1, list.length);
    const radius = getGearStageDiameter() * 0.35;

    host.innerHTML = list.map((b, i) => {
      const deg = (i * 360) / n - 90 + state.gearAngleDeg;
      const rad = (deg * Math.PI) / 180;
      const x = Math.cos(rad) * radius;
      const y = Math.sin(rad) * radius;
      const shortLbl = (b.label || '').length > 6 ? b.label.slice(0, 6) : b.label;
      return `
        <button type="button" class="gear-spoke-btn c-${escapeHtml(b.color || 'mint')}"
          data-btn-id="${escapeHtml(b.id)}"
          style="transform: translate(${x.toFixed(1)}px, ${y.toFixed(1)}px);"
          title="${escapeHtml(b.label)}">
          <span class="gs-emo">${escapeHtml(b.emoji || '🔔')}</span>
          <span class="gs-lbl">${escapeHtml(shortLbl)}</span>
        </button>
      `;
    }).join('');
  }

  function updateGearRotationVisuals() {
    const host = $('gearSpokesHost');
    if (!host) return;
    const btns = host.querySelectorAll('.gear-spoke-btn');
    const n = Math.max(1, btns.length);
    const radius = getGearStageDiameter() * 0.35;
    btns.forEach((btn, i) => {
      const deg = (i * 360) / n - 90 + state.gearAngleDeg;
      const rad = (deg * Math.PI) / 180;
      const x = Math.cos(rad) * radius;
      const y = Math.sin(rad) * radius;
      btn.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    });
  }

  let scaleBadgeTimer = null;
  function showLiveGearScaleBadge(pct) {
    const b = $('gearScaleBadge');
    if (!b) return;
    b.textContent = `🔍 ${pct}%`;
    b.classList.remove('hidden');
    clearTimeout(scaleBadgeTimer);
    scaleBadgeTimer = setTimeout(() => b.classList.add('hidden'), 850);
  }

  function applyLiveWheelScale(nextScale) {
    const clamped = Math.max(0.65, Math.min(1.35, +nextScale.toFixed(3)));
    state.overlayScale = clamped;
    document.documentElement.style.setProperty('--ov-scale', String(clamped));
    const pct = Math.round(clamped * 100);
    if ($('ovScaleRange')) $('ovScaleRange').value = String(pct);
    if ($('ovScaleValue')) $('ovScaleValue').textContent = `${pct}%`;
    updateGearRotationVisuals();
    showLiveGearScaleBadge(pct);
  }

  function setupGearWheelSpin() {
    const stage = $('gearStage');
    if (!stage) return;

    const pointers = new Map();
    let gestureMode = 'none'; // 'none' | 'pending' | 'rotate' | 'zoom' | 'pinch'
    let moved = false;
    let startX = 0, startY = 0, startR = 0, startAngle = 0, prevAngle = 0, startScale = 1;
    let pinchStartDist = 0, pinchStartScale = 1, pinchPrevAngle = 0;
    let angularVel = 0;
    let momentumRaf = 0;
    let wheelSaveTimer = null;

    const stopMomentum = () => {
      if (momentumRaf) { cancelAnimationFrame(momentumRaf); momentumRaf = 0; }
    };

    const getCenter = () => {
      const r = stage.getBoundingClientRect();
      return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
    };

    const getPolar = (x, y) => {
      const { cx, cy } = getCenter();
      const dx = x - cx;
      const dy = y - cy;
      return {
        r: Math.hypot(dx, dy),
        deg: Math.atan2(dy, dx) * (180 / Math.PI)
      };
    };

    const getTwoPointerMetrics = () => {
      const pts = Array.from(pointers.values());
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      return {
        dist: Math.max(10, Math.hypot(dx, dy)),
        deg: Math.atan2(dy, dx) * (180 / Math.PI)
      };
    };

    // Prevent iPadOS Safari native page pinch-zoom while pinching the radial dial
    stage.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
    stage.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });
    stage.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches.length >= 2) e.preventDefault();
    }, { passive: false });

    stage.addEventListener('pointerdown', (e) => {
      if (e.target.closest('#gearCenterCloseBtn')) return;
      stopMomentum();
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pointers.size === 1) {
        gestureMode = 'pending';
        moved = false;
        angularVel = 0;
        startX = e.clientX;
        startY = e.clientY;
        const p = getPolar(e.clientX, e.clientY);
        startR = p.r;
        startAngle = p.deg;
        prevAngle = p.deg;
        startScale = state.overlayScale;
      } else if (pointers.size === 2) {
        gestureMode = 'pinch';
        moved = true;
        const m = getTwoPointerMetrics();
        pinchStartDist = m.dist;
        pinchStartScale = state.overlayScale;
        pinchPrevAngle = m.deg;
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pointers.size >= 2) {
        const m = getTwoPointerMetrics();
        if (pinchStartDist > 0) {
          applyLiveWheelScale(pinchStartScale * (m.dist / pinchStartDist));
        }
        let dAng = m.deg - pinchPrevAngle;
        if (dAng > 180) dAng -= 360;
        if (dAng < -180) dAng += 360;
        pinchPrevAngle = m.deg;
        if (Math.abs(dAng) > 0.25 && Math.abs(dAng) < 35) {
          state.gearAngleDeg += dAng;
          updateGearRotationVisuals();
        }
        moved = true;
        return;
      }

      if (gestureMode === 'none') return;
      const travel = Math.hypot(e.clientX - startX, e.clientY - startY);
      const p = getPolar(e.clientX, e.clientY);

      if (gestureMode === 'pending') {
        if (travel < 9) return;
        moved = true;
        let dStart = p.deg - startAngle;
        if (dStart > 180) dStart -= 360;
        if (dStart < -180) dStart += 360;
        const radialTravel = Math.abs(p.r - startR);
        const arcTravel = Math.abs(startR * (dStart * Math.PI / 180));
        if (startR >= 36 && radialTravel > arcTravel * 1.55) {
          gestureMode = 'zoom';
        } else {
          gestureMode = 'rotate';
          prevAngle = p.deg;
        }
      }

      if (gestureMode === 'zoom') {
        const ratio = p.r / Math.max(36, startR);
        applyLiveWheelScale(startScale * ratio);
        return;
      }

      if (gestureMode === 'rotate') {
        let delta = p.deg - prevAngle;
        if (delta > 180) delta -= 360;
        if (delta < -180) delta += 360;
        prevAngle = p.deg;
        state.gearAngleDeg += delta;
        angularVel = angularVel * 0.55 + delta * 0.45;
        updateGearRotationVisuals();
      }
    });

    const finishPointer = (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);

      if (pointers.size === 1 && gestureMode === 'pinch') {
        // Remaining finger transitions smoothly to idle until lifted
        safeSet('churchcall_pad_ov_scale', String(state.overlayScale));
        positionGearNearHandle();
        gestureMode = 'none';
        return;
      }

      if (pointers.size === 0) {
        const prevMode = gestureMode;
        gestureMode = 'none';

        if (prevMode === 'zoom' || prevMode === 'pinch') {
          safeSet('churchcall_pad_ov_scale', String(state.overlayScale));
          positionGearNearHandle();
        } else if (prevMode === 'rotate' && Math.abs(angularVel) > 0.7) {
          const step = () => {
            state.gearAngleDeg += angularVel;
            angularVel *= 0.91;
            updateGearRotationVisuals();
            if (Math.abs(angularVel) > 0.14) {
              momentumRaf = requestAnimationFrame(step);
            } else {
              momentumRaf = 0;
            }
          };
          momentumRaf = requestAnimationFrame(step);
        }

        if (moved) {
          stage.dataset.justSpun = '1';
          setTimeout(() => { stage.dataset.justSpun = ''; }, 160);
        }
      }
    };

    window.addEventListener('pointerup', finishPointer);
    window.addEventListener('pointercancel', finishPointer);

    // Trackpad pinch (ctrlKey) zooms; regular scroll rotates
    stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      stopMomentum();
      if (e.ctrlKey || e.metaKey) {
        applyLiveWheelScale(state.overlayScale - e.deltaY * 0.0045);
        clearTimeout(wheelSaveTimer);
        wheelSaveTimer = setTimeout(() => {
          safeSet('churchcall_pad_ov_scale', String(state.overlayScale));
          positionGearNearHandle();
        }, 220);
      } else {
        const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        state.gearAngleDeg += d * 0.25;
        updateGearRotationVisuals();
      }
    }, { passive: false });
  }

  let gearExitTimer = null;
  function setDrawerOpen(open) {
    state.drawerOpen = Boolean(open);
    const dr = $('overlayDrawer');
    const gear = $('radialGearOverlay');
    const sc = $('overlayScrim');

    if (state.overlayStyle === 'wheel') {
      dr?.classList.add('hidden');
      if (state.drawerOpen) {
        clearTimeout(gearExitTimer);
        positionGearNearHandle();
        renderGearWheel();
        if (sc) {
          sc.classList.remove('hidden', 'moti-scrim-out');
          void sc.offsetWidth;
          sc.classList.add('moti-scrim-in');
        }
        gear.classList.remove('hidden', 'moti-gear-out', 'moti-gear-in');
        void gear.offsetWidth;
        gear.classList.add('moti-gear-in');
      } else if (gear && !gear.classList.contains('hidden')) {
        gear.classList.remove('moti-gear-in');
        void gear.offsetWidth;
        gear.classList.add('moti-gear-out');
        if (sc && !sc.classList.contains('hidden')) {
          sc.classList.remove('moti-scrim-in');
          sc.classList.add('moti-scrim-out');
        }
        gearExitTimer = setTimeout(() => {
          gear.classList.add('hidden');
          gear.classList.remove('moti-gear-out');
          if (sc) { sc.classList.add('hidden'); sc.classList.remove('moti-scrim-out'); }
        }, 200);
      }
    } else {
      gear?.classList.add('hidden');
      applyOverlayStyleAndScale();
      if (window.Moti) {
        if (state.drawerOpen) window.Moti.openOverlay(dr, sc);
        else window.Moti.closeOverlay(dr, sc);
      } else {
        dr?.classList.toggle('hidden', !state.drawerOpen);
        sc?.classList.toggle('hidden', !state.drawerOpen);
      }
    }
    $('floatingCallHandle')?.setAttribute('aria-expanded', String(state.drawerOpen));
  }

  function applyDockPosition() {
    const hw = $('floatingHandleWrap');
    const dr = $('overlayDrawer');
    if (!hw) return;

    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 768;
    const rect = hw.getBoundingClientRect();
    const hwW = Math.max(66, rect.width || 68);
    const hwH = Math.max(78, rect.height || 82);
    const minX = 10;
    const maxX = Math.max(minX, vw - hwW - 10);
    const minY = 66;
    const maxY = Math.max(minY, vh - hwH - 14);

    const px = Math.round(minX + (maxX - minX) * state.handlePos.xRatio);
    const py = Math.round(minY + (maxY - minY) * state.handlePos.yRatio);
    hw.style.left = `${px}px`;
    hw.style.top = `${py}px`;

    // Smartly anchor the expanded call drawer near the handle (left / right / bottom)!
    if (dr) {
      dr.classList.remove('pos-right', 'pos-left', 'pos-bottom');
      if (state.handlePos.yRatio > 0.78 && state.handlePos.xRatio > 0.25 && state.handlePos.xRatio < 0.75) {
        dr.classList.add('pos-bottom');
      } else if (state.handlePos.xRatio < 0.42) {
        dr.classList.add('pos-left');
      } else {
        dr.classList.add('pos-right');
      }
    }
  }

  function updateResponsiveLayout() {
    // When in iPad Slide Over narrow pane (<= 430px) and no PDF opened, present clean full vertical call dock!
    const isSlideOver = window.innerWidth <= 430 && !state.docType;
    $('slideOverStrip')?.classList.toggle('hidden', !isSlideOver);
    $('emptyDesk')?.classList.toggle('hidden', isSlideOver || Boolean(state.docType));
    $('floatingHandleWrap')?.classList.toggle('hidden', isSlideOver);
  }

  // ========================================================================
  // Sermon PDF & Image Document Viewer (Stays visible beneath Floating Call!)
  // ========================================================================
  async function handleFileSelection(files) {
    if (!files || !files.length) return;
    const arr = Array.from(files);
    const pdfFile = arr.find((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));

    if (pdfFile) {
      await loadPdfDocument(pdfFile);
      return;
    }

    const imgFiles = arr.filter((f) => f.type.startsWith('image/'));
    if (imgFiles.length) {
      state.docType = 'images';
      state.pdfDoc = null;
      state.docImages = imgFiles.map((f) => URL.createObjectURL(f));
      state.totalPages = state.docImages.length;
      state.currentPage = 1;
      state.zoom = 1.0;
      renderImagePages();
      showToast(`📄 설교 원고 이미지 ${imgFiles.length}장 열림 — 우측 [🌿 호출]로 바로 호출하세요!`);
    }
  }

  async function loadPdfDocument(file) {
    const container = $('docPagesContainer');
    container.innerHTML = '<div style="padding:40px;color:#a7f3d0;font-weight:800;">📄 PDF 설교원고를 불러오는 중...</div>';
    $('emptyDesk').classList.add('hidden');
    $('slideOverStrip').classList.add('hidden');
    $('docViewerWrap').classList.remove('hidden');
    $('docControls').classList.remove('hidden');
    $('floatingHandleWrap').classList.remove('hidden');

    if (window.pdfjsLib) {
      try {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        const arrayBuf = await file.arrayBuffer();
        const pdf = await window.pdfjsLib.getDocument({ data: arrayBuf }).promise;
        state.docType = 'pdf';
        state.pdfDoc = pdf;
        state.totalPages = pdf.numPages;
        state.currentPage = 1;
        state.zoom = 1.0;
        await renderAllPdfPages();
        showToast(`📄 ${file.name} (${pdf.numPages}쪽) 열림 — 우측 [🌿 호출]로 바로 호출하세요!`);
        return;
      } catch (_) {}
    }

    // Fallback: Native browser PDF iframe embed if pdf.js CDN is offline
    state.docType = 'embed';
    if (state.docEmbedUrl) URL.revokeObjectURL(state.docEmbedUrl);
    state.docEmbedUrl = URL.createObjectURL(file);
    state.totalPages = 1;
    state.currentPage = 1;
    container.innerHTML = `<iframe class="doc-embed-fallback" src="${state.docEmbedUrl}" title="설교원고 PDF"></iframe>`;
    updateDocHeaderControls();
    showToast(`📄 ${file.name} 열림!`);
  }

  async function renderAllPdfPages() {
    if (!state.pdfDoc) return;
    const container = $('docPagesContainer');
    container.innerHTML = '';
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const maxStageW = Math.max(320, ($('docStage').clientWidth || 760) - 44);

    for (let p = 1; p <= state.pdfDoc.numPages; p++) {
      const page = await state.pdfDoc.getPage(p);
      const baseVp = page.getViewport({ scale: 1 });
      const fitScale = Math.min(2.2, maxStageW / baseVp.width) * state.zoom;
      const vp = page.getViewport({ scale: fitScale * dpr });

      const canvas = document.createElement('canvas');
      canvas.className = 'doc-page-canvas';
      canvas.dataset.pageNum = String(p);
      canvas.width = Math.round(vp.width);
      canvas.height = Math.round(vp.height);
      canvas.style.width = `${Math.round(vp.width / dpr)}px`;
      canvas.style.height = `${Math.round(vp.height / dpr)}px`;
      container.appendChild(canvas);

      const ctx = canvas.getContext('2d');
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
    }
    applyPageTurnModeUI(false);
    updateDocHeaderControls();
  }

  function renderImagePages() {
    $('emptyDesk').classList.add('hidden');
    $('slideOverStrip').classList.add('hidden');
    $('docViewerWrap').classList.remove('hidden');
    $('docControls').classList.remove('hidden');
    $('floatingHandleWrap').classList.remove('hidden');

    const container = $('docPagesContainer');
    const widthPct = Math.round(state.zoom * 100);
    container.innerHTML = state.docImages.map((src, i) => `
      <img class="doc-page-img" data-page-num="${i + 1}" src="${src}" style="width:${Math.min(180, widthPct)}%;max-width:none;" alt="원고 ${i + 1}쪽" />
    `).join('');
    applyPageTurnModeUI(false);
    updateDocHeaderControls();
  }

  function updateDocHeaderControls() {
    if ($('pageIndicator')) $('pageIndicator').textContent = `${state.currentPage} / ${Math.max(1, state.totalPages)}`;
    if ($('zoomLabel')) $('zoomLabel').textContent = `${Math.round(state.zoom * 100)}%`;
  }

  let docFloatPillTimer = null;
  function showDocFloatPagePill(text) {
    const pill = $('docPageFloatPill');
    if (!pill) return;
    pill.textContent = text;
    pill.classList.remove('hidden');
    clearTimeout(docFloatPillTimer);
    docFloatPillTimer = setTimeout(() => pill.classList.add('hidden'), 1100);
  }

  function syncActiveHorizontalPage(slideFrom = '') {
    const pages = document.querySelectorAll('#docPagesContainer [data-page-num]');
    pages.forEach((el) => {
      const num = parseInt(el.dataset.pageNum || '0', 10);
      const isAct = num === state.currentPage;
      el.classList.toggle('active-page', isAct);
      el.classList.remove('page-slide-from-left', 'page-slide-from-right');
      el.style.transform = '';
      el.style.transition = '';
      if (isAct && slideFrom) {
        void el.offsetWidth;
        el.classList.add(slideFrom === 'left' ? 'page-slide-from-left' : 'page-slide-from-right');
      }
    });
  }

  function applyPageTurnModeUI(scrollToCurrent = true) {
    const wrap = $('docViewerWrap');
    const isHoriz = state.pageTurnMode === 'swipe-ltr' || state.pageTurnMode === 'swipe-rtl';
    if (wrap) wrap.classList.toggle('nav-horizontal', isHoriz);

    document.querySelectorAll('[data-page-turn]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.pageTurn === state.pageTurnMode);
    });

    if (state.totalPages > 0) {
      if (isHoriz) {
        syncActiveHorizontalPage('');
        const stage = $('docStage');
        if (stage) stage.scrollTop = 0;
      } else {
        document.querySelectorAll('#docPagesContainer [data-page-num]').forEach((el) => {
          el.classList.remove('active-page', 'page-slide-from-left', 'page-slide-from-right');
          el.style.transform = '';
          el.style.transition = '';
        });
        if (scrollToCurrent) {
          const el = document.querySelector(`#docPagesContainer [data-page-num="${state.currentPage}"]`);
          if (el) el.scrollIntoView({ behavior: 'auto', block: 'start' });
        }
      }
    }
  }

  function setPageTurnMode(mode) {
    if (!['vertical', 'swipe-ltr', 'swipe-rtl'].includes(mode)) return;
    state.pageTurnMode = mode;
    safeSet('churchcall_pad_page_turn', mode);
    applyPageTurnModeUI(true);
    const msgs = {
      'vertical': '↕ 상하 슬라이드 모드 — 위·아래로 밀어서 페이지를 넘깁니다.',
      'swipe-ltr': '→ 좌→우 넘김 모드 — 왼쪽에서 오른쪽으로 쓸어넘기면 다음 페이지로 이동합니다.',
      'swipe-rtl': '← 우→좌 넘김 모드 — 오른쪽에서 왼쪽으로 쓸어넘기면 다음 페이지로 이동합니다.'
    };
    showToast(msgs[mode], 2400);
  }

  function jumpToDocPage(targetPage, slideFrom = '') {
    if (state.totalPages <= 0) return;
    const prev = state.currentPage;
    const p = Math.max(1, Math.min(state.totalPages, targetPage));
    state.currentPage = p;
    updateDocHeaderControls();

    const isHoriz = state.pageTurnMode === 'swipe-ltr' || state.pageTurnMode === 'swipe-rtl';
    if (isHoriz) {
      let animSide = slideFrom;
      if (!animSide && p !== prev) {
        if (state.pageTurnMode === 'swipe-ltr') {
          animSide = p > prev ? 'left' : 'right';
        } else {
          animSide = p > prev ? 'right' : 'left';
        }
      }
      syncActiveHorizontalPage(animSide);
      const stage = $('docStage');
      if (stage) stage.scrollTo({ top: 0, behavior: 'auto' });
      if (p !== prev) {
        const dirHint = state.pageTurnMode === 'swipe-ltr'
          ? (p > prev ? '→ 다음' : '← 이전')
          : (p > prev ? '다음 →' : '← 이전');
        showDocFloatPagePill(`${dirHint} · ${p} / ${state.totalPages}`);
      }
    } else {
      const el = document.querySelector(`#docPagesContainer [data-page-num="${p}"]`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function setupDocPageTurnGestures() {
    const stage = $('docStage');
    const wrap = $('docViewerWrap');
    if (!stage || !wrap) return;

    // 1. Live current-page tracking during vertical sliding
    let scrollRaf = 0;
    stage.addEventListener('scroll', () => {
      if (state.pageTurnMode !== 'vertical' || state.totalPages <= 1) return;
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(() => {
        scrollRaf = 0;
        const stageRect = stage.getBoundingClientRect();
        const midY = stageRect.top + stageRect.height * 0.42;
        const pages = document.querySelectorAll('#docPagesContainer [data-page-num]');
        let bestPage = state.currentPage;
        let bestDist = Infinity;
        pages.forEach((el) => {
          const r = el.getBoundingClientRect();
          const c = r.top + r.height / 2;
          const d = Math.abs(c - midY);
          if (d < bestDist) {
            bestDist = d;
            bestPage = parseInt(el.dataset.pageNum || '1', 10);
          }
        });
        if (bestPage !== state.currentPage) {
          state.currentPage = bestPage;
          updateDocHeaderControls();
        }
      });
    }, { passive: true });

    // 2. Live horizontal finger/mouse swipe page-turn (LTR: left→right=next | RTL: right→left=next)
    let swiping = false;
    let lockedAxis = ''; // '' | 'x' | 'y'
    let pointerId = null;
    let startX = 0, startY = 0, lastDx = 0, startTime = 0;
    let activePageEl = null;

    const getActivePageEl = () => document.querySelector(`#docPagesContainer [data-page-num="${state.currentPage}"]`);

    const resetPageTransform = (animate = true) => {
      if (!activePageEl) return;
      if (animate) activePageEl.style.transition = 'transform 240ms cubic-bezier(0.34, 1.4, 0.64, 1)';
      else activePageEl.style.transition = '';
      activePageEl.style.transform = '';
      const target = activePageEl;
      if (animate) setTimeout(() => { target.style.transition = ''; }, 260);
    };

    wrap.addEventListener('pointerdown', (e) => {
      if (state.pageTurnMode === 'vertical' || state.drawerOpen || state.totalPages <= 1 || state.docType === 'embed') return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      swiping = true;
      lockedAxis = '';
      pointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      lastDx = 0;
      startTime = Date.now();
      activePageEl = getActivePageEl();
      if (activePageEl) {
        activePageEl.classList.remove('page-slide-from-left', 'page-slide-from-right');
        activePageEl.style.transition = 'none';
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!swiping || e.pointerId !== pointerId) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;

      if (!lockedAxis) {
        if (Math.hypot(dx, dy) < 12) return;
        if (Math.abs(dx) > Math.abs(dy) * 1.15) {
          lockedAxis = 'x';
        } else {
          lockedAxis = 'y';
          swiping = false;
          resetPageTransform(false);
          return;
        }
      }

      if (lockedAxis === 'x' && activePageEl) {
        lastDx = dx;
        const deltaStep = state.pageTurnMode === 'swipe-ltr'
          ? (dx > 0 ? 1 : -1)
          : (dx < 0 ? 1 : -1);
        const atEdge = (state.currentPage + deltaStep < 1) || (state.currentPage + deltaStep > state.totalPages);
        const damped = atEdge ? dx * 0.24 : dx * 0.85;
        activePageEl.style.transform = `translateX(${damped.toFixed(1)}px)`;
      }
    });

    const finishSwipe = (e) => {
      if (!swiping || (e.pointerId !== undefined && e.pointerId !== pointerId)) return;
      swiping = false;
      pointerId = null;

      if (lockedAxis === 'x') {
        const elapsed = Math.max(1, Date.now() - startTime);
        const speed = Math.abs(lastDx) / elapsed; // px/ms
        const shouldFlip = Math.abs(lastDx) >= 54 || (Math.abs(lastDx) >= 24 && speed >= 0.32);

        if (shouldFlip) {
          const isLtr = state.pageTurnMode === 'swipe-ltr';
          const step = isLtr ? (lastDx > 0 ? 1 : -1) : (lastDx < 0 ? 1 : -1);
          const nextPage = state.currentPage + step;
          if (nextPage >= 1 && nextPage <= state.totalPages) {
            const incomingSide = lastDx > 0 ? 'left' : 'right';
            jumpToDocPage(nextPage, incomingSide);
            activePageEl = null;
            return;
          } else {
            showDocFloatPagePill(nextPage < 1 ? '첫 페이지입니다' : '마지막 페이지입니다');
          }
        }
        resetPageTransform(true);
      } else {
        resetPageTransform(false);
      }
      activePageEl = null;
    };

    window.addEventListener('pointerup', finishSwipe);
    window.addEventListener('pointercancel', () => {
      if (!swiping) return;
      swiping = false;
      pointerId = null;
      resetPageTransform(true);
      activePageEl = null;
    });

    // 3. Trackpad horizontal 2-finger swipe (Mac) in horizontal page-turn mode
    let horizWheelLock = false;
    wrap.addEventListener('wheel', (e) => {
      if (state.pageTurnMode === 'vertical' || state.drawerOpen || state.totalPages <= 1) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.25 && Math.abs(e.deltaX) > 22) {
        e.preventDefault();
        if (horizWheelLock) return;
        horizWheelLock = true;
        setTimeout(() => { horizWheelLock = false; }, 380);
        // Natural horizontal scroll: swipe finger left->right produces negative deltaX on macOS
        const fingerMovedRight = e.deltaX < 0;
        const step = state.pageTurnMode === 'swipe-ltr'
          ? (fingerMovedRight ? 1 : -1)
          : (fingerMovedRight ? -1 : 1);
        const nextPage = state.currentPage + step;
        if (nextPage >= 1 && nextPage <= state.totalPages) {
          jumpToDocPage(nextPage, fingerMovedRight ? 'left' : 'right');
        }
      }
    }, { passive: false });

    // 4. Keyboard arrow shortcuts for pulpit Bluetooth page-turner / iPad keyboard
    window.addEventListener('keydown', (e) => {
      if (!state.unlocked || state.totalPages <= 1 || state.drawerOpen) return;
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        if (e.key === ' ' && state.pageTurnMode === 'vertical') return;
        e.preventDefault();
        jumpToDocPage(state.currentPage + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        jumpToDocPage(state.currentPage - 1);
      }
    });
  }

  // ========================================================================
  // Free 360-Degree 2D Draggable Floating Handle (Anywhere on iPad Screen!)
  // ========================================================================
  function setupDraggableHandle() {
    const wrap = $('floatingHandleWrap');
    const btn = $('floatingCallHandle');
    if (!wrap || !btn) return;

    let dragging = false;
    let moved = false;
    let startClientX = 0;
    let startClientY = 0;
    let startLeft = 0;
    let startTop = 0;

    btn.addEventListener('pointerdown', (e) => {
      dragging = true;
      moved = false;
      startClientX = e.clientX;
      startClientY = e.clientY;
      const rect = wrap.getBoundingClientRect();
      startLeft = rect.left;
      startTop = rect.top;
      wrap.classList.add('dragging');
      try { btn.setPointerCapture(e.pointerId); } catch (_) {}
    });

    btn.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - startClientX;
      const dy = e.clientY - startClientY;
      if (Math.hypot(dx, dy) > 8) moved = true;
      if (!moved) return;

      const vw = window.innerWidth || 1024;
      const vh = window.innerHeight || 768;
      const rect = wrap.getBoundingClientRect();
      const hwW = Math.max(66, rect.width || 68);
      const hwH = Math.max(78, rect.height || 82);
      const minX = 10;
      const maxX = Math.max(minX, vw - hwW - 10);
      const minY = 66;
      const maxY = Math.max(minY, vh - hwH - 14);

      const nextLeft = Math.max(minX, Math.min(maxX, startLeft + dx));
      const nextTop = Math.max(minY, Math.min(maxY, startTop + dy));
      wrap.style.left = `${Math.round(nextLeft)}px`;
      wrap.style.top = `${Math.round(nextTop)}px`;

      state.handlePos = {
        xRatio: maxX > minX ? (nextLeft - minX) / (maxX - minX) : 1,
        yRatio: maxY > minY ? (nextTop - minY) / (maxY - minY) : 0.5
      };
    });

    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      wrap.classList.remove('dragging');
      try { btn.releasePointerCapture(e.pointerId); } catch (_) {}
      if (moved) {
        saveHandlePos();
        applyDockPosition();
        btn.dataset.justDragged = '1';
        setTimeout(() => { btn.dataset.justDragged = ''; }, 140);
      }
    };
    btn.addEventListener('pointerup', endDrag);
    btn.addEventListener('pointercancel', endDrag);

    btn.addEventListener('click', () => {
      if (btn.dataset.justDragged === '1') return;
      triggerTapHaptic();
      setDrawerOpen(!state.drawerOpen);
    });
  }

  // ========================================================================
  // Button Editor Modal
  // ========================================================================
  function initEmojiGrid() {
    const g = $('emojiGrid');
    if (!g) return;
    g.innerHTML = EMOJIS.map((em) => `<button type="button" class="emo-btn" data-emo="${em}">${em}</button>`).join('');
    g.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-emo]');
      if (!b) return;
      state.edEmoji = b.dataset.emo;
      g.querySelectorAll('.emo-btn').forEach((x) => x.classList.toggle('active', x.dataset.emo === state.edEmoji));
    });
  }

  function openBtnEditor(existing = null) {
    state.editingBtnId = existing ? existing.id : null;
    $('btnEdTitle').textContent = existing ? '호출 버튼 수정 (폰과 자동 연동)' : '새 호출 버튼 추가 (폰과 자동 연동)';
    $('edBtnLabel').value = existing ? existing.label : '';
    $('edBtnSub').value = existing ? (existing.subtitle || '') : '';
    $('edBtnUrgent').checked = existing ? Boolean(existing.isUrgent) : false;
    state.edEmoji = existing ? (existing.emoji || '🔔') : '☕';
    state.edColor = existing ? (existing.color || 'mint') : 'mint';

    $('emojiGrid').querySelectorAll('.emo-btn').forEach((x) => x.classList.toggle('active', x.dataset.emo === state.edEmoji));
    $('colorRow').querySelectorAll('.c-dot').forEach((x) => x.classList.toggle('active', x.dataset.color === state.edColor));
    $('deleteBtnEdBtn').classList.toggle('hidden', !existing);
    if (window.Moti) window.Moti.openModal($('btnEditorModal'), 'grid');
    else $('btnEditorModal').classList.remove('hidden');
  }

  async function saveBtnEditor() {
    const label = ($('edBtnLabel').value || '').trim();
    if (!label) { showToast('호출 버튼 이름을 입력해 주세요.'); return; }
    const item = {
      id: state.editingBtnId || ('btn-' + Date.now().toString(36)),
      label,
      subtitle: ($('edBtnSub').value || '').trim(),
      emoji: state.edEmoji || '🔔',
      color: state.edColor || 'mint',
      isUrgent: $('edBtnUrgent').checked,
      sortOrder: state.buttons.length
    };
    if (state.editingBtnId) {
      const idx = state.buttons.findIndex((b) => b.id === state.editingBtnId);
      if (idx >= 0) state.buttons[idx] = { ...state.buttons[idx], ...item };
    } else {
      state.buttons.push(item);
    }
    if (window.Moti) window.Moti.closeModal($('btnEditorModal'), true);
    else $('btnEditorModal').classList.add('hidden');
    await syncButtonsToServer();
    showToast(`🌿 [${label}] 저장됨 (폰과 실시간 동기화 완료!)`);
  }

  // ========================================================================
  // Events & Boot
  // ========================================================================
  function bindEvents() {
    // PIN Gate events
    $('pinSubmitBtn')?.addEventListener('click', submitPinForm);
    ['pinCurrentInput', 'pinMainInput', 'pinConfirmInput'].forEach((id) => {
      $(id)?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submitPinForm(); } });
    });
    $('pinCancelChangeBtn')?.addEventListener('click', () => {
      if (window.Moti) window.Moti.closeModal($('pinGateOverlay'), true);
      else $('pinGateOverlay').classList.add('hidden');
    });
    $('pinGateEditRoomBtn')?.addEventListener('click', () => $('pinGateRoomEditRow').classList.toggle('hidden'));
    $('pinGateRoomApplyBtn')?.addEventListener('click', () => {
      const next = ($('pinGateRoomInput').value || '').trim();
      if (!next) return;
      state.roomCode = next;
      safeSet('churchcall_room_code', next);
      $('pinGateRoomEditRow').classList.add('hidden');
      checkPastorAuthAndBoot();
    });

    // Document picker & viewer controls
    $('docFileInput')?.addEventListener('change', (e) => handleFileSelection(e.target.files));
    $('prevPageBtn')?.addEventListener('click', () => jumpToDocPage(state.currentPage - 1));
    $('nextPageBtn')?.addEventListener('click', () => jumpToDocPage(state.currentPage + 1));
    $('zoomOutBtn')?.addEventListener('click', () => {
      state.zoom = Math.max(0.6, +(state.zoom - 0.15).toFixed(2));
      if (state.docType === 'pdf') renderAllPdfPages();
      else if (state.docType === 'images') renderImagePages();
    });
    $('zoomInBtn')?.addEventListener('click', () => {
      state.zoom = Math.min(2.0, +(state.zoom + 0.15).toFixed(2));
      if (state.docType === 'pdf') renderAllPdfPages();
      else if (state.docType === 'images') renderImagePages();
    });
    $('paperToneBtn')?.addEventListener('click', () => {
      const order = ['normal', 'sepia', 'night'];
      state.paperTone = order[(order.indexOf(state.paperTone) + 1) % order.length];
      const wrap = $('docViewerWrap');
      wrap.classList.toggle('tone-sepia', state.paperTone === 'sepia');
      wrap.classList.toggle('tone-night', state.paperTone === 'night');
      const names = { normal: '기본 흰색 원고', sepia: '눈 편안한 미색(세피아)', night: '야간 어두운 원고' };
      showToast(`🌓 ${names[state.paperTone]}`);
    });

    // Native Android System-Wide Overlay Button
    $('androidSysOverlayBtn')?.addEventListener('click', () => {
      if (!window.ChurchCallPadAndroid) return;
      try {
        window.ChurchCallPadAndroid.toggleSystemOverlay(deriveRoomKey(state.roomCode), state.roomCode);
        setTimeout(updateAndroidOverlayBtnUI, 400);
      } catch (_) {}
    });

    // Style switcher buttons (Topbar, Drawer, Gear Dock, Settings, Welcome Desk)
    document.addEventListener('click', (e) => {
      const sBtn = e.target.closest('button[data-ov-style]');
      if (sBtn) {
        setOverlayStyle(sBtn.dataset.ovStyle, true);
        return;
      }
      const pBtn = e.target.closest('button[data-pick-preview-style]');
      if (pBtn) {
        setOverlayStyle(pBtn.dataset.pickPreviewStyle, false);
        setDrawerOpen(true);
        return;
      }
      const scBtn = e.target.closest('button[data-ov-scale]');
      if (scBtn) {
        state.overlayScale = parseFloat(scBtn.dataset.ovScale) || 0.95;
        safeSet('churchcall_pad_ov_scale', String(state.overlayScale));
        applyOverlayStyleAndScale();
        showToast(`오버레이 크기 ${Math.round(state.overlayScale * 100)}%`, 1300);
        return;
      }
      const ptBtn = e.target.closest('button[data-page-turn]');
      if (ptBtn) {
        setPageTurnMode(ptBtn.dataset.pageTurn);
      }
    });

    $('odSizeDownBtn')?.addEventListener('click', () => adjustOverlayScale(-0.1));
    $('odSizeUpBtn')?.addEventListener('click', () => adjustOverlayScale(0.1));
    $('gearCenterCloseBtn')?.addEventListener('click', () => setDrawerOpen(false));

    const promptQuickCallMsg = () => {
      const txt = window.prompt('직원에게 보낼 직접 호출 메시지를 입력하세요 (예: 본당 23도로 낮춰주세요):');
      if (txt && txt.trim()) {
        sendCall({ label: txt.trim(), subtitle: '목사님 패드 직접 입력', emoji: '💬', color: 'mint', isUrgent: false }, txt.trim());
      }
    };
    $('odSidebarQuickMsgBtn')?.addEventListener('click', promptQuickCallMsg);
    $('gearQuickMsgBtn')?.addEventListener('click', promptQuickCallMsg);

    $('gearSpokesHost')?.addEventListener('click', (e) => {
      if ($('gearStage')?.dataset.justSpun === '1') return;
      const tile = e.target.closest('button[data-btn-id]');
      if (!tile) return;
      const found = state.buttons.find((b) => b.id === tile.dataset.btnId);
      if (found) sendCall(found);
    });

    $('ovScaleRange')?.addEventListener('input', (e) => {
      const val = Math.max(65, Math.min(135, parseInt(e.target.value || '95', 10)));
      state.overlayScale = val / 100;
      safeSet('churchcall_pad_ov_scale', String(state.overlayScale));
      applyOverlayStyleAndScale();
    });
    $('fhScaleRange')?.addEventListener('input', (e) => {
      const val = Math.max(70, Math.min(130, parseInt(e.target.value || '100', 10)));
      state.handleScale = val / 100;
      safeSet('churchcall_pad_fh_scale', String(state.handleScale));
      applyOverlayStyleAndScale();
    });

    // Dock position reset & drawer controls
    $('dockPosResetBtn')?.addEventListener('click', () => {
      state.handlePos = { xRatio: 0.98, yRatio: 0.50 };
      saveHandlePos();
      applyDockPosition();
      showToast('📍 호출 버튼을 기본 우측 위치로 되돌렸습니다. (길게 끌어 어디든 이동 가능)');
    });
    $('openQuickCallDirectBtn')?.addEventListener('click', () => setDrawerOpen(true));
    $('overlayScrim')?.addEventListener('click', () => setDrawerOpen(false));
    $('odCloseBtn')?.addEventListener('click', () => setDrawerOpen(false));

    $('autoCollapseCheck').checked = state.autoCollapse;
    $('autoCollapseCheck')?.addEventListener('change', (e) => {
      state.autoCollapse = Boolean(e.target.checked);
      safeSet('churchcall_pad_autoclose', state.autoCollapse ? 'on' : 'off');
    });

    $('odToggleEditBtn')?.addEventListener('click', () => {
      state.editMode = !state.editMode;
      $('odToggleEditBtn').textContent = state.editMode ? '✓ 완료' : '✎ 편집';
      renderAllCallViews();
    });
    $('odAddBtn')?.addEventListener('click', () => openBtnEditor(null));

    // Delegated button grid clicks (Drawer & Slide Over)
    const onGridClick = (e) => {
      const cancelBtn = e.target.closest('button[data-cancel-call]');
      if (cancelBtn) { cancelCall(cancelBtn.dataset.cancelCall); return; }
      const tile = e.target.closest('button[data-btn-id]');
      if (!tile) return;
      const found = state.buttons.find((b) => b.id === tile.dataset.btnId);
      if (!found) return;
      if (state.editMode) openBtnEditor(found);
      else sendCall(found);
    };
    $('overlayDrawer')?.addEventListener('click', onGridClick);
    $('slideOverStrip')?.addEventListener('click', onGridClick);

    // Quick messages
    const fireDrawerQuick = () => {
      const txt = ($('odQuickInput').value || '').trim();
      if (!txt) return;
      const urgent = $('odUrgentCheck').checked;
      sendCall({ label: txt, subtitle: '목사님 패드 직접 입력', emoji: urgent ? '🚨' : '💬', color: urgent ? 'rose' : 'mint', isUrgent: urgent }, txt);
      $('odQuickInput').value = '';
      $('odUrgentCheck').checked = false;
    };
    $('odQuickSendBtn')?.addEventListener('click', fireDrawerQuick);
    $('odQuickInput')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') fireDrawerQuick(); });

    const fireSlideQuick = () => {
      const txt = ($('soQuickInput').value || '').trim();
      if (!txt) return;
      sendCall({ label: txt, subtitle: '목사님 패드 직접 입력', emoji: '💬', color: 'mint', isUrgent: false }, txt);
      $('soQuickInput').value = '';
    };
    $('soQuickSendBtn')?.addEventListener('click', fireSlideQuick);
    $('soQuickInput')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') fireSlideQuick(); });

    // Button Editor Modal
    $('colorRow')?.addEventListener('click', (e) => {
      const d = e.target.closest('button[data-color]');
      if (!d) return;
      state.edColor = d.dataset.color;
      $('colorRow').querySelectorAll('.c-dot').forEach((x) => x.classList.toggle('active', x.dataset.color === state.edColor));
    });
    const closeBtnEd = () => (window.Moti ? window.Moti.closeModal($('btnEditorModal'), true) : $('btnEditorModal').classList.add('hidden'));
    $('closeBtnEdBtn')?.addEventListener('click', closeBtnEd);
    $('cancelBtnEdBtn')?.addEventListener('click', closeBtnEd);
    $('btnEditorModal')?.addEventListener('click', (e) => { if (e.target === $('btnEditorModal')) closeBtnEd(); });
    $('saveBtnEdBtn')?.addEventListener('click', saveBtnEditor);
    $('deleteBtnEdBtn')?.addEventListener('click', async () => {
      if (!state.editingBtnId) return;
      state.buttons = state.buttons.filter((b) => b.id !== state.editingBtnId);
      closeBtnEd();
      await syncButtonsToServer();
      showToast('호출 버튼을 삭제했습니다.');
    });

    // Settings Modal
    const closeSettings = () => (window.Moti ? window.Moti.closeModal($('settingsModal'), true) : $('settingsModal').classList.add('hidden'));
    $('openSettingsBtn')?.addEventListener('click', () => {
      $('setRoomInput').value = state.roomCode;
      updateConnectionUI();
      if (window.Moti) window.Moti.openModal($('settingsModal'), 'grid');
      else $('settingsModal').classList.remove('hidden');
    });
    $('closeSettingsBtn')?.addEventListener('click', closeSettings);
    $('settingsModal')?.addEventListener('click', (e) => { if (e.target === $('settingsModal')) closeSettings(); });
    $('saveRoomBtn')?.addEventListener('click', () => {
      const next = ($('setRoomInput').value || '').trim();
      if (!next) return;
      state.roomCode = next;
      safeSet('churchcall_room_code', next);
      closeSettings();
      state.unlocked = false;
      disconnectRealtime();
      checkPastorAuthAndBoot();
    });
    $('setPosRightBtn')?.addEventListener('click', () => {
      state.handlePos = { xRatio: 0.98, yRatio: 0.50 }; saveHandlePos(); applyDockPosition(); closeSettings();
    });
    $('setPosLeftBtn')?.addEventListener('click', () => {
      state.handlePos = { xRatio: 0.02, yRatio: 0.50 }; saveHandlePos(); applyDockPosition(); closeSettings();
    });
    $('setPosBottomBtn')?.addEventListener('click', () => {
      state.handlePos = { xRatio: 0.50, yRatio: 0.96 }; saveHandlePos(); applyDockPosition(); closeSettings();
    });
    $('setPosBottomRightBtn')?.addEventListener('click', () => {
      state.handlePos = { xRatio: 0.96, yRatio: 0.94 }; saveHandlePos(); applyDockPosition(); closeSettings();
    });
    $('openChangePinBtn')?.addEventListener('click', async () => {
      closeSettings();
      const rk = deriveRoomKey(state.roomCode);
      let mode = 'setup';
      try {
        const res = await fetch(`${WORKER_HTTP}/room/pastor-auth/status?roomKey=${encodeURIComponent(rk)}`, { cache: 'no-store' });
        const d = await res.json();
        if (d && d.hasPin) mode = 'change';
      } catch (_) {}
      setTimeout(() => showPinGate(mode), 190);
    });

    // Resize & Visibility Catch-up
    window.addEventListener('resize', () => {
      updateResponsiveLayout();
      applyDockPosition();
      if (state.overlayStyle === 'wheel') {
        if (state.drawerOpen) positionGearNearHandle();
        renderGearWheel();
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && state.unlocked) {
        pollRoomState();
        if (!state.wsConnected) connectRealtime();
        updateAndroidOverlayBtnUI();
      }
    });
  }

  function registerSw() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
    }
  }

  function boot() {
    const params = new URLSearchParams(window.location.search);
    const qRoom = params.get('room');
    if (qRoom && qRoom.trim()) {
      state.roomCode = qRoom.trim();
      safeSet('churchcall_room_code', state.roomCode);
    }

    initEmojiGrid();
    setupDraggableHandle();
    setupGearWheelSpin();
    setupDocPageTurnGestures();
    applyOverlayStyleAndScale();
    applyPageTurnModeUI(false);
    bindEvents();
    registerSw();
    checkPastorAuthAndBoot();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
