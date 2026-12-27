/**
 * 더하는교회 스마트 앱 허브 — 목사님 전용 인증 + 자유 순서 편집 컨트롤러
 * - 호출기(/call/)·패드(/call-pad/)와 완전히 동일한 Cloudflare 목사님 비밀번호(pastor-auth)로 통일
 * - 인증 성공 시 동일 기기의 호출기(목사님용)·패드·전 앱 공통 1004 게이트까지 자동 연동
 * - 최초 앱 순서: 호출 → 콘티 → 모바일 → 인물분석 (드래그 & ▲/▼ 버튼으로 자유 변경 + 클라우드 동기화)
 */
(function () {
  'use strict';

  const WORKER_HTTP = 'https://churchcall-push.yj102977.workers.dev';
  const DEFAULT_ROOM_CODE = '더하는교회-7070';
  const ORDER_STORAGE_KEY = 'deohaneun_hub_app_order_v1';
  const CHURCH_ACCESS_KEY = 'deohaneun_church_access_v1';
  const CHURCH_ACCESS_TOKEN = 'verified_v1';

  // Default order requested: 호출 → 콘티 → 모바일 → 인물분석
  const DEFAULT_APP_ORDER = ['call', 'conti', 'video', 'studio'];

  const APP_CATALOG = {
    call: {
      id: 'call',
      btnClass: 'call-btn',
      href: './call/',
      icon: '🌿',
      title: '더하는교회호출',
      badge: '실시간',
      desc: '목사님용·직원용 실시간 호출 · 마이크 볼륨 · 커스텀 버튼 · 현황 확인',
      subLinks: [
        { href: './call/?role=pastor', label: '🙏 목사님용 바로가기', cls: '' },
        { href: './call/?role=staff', label: '🛎️ 직원용 바로가기', cls: '' }
      ],
      fullLink: {
        href: './call-pad/',
        label: '🪟 목사님 패드 전용 (설교 PDF 위 오버레이 호출기)',
        cls: 'pad-pill'
      }
    },
    conti: {
      id: 'conti',
      btnClass: 'conti-btn',
      href: './conti/',
      icon: '🎼',
      title: '더하는교회 콘티',
      badge: '12키 전조',
      desc: '찬송가·CCM 검색 · 12키 자동 이조(악보+코드) · 왼쪽 위 송폼 표기 · 인도자 [전체 발송] 팀원 실시간 동기화',
      subLinks: [
        { href: './conti/?role=leader', label: '🎼 인도자용 바로가기', cls: 'conti-pill' },
        { href: './conti/?role=member', label: '🎵 팀원용 바로가기', cls: 'conti-pill' }
      ],
      fullLink: null
    },
    video: {
      id: 'video',
      btnClass: 'vid-btn',
      href: './video/',
      icon: '🎬',
      title: 'LuminaCut Mobile (영상 편집)',
      badge: '모바일',
      desc: '단일 영상 A컷 트림 · 흔들림/색보정 · CCM 구간 추천 · 인스타/유튜브 업로드',
      subLinks: [],
      fullLink: null
    },
    studio: {
      id: 'studio',
      btnClass: 'studio-btn',
      href: './studio/',
      icon: '🧠',
      title: 'LuminaCut 인물분석 편집',
      badge: 'AI 분류',
      desc: '날짜 정리 · AI 얼굴 분류(4×4) · 중앙 50% 메인 인물 · 이름/팀 묶기 · 전체 색감 통일 · VFX 10종 · 영상 제작',
      subLinks: [],
      fullLink: null
    }
  };

  const state = {
    roomCode: DEFAULT_ROOM_CODE,
    roomKey: '',
    pinMode: 'verify', // 'verify' | 'setup'
    unlocked: false,
    editMode: false,
    order: DEFAULT_APP_ORDER.slice()
  };

  const $ = (id) => document.getElementById(id);

  function safeGet(k, fallback = '') {
    try { return localStorage.getItem(k) ?? fallback; } catch (_) { return fallback; }
  }
  function safeSet(k, v) {
    try { localStorage.setItem(k, v); } catch (_) {}
  }
  function safeRemove(k) {
    try { localStorage.removeItem(k); } catch (_) {}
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

  function getPastorUnlockKey(roomKey) {
    return `churchcall_pastor_unlock_${roomKey}`;
  }

  let toastTimer = null;
  function showToast(msg, ms = 2400) {
    const el = $('hubToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), ms);
  }

  function sanitizeOrder(raw) {
    const arr = Array.isArray(raw) ? raw : [];
    const seen = new Set();
    const clean = [];
    for (const id of arr) {
      if (APP_CATALOG[id] && !seen.has(id)) {
        seen.add(id);
        clean.push(id);
      }
    }
    for (const id of DEFAULT_APP_ORDER) {
      if (!seen.has(id)) clean.push(id);
    }
    return clean;
  }

  function loadLocalOrder() {
    try {
      const raw = safeGet(ORDER_STORAGE_KEY);
      if (raw) return sanitizeOrder(JSON.parse(raw));
    } catch (_) {}
    return DEFAULT_APP_ORDER.slice();
  }

  function saveLocalOrder(order) {
    safeSet(ORDER_STORAGE_KEY, JSON.stringify(order));
  }

  async function syncOrderFromCloud() {
    try {
      const res = await fetch(`${WORKER_HTTP}/room/hub-order?roomKey=${encodeURIComponent(state.roomKey)}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.ok && Array.isArray(data.order)) {
        const next = sanitizeOrder(data.order);
        if (JSON.stringify(next) !== JSON.stringify(state.order)) {
          state.order = next;
          saveLocalOrder(next);
          renderAppCards(false);
        }
      }
    } catch (_) {}
  }

  async function persistOrder(order, notify = false) {
    const clean = sanitizeOrder(order);
    state.order = clean;
    saveLocalOrder(clean);
    try {
      await fetch(`${WORKER_HTTP}/room/hub-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomKey: state.roomKey, order: clean })
      });
    } catch (_) {}
    if (notify) showToast('✅ 앱 순서가 저장·동기화되었습니다.');
  }

  // ========================================================================
  // Unified Pastor-Only Gate (Same Pastor PIN as /call/ & /call-pad/)
  // ========================================================================
  function setGateError(msg) {
    const errEl = $('gateErr');
    const card = $('gateCard');
    if (!errEl) return;
    if (!msg) {
      errEl.classList.add('hidden');
      errEl.textContent = '';
      return;
    }
    errEl.textContent = msg;
    errEl.classList.remove('hidden');
    if (card) {
      card.classList.remove('shake');
      void card.offsetWidth;
      card.classList.add('shake');
    }
  }

  function showGateForm(mode) {
    state.pinMode = mode;
    $('gateLoading')?.classList.add('hidden');
    $('gateRetryWrap')?.classList.add('hidden');
    $('gateForm')?.classList.remove('hidden');
    setGateError('');
    $('gatePinInput').value = '';
    $('gateConfirmInput').value = '';

    if (mode === 'setup') {
      $('gateTitle').textContent = '🔐 목사님 비밀번호 최초 설정';
      $('gateSub').innerHTML = '앱 허브는 <b>목사님 전용</b>입니다. 비밀번호를 최초 1회 설정하면 호출기·패드·허브가 하나의 비밀번호로 통일됩니다.';
      $('gatePinLabel').textContent = '새 목사님 비밀번호 (4자리 이상)';
      $('gateConfirmWrap').classList.remove('hidden');
      $('gateSubmitBtn').textContent = '비밀번호 설정하고 허브 열기';
    } else {
      $('gateTitle').textContent = '🔐 목사님 전용 앱 허브';
      $('gateSub').innerHTML = '이 허브는 <b>목사님만 접속</b>할 수 있습니다.<br/>호출기·패드와 동일한 <b>목사님 비밀번호</b>를 최초 1회 입력해 주세요.';
      $('gatePinLabel').textContent = '목사님 비밀번호';
      $('gateConfirmWrap').classList.add('hidden');
      $('gateSubmitBtn').textContent = '목사님 인증하고 입장';
    }
    setTimeout(() => $('gatePinInput')?.focus(), 70);
  }

  function unlockHubWorkspace(pinVersion, animateGateOut = true) {
    state.unlocked = true;
    if (pinVersion) {
      safeSet(getPastorUnlockKey(state.roomKey), String(pinVersion));
    }
    // Also mark universal 1004 church gate verified so Pastor seamlessly opens any app from Hub
    safeSet(CHURCH_ACCESS_KEY, CHURCH_ACCESS_TOKEN);

    const gate = $('pastorHubGate');
    const shell = $('hubWorkspace');
    shell?.classList.remove('hidden');
    renderAppCards(true);
    syncOrderFromCloud();

    if (gate && !gate.classList.contains('hidden')) {
      if (animateGateOut) {
        gate.classList.add('gate-out');
        setTimeout(() => {
          gate.classList.add('hidden');
          gate.classList.remove('gate-out');
        }, 260);
      } else {
        gate.classList.add('hidden');
      }
    }
  }

  async function checkPastorAuthOnBoot() {
    const localVer = Number(safeGet(getPastorUnlockKey(state.roomKey), '0') || 0);
    $('gateLoading')?.classList.remove('hidden');
    $('gateForm')?.classList.add('hidden');
    $('gateRetryWrap')?.classList.add('hidden');
    setGateError('');

    try {
      const res = await fetch(`${WORKER_HTTP}/room/pastor-auth/status?roomKey=${encodeURIComponent(state.roomKey)}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('status_failed');
      const data = await res.json();
      if (data && data.hasPin) {
        if (localVer > 0 && localVer === Number(data.pinVersion || 0)) {
          unlockHubWorkspace(data.pinVersion, false);
          return;
        }
        showGateForm('verify');
        return;
      }
      showGateForm('setup');
    } catch (_) {
      // Fail closed if never authenticated on this device; allow cached offline only if previously verified
      if (localVer > 0) {
        unlockHubWorkspace(localVer, false);
        showToast('📡 오프라인 캐시로 입장했습니다.');
      } else {
        $('gateLoading')?.classList.add('hidden');
        $('gateRetryWrap')?.classList.remove('hidden');
        setGateError('서버와 연결할 수 없습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.');
      }
    }
  }

  async function handleGateSubmit(e) {
    e.preventDefault();
    const pin = ($('gatePinInput').value || '').trim();
    const confirmPin = ($('gateConfirmInput').value || '').trim();
    setGateError('');

    if (pin.length < 4) {
      setGateError('비밀번호는 최소 4자리 이상 입력해 주세요.');
      return;
    }

    const btn = $('gateSubmitBtn');
    btn.disabled = true;
    try {
      const pinHash = await hashPastorPin(state.roomKey, pin);
      if (state.pinMode === 'setup') {
        if (pin !== confirmPin) {
          setGateError('두 비밀번호가 서로 다릅니다. 다시 확인해 주세요.');
          return;
        }
        const res = await fetch(`${WORKER_HTTP}/room/pastor-auth/setup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomKey: state.roomKey, pinHash })
        });
        const data = await res.json();
        if (res.status === 409) {
          showGateForm('verify');
          setGateError('이미 목사님 비밀번호가 설정되어 있습니다. 기존 비밀번호를 입력해 주세요.');
          return;
        }
        if (!res.ok || !data.ok) throw new Error('setup_failed');
        unlockHubWorkspace(data.pinVersion || 1, true);
        showToast('🔐 목사님 비밀번호 설정 완료! 허브·호출기·패드에 모두 적용됩니다.');
      } else {
        const res = await fetch(`${WORKER_HTTP}/room/pastor-auth/verify`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomKey: state.roomKey, pinHash })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error('verify_failed');
        if (!data.hasPin) {
          showGateForm('setup');
          return;
        }
        if (!data.valid) {
          setGateError('목사님 비밀번호가 일치하지 않습니다. 다시 입력해 주세요.');
          $('gatePinInput').select();
          return;
        }
        unlockHubWorkspace(data.pinVersion || 1, true);
        showToast('🌿 목사님 인증 완료! 환영합니다.');
      }
    } catch (_) {
      setGateError('인증 서버 연결에 실패했습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      btn.disabled = false;
    }
  }

  // ---- Change Unified Pastor Password Modal ----
  function openChangePinModal() {
    $('cpCurrInput').value = '';
    $('cpNewInput').value = '';
    $('cpConfirmInput').value = '';
    $('cpErr').classList.add('hidden');
    $('changePinModal').classList.remove('hidden');
    setTimeout(() => $('cpCurrInput')?.focus(), 70);
  }

  function closeChangePinModal() {
    $('changePinModal').classList.add('hidden');
  }

  async function handleChangePinSubmit(e) {
    e.preventDefault();
    const curr = ($('cpCurrInput').value || '').trim();
    const next = ($('cpNewInput').value || '').trim();
    const conf = ($('cpConfirmInput').value || '').trim();
    const errEl = $('cpErr');
    const showErr = (m) => { errEl.textContent = m; errEl.classList.remove('hidden'); };
    errEl.classList.add('hidden');

    if (curr.length < 4) return showErr('현재 목사님 비밀번호를 입력해 주세요.');
    if (next.length < 4) return showErr('새 비밀번호는 4자리 이상 입력해 주세요.');
    if (next !== conf) return showErr('새 비밀번호 확인이 서로 다릅니다.');

    const btn = $('cpSubmitBtn');
    btn.disabled = true;
    try {
      const [currentPinHash, newPinHash] = await Promise.all([
        hashPastorPin(state.roomKey, curr),
        hashPastorPin(state.roomKey, next)
      ]);
      const res = await fetch(`${WORKER_HTTP}/room/pastor-auth/change`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomKey: state.roomKey, currentPinHash, newPinHash })
      });
      const data = await res.json();
      if (res.status === 403 || data.error === 'wrong_current_pin') {
        return showErr('현재 목사님 비밀번호가 틀렸습니다.');
      }
      if (!res.ok || !data.ok) throw new Error('change_failed');
      safeSet(getPastorUnlockKey(state.roomKey), String(data.pinVersion || 1));
      closeChangePinModal();
      showToast('🔐 목사님 비밀번호 변경 완료! (허브·호출기·패드 전체 통일 적용)');
    } catch (_) {
      showErr('비밀번호 변경 중 네트워크 오류가 발생했습니다.');
    } finally {
      btn.disabled = false;
    }
  }

  function lockHubNow() {
    safeRemove(getPastorUnlockKey(state.roomKey));
    state.unlocked = false;
    setEditMode(false);
    $('hubWorkspace')?.classList.add('hidden');
    $('pastorHubGate')?.classList.remove('hidden', 'gate-out');
    showGateForm('verify');
    showToast('🔒 앱 허브가 잠겼습니다.');
  }

  // ========================================================================
  // App Cards Rendering + FLIP Move & Touch/Mouse Drag Reordering
  // ========================================================================
  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function buildCardHtml(appId, idx, total, stagger) {
    const app = APP_CATALOG[appId];
    if (!app) return '';
    const subHtml = app.subLinks && app.subLinks.length
      ? `<div class="sub-links">${app.subLinks.map((l) => `<a class="pill ${escapeHtml(l.cls)}" href="${escapeHtml(l.href)}">${escapeHtml(l.label)}</a>`).join('')}</div>`
      : '';
    const fullHtml = app.fullLink
      ? `<div class="sub-full"><a class="pill ${escapeHtml(app.fullLink.cls)}" href="${escapeHtml(app.fullLink.href)}">${escapeHtml(app.fullLink.label)}</a></div>`
      : '';

    return `
      <article class="card app-card ${stagger ? 'hub-stagger-in' : ''}" data-app-id="${escapeHtml(app.id)}" style="--item-delay:${idx * 55}ms;">
        <div class="reorder-bar">
          <div class="rb-left">
            <span class="order-num">${idx + 1}</span>
            <span class="drag-hint">☰ 끌어서 이동</span>
          </div>
          <div class="rb-arrows">
            <button type="button" class="move-btn" data-move-dir="-1" data-app-id="${escapeHtml(app.id)}" ${idx === 0 ? 'disabled' : ''} aria-label="위로 이동">▲</button>
            <button type="button" class="move-btn" data-move-dir="1" data-app-id="${escapeHtml(app.id)}" ${idx === total - 1 ? 'disabled' : ''} aria-label="아래로 이동">▼</button>
          </div>
        </div>

        <a class="app-btn ${escapeHtml(app.btnClass)}" href="${escapeHtml(app.href)}">
          <span class="ico">${escapeHtml(app.icon)}</span>
          <div>
            <div class="t">${escapeHtml(app.title)} ${app.badge ? `<span class="badge">${escapeHtml(app.badge)}</span>` : ''}</div>
            <div class="s">${escapeHtml(app.desc)}</div>
          </div>
        </a>
        ${subHtml}
        ${fullHtml}
      </article>
    `;
  }

  function updateOrderNumbersAndButtons() {
    const list = $('appsList');
    if (!list) return;
    const cards = Array.from(list.querySelectorAll('.app-card'));
    cards.forEach((card, idx) => {
      const num = card.querySelector('.order-num');
      if (num) num.textContent = String(idx + 1);
      const up = card.querySelector('button[data-move-dir="-1"]');
      const dn = card.querySelector('button[data-move-dir="1"]');
      if (up) up.disabled = idx === 0;
      if (dn) dn.disabled = idx === cards.length - 1;
    });
  }

  function renderAppCards(stagger = false) {
    const list = $('appsList');
    if (!list) return;
    const total = state.order.length;
    list.innerHTML = state.order.map((id, i) => buildCardHtml(id, i, total, stagger)).join('');
    list.classList.toggle('is-editing', state.editMode);
  }

  function animateFlipAndSave(mutateDomFn, notify = false) {
    const list = $('appsList');
    if (!list) return;
    const cards = Array.from(list.querySelectorAll('.app-card'));
    const beforeTops = new Map(cards.map((c) => [c.dataset.appId, c.getBoundingClientRect().top]));

    mutateDomFn(list);

    const afterCards = Array.from(list.querySelectorAll('.app-card'));
    const nextOrder = afterCards.map((c) => c.dataset.appId);
    updateOrderNumbersAndButtons();

    afterCards.forEach((c) => {
      const oldTop = beforeTops.get(c.dataset.appId);
      const newTop = c.getBoundingClientRect().top;
      const dy = oldTop - newTop;
      if (Math.abs(dy) > 0.5) {
        c.style.transition = 'none';
        c.style.transform = `translateY(${dy}px)`;
        void c.offsetWidth;
        c.style.transition = 'transform 340ms cubic-bezier(0.34, 1.42, 0.64, 1)';
        c.style.transform = '';
      }
    });

    persistOrder(nextOrder, notify);
  }

  function moveCardByStep(appId, dir) {
    const idx = state.order.indexOf(appId);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= state.order.length) return;

    animateFlipAndSave((list) => {
      const cards = Array.from(list.querySelectorAll('.app-card'));
      const moving = cards[idx];
      const ref = cards[target];
      if (!moving || !ref) return;
      if (dir < 0) list.insertBefore(moving, ref);
      else list.insertBefore(moving, ref.nextSibling);
    }, true);
  }

  function setEditMode(enabled) {
    state.editMode = Boolean(enabled);
    $('appsList')?.classList.toggle('is-editing', state.editMode);
    $('reorderBanner')?.classList.toggle('hidden', !state.editMode);
    const btn = $('toggleEditOrderBtn');
    if (btn) {
      btn.classList.toggle('editing-active', state.editMode);
      btn.textContent = state.editMode ? '✓ 순서 저장 완료' : '⇅ 순서 편집';
    }
  }

  // Smooth Touch & Mouse Drag Reorder inside Edit Mode
  function setupPointerDragReorder() {
    const list = $('appsList');
    if (!list) return;

    let draggingCard = null;
    let pointerId = null;
    let startY = 0;
    let currentOffsetY = 0;
    let orderChanged = false;

    list.addEventListener('pointerdown', (e) => {
      if (!state.editMode) return;
      if (e.target.closest('button[data-move-dir]')) return;
      const card = e.target.closest('.app-card');
      if (!card) return;

      e.preventDefault();
      draggingCard = card;
      pointerId = e.pointerId;
      startY = e.clientY;
      currentOffsetY = 0;
      orderChanged = false;

      card.classList.add('is-dragging');
      card.style.transition = 'none';
      card.style.transform = 'translateY(0px) scale(1.025)';
      try { card.setPointerCapture(pointerId); } catch (_) {}
    });

    window.addEventListener('pointermove', (e) => {
      if (!draggingCard || e.pointerId !== pointerId) return;
      e.preventDefault();
      currentOffsetY = e.clientY - startY;
      draggingCard.style.transform = `translateY(${currentOffsetY}px) scale(1.025)`;

      const dragRect = draggingCard.getBoundingClientRect();
      const dragMidY = dragRect.top + dragRect.height / 2;
      const siblings = Array.from(list.querySelectorAll('.app-card'));
      const curIdx = siblings.indexOf(draggingCard);

      // Check swap upward
      if (curIdx > 0) {
        const prev = siblings[curIdx - 1];
        const prevRect = prev.getBoundingClientRect();
        if (dragMidY < prevRect.top + prevRect.height * 0.55) {
          const prevBefore = prevRect.top;
          const oldDragTop = draggingCard.getBoundingClientRect().top;
          list.insertBefore(draggingCard, prev);
          const newDragTop = draggingCard.getBoundingClientRect().top;
          startY += (newDragTop - oldDragTop);
          currentOffsetY = e.clientY - startY;
          draggingCard.style.transform = `translateY(${currentOffsetY}px) scale(1.025)`;

          const prevDy = prevBefore - prev.getBoundingClientRect().top;
          prev.style.transition = 'none';
          prev.style.transform = `translateY(${prevDy}px)`;
          void prev.offsetWidth;
          prev.style.transition = 'transform 260ms cubic-bezier(0.34, 1.42, 0.64, 1)';
          prev.style.transform = '';

          orderChanged = true;
          updateOrderNumbersAndButtons();
          return;
        }
      }

      // Check swap downward
      if (curIdx >= 0 && curIdx < siblings.length - 1) {
        const next = siblings[curIdx + 1];
        const nextRect = next.getBoundingClientRect();
        if (dragMidY > nextRect.top + nextRect.height * 0.45) {
          const nextBefore = nextRect.top;
          const oldDragTop = draggingCard.getBoundingClientRect().top;
          list.insertBefore(draggingCard, next.nextSibling);
          const newDragTop = draggingCard.getBoundingClientRect().top;
          startY += (newDragTop - oldDragTop);
          currentOffsetY = e.clientY - startY;
          draggingCard.style.transform = `translateY(${currentOffsetY}px) scale(1.025)`;

          const nextDy = nextBefore - next.getBoundingClientRect().top;
          next.style.transition = 'none';
          next.style.transform = `translateY(${nextDy}px)`;
          void next.offsetWidth;
          next.style.transition = 'transform 260ms cubic-bezier(0.34, 1.42, 0.64, 1)';
          next.style.transform = '';

          orderChanged = true;
          updateOrderNumbersAndButtons();
        }
      }
    }, { passive: false });

    const finishDrag = (e) => {
      if (!draggingCard || (e.pointerId !== undefined && e.pointerId !== pointerId)) return;
      const card = draggingCard;
      draggingCard = null;
      pointerId = null;

      card.classList.remove('is-dragging');
      card.style.transition = 'transform 260ms cubic-bezier(0.34, 1.42, 0.64, 1)';
      card.style.transform = '';
      setTimeout(() => { card.style.transition = ''; }, 280);

      if (orderChanged) {
        const nextOrder = Array.from(list.querySelectorAll('.app-card')).map((c) => c.dataset.appId);
        persistOrder(nextOrder, true);
      }
    };

    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
  }

  function bindEvents() {
    $('gateForm')?.addEventListener('submit', handleGateSubmit);
    $('gateRetryBtn')?.addEventListener('click', checkPastorAuthOnBoot);

    document.querySelectorAll('[data-toggle-eye]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const inp = $(btn.dataset.toggleEye);
        if (!inp) return;
        const isPw = inp.type === 'password';
        inp.type = isPw ? 'text' : 'password';
        btn.textContent = isPw ? '🙈' : '👁️';
      });
    });

    $('toggleEditOrderBtn')?.addEventListener('click', () => {
      const next = !state.editMode;
      setEditMode(next);
      if (!next) showToast('✅ 앱 순서 편집을 완료했습니다.');
    });

    $('resetOrderBtn')?.addEventListener('click', () => {
      animateFlipAndSave((list) => {
        const map = new Map(Array.from(list.querySelectorAll('.app-card')).map((c) => [c.dataset.appId, c]));
        DEFAULT_APP_ORDER.forEach((id) => {
          const el = map.get(id);
          if (el) list.appendChild(el);
        });
      }, false);
      showToast('↺ 기본 순서(호출 → 콘티 → 모바일 → 인물분석)로 복원했습니다.');
    });

    $('appsList')?.addEventListener('click', (e) => {
      const mv = e.target.closest('button[data-move-dir]');
      if (mv) {
        e.preventDefault();
        e.stopPropagation();
        moveCardByStep(mv.dataset.appId, parseInt(mv.dataset.moveDir, 10));
        return;
      }
      if (state.editMode && e.target.closest('a')) {
        e.preventDefault();
      }
    });

    $('openChangePinBtn')?.addEventListener('click', openChangePinModal);
    $('cpCancelBtn')?.addEventListener('click', closeChangePinModal);
    $('changePinModal')?.addEventListener('click', (e) => {
      if (e.target === $('changePinModal')) closeChangePinModal();
    });
    $('changePinForm')?.addEventListener('submit', handleChangePinSubmit);
    $('lockHubBtn')?.addEventListener('click', lockHubNow);
  }

  function boot() {
    state.roomCode = safeGet('churchcall_room_code', DEFAULT_ROOM_CODE) || DEFAULT_ROOM_CODE;
    state.roomKey = deriveRoomKey(state.roomCode);
    state.order = loadLocalOrder();

    bindEvents();
    setupPointerDragReorder();
    checkPastorAuthOnBoot();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
