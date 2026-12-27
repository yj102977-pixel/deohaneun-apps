/**
 * 더하는교회 콘티 (LuminaConti) — Main Application Controller (v2)
 * - 62+ Built-in Worship Library + Online Search + Web Sheet Shortcuts + Smart Chord-Paste Parser
 * - Freehand Pen/Highlighter/Text Markup Canvas for BOTH Leader & Team Members
 * - Title Transposition Badge "(원키-변경키)" + Pre-Broadcast Mathematical Verification Gate
 * - Top-Right [📡 전체 발송] (Leader ONLY) -> Cloudflare Durable Object ContiRoom WebSocket
 */
(function () {
  'use strict';

  const WORKER_HTTP = 'https://churchcall-push.yj102977.workers.dev';
  const WORKER_WS   = 'wss://churchcall-push.yj102977.workers.dev';
  const STORAGE_KEY = 'deohaneun_conti_state_v1';
  const DEFAULT_ROOM_CODE = '더하는콘티-7700';

  const M = window.LuminaMusicEngine;
  const LIB = window.LuminaSongLibrary;
  const MK = window.LuminaSheetMarkup;
  const MXML = window.LuminaMusicXMLParser;
  const IMGTR = window.LuminaImageSheetTransposer;
  const OMR = window.LuminaOMRConverter;

  let playingSheetIdx = -1;
  let playingPreview = false;
  const openRangeEditors = new Set();
  const scanningSheetIdxSet = new Set();
  const convertingOmrIdxSet = new Set();
  const showOriginalImgIdxSet = new Set();
  let activeChordPinIdx = -1;

  // ========================================================================
  // State
  // ========================================================================
  const state = {
    role: null, // 'leader' | 'member'
    roomCode: DEFAULT_ROOM_CODE,
    userName: '',
    deviceId: '',
    activeTab: 'final',
    searchQuery: '',
    searchCategory: 'all',
    onlineResults: [],
    churchSongbook: [],
    focusedSongIdx: -1,
    zoomedSheet: false,

    conti: {
      title: '주일 예배 콘티',
      worshipDate: getTodayKst(),
      songs: []
    },

    published: {
      rev: 0,
      title: '',
      worshipDate: '',
      songs: [],
      publishedAt: null,
      leaderName: '',
      changeNote: ''
    },
    hasPendingChanges: false,
    lastPublishedHash: '',
    lastVerifyAudit: null,

    ws: null,
    wsConnected: false,
    wsReconnectTimer: null,
    wsPingTimer: null,
    pollTimer: null,
    connectedMemberCount: 0,
    connectedLeaderCount: 0,

    editingSongIndex: -1,
    editingCustomImage: '',
    previewSong: null,
    previewKey: 'G'
  };

  // ========================================================================
  // Utilities
  // ========================================================================
  function $(id) { return document.getElementById(id); }

  function getTodayKst() {
    try {
      const kst = new Date(Date.now() + 9 * 3600 * 1000);
      return kst.toISOString().slice(0, 10);
    } catch (_) {
      return new Date().toISOString().slice(0, 10);
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function makeUid(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function deriveRoomKey(roomCode) {
    const clean = String(roomCode || DEFAULT_ROOM_CODE).trim().toLowerCase();
    let h = 2166136261;
    for (let i = 0; i < clean.length; i++) {
      h ^= clean.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const hex = (h >>> 0).toString(16).padStart(8, '0');
    const ascii = clean.replace(/[^a-z0-9]/g, '').slice(0, 16);
    return `conti-${ascii || 'room'}-${hex}`;
  }

  function getMarkupKeyForSong(song) {
    return `${deriveRoomKey(state.roomCode)}::${song.uid || song.id || song.title}`;
  }

  function computeContiHash(contiObj) {
    try {
      return JSON.stringify({
        t: contiObj.title || '',
        d: contiObj.worshipDate || '',
        s: (contiObj.songs || []).map((s) => ({
          id: s.id,
          ti: s.title,
          ar: s.artist,
          ok: s.originalKey,
          ck: s.currentKey,
          sf: s.songForm,
          ln: s.leaderNote || '',
          bpm: s.bpm,
          ts: s.timeSignature,
          sec: s.sections,
          img: s.customImageDataUrl ? s.customImageDataUrl.length : 0,
          dc: Array.isArray(s.detectedChords) ? s.detectedChords.length : 0
        }))
      });
    } catch (_) {
      return String(Math.random());
    }
  }

  function showToast(msg, durationMs = 2600) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.add('hidden'), durationMs);
  }

  function showSyncBanner(text, icon = '📡') {
    const el = $('syncBanner');
    if (!el) return;
    $('syncBannerIcon').textContent = icon;
    $('syncBannerText').textContent = text;
    el.classList.remove('hidden');
  }

  function formatKstTime(iso) {
    if (!iso) return '';
    try {
      const d = new Date(iso);
      return d.toLocaleTimeString('ko-KR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      });
    } catch (_) {
      return '';
    }
  }

  function cloneLibrarySongForConti(libSong, forcedKey) {
    const origKey = M.normalizeKeyId(libSong.originalKey || 'G');
    const curKey = forcedKey ? M.normalizeKeyId(forcedKey) : origKey;
    return {
      uid: makeUid('song'),
      id: libSong.id || makeUid('lib'),
      category: libSong.category || 'CCM',
      hymnNo: libSong.hymnNo || null,
      title: libSong.title || '제목 없음',
      artist: libSong.artist || '',
      originalKey: origKey,
      currentKey: curKey,
      bpm: Number(libSong.bpm) || 76,
      timeSignature: libSong.timeSignature || '4/4',
      songForm: libSong.songForm || libSong.defaultSongForm || 'A B A B',
      hasMelody: Boolean(libSong.hasMelody),
      leaderNote: libSong.leaderNote || '',
      customImageDataUrl: libSong.customImageDataUrl || '',
      sections: deepClone(libSong.sections || [])
    };
  }

  function createStarterSampleSongs() {
    // Showcase 3 complete publication-grade real engraved sheets (real notes + beams + chords + Korean syllable lyrics!)
    const picks = ['hymn-305', 'hymn-79', 'hymn-369'];
    const out = [];
    for (const pid of picks) {
      const found = LIB.BUILTIN_SONGS.find((s) => s.id === pid);
      if (found) out.push(cloneLibrarySongForConti(found));
    }
    return out;
  }

  function countNotesInSong(song) {
    return (song.sections || []).reduce((sum, sec) =>
      sum + (sec.bars || []).reduce((bs, b) => bs + (Array.isArray(b.notes) ? b.notes.length : 0), 0), 0
    );
  }

  function upgradeCachedSongsWithLatestLibrary(songs) {
    if (!Array.isArray(songs)) return;
    songs.forEach((s) => {
      if (!s || s.customImageDataUrl) return;
      const lib = LIB.BUILTIN_SONGS.find((b) => b.id === s.id);
      if (!lib || !lib.hasMelody) return;
      const curNoteCount = countNotesInSong(s);
      const libNoteCount = countNotesInSong(lib);
      if (!s.hasMelody || curNoteCount < libNoteCount) {
        s.sections = deepClone(lib.sections);
        s.hasMelody = true;
        s.originalKey = M.normalizeKeyId(lib.originalKey);
        if (!s.currentKey) s.currentKey = s.originalKey;
        s.timeSignature = lib.timeSignature || s.timeSignature;
      }
    });
  }

  // ========================================================================
  // Persistence
  // ========================================================================
  function loadLocalStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.deviceId) state.deviceId = saved.deviceId;
        if (saved.role === 'leader' || saved.role === 'member') state.role = saved.role;
        if (saved.roomCode) {
          // Migrate old default 7070 cleanly to dedicated Conti room 7700
          state.roomCode = saved.roomCode === '더하는콘티-7070' ? DEFAULT_ROOM_CODE : saved.roomCode;
        }
        if (saved.userName) state.userName = saved.userName;
        if (saved.conti && Array.isArray(saved.conti.songs)) {
          upgradeCachedSongsWithLatestLibrary(saved.conti.songs);
          state.conti = {
            title: saved.conti.title || '주일 예배 콘티',
            worshipDate: saved.conti.worshipDate || getTodayKst(),
            songs: saved.conti.songs
          };
        }
        if (saved.lastPublishedHash) state.lastPublishedHash = saved.lastPublishedHash;
      }
    } catch (_) {}

    if (!state.deviceId) state.deviceId = makeUid('dev');

    const params = new URLSearchParams(window.location.search);
    const qRole = params.get('role');
    const qRoom = params.get('room');
    if (qRole === 'leader' || qRole === 'member') state.role = qRole;
    if (qRoom && qRoom.trim()) state.roomCode = qRoom.trim();
  }

  function saveLocalStorage() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        deviceId: state.deviceId,
        role: state.role,
        roomCode: state.roomCode,
        userName: state.userName,
        conti: state.conti,
        lastPublishedHash: state.lastPublishedHash
      }));
    } catch (err) {
      if (err && (err.name === 'QuotaExceededError' || err.code === 22)) {
        showToast('⚠️ 브라우저 저장 공간이 가득 찼습니다. 불필요한 큰 이미지 악보를 정리하거나 [전체 발송]으로 서버에 저장해 주세요.', 3800);
      }
    }
  }

  // ========================================================================
  // Pending Changes & Change Summary
  // ========================================================================
  function recalcPendingChanges() {
    if (state.role !== 'leader') {
      state.hasPendingChanges = false;
      updateTopbarUI();
      return;
    }
    const nowHash = computeContiHash(state.conti);
    state.hasPendingChanges = state.conti.songs.length > 0 && nowHash !== state.lastPublishedHash;
    updateTopbarUI();
  }

  function buildChangeSummary() {
    const prevSongs = state.published.songs || [];
    const nextSongs = state.conti.songs || [];
    const transposedTags = nextSongs
      .map((s, idx) => {
        const tag = M.getKeyChangeTag(s.originalKey, s.currentKey);
        return tag ? `${idx + 1}곡 ${s.title}${tag}` : '';
      })
      .filter(Boolean);

    if (!prevSongs.length) {
      return transposedTags.length
        ? `${nextSongs.length}곡 발송 (${transposedTags.slice(0, 2).join(', ')})`
        : `새 콘티 ${nextSongs.length}곡 전체 발송`;
    }

    const diffs = [];
    nextSongs.forEach((ns, idx) => {
      const old = prevSongs.find((p) => (p.uid && p.uid === ns.uid) || (p.id === ns.id && p.title === ns.title));
      const tag = M.getKeyChangeTag(ns.originalKey, ns.currentKey);
      if (!old) {
        diffs.push(`${idx + 1}곡 [${ns.title}${tag}] 추가`);
      } else {
        const sub = [];
        if (old.currentKey !== ns.currentKey) {
          sub.push(tag || `${M.getKeyMeta(ns.currentKey).shortLabel}키 복귀`);
        }
        if (M.formatSongFormDisplay(old.songForm) !== M.formatSongFormDisplay(ns.songForm)) {
          sub.push(`송폼 ${M.formatSongFormDisplay(ns.songForm) || '자유'}`);
        }
        if (sub.length) diffs.push(`${idx + 1}곡 [${ns.title}] ${sub.join(' · ')}`);
      }
    });

    if (!diffs.length) {
      if (prevSongs.length !== nextSongs.length) return `곡 목록 구성 변경 (${nextSongs.length}곡)`;
      return transposedTags.length
        ? `콘티 재발송 (${transposedTags.slice(0, 2).join(', ')})`
        : `콘티 업데이트 (${nextSongs.length}곡)`;
    }
    return diffs.slice(0, 2).join(' / ') + (diffs.length > 2 ? ` 외 ${diffs.length - 2}건` : '');
  }

  // ========================================================================
  // Real-Time Sync (Cloudflare Durable Object ContiRoom)
  // ========================================================================
  function disconnectRealtime() {
    if (state.wsReconnectTimer) { clearTimeout(state.wsReconnectTimer); state.wsReconnectTimer = null; }
    if (state.wsPingTimer) { clearInterval(state.wsPingTimer); state.wsPingTimer = null; }
    if (state.pollTimer) { clearInterval(state.pollTimer); state.pollTimer = null; }
    if (state.ws) {
      try { state.ws.onclose = null; state.ws.onerror = null; state.ws.onmessage = null; state.ws.close(); } catch (_) {}
      state.ws = null;
    }
    state.wsConnected = false;
  }

  function connectRealtime() {
    disconnectRealtime();
    if (!state.role) return;

    const roomKey = deriveRoomKey(state.roomCode);
    const qs = new URLSearchParams({
      roomKey,
      role: state.role,
      deviceId: state.deviceId,
      name: state.userName || (state.role === 'leader' ? '인도자' : '팀원')
    });

    updateConnectionUI('connecting');

    try {
      const ws = new WebSocket(`${WORKER_WS}/conti/ws?${qs.toString()}`);
      state.ws = ws;

      ws.onopen = () => {
        state.wsConnected = true;
        updateConnectionUI('online');
        state.wsPingTimer = setInterval(() => {
          if (state.ws && state.ws.readyState === WebSocket.OPEN) {
            try { state.ws.send('ping'); } catch (_) {}
          }
        }, 20000);
      };

      ws.onmessage = (evt) => {
        if (evt.data === 'pong') return;
        try {
          const msg = JSON.parse(evt.data);
          handleServerSnapshot(msg, msg.type === 'conti_broadcast');
        } catch (_) {}
      };

      ws.onclose = () => {
        state.wsConnected = false;
        if (state.wsPingTimer) { clearInterval(state.wsPingTimer); state.wsPingTimer = null; }
        updateConnectionUI('connecting');
        scheduleReconnect();
      };

      ws.onerror = () => {
        try { ws.close(); } catch (_) {}
      };
    } catch (_) {
      scheduleReconnect();
    }

    fetchRoomStateHttp();
    fetchChurchSongbook();
    state.pollTimer = setInterval(() => {
      if (!state.wsConnected) fetchRoomStateHttp();
    }, 3000);
  }

  async function fetchChurchSongbook() {
    const roomKey = deriveRoomKey(state.roomCode);
    try {
      const res = await fetch(`${WORKER_HTTP}/conti/songbook?roomKey=${encodeURIComponent(roomKey)}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.ok && Array.isArray(data.songbook)) {
        state.churchSongbook = data.songbook;
        renderBuilderMeta();
        renderSearchResults();
      }
    } catch (_) {}
  }

  async function saveSongToChurchSongbook(songObj) {
    const roomKey = deriveRoomKey(state.roomCode);
    try {
      const res = await fetch(`${WORKER_HTTP}/conti/songbook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomKey, song: songObj })
      });
      const data = await res.json();
      if (data && data.ok && Array.isArray(data.songbook)) {
        state.churchSongbook = data.songbook;
        renderBuilderMeta();
        renderSearchResults();
      }
    } catch (_) {}
  }

  function scheduleReconnect() {
    if (state.wsReconnectTimer) return;
    state.wsReconnectTimer = setTimeout(() => {
      state.wsReconnectTimer = null;
      if (state.role) connectRealtime();
    }, 2800);
  }

  async function fetchRoomStateHttp() {
    if (!state.role) return;
    const roomKey = deriveRoomKey(state.roomCode);
    const qs = new URLSearchParams({
      roomKey,
      role: state.role,
      deviceId: state.deviceId
    });
    try {
      const res = await fetch(`${WORKER_HTTP}/conti/state?${qs.toString()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.ok) {
        const isNewerBroadcast = data.rev > state.published.rev && state.published.rev > 0;
        handleServerSnapshot(data, isNewerBroadcast);
        if (!state.wsConnected) updateConnectionUI('online');
      }
    } catch (_) {
      if (!state.wsConnected) updateConnectionUI('offline');
    }
  }

  function handleServerSnapshot(snap, isLiveBroadcastEvent) {
    if (!snap || typeof snap !== 'object') return;
    if (typeof snap.connectedMemberCount === 'number') state.connectedMemberCount = snap.connectedMemberCount;
    if (typeof snap.connectedLeaderCount === 'number') state.connectedLeaderCount = snap.connectedLeaderCount;

    const prevRev = state.published.rev || 0;
    const nextRev = Number(snap.rev || 0);
    const serverSongs = Array.isArray(snap.songs) ? snap.songs : [];

    const changedUids = new Set();
    if (isLiveBroadcastEvent && state.role === 'member') {
      const prevSongs = state.published.songs || [];
      serverSongs.forEach((s) => {
        const old = prevSongs.find((p) => (p.uid && p.uid === s.uid) || (p.id === s.id && p.title === s.title));
        if (!old || old.currentKey !== s.currentKey || old.songForm !== s.songForm || old.leaderNote !== s.leaderNote) {
          changedUids.add(s.uid || s.id);
        }
      });
    }

    if (nextRev >= prevRev) {
      state.published = {
        rev: nextRev,
        title: snap.title || '주일 예배 콘티',
        worshipDate: snap.worshipDate || getTodayKst(),
        songs: serverSongs,
        publishedAt: snap.publishedAt || null,
        leaderName: snap.leaderName || '인도자',
        changeNote: snap.changeNote || ''
      };
    }

    if (state.role === 'member') {
      if (nextRev > 0) {
        // Double-check transposition accuracy on team member's device too!
        const memberAudit = M.verifyContiTransposition(state.published.songs);
        state.conti = {
          title: state.published.title,
          worshipDate: state.published.worshipDate,
          songs: deepClone(state.published.songs)
        };
        if (isLiveBroadcastEvent && nextRev > prevRev) {
          const note = state.published.changeNote || `콘티가 업데이트되었습니다 (${serverSongs.length}곡)`;
          const verifyText = memberAudit.ok ? ' · ✅ 전조 검증 완료' : ' · ⚠️ 일부 코드 확인 필요';
          showSyncBanner(`인도자가 최종본 악보를 전체 발송했습니다 — ${note}${verifyText}`, '📡');
          showToast(`📡 악보 반영 완료: ${note}`, 3600);
          renderFinalView(changedUids);
        } else if (nextRev !== prevRev) {
          renderFinalView();
        }
      }
    } else if (state.role === 'leader') {
      if (state.conti.songs.length === 0 && serverSongs.length > 0 && !state.hasPendingChanges) {
        state.conti = {
          title: state.published.title,
          worshipDate: state.published.worshipDate,
          songs: deepClone(serverSongs)
        };
        state.lastPublishedHash = computeContiHash(state.conti);
        saveLocalStorage();
        renderBuilderMeta();
        renderSetlist();
        renderFinalView();
      } else if (nextRev > 0) {
        state.lastPublishedHash = computeContiHash({
          title: state.published.title,
          worshipDate: state.published.worshipDate,
          songs: state.published.songs
        });
      }
      recalcPendingChanges();
    }

    updateTopbarUI();
    renderSettingsStatus();
  }

  // ========================================================================
  // Pre-Broadcast Transposition Integrity Audit Gate -> Broadcast
  // ========================================================================
  function openBroadcastVerifyModal() {
    if (state.role !== 'leader') return;
    if (!state.conti.songs.length) {
      showToast('먼저 콘티에 곡을 1곡 이상 추가해주세요.');
      return;
    }

    const audit = M.verifyContiTransposition(state.conti.songs);
    state.lastVerifyAudit = audit;

    const sumEl = $('verifySummaryBanner');
    const listEl = $('verifySongsList');
    const confirmBtn = $('confirmBroadcastBtn');

    if (audit.ok) {
      sumEl.className = 'verify-summary-banner pass';
      sumEl.innerHTML = `✅ <b>전조 무결성 자동 검증 통과!</b><br/>총 <b>${audit.songCount}곡</b> 중 <b>${audit.transposedCount}곡 전조</b> · 코드 <b>${audit.totalChords}개</b> · 멜로디 음표 <b>${audit.totalNotes}개</b> 모두 정확하게 변환되었습니다.`;
      confirmBtn.disabled = false;
    } else {
      sumEl.className = 'verify-summary-banner fail';
      sumEl.innerHTML = `⚠️ <b>전조 검증에서 오류 ${audit.errors.length}건이 발견되어 발송을 보류했습니다.</b><br/>${audit.errors.map((e) => `• ${escapeHtml(e)}`).join('<br/>')}`;
      confirmBtn.disabled = true;
    }

    listEl.innerHTML = audit.perSong.map((r, idx) => {
      const keyDisplay = r.keyChanged
        ? `<span class="title-key-tag">${escapeHtml(r.keyChangeTag)}</span>`
        : `<span class="mini-tag">원키 ${escapeHtml(M.getKeyMeta(r.originalKey).shortLabel)}</span>`;
      const samples = r.samplePairs.length
        ? r.samplePairs.map((p) => (r.keyChanged ? `${p.from}→${p.to}` : p.to)).join(' · ')
        : '코드 없음';
      const warnHtml = r.warnings.length
        ? `<div class="vs-warn">⚠️ ${r.warnings.map(escapeHtml).join(' ')}</div>`
        : '';
      return `
        <div class="verify-song-item">
          <div class="vs-top">
            <div class="vs-title">${idx + 1}. ${escapeHtml(r.title)} ${keyDisplay}</div>
            <span class="vs-status ${r.ok ? '' : 'err'}">${r.ok ? `✅ 검증됨 (코드 ${r.chordsChecked}개)` : '❌ 오류'}</span>
          </div>
          <div class="vs-detail">
            <div>• 왼쪽 위 송폼: <b>${escapeHtml(r.songFormDisplay)}</b></div>
            <div>• 코드 확인: <span class="vs-chords">${escapeHtml(samples)}</span></div>
          </div>
          ${warnHtml}
        </div>
      `;
    }).join('');

    $('broadcastVerifyModal').classList.remove('hidden');
  }

  async function executeBroadcastConti() {
    if (state.role !== 'leader') return;
    const audit = M.verifyContiTransposition(state.conti.songs);
    if (!audit.ok) {
      showToast('❌ 전조 검증 오류가 있어 발송이 중단되었습니다.', 3200);
      return;
    }

    const confirmBtn = $('confirmBroadcastBtn');
    const topBtn = $('leaderBroadcastBtn');
    if (confirmBtn) confirmBtn.disabled = true;
    if (topBtn) topBtn.disabled = true;

    const roomKey = deriveRoomKey(state.roomCode);
    const changeNote = buildChangeSummary();

    // Stamp verified keyChangeTag metadata onto each song before broadcast
    const verifiedSongs = state.conti.songs.map((s) => ({
      ...s,
      keyChangeTag: M.getKeyChangeTag(s.originalKey, s.currentKey),
      transpositionVerified: true
    }));

    try {
      const res = await fetch(`${WORKER_HTTP}/conti/broadcast`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomKey,
          title: state.conti.title || '주일 예배 콘티',
          worshipDate: state.conti.worshipDate || getTodayKst(),
          songs: verifiedSongs,
          leaderName: state.userName || '찬양 인도자',
          changeNote
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || '발송 실패');

      state.published = {
        rev: data.rev || state.published.rev + 1,
        title: data.title || state.conti.title,
        worshipDate: data.worshipDate || state.conti.worshipDate,
        songs: deepClone(data.songs || verifiedSongs),
        publishedAt: data.publishedAt || new Date().toISOString(),
        leaderName: data.leaderName || '찬양 인도자',
        changeNote: data.changeNote || changeNote
      };
      state.connectedMemberCount = Number(data.connectedMemberCount || state.connectedMemberCount);
      state.lastPublishedHash = computeContiHash(state.conti);
      state.hasPendingChanges = false;
      saveLocalStorage();

      $('broadcastVerifyModal').classList.add('hidden');

      const memberInfo = state.connectedMemberCount > 0
        ? `접속 중인 팀원 ${state.connectedMemberCount}명 악보에 즉시 반영!`
        : `서버 저장 완료 (팀원이 접속하면 자동 표시됩니다)`;
      showSyncBanner(`전조 검증 및 전체 발송 완료 (${formatKstTime(state.published.publishedAt)}) · ${changeNote} · ${memberInfo}`, '✅');
      showToast(`📡 전체 발송 완료! ${memberInfo}`, 3200);
      renderFinalView();
      updateTopbarUI();
      renderSettingsStatus();
    } catch (_) {
      showToast('전체 발송 중 오류가 발생했습니다. 네트워크를 확인해주세요.', 3200);
    } finally {
      if (confirmBtn) confirmBtn.disabled = false;
      if (topBtn) topBtn.disabled = false;
    }
  }

  // ========================================================================
  // UI Rendering — Header, Tabs & Role Switching
  // ========================================================================
  function updateConnectionUI(mode) {
    const dot = $('connDot');
    const txt = $('connStatusText');
    if (!dot || !txt) return;
    dot.className = 'conn-dot ' + mode;
    if (mode === 'online') {
      const teamTxt = state.role === 'leader'
        ? `팀원 ${state.connectedMemberCount}명 연결`
        : `실시간 동기화 중`;
      txt.textContent = `${teamTxt} · ${state.roomCode}`;
    } else if (mode === 'offline') {
      txt.textContent = '연결 재시도 중...';
    } else {
      txt.textContent = `방 연결 중 (${state.roomCode})`;
    }
  }

  function updateTopbarUI() {
    const roleBadge = $('roleBadge');
    const bcBtn = $('leaderBroadcastBtn');
    const pendingBadge = $('pendingBadge');

    if (roleBadge) {
      if (state.role === 'leader') {
        roleBadge.textContent = '인도자용';
        roleBadge.className = 'role-pill';
      } else if (state.role === 'member') {
        roleBadge.textContent = '팀원용';
        roleBadge.className = 'role-pill member';
      } else {
        roleBadge.textContent = '역할 선택';
        roleBadge.className = 'role-pill';
      }
    }

    if (bcBtn) {
      if (state.role === 'leader') {
        bcBtn.classList.remove('hidden');
        bcBtn.classList.toggle('has-pending', state.hasPendingChanges);
        if (pendingBadge) pendingBadge.classList.toggle('hidden', !state.hasPendingChanges);
      } else {
        bcBtn.classList.add('hidden');
      }
    }

    updateConnectionUI(state.wsConnected ? 'online' : 'connecting');
  }

  function applyRoleAndLayout() {
    const navBuilder = $('navBuilder');
    const leaderNotice = $('leaderFinalNotice');
    const leaderFinalAddBar = $('leaderFinalAddBar');
    const leaderFinalBottomAdd = $('leaderFinalBottomAdd');
    const finalGoBuilder = $('finalGoBuilderBtn');

    if (state.role === 'leader') {
      if (navBuilder) navBuilder.classList.remove('hidden');
      if (leaderNotice) leaderNotice.classList.remove('hidden');
      if (leaderFinalAddBar) leaderFinalAddBar.classList.remove('hidden');
      if (leaderFinalBottomAdd) leaderFinalBottomAdd.classList.remove('hidden');
      if (finalGoBuilder) finalGoBuilder.classList.remove('hidden');
      if (state.conti.songs.length === 0 && state.published.songs.length === 0) {
        state.conti.songs = createStarterSampleSongs();
        saveLocalStorage();
      }
    } else {
      if (navBuilder) navBuilder.classList.add('hidden');
      if (leaderNotice) leaderNotice.classList.add('hidden');
      if (leaderFinalAddBar) leaderFinalAddBar.classList.add('hidden');
      if (leaderFinalBottomAdd) leaderFinalBottomAdd.classList.add('hidden');
      if (finalGoBuilder) finalGoBuilder.classList.add('hidden');
      if (state.activeTab === 'builder') state.activeTab = 'final';
    }

    $('switchLeaderBtn')?.classList.toggle('active', state.role === 'leader');
    $('switchMemberBtn')?.classList.toggle('active', state.role === 'member');
    if ($('settingsRoomInput')) $('settingsRoomInput').value = state.roomCode;
    if ($('leaderNameInput')) $('leaderNameInput').value = state.userName;

    recalcPendingChanges();
    switchTab(state.activeTab);
    renderBuilderMeta();
    renderSearchResults();
    renderSetlist();
    renderFinalView();
    renderSettingsStatus();
  }

  function switchTab(tab) {
    if (state.role !== 'leader' && tab === 'builder') tab = 'final';
    state.activeTab = tab;

    $('tabBuilder')?.classList.toggle('hidden', tab !== 'builder');
    $('tabFinal')?.classList.toggle('hidden', tab !== 'final');
    $('tabSettings')?.classList.toggle('hidden', tab !== 'settings');

    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });

    if (tab === 'final') renderFinalView();
    if (tab === 'builder') renderSetlist();
    if (tab === 'settings') renderSettingsStatus();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ========================================================================
  // UI Rendering — Tab 1 (Search & Conti Builder)
  // ========================================================================
  function renderBuilderMeta() {
    const ti = $('contiTitleInput');
    const di = $('contiDateInput');
    if (ti && ti.value !== state.conti.title) ti.value = state.conti.title || '';
    if (di && di.value !== state.conti.worshipDate) di.value = state.conti.worshipDate || getTodayKst();

    const hymns = LIB.BUILTIN_SONGS.filter((s) => s.category === '찬송가').length;
    const ccms = LIB.BUILTIN_SONGS.filter((s) => s.category === 'CCM').length;
    const churchCnt = (state.churchSongbook || []).length;
    if ($('countAll')) $('countAll').textContent = String(LIB.BUILTIN_SONGS.length + churchCnt);
    if ($('countHymn')) $('countHymn').textContent = String(hymns);
    if ($('countCcm')) $('countCcm').textContent = String(ccms);
    if ($('countChurch')) $('countChurch').textContent = String(churchCnt);
  }

  function renderExternalSearchBar() {
    const bar = $('externalSearchBar');
    if (!bar) return;
    const q = (state.searchQuery || '').trim();
    if (!q) {
      bar.classList.add('hidden');
      bar.innerHTML = '';
      return;
    }
    const links = LIB.getExternalSheetLinks(q);
    bar.classList.remove('hidden');
    bar.innerHTML = `
      <span>🔎 <b>"${escapeHtml(q)}"</b> 외부 실제 악보 찾기:</span>
      <a class="ext-link" href="${links.musescore}" target="_blank" rel="noopener">MuseScore (MusicXML)</a>
      <a class="ext-link" href="${links.naverImages}" target="_blank" rel="noopener">네이버 이미지 악보</a>
      <a class="ext-link" href="${links.googleImages}" target="_blank" rel="noopener">구글 악보 검색</a>
      <button type="button" class="ext-link" style="cursor:pointer" data-action="quick-create-custom" data-title="${escapeHtml(q)}">＋ "${escapeHtml(q)}" MusicXML·PDF·코드 등록</button>
    `;
  }

  function renderSearchResults() {
    renderExternalSearchBar();
    const host = $('searchResultsList');
    if (!host) return;

    const q = String(state.searchQuery || '').trim().toLowerCase();
    const qNoSpace = q.replace(/\s+/g, '');
    const churchMatches = (state.churchSongbook || []).filter((s) => {
      if (state.searchCategory !== 'all' && state.searchCategory !== 'church') return false;
      if (!q) return true;
      const hay = `${s.title} ${s.artist} ${s.originalKey}`.toLowerCase();
      return hay.includes(q) || hay.replace(/\s+/g, '').includes(qNoSpace);
    });

    const localMatches = state.searchCategory === 'church'
      ? []
      : LIB.searchLocal(state.searchQuery, state.searchCategory);
    const combined = [...churchMatches];
    localMatches.forEach((m) => {
      if (!combined.some((c) => c.title.toLowerCase() === m.title.toLowerCase())) combined.push(m);
    });
    if (state.onlineResults.length) {
      state.onlineResults.forEach((o) => {
        if (!combined.some((c) => c.title.toLowerCase() === o.title.toLowerCase())) {
          combined.push(o);
        }
      });
    }

    if (!combined.length) {
      host.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1;padding:18px 10px;">
          <p>기본 내장 ${LIB.BUILTIN_SONGS.length}곡에 없는 곡입니다.<br/><b>[🌐 온라인 전체 검색]</b>을 누르거나 위 외부 검색으로 코드/악보 사진을 찾은 뒤 <b>[＋ 코드 붙여넣기 · 새 악보]</b>로 바로 12키 이조 악보를 만들 수 있습니다.</p>
        </div>`;
      return;
    }

    host.innerHTML = combined.map((s) => {
      const keyLabel = M.getKeyMeta(s.originalKey).shortLabel;
      const hasNotes = Boolean(s.hasMelody) || countNotesInSong(s) > 0;
      const badge = s.isOnlineResult
        ? `<span class="mini-tag online">온라인 CCM</span>`
        : (hasNotes
          ? `<span class="mini-tag melody">🎼 실제 음표+가사+코드</span>`
          : `<span class="mini-tag">🎸 코드 차트 (MusicXML/PDF 지원)</span>`);
      return `
        <div class="song-result-item">
          <div>
            <div class="sr-top">
              <div>
                <div class="sr-title">${s.hymnNo ? `${s.hymnNo}장 ` : ''}${escapeHtml(s.title)}</div>
                <div class="sr-sub">${escapeHtml(s.artist || s.category)}</div>
              </div>
              <span class="sr-key-badge">${escapeHtml(keyLabel)}키</span>
            </div>
            <div class="sr-badges" style="margin-top:6px;">
              ${badge}
              <span class="mini-tag">${escapeHtml(s.timeSignature || '4/4')} · ♩=${s.bpm || 76}</span>
            </div>
          </div>
          <div class="sr-actions">
            <button class="btn-glass-xs" type="button" data-action="preview-lib" data-id="${escapeHtml(s.id)}">👁️ 악보 보기</button>
            <button class="btn-primary-sm" style="padding:6px 10px;font-size:12px;" type="button" data-action="add-lib" data-id="${escapeHtml(s.id)}">＋ 콘티 추가</button>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderKeyPillsHtml(song, idx, scope) {
    const orig = M.normalizeKeyId(song.originalKey);
    const cur = M.normalizeKeyId(song.currentKey || orig);
    return M.KEYS.map((k) => {
      const cls = ['key-pill'];
      if (k.id === cur) cls.push('active');
      if (k.id === orig) cls.push('is-orig');
      return `<button type="button" class="${cls.join(' ')}" data-action="set-key" data-scope="${scope}" data-idx="${idx}" data-key="${k.id}">${escapeHtml(k.label)}</button>`;
    }).join('');
  }

  function renderSongFormControlsHtml(song, idx, scope) {
    const sections = (song.sections || []).map((s) => String(s.code || 'A').toUpperCase());
    const uniqueSecs = [...new Set([...sections, 'A', 'B', 'C', 'D'])].slice(0, 6);
    const sfVal = song.songForm || '';
    const pretty = M.formatSongFormDisplay(sfVal) || '자유 진행';

    return `
      <div class="control-section-label">
        <span>🧩 송폼 지정 (최종본 악보 <b>왼쪽 위</b>에 표시)</span>
        <span class="key-shift-info">${escapeHtml(pretty)}</span>
      </div>
      <div class="songform-row">
        <div class="sf-input-line">
          <input type="text" value="${escapeHtml(sfVal)}" placeholder="예: ABAA, ABA, A B A B C B"
            data-action="input-songform" data-scope="${scope}" data-idx="${idx}" />
          <button type="button" class="sf-btn util" data-action="sf-back" data-scope="${scope}" data-idx="${idx}" title="한 글자 지우기">⌫</button>
          <button type="button" class="sf-btn util" data-action="sf-clear" data-scope="${scope}" data-idx="${idx}">지움</button>
        </div>
        <div class="sf-quick-btns">
          ${uniqueSecs.map((code) => `
            <button type="button" class="sf-btn sec" data-action="sf-append" data-scope="${scope}" data-idx="${idx}" data-token="${escapeHtml(code)}">+${escapeHtml(code)}</button>
          `).join('')}
          <button type="button" class="sf-btn preset" data-action="sf-preset" data-scope="${scope}" data-idx="${idx}" data-preset="A B A A">ABAA</button>
          <button type="button" class="sf-btn preset" data-action="sf-preset" data-scope="${scope}" data-idx="${idx}" data-preset="A B A">ABA</button>
          <button type="button" class="sf-btn preset" data-action="sf-preset" data-scope="${scope}" data-idx="${idx}" data-preset="A B A B C B">ABABCB</button>
        </div>
      </div>
      ${renderSectionRangeEditorHtml(song, idx, scope)}
    `;
  }

  function renderSectionRangeEditorHtml(song, idx, scope) {
    const sections = Array.isArray(song.sections) ? song.sections : [];
    const totalBars = sections.reduce((sum, s) => sum + ((s.bars || []).length), 0);
    if (totalBars < 2) return '';

    const key = `${scope}:${idx}`;
    const isOpen = openRangeEditors.has(key);
    let cursor = 1;
    const summaryTags = sections.map((s) => {
      const len = (s.bars || []).length;
      const start = cursor;
      const end = cursor + len - 1;
      cursor += len;
      return `${escapeHtml(s.code)}:${start === end ? start : `${start}~${end}`}`;
    }).join(' · ');

    const toggleBtn = `
      <div class="range-editor-toggle-row">
        <span class="mk-saved-hint">📐 현재 구간 범위: <b>${summaryTags}마디</b></span>
        <button type="button" class="btn-glass-xs" data-action="toggle-range-editor" data-scope="${scope}" data-idx="${idx}">
          ${isOpen ? '▲ 구간 범위 닫기' : '📐 A/B 구간 범위 수정'}
        </button>
      </div>
    `;
    if (!isOpen) return toggleBtn;

    const orig = M.normalizeKeyId(song.originalKey || 'C');
    const cur = M.normalizeKeyId(song.currentKey || orig);
    cursor = 1;
    const rowsHtml = sections.map((sec, sIdx) => {
      const len = (sec.bars || []).length;
      const start = cursor;
      const end = cursor + len - 1;
      cursor += len;
      const rangeStr = start === end ? `${start}마디` : `${start}~${end}마디 (${len}마디)`;
      const prevLen = sIdx > 0 ? (sections[sIdx - 1].bars || []).length : 0;
      const nextLen = sIdx < sections.length - 1 ? (sections[sIdx + 1].bars || []).length : 0;
      const codeCls = `c-${String(sec.code || 'A').charAt(0).toUpperCase()}`;

      return `
        <div class="re-sec-row">
          <div class="re-sec-row-left">
            <span class="re-code-badge ${escapeHtml(codeCls)}">${escapeHtml(sec.code)}</span>
            <span class="re-range-pill">${escapeHtml(rangeStr)}</span>
            <input type="text" class="re-label-input" value="${escapeHtml(sec.label || '')}" placeholder="구간 이름"
              data-action="input-sec-label" data-scope="${scope}" data-idx="${idx}" data-sidx="${sIdx}" />
          </div>
          <div class="re-sec-actions">
            ${sIdx > 0 ? `
              <button type="button" class="re-btn" data-action="shift-boundary" data-scope="${scope}" data-idx="${idx}" data-bidx="${sIdx}" data-dir="-1"
                ${prevLen <= 1 ? 'disabled' : ''} title="${escapeHtml(sections[sIdx - 1].code)} 마지막 마디를 ${escapeHtml(sec.code)}로 이동">← 앞 마디 가져오기</button>
              <button type="button" class="re-btn" data-action="shift-boundary" data-scope="${scope}" data-idx="${idx}" data-bidx="${sIdx}" data-dir="1"
                ${len <= 1 ? 'disabled' : ''} title="${escapeHtml(sec.code)} 첫 마디를 ${escapeHtml(sections[sIdx - 1].code)}로 보내기">앞으로 넘기기 →</button>
              <button type="button" class="re-btn warn" data-action="merge-prev-sec" data-scope="${scope}" data-idx="${idx}" data-sidx="${sIdx}"
                title="${escapeHtml(sections[sIdx - 1].code)} 구간과 합치기">병합</button>
            ` : ''}
            ${sIdx < sections.length - 1 && nextLen > 0 ? '' : ''}
          </div>
        </div>
      `;
    }).join('');

    // Build visual bar-by-bar strip with clickable split/merge dividers between EVERY adjacent bar
    const flatBars = [];
    sections.forEach((sec, sIdx) => {
      (sec.bars || []).forEach((b, bIdx) => {
        flatBars.push({
          globalNum: flatBars.length + 1,
          sIdx,
          code: sec.code || 'A',
          isFirstInSec: bIdx === 0 && sIdx > 0,
          firstChord: b.chords && b.chords[0] ? M.transposeChord(b.chords[0], orig, cur) : '-'
        });
      });
    });

    const stripItems = flatBars.map((fb, gIdx) => {
      const divider = gIdx > 0
        ? `<button type="button" class="re-split-btn ${fb.isFirstInSec ? 'is-boundary' : ''}"
            data-action="toggle-bar-boundary" data-scope="${scope}" data-idx="${idx}" data-global-bar="${gIdx}"
            title="${fb.isFirstInSec ? '경계선 합치기' : `${fb.globalNum}마디부터 새 구간으로 나누기`}">${fb.isFirstInSec ? '│' : '＋'}</button>`
        : '';
      const secCls = `sec-${String(fb.code || 'A').charAt(0).toUpperCase()}`;
      return `${divider}<div class="re-bar-chip ${escapeHtml(secCls)}">
        <span class="bc-num">${fb.globalNum}</span>
        <span class="bc-ch">${escapeHtml(fb.firstChord)}</span>
        <span class="bc-sec">${escapeHtml(fb.code)}</span>
      </div>`;
    }).join('');

    return `
      ${toggleBtn}
      <div class="range-editor-panel no-print">
        <div class="re-head">
          <span>📐 A/B/C/D 구간 범위 직접 수정 (음표·가사·코드 그대로 이동)</span>
          ${song.originalSectionsBackup ? `<button type="button" class="re-btn warn" data-action="reset-sec-ranges" data-scope="${scope}" data-idx="${idx}">↺ 원래 범위 복원</button>` : ''}
        </div>
        <div class="re-sec-list">${rowsHtml}</div>
        <div class="re-bar-strip-wrap">
          <div class="re-bar-hint">마디 사이 <b>＋</b>를 누르면 거기서부터 <b>새 구간(B/C/D)</b>으로 나뉘고, 파란 <b>│</b>를 누르면 양쪽 구간이 하나로 합쳐집니다.</div>
          <div class="re-bar-strip">${stripItems}</div>
        </div>
      </div>
    `;
  }

  function renderTransposedChordStripHtml(song) {
    const orig = M.normalizeKeyId(song.originalKey);
    const cur = M.normalizeKeyId(song.currentKey || orig);
    return (song.sections || []).map((sec) => {
      const chords = [];
      (sec.bars || []).forEach((b) => {
        (b.chords || []).forEach((c) => {
          if (c) chords.push(M.transposeChord(c, orig, cur));
        });
      });
      const preview = chords.slice(0, 6).join(' · ') + (chords.length > 6 ? ' …' : '');
      return `<span class="cp-sec"><span class="cp-code">${escapeHtml(sec.code)}</span><span class="cp-chords">${escapeHtml(preview || '-')}</span></span>`;
    }).join('');
  }

  function renderSetlist() {
    const host = $('setlistContainer');
    const empty = $('setlistEmpty');
    const count = $('setlistCount');
    if (!host) return;

    const songs = state.conti.songs || [];
    if (count) count.textContent = String(songs.length);
    if (empty) empty.classList.toggle('hidden', songs.length > 0);
    if (!songs.length) {
      host.innerHTML = '';
      return;
    }

    host.innerHTML = songs.map((song, idx) => {
      const origMeta = M.getKeyMeta(song.originalKey);
      const curMeta = M.getKeyMeta(song.currentKey || song.originalKey);
      const delta = M.getSemitoneDelta(song.originalKey, song.currentKey || song.originalKey);
      const keyTag = M.getKeyChangeTag(song.originalKey, song.currentKey);
      const shiftLabel = delta === 0
        ? `원키 (${origMeta.shortLabel})`
        : `${origMeta.shortLabel} → ${curMeta.shortLabel} (${delta > 0 ? '+' : ''}${delta}반음 이조됨)`;

      return `
        <article class="conti-song-card" data-song-idx="${idx}">
          <div class="cs-head">
            <div class="cs-num-title">
              <span class="cs-num">${idx + 1}</span>
              <div>
                <div class="cs-title">${escapeHtml(song.title)}${keyTag ? `<span class="title-key-tag">${escapeHtml(keyTag)}</span>` : ''}</div>
                <div class="cs-meta">${escapeHtml(song.artist || song.category)} · ${escapeHtml(song.timeSignature || '4/4')} · ♩=${song.bpm || 76}${song.customImageDataUrl ? ' · 🖼️ 이미지 악보 첨부' : ''}</div>
              </div>
            </div>
            <div class="cs-controls">
              <button type="button" class="btn-glass-xs" data-action="edit-song" data-idx="${idx}">✎ 구간·코드</button>
              <button type="button" class="icon-btn" data-action="move-up" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''} title="위로">▲</button>
              <button type="button" class="icon-btn" data-action="move-down" data-idx="${idx}" ${idx === songs.length - 1 ? 'disabled' : ''} title="아래로">▼</button>
              <button type="button" class="icon-btn danger" data-action="remove-song" data-idx="${idx}" title="삭제">✕</button>
            </div>
          </div>

          <div class="chord-preview-strip">${renderTransposedChordStripHtml(song)}</div>

          <div class="control-section-label">
            <span>🎹 키(Key) 선택 — 악보·코드 자동 이조</span>
            <span class="key-shift-info">${escapeHtml(shiftLabel)}</span>
          </div>
          <div class="key-pill-grid">${renderKeyPillsHtml(song, idx, 'builder')}</div>

          ${renderSongFormControlsHtml(song, idx, 'builder')}

          <div class="cs-note-row">
            <input type="text" value="${escapeHtml(song.leaderNote || '')}" placeholder="💬 현장 메모 (선택 · 예: 2절 후렴 잔잔하게 / 반키 전조)"
              data-action="input-note" data-scope="builder" data-idx="${idx}" />
          </div>
        </article>
      `;
    }).join('');
  }

  // ========================================================================
  // UI Rendering — Tab 2 (Final Sheet View + Markup Canvas for Leader & Members)
  // ========================================================================
  function renderCustomImageSheetHtml(song, songNum, songIdx) {
    const origMeta = M.getKeyMeta(song.originalKey);
    const curMeta = M.getKeyMeta(song.currentKey || song.originalKey);
    const delta = M.getSemitoneDelta(song.originalKey, song.currentKey || song.originalKey);
    const keyTag = M.getKeyChangeTag(song.originalKey, song.currentKey);
    const sfDisplay = M.formatSongFormDisplay(song.songForm) || '자유 진행';
    const keySub = delta === 0 ? `원키 · ♩=${song.bpm || 76}` : `전조확인 ✓ (${delta > 0 ? '+' : ''}${delta}반음)`;
    const detectedCount = Array.isArray(song.detectedChords) ? song.detectedChords.length : 0;
    const isScanning = scanningSheetIdxSet.has(songIdx);
    const isConverting = convertingOmrIdxSet.has(songIdx);
    const isPinOn = activeChordPinIdx === songIdx;

    // Show top chord strip only when image doesn't yet have in-place detected chords
    const chordLines = (!detectedCount && Array.isArray(song.sections))
      ? song.sections.map((sec) => {
          const trs = [];
          (sec.bars || []).forEach((b) => (b.chords || []).forEach((c) => {
            if (c) trs.push(M.transposeChord(c, song.originalKey, song.currentKey || song.originalKey));
          }));
          return `<span>[${escapeHtml(sec.code)}] ${escapeHtml(trs.join(' - '))}</span>`;
        }).join('')
      : '';

    const ocrBarHtml = state.role === 'leader' ? `
      <div class="img-ocr-strip no-print">
        <div class="img-ocr-actions">
          <button type="button" class="img-ocr-btn pin-active" data-action="convert-img-omr" data-idx="${songIdx}" ${isConverting || isScanning ? 'disabled' : ''}>
            ${isConverting ? '⏳ 오선지 변환 중...' : '✨ 이미지 → 오선지 악보 변환 (음표+코드+가사)'}
          </button>
          <button type="button" class="img-ocr-btn" data-action="scan-img-chords" data-idx="${songIdx}" ${isScanning || isConverting ? 'disabled' : ''}>
            ${isScanning ? '⏳ 이미지 분석 중...' : (detectedCount ? `🧠 코드 다시 인식 (${detectedCount}개)` : '🧠 이미지만 코드 치환')}
          </button>
          <button type="button" class="img-ocr-btn ${isPinOn ? 'pin-active' : 'ghost'}" data-action="toggle-chord-pin" data-idx="${songIdx}">
            ${isPinOn ? '✓ 코드 찍기 중' : '📍 코드 직접 찍기'}
          </button>
          ${detectedCount ? `<button type="button" class="img-ocr-btn ghost" data-action="clear-img-chords" data-idx="${songIdx}">↺ 인식 초기화</button>` : ''}
        </div>
        <div class="img-ocr-note">
          ${detectedCount
            ? `✅ 이미지 속 코드 <b>${detectedCount}개</b>가 이미지 위에서 직접 바뀝니다. <b>[✨ 이미지 → 오선지 악보 변환]</b>을 누르면 오선지·음표·한글 가사까지 새 벡터 악보로 변환해 키를 바꿀 때 <b>음표·조표·코드가 함께 이동</b>합니다.`
            : `💡 <b>[✨ 이미지 → 오선지 악보 변환]</b>을 누르면 사진의 5줄 오선지·음표·코드·한글 가사를 읽어 <b>키 변경 시 음표까지 움직이는 진짜 오선지 악보</b>로 자동 변환합니다. (원본 사진은 백업되어 언제든 비교·복귀 가능)`}
        </div>
      </div>
    ` : '';

    return `
      <div class="custom-img-sheet">
        <div class="custom-img-header">
          <div class="custom-sf-corner">
            <small>SONG FORM · 송폼</small>
            <strong>${escapeHtml(sfDisplay)}</strong>
          </div>
          <div class="custom-img-title">
            <h3>${songNum}. ${escapeHtml(song.title)}${keyTag ? `<span class="title-key-tag light-paper">${escapeHtml(keyTag)}</span>` : ''}</h3>
            <p>${escapeHtml(song.artist || '')}</p>
          </div>
          <div class="custom-key-corner">
            <strong>Key: ${escapeHtml(curMeta.label)}</strong>
            <small>${escapeHtml(keySub)}</small>
          </div>
        </div>
        ${ocrBarHtml}
        ${chordLines ? `<div class="custom-img-chords">${chordLines}</div>` : ''}
        <div class="custom-sheet-canvas-wrap ${isPinOn ? 'pin-mode-on' : ''}" data-pin-wrap="${songIdx}">
          <canvas class="custom-sheet-canvas" data-img-sheet-idx="${songIdx}"></canvas>
        </div>
        ${song.leaderNote ? `<p style="margin:8px 0 0;font-size:12.5px;font-weight:750;color:#0369a1;">💬 인도자 메모: ${escapeHtml(song.leaderNote)}</p>` : ''}
      </div>
    `;
  }

  function hydrateCustomImageCanvases(container) {
    if (!IMGTR || !container) return;
    container.querySelectorAll('canvas[data-img-sheet-idx]').forEach((canvas) => {
      const idx = parseInt(canvas.dataset.imgSheetIdx, 10);
      const song = state.conti.songs[idx];
      if (!song || !song.customImageDataUrl) return;
      IMGTR.renderTransposedSheetCanvas(canvas, song).catch(() => {});
    });
  }

  function renderFinalView(highlightUids = null) {
    const titleEl = $('finalContiTitle');
    const metaEl = $('finalContiMeta');
    const jumpBar = $('finalJumpBar');
    const emptyEl = $('finalEmpty');
    const sheetsHost = $('finalSheetsContainer');
    if (!sheetsHost) return;

    const songs = state.conti.songs || [];
    if (titleEl) titleEl.textContent = state.conti.title || '주일 예배 콘티';
    if ($('finalBottomCount')) $('finalBottomCount').textContent = String(songs.length);

    if (metaEl) {
      const pubTime = state.published.publishedAt ? formatKstTime(state.published.publishedAt) : '';
      if (state.role === 'leader') {
        metaEl.textContent = state.hasPendingChanges
          ? `${state.conti.worshipDate || ''} · ${songs.length}곡 · ⚠️ 미발송 변경 있음 (우측 상단 [📡 전체 발송] 대기)`
          : `${state.conti.worshipDate || ''} · ${songs.length}곡${pubTime ? ` · 마지막 전체 발송 ${pubTime}` : ' · 발송 대기 중'}`;
      } else {
        metaEl.textContent = state.published.rev > 0
          ? `${state.conti.worshipDate || ''} · ${songs.length}곡 · 마지막 발송 ${pubTime} (${state.published.leaderName || '인도자'})`
          : `방 [${state.roomCode}] 연결됨 · 인도자의 전체 발송을 기다리는 중...`;
      }
    }

    if (!songs.length) {
      if (emptyEl) emptyEl.classList.remove('hidden');
      if (jumpBar) jumpBar.innerHTML = '';
      sheetsHost.innerHTML = '';
      return;
    }

    if (emptyEl) emptyEl.classList.add('hidden');
    if (state.focusedSongIdx >= songs.length) state.focusedSongIdx = -1;

    if (jumpBar) {
      const pills = [`<button type="button" class="jump-pill ${state.focusedSongIdx === -1 ? 'active' : ''}" data-action="jump-song" data-idx="-1">전체 (${songs.length}곡)</button>`];
      songs.forEach((s, i) => {
        const keyTag = M.getKeyChangeTag(s.originalKey, s.currentKey);
        const kBadge = keyTag || `(${M.getKeyMeta(s.currentKey || s.originalKey).shortLabel}키)`;
        pills.push(`<button type="button" class="jump-pill ${state.focusedSongIdx === i ? 'active' : ''}" data-action="jump-song" data-idx="${i}">${i + 1}. ${escapeHtml(s.title)} ${escapeHtml(kBadge)}</button>`);
      });
      jumpBar.innerHTML = pills.join('');
    }

    sheetsHost.classList.toggle('zoomed', state.zoomedSheet);

    const visibleIndices = state.focusedSongIdx === -1
      ? songs.map((_, i) => i)
      : [state.focusedSongIdx];

    sheetsHost.innerHTML = visibleIndices.map((idx) => {
      const song = songs[idx];
      const songNum = idx + 1;
      const markupKey = getMarkupKeyForSong(song);
      const sheetContent = song.customImageDataUrl
        ? renderCustomImageSheetHtml(song, songNum, idx)
        : M.renderSongSheetSVG(song, { songNumber: songNum });

      const isHighlighted = highlightUids && highlightUids.has(song.uid || song.id);
      const origMeta = M.getKeyMeta(song.originalKey);
      const curMeta = M.getKeyMeta(song.currentKey || song.originalKey);
      const delta = M.getSemitoneDelta(song.originalKey, song.currentKey || song.originalKey);
      const shiftLabel = delta === 0
        ? `원키 (${origMeta.shortLabel})`
        : `${origMeta.shortLabel}키-${curMeta.shortLabel}키 (${delta > 0 ? '+' : ''}${delta}반음)`;

      const leaderLivePanel = state.role === 'leader' ? `
        <div class="final-live-controls no-print">
          <div class="flc-head">
            <span>🎛️ ${songNum}번 곡 현장 키 · 송폼 즉시 조정 (인도자 전용)</span>
            <button type="button" class="btn-glass-xs" data-action="edit-song" data-idx="${idx}">✎ 코드 편집</button>
          </div>
          <div class="control-section-label">
            <span>🎹 키(Key) 변경</span>
            <span class="key-shift-info">${escapeHtml(shiftLabel)}</span>
          </div>
          <div class="key-pill-grid">${renderKeyPillsHtml(song, idx, 'final')}</div>
          ${renderSongFormControlsHtml(song, idx, 'final')}
          <div class="cs-note-row">
            <input type="text" value="${escapeHtml(song.leaderNote || '')}" placeholder="💬 현장 메모 (팀원 악보 하단에 표시)"
              data-action="input-note" data-scope="final" data-idx="${idx}" />
          </div>
        </div>
      ` : '';

      const hasNotes = !song.customImageDataUrl && (Boolean(song.hasMelody) || countNotesInSong(song) > 0);
      const isPlayingThis = playingSheetIdx === idx;
      const hasOrigBackup = Boolean(song.originalImageBackup) && !song.customImageDataUrl;
      const showingOrigRef = showOriginalImgIdxSet.has(idx);
      const playBtnHtml = hasNotes ? `
        <div class="sheet-quick-strip no-print">
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <button type="button" class="play-melody-btn ${isPlayingThis ? 'playing' : ''}" data-action="toggle-play-sheet" data-idx="${idx}">
              ${isPlayingThis ? '⏹ 멜로디 정지' : `▶ 멜로디 미리듣기 (${escapeHtml(curMeta.shortLabel)}키)`}
            </button>
            ${hasOrigBackup ? `
              <button type="button" class="img-ocr-btn ghost" data-action="toggle-orig-ref" data-idx="${idx}">${showingOrigRef ? '🙈 원본 사진 닫기' : '🖼️ 원본 사진 비교'}</button>
              ${state.role === 'leader' ? `<button type="button" class="img-ocr-btn ghost" data-action="restore-orig-img" data-idx="${idx}">↩ 원본 이미지로 복귀</button>` : ''}
            ` : ''}
          </div>
          <span class="mk-saved-hint">실제 음표·가사 완성 악보 · 12키 자동 이조</span>
        </div>
        ${hasOrigBackup && showingOrigRef ? `<div style="margin-bottom:8px;padding:8px;border-radius:12px;background:rgba(255,255,255,0.92);"><img src="${song.originalImageBackup}" style="width:100%;height:auto;border-radius:8px;display:block;" alt="원본 악보 비교"/></div>` : ''}
      ` : '';

      const ccmAttachHtml = (!hasNotes && !song.customImageDataUrl && state.role === 'leader') ? `
        <div class="ccm-attach-banner no-print">
          <span>🎼 <b>저작권 보호 CCM 곡</b>입니다. 보유 중인 <b>MusicXML(.musicxml/.xml)</b>을 올리면 음표·가사·코드 전부 12키 자동 이조되며, 공식 <b>PDF/이미지 악보</b>도 바로 첨부할 수 있습니다.</span>
          <button type="button" class="btn-soft-accent" style="padding:6px 11px;font-size:12px;" data-action="edit-song" data-idx="${idx}">🎼 실제 악보 불러오기</button>
        </div>
      ` : '';

      return `
        <article class="final-song-block glass ${isHighlighted ? 'just-updated' : ''}" data-final-idx="${idx}">
          ${playBtnHtml}
          ${MK ? MK.renderToolbarHtml(markupKey) : ''}
          <div class="sheet-paper-frame" data-sheet-frame="${idx}">
            <div class="sheet-markup-stage">
              ${sheetContent}
              <canvas class="sheet-markup-canvas" data-markup-key="${escapeHtml(markupKey)}"></canvas>
            </div>
          </div>
          ${ccmAttachHtml}
          ${leaderLivePanel}
        </article>
      `;
    }).join('');

    // Mount all freehand markup canvases & render in-place transposed sheet canvases
    hydrateCustomImageCanvases(sheetsHost);
    if (MK) MK.mountAll(sheetsHost);

    if (highlightUids && highlightUids.size > 0) {
      setTimeout(() => {
        document.querySelectorAll('.final-song-block.just-updated').forEach((el) => el.classList.remove('just-updated'));
      }, 3200);
    }
  }

  function refreshSingleFinalSheetCanvas(idx) {
    const frame = document.querySelector(`[data-sheet-frame="${idx}"]`);
    const song = state.conti.songs[idx];
    if (!frame || !song) return;
    const markupKey = getMarkupKeyForSong(song);
    const sheetContent = song.customImageDataUrl
      ? renderCustomImageSheetHtml(song, idx + 1, idx)
      : M.renderSongSheetSVG(song, { songNumber: idx + 1 });
    frame.innerHTML = `
      <div class="sheet-markup-stage">
        ${sheetContent}
        <canvas class="sheet-markup-canvas" data-markup-key="${escapeHtml(markupKey)}"></canvas>
      </div>
    `;
    hydrateCustomImageCanvases(frame);
    if (MK) MK.mountAll($('finalSheetsContainer'));
  }

  function renderSettingsStatus() {
    const box = $('settingsStatusBox');
    if (!box) return;
    const roomKey = deriveRoomKey(state.roomCode);
    const pubTime = state.published.publishedAt ? formatKstTime(state.published.publishedAt) : '없음';
    box.innerHTML = `
      <div>• 현재 모드: <b>${state.role === 'leader' ? '🎼 인도자용' : '🎵 팀원용'}</b></div>
      <div>• 방 코드: <b>${escapeHtml(state.roomCode)}</b> (서버 채널 <code>${escapeHtml(roomKey)}</code>)</div>
      <div>• 실시간 연결: <b>${state.wsConnected ? '🟢 WebSocket 실시간 연결됨' : '🟡 HTTP 자동 동기화 대기'}</b></div>
      <div>• 현재 접속 인원: <b>인도자 ${state.connectedLeaderCount}명 · 팀원 ${state.connectedMemberCount}명</b></div>
      <div>• 마지막 전체 발송: <b>${pubTime}</b> (버전 #${state.published.rev || 0})</div>
    `;
  }

  // ========================================================================
  // Song Mutations
  // ========================================================================
  function setSongKey(idx, newKey, scope) {
    const song = state.conti.songs[idx];
    if (!song) return;
    song.currentKey = M.normalizeKeyId(newKey);
    saveLocalStorage();
    recalcPendingChanges();

    if (scope === 'final') renderFinalView();
    else renderSetlist();

    const tag = M.getKeyChangeTag(song.originalKey, song.currentKey);
    const label = tag ? `${song.title} ${tag}` : `${song.title} (원키 복귀)`;
    showToast(`${label} 자동 이조 완료 (발송 전)`, 1800);
  }

  function setSongForm(idx, newForm, scope, fromTyping = false) {
    const song = state.conti.songs[idx];
    if (!song) return;
    song.songForm = String(newForm || '').toUpperCase();
    saveLocalStorage();
    recalcPendingChanges();

    if (fromTyping) {
      if (scope === 'final') {
        refreshSingleFinalSheetCanvas(idx);
        const block = document.querySelector(`[data-final-idx="${idx}"]`);
        const infoEl = block?.querySelectorAll('.key-shift-info')[1];
        if (infoEl) infoEl.textContent = M.formatSongFormDisplay(song.songForm) || '자유 진행';
      } else {
        const card = document.querySelector(`[data-song-idx="${idx}"]`);
        const infoEl = card?.querySelectorAll('.key-shift-info')[1];
        if (infoEl) infoEl.textContent = M.formatSongFormDisplay(song.songForm) || '자유 진행';
      }
    } else {
      if (scope === 'final') renderFinalView();
      else renderSetlist();
    }
  }

  function appendSongFormToken(idx, token, scope) {
    const song = state.conti.songs[idx];
    if (!song) return;
    const tokens = M.parseSongFormTokens(song.songForm);
    tokens.push(token);
    setSongForm(idx, tokens.join(' '), scope, false);
  }

  function popSongFormToken(idx, scope) {
    const song = state.conti.songs[idx];
    if (!song) return;
    const tokens = M.parseSongFormTokens(song.songForm);
    tokens.pop();
    setSongForm(idx, tokens.join(' '), scope, false);
  }

  function backupOriginalSectionsOnce(song) {
    if (!song.originalSectionsBackup && Array.isArray(song.sections)) {
      song.originalSectionsBackup = deepClone(song.sections);
    }
  }

  function reletterAutoSectionCodes(sections) {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    sections.forEach((sec, i) => {
      if (!sec.customCode) {
        sec.code = alphabet[i % alphabet.length];
        if (!sec.label || /^구간\s+[A-Z]$/.test(sec.label) || /^[A-Z]\s*구간$/.test(sec.label)) {
          sec.label = `${sec.code} 구간`;
        }
      }
    });
  }

  function shiftSectionBoundary(idx, secIdx, dir, scope) {
    const song = state.conti.songs[idx];
    if (!song || !Array.isArray(song.sections)) return;
    if (secIdx <= 0 || secIdx >= song.sections.length) return;
    const prev = song.sections[secIdx - 1];
    const curr = song.sections[secIdx];
    backupOriginalSectionsOnce(song);

    if (dir < 0) {
      // Pull last bar of prev into start of curr
      if (!prev.bars || prev.bars.length <= 1) return;
      curr.bars.unshift(prev.bars.pop());
    } else {
      // Push first bar of curr into end of prev
      if (!curr.bars || curr.bars.length <= 1) return;
      prev.bars.push(curr.bars.shift());
    }
    saveLocalStorage();
    recalcPendingChanges();
    if (scope === 'final') renderFinalView();
    else renderSetlist();
    showToast(`📐 [${prev.code} / ${curr.code}] 구간 경계를 조정했습니다. (전체 발송 시 팀원 반영)`, 1900);
  }

  function mergeSectionWithPrevious(idx, secIdx, scope) {
    const song = state.conti.songs[idx];
    if (!song || !Array.isArray(song.sections) || secIdx <= 0 || secIdx >= song.sections.length) return;
    backupOriginalSectionsOnce(song);
    const prev = song.sections[secIdx - 1];
    const curr = song.sections[secIdx];
    prev.bars = prev.bars.concat(curr.bars || []);
    song.sections.splice(secIdx, 1);
    reletterAutoSectionCodes(song.sections);
    saveLocalStorage();
    recalcPendingChanges();
    if (scope === 'final') renderFinalView();
    else renderSetlist();
    showToast(`📐 구간을 하나로 합쳤습니다.`, 1800);
  }

  function toggleBarBoundary(idx, globalBarIdx, scope) {
    const song = state.conti.songs[idx];
    if (!song || !Array.isArray(song.sections)) return;
    backupOriginalSectionsOnce(song);

    let cursor = 0;
    for (let sIdx = 0; sIdx < song.sections.length; sIdx++) {
      const sec = song.sections[sIdx];
      const len = (sec.bars || []).length;
      if (globalBarIdx === cursor && sIdx > 0) {
        mergeSectionWithPrevious(idx, sIdx, scope);
        return;
      }
      if (globalBarIdx > cursor && globalBarIdx < cursor + len) {
        const localSplit = globalBarIdx - cursor;
        const rightBars = sec.bars.splice(localSplit);
        const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        const newCode = alphabet[Math.min(25, song.sections.length)];
        song.sections.splice(sIdx + 1, 0, {
          code: newCode,
          label: `${newCode} 구간`,
          bars: rightBars
        });
        reletterAutoSectionCodes(song.sections);
        saveLocalStorage();
        recalcPendingChanges();
        if (scope === 'final') renderFinalView();
        else renderSetlist();
        showToast(`📐 ${globalBarIdx + 1}마디부터 새 구간으로 나눴습니다!`, 1900);
        return;
      }
      cursor += len;
    }
  }

  function resetSectionRanges(idx, scope) {
    const song = state.conti.songs[idx];
    if (!song || !song.originalSectionsBackup) return;
    song.sections = deepClone(song.originalSectionsBackup);
    delete song.originalSectionsBackup;
    saveLocalStorage();
    recalcPendingChanges();
    if (scope === 'final') renderFinalView();
    else renderSetlist();
    showToast('↺ 원래 A/B 구간 범위로 복원했습니다.', 1800);
  }

  function addSongFromLibraryById(id, forcedKey) {
    let found = (state.churchSongbook || []).find((s) => s.id === id)
      || LIB.BUILTIN_SONGS.find((s) => s.id === id);
    if (!found) {
      const online = state.onlineResults.find((s) => s.id === id);
      if (online) {
        found = LIB.createTemplateSongFromOnline(online.title, online.artist, forcedKey || online.originalKey || 'G', online.bpm || 76);
      }
    }
    if (!found) return;
    const item = cloneLibrarySongForConti(found, forcedKey);
    state.conti.songs.push(item);
    saveLocalStorage();
    recalcPendingChanges();
    renderSetlist();
    showToast(`＋ [${item.title}] (${M.getKeyMeta(item.currentKey).shortLabel}키) 콘티에 추가됨`);
  }

  // ========================================================================
  // Modal: Custom Song / Section / Smart Paste Chord Parser / Image Editor
  // ========================================================================
  function populateEditorKeySelect() {
    const sel = $('edOrigKey');
    if (!sel || sel.options.length > 0) return;
    sel.innerHTML = M.KEYS.map((k) => `<option value="${k.id}">${escapeHtml(k.label)} 키</option>`).join('');
  }

  function serializeBarsToText(bars) {
    return (bars || []).map((b) => (b.chords || []).join(' ')).join(' | ');
  }

  function serializeMelodyBarsToText(bars) {
    const anyNotes = (bars || []).some((b) => Array.isArray(b.notes) && b.notes.length > 0);
    if (!anyNotes) return '';
    return (bars || []).map((b) => M.serializeMelodyBarText(b.notes || [])).join(' | ');
  }

  function parseTextToBars(chordsText, melodyText = '') {
    const chordChunks = String(chordsText || '').split('|').map((s) => s.trim());
    const melodyChunks = String(melodyText || '').trim()
      ? String(melodyText || '').split('|').map((s) => s.trim())
      : [];
    const barCount = Math.max(
      chordChunks.filter(Boolean).length,
      melodyChunks.filter(Boolean).length,
      1
    );
    const bars = [];
    for (let i = 0; i < barCount; i++) {
      const ch = (chordChunks[i] || '').split(/\s+/).filter(Boolean).slice(0, 4);
      const notes = melodyChunks[i] ? M.parseMelodyBarText(melodyChunks[i]) : [];
      const barObj = { chords: ch.length ? ch : ['C'], lyric: '' };
      if (notes.length) barObj.notes = notes;
      bars.push(barObj);
    }
    return bars;
  }

  function addEditorSectionRow(code = 'A', label = '', barsText = '', melodyText = '') {
    const host = $('edSectionsContainer');
    if (!host) return;
    const div = document.createElement('div');
    div.className = 'ed-sec-row';
    div.innerHTML = `
      <div class="ed-sec-top">
        <input class="ed-sec-code" type="text" maxlength="4" value="${escapeHtml(code)}" placeholder="A" />
        <input class="ed-sec-label" type="text" value="${escapeHtml(label)}" placeholder="구간 설명 (예: Verse, Chorus, Bridge)" />
        <button type="button" class="icon-btn danger ed-del-sec" title="구간 삭제">✕</button>
      </div>
      <input class="ed-sec-bars" type="text" value="${escapeHtml(barsText)}" placeholder="코드 마디: D A/C# | Bm7 D/A | G D/F# | Em7 A7sus4" />
      <input class="ed-sec-melody" type="text" value="${escapeHtml(melodyText)}" placeholder="음표+가사 (선택): D4:1(나) G4:2(같) | B4:0.5(은) G4:0.5(죄) B4:2(인)" />
    `;
    div.querySelector('.ed-del-sec').addEventListener('click', () => {
      if (host.children.length > 1) div.remove();
      else showToast('최소 1개 구간이 필요합니다.');
    });
    host.appendChild(div);
  }

  function openSongEditorModal(songIdx, prefillTitle = '') {
    populateEditorKeySelect();
    state.editingSongIndex = songIdx;
    const isEdit = songIdx >= 0 && state.conti.songs[songIdx];
    const song = isEdit ? state.conti.songs[songIdx] : null;

    $('editorModalTitle').textContent = isEdit ? `✎ [${song.title}] 실제 악보·음표·가사·코드 편집` : '＋ 실제 악보 불러오기 (MusicXML·PDF) / 새 곡 만들기';
    $('edTitle').value = song ? song.title : prefillTitle;
    $('edArtist').value = song ? (song.artist || '') : '';
    $('edOrigKey').value = song ? M.normalizeKeyId(song.originalKey) : 'G';
    $('edBpm').value = song ? (song.bpm || 76) : 76;
    $('edTimeSig').value = song ? (song.timeSignature || '4/4') : '4/4';
    $('edSongForm').value = song ? (song.songForm || 'A B A B') : 'A B A B';
    if ($('edPasteChordInput')) $('edPasteChordInput').value = '';
    if ($('edMusicXmlInput')) $('edMusicXmlInput').value = '';

    const secHost = $('edSectionsContainer');
    secHost.innerHTML = '';
    if (song && Array.isArray(song.sections) && song.sections.length) {
      song.sections.forEach((sec) => {
        addEditorSectionRow(
          sec.code || 'A',
          sec.label || '',
          serializeBarsToText(sec.bars),
          serializeMelodyBarsToText(sec.bars)
        );
      });
    } else {
      addEditorSectionRow('A', 'Verse (절)', 'G D/F# | Em7 G/D | C G/B | Am7 D7sus4', '');
      addEditorSectionRow('B', 'Chorus (후렴)', 'G B7 | Em7 G/D | C D | G', '');
      addEditorSectionRow('C', 'Bridge (브릿지)', 'C D/C | Bm7 Em7 | Am7 D7 | G', '');
    }

    state.editingCustomImage = song ? (song.customImageDataUrl || '') : '';
    $('edSheetImageInput').value = '';
    updateEditorImagePreview();

    $('songEditorModal').classList.remove('hidden');
  }

  async function renderPdfFileToSheetImage(file) {
    if (!window.pdfjsLib) throw new Error('PDF 엔진 로딩 중입니다. 잠시 후 다시 시도해 주세요.');
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const buf = await file.arrayBuffer();
    const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
    const pagesToRender = Math.min(2, pdf.numPages);
    const rendered = [];
    let totalH = 0;
    const targetW = 940;

    for (let p = 1; p <= pagesToRender; p++) {
      const page = await pdf.getPage(p);
      const baseVp = page.getViewport({ scale: 1 });
      const scale = targetW / baseVp.width;
      const vp = page.getViewport({ scale });
      const c = document.createElement('canvas');
      c.width = Math.round(vp.width);
      c.height = Math.round(vp.height);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      rendered.push(c);
      totalH += c.height;
    }

    const out = document.createElement('canvas');
    out.width = targetW;
    out.height = totalH;
    const octx = out.getContext('2d');
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, out.width, out.height);
    let y = 0;
    rendered.forEach((c) => { octx.drawImage(c, 0, y); y += c.height; });
    return { dataUrl: out.toDataURL('image/jpeg', 0.78), pageCount: pdf.numPages };
  }

  function handleParsePastedChords() {
    const raw = ($('edPasteChordInput')?.value || '').trim();
    if (!raw) {
      showToast('복사한 코드 텍스트를 먼저 붙여넣어 주세요.');
      return;
    }
    const parsed = M.parsePastedChordSheet(raw);
    if (!parsed || !parsed.sections.length) {
      showToast('인식 가능한 코드(C, D, Em7, A/C# 등)를 찾지 못했습니다.');
      return;
    }
    $('edOrigKey').value = parsed.detectedKey;
    if (parsed.songForm) $('edSongForm').value = parsed.songForm;
    const secHost = $('edSectionsContainer');
    secHost.innerHTML = '';
    parsed.sections.forEach((sec) => {
      addEditorSectionRow(sec.code, sec.label, serializeBarsToText(sec.bars));
    });
    showToast(`✨ ${parsed.sections.length}개 구간 · 원키 ${M.getKeyMeta(parsed.detectedKey).shortLabel}로 자동 인식했습니다!`);
  }

  function updateEditorImagePreview() {
    const prev = $('edSheetImagePreview');
    const clearBtn = $('clearSheetImageBtn');
    if (state.editingCustomImage) {
      prev.innerHTML = `<img src="${state.editingCustomImage}" alt="첨부된 악보 미리보기" />`;
      prev.classList.remove('hidden');
      clearBtn.classList.remove('hidden');
    } else {
      prev.innerHTML = '';
      prev.classList.add('hidden');
      clearBtn.classList.add('hidden');
    }
  }

  function compressUploadedImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const maxW = 900;
          const scale = img.width > maxW ? maxW / img.width : 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.70));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function saveSongEditorModal() {
    const title = ($('edTitle').value || '').trim();
    if (!title) {
      showToast('곡 제목을 입력해주세요.');
      $('edTitle').focus();
      return;
    }

    const origKey = M.normalizeKeyId($('edOrigKey').value || 'G');
    const bpm = Math.max(40, Math.min(220, parseInt($('edBpm').value || '76', 10) || 76));
    const timeSignature = $('edTimeSig').value || '4/4';
    const songForm = ($('edSongForm').value || 'A B A B').trim().toUpperCase();
    const artist = ($('edArtist').value || '더하는교회 찬양팀').trim();

    const rows = Array.from(document.querySelectorAll('#edSectionsContainer .ed-sec-row'));
    const sections = rows.map((row, i) => {
      const code = (row.querySelector('.ed-sec-code').value || String.fromCharCode(65 + i)).trim().toUpperCase();
      const label = (row.querySelector('.ed-sec-label').value || `구간 ${code}`).trim();
      const barsText = row.querySelector('.ed-sec-bars').value || '';
      const melodyText = row.querySelector('.ed-sec-melody')?.value || '';
      return { code, label, bars: parseTextToBars(barsText, melodyText) };
    });

    const hasAnyMelody = sections.some((sec) => sec.bars.some((b) => Array.isArray(b.notes) && b.notes.length > 0));

    if (state.editingSongIndex >= 0 && state.conti.songs[state.editingSongIndex]) {
      const target = state.conti.songs[state.editingSongIndex];
      const origChanged = target.originalKey !== origKey;
      target.title = title;
      target.artist = artist;
      target.originalKey = origKey;
      if (origChanged) target.currentKey = origKey;
      target.bpm = bpm;
      target.timeSignature = timeSignature;
      target.songForm = songForm;
      target.hasMelody = hasAnyMelody;
      target.sections = sections;
      target.customImageDataUrl = state.editingCustomImage || '';
    } else {
      state.conti.songs.push({
        uid: makeUid('song'),
        id: makeUid('custom'),
        category: '우리교회 저장곡',
        title,
        artist,
        originalKey: origKey,
        currentKey: origKey,
        bpm,
        timeSignature,
        songForm,
        hasMelody: hasAnyMelody,
        leaderNote: '',
        customImageDataUrl: state.editingCustomImage || '',
        sections
      });
    }

    // Auto-save into shared Church Songbook on Cloudflare so next time it appears automatically in search!
    const savedObj = state.editingSongIndex >= 0
      ? state.conti.songs[state.editingSongIndex]
      : state.conti.songs[state.conti.songs.length - 1];
    if (savedObj) saveSongToChurchSongbook(savedObj);

    $('songEditorModal').classList.add('hidden');
    saveLocalStorage();
    recalcPendingChanges();
    renderSetlist();
    renderFinalView();
    showToast(`✅ [${title}] 저장 & 우리교회 악보함 자동 등록 완료!`);
  }

  // ========================================================================
  // Modal: Quick Sheet Preview
  // ========================================================================
  function openPreviewModal(libId) {
    let found = (state.churchSongbook || []).find((s) => s.id === libId)
      || LIB.BUILTIN_SONGS.find((s) => s.id === libId);
    if (!found) {
      const online = state.onlineResults.find((s) => s.id === libId);
      if (online) found = LIB.createTemplateSongFromOnline(online.title, online.artist, online.originalKey || 'G', online.bpm || 76);
    }
    if (!found) return;

    state.previewSong = cloneLibrarySongForConti(found);
    state.previewKey = state.previewSong.originalKey;
    $('previewModalTitle').textContent = `👁️ ${state.previewSong.title} — 미리보기 & 키 테스트`;
    renderPreviewModalContent();
    $('previewModal').classList.remove('hidden');
  }

  function renderPreviewModalContent() {
    if (!state.previewSong) return;
    state.previewSong.currentKey = state.previewKey;
    const keyBar = $('previewKeyBar');
    keyBar.innerHTML = M.KEYS.map((k) => {
      const cls = ['key-pill'];
      if (k.id === state.previewKey) cls.push('active');
      if (k.id === state.previewSong.originalKey) cls.push('is-orig');
      return `<button type="button" class="${cls.join(' ')}" data-preview-key="${k.id}">${escapeHtml(k.label)}</button>`;
    }).join('');
    $('previewSvgHost').innerHTML = M.renderSongSheetSVG(state.previewSong, { songNumber: '' });
    const playBtn = $('previewPlayBtn');
    if (playBtn) {
      const hasNotes = countNotesInSong(state.previewSong) > 0;
      playBtn.classList.toggle('hidden', !hasNotes);
      playBtn.textContent = playingPreview ? '⏹ 멜로디 정지' : `▶ 멜로디 미리듣기 (${M.getKeyMeta(state.previewKey).shortLabel}키)`;
    }
  }

  // ========================================================================
  // Share Links
  // ========================================================================
  async function shareRoleLink(targetRole) {
    const base = window.location.origin + window.location.pathname;
    const url = `${base}?role=${targetRole}&room=${encodeURIComponent(state.roomCode)}`;
    const title = targetRole === 'leader' ? '더하는교회 콘티 (인도자용)' : '더하는교회 콘티 (팀원용)';
    const text = targetRole === 'leader'
      ? `🎼 더하는교회 콘티 인도자용 링크 (방: ${state.roomCode})`
      : `🎵 더하는교회 찬양팀원용 실시간 악보 링크 (방: ${state.roomCode})`;

    if (navigator.share) {
      try { await navigator.share({ title, text, url }); return; } catch (_) {}
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast(`📋 ${title} 링크를 복사했습니다! 카톡에 붙여넣어 공유하세요.`);
    } catch (_) {
      window.prompt('아래 링크를 복사해 팀원에게 공유하세요:', url);
    }
  }

  // ========================================================================
  // Event Binding
  // ========================================================================
  function bindEvents() {
    $('pickLeaderBtn')?.addEventListener('click', () => {
      const code = ($('overlayRoomInput').value || DEFAULT_ROOM_CODE).trim();
      state.roomCode = code || DEFAULT_ROOM_CODE;
      state.role = 'leader';
      state.activeTab = 'builder';
      saveLocalStorage();
      $('roleOverlay').classList.add('hidden');
      applyRoleAndLayout();
      connectRealtime();
    });

    $('pickMemberBtn')?.addEventListener('click', () => {
      const code = ($('overlayRoomInput').value || DEFAULT_ROOM_CODE).trim();
      state.roomCode = code || DEFAULT_ROOM_CODE;
      state.role = 'member';
      state.activeTab = 'final';
      saveLocalStorage();
      $('roleOverlay').classList.add('hidden');
      applyRoleAndLayout();
      connectRealtime();
    });

    // Top-Right Leader Broadcast Button -> Opens Pre-Broadcast Verification Modal!
    $('leaderBroadcastBtn')?.addEventListener('click', openBroadcastVerifyModal);
    $('closeVerifyModalBtn')?.addEventListener('click', () => $('broadcastVerifyModal').classList.add('hidden'));
    $('cancelVerifyBtn')?.addEventListener('click', () => $('broadcastVerifyModal').classList.add('hidden'));
    $('confirmBroadcastBtn')?.addEventListener('click', executeBroadcastConti);

    $('syncBannerClose')?.addEventListener('click', () => $('syncBanner')?.classList.add('hidden'));

    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    $('contiTitleInput')?.addEventListener('input', (e) => {
      state.conti.title = e.target.value;
      saveLocalStorage();
      recalcPendingChanges();
    });
    $('contiDateInput')?.addEventListener('change', (e) => {
      state.conti.worshipDate = e.target.value;
      saveLocalStorage();
      recalcPendingChanges();
    });

    $('songSearchInput')?.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      renderSearchResults();
    });
    $('songSearchInput')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') $('onlineSearchBtn')?.click();
    });

    document.querySelectorAll('.filter-chips .chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('.filter-chips .chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        state.searchCategory = chip.dataset.cat || 'all';
        renderSearchResults();
      });
    });

    $('externalSearchBar')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action="quick-create-custom"]');
      if (!btn) return;
      openSongEditorModal(-1, btn.dataset.title || '');
    });

    $('onlineSearchBtn')?.addEventListener('click', async () => {
      const q = ($('songSearchInput').value || '').trim();
      if (!q) {
        showToast('검색할 CCM 제목이나 사역자 이름을 입력해주세요.');
        return;
      }
      const stEl = $('onlineSearchStatus');
      stEl.textContent = `🌐 "${q}" 온라인 전체 곡 검색 중...`;
      stEl.classList.remove('hidden');
      const results = await LIB.searchOnlineCCM(q);
      state.onlineResults = results;
      stEl.textContent = results.length
        ? `🌐 온라인에서 "${q}" 관련 ${results.length}곡을 찾았습니다! [＋ 콘티 추가] 후 [✎ 구간·코드]에서 코드 붙여넣기나 이미지 첨부를 할 수 있습니다.`
        : `온라인 검색 결과가 없습니다. 위 네이버/구글 악보 검색 또는 [＋ 코드 붙여넣기 · 새 악보]를 이용해 보세요.`;
      renderSearchResults();
    });

    $('searchResultsList')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      if (btn.dataset.action === 'add-lib') addSongFromLibraryById(btn.dataset.id);
      if (btn.dataset.action === 'preview-lib') openPreviewModal(btn.dataset.id);
    });

    $('openNewSongModalBtn')?.addEventListener('click', () => openSongEditorModal(-1));
    $('finalQuickAddSearchBtn')?.addEventListener('click', () => switchTab('builder'));
    $('finalBottomAddSearchBtn')?.addEventListener('click', () => switchTab('builder'));
    $('finalQuickNewSongBtn')?.addEventListener('click', () => openSongEditorModal(-1));
    $('goFinalSheetBtn')?.addEventListener('click', () => switchTab('final'));
    $('finalGoBuilderBtn')?.addEventListener('click', () => switchTab('builder'));

    // Multi-file direct upload (JPG / JPEG / PNG / WebP / HEIC / PDF) -> adds each file directly as a song card!
    async function handleDirectSheetFilesUpload(fileList) {
      const files = Array.from(fileList || []).filter((f) => {
        if (!f) return false;
        const name = f.name || '';
        return (f.type && (f.type.startsWith('image/') || f.type === 'application/pdf'))
          || /\.(jpg|jpeg|png|webp|gif|heic|pdf)$/i.test(name);
      });
      if (!files.length) return;
      showToast(`📷 악보 파일 ${files.length}개 불러오는 중...`, 2000);
      let addedCount = 0;

      for (const file of files) {
        try {
          let dataUrl = '';
          const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
          if (isPdf) {
            const res = await renderPdfFileToSheetImage(file);
            dataUrl = res.dataUrl;
          } else {
            dataUrl = await compressUploadedImage(file);
          }
          const cleanTitle = (file.name || '업로드 악보')
            .replace(/\.(jpg|jpeg|png|webp|gif|heic|pdf)$/i, '')
            .replace(/[_-]+/g, ' ')
            .trim() || '업로드 악보';

          const newSong = {
            uid: makeUid('song'),
            id: makeUid('upload'),
            category: '업로드 악보',
            title: cleanTitle,
            artist: isPdf ? 'PDF 악보 파일' : 'JPG/이미지 악보',
            originalKey: 'G',
            currentKey: 'G',
            bpm: 76,
            timeSignature: '4/4',
            songForm: 'A B A B',
            hasMelody: false,
            leaderNote: '',
            customImageDataUrl: dataUrl,
            sections: [
              { code: 'A', label: 'A 구간 (절)', bars: [{ chords: ['G'], lyric: '' }, { chords: ['D/F#'], lyric: '' }, { chords: ['Em7'], lyric: '' }, { chords: ['C'], lyric: '' }] },
              { code: 'B', label: 'B 구간 (후렴)', bars: [{ chords: ['G'], lyric: '' }, { chords: ['D'], lyric: '' }, { chords: ['C'], lyric: '' }, { chords: ['G'], lyric: '' }] }
            ]
          };
          state.conti.songs.push(newSong);
          saveSongToChurchSongbook(newSong);
          addedCount++;
        } catch (err) {
          showToast(`⚠️ [${file.name}] 읽기 실패: ${err && err.message ? err.message : '지원하지 않는 형식'}`, 2600);
        }
      }

      if (addedCount > 0) {
        saveLocalStorage();
        recalcPendingChanges();
        renderSetlist();
        renderFinalView();
        showToast(`✅ 악보 파일 ${addedCount}곡 추가 완료! (총 ${state.conti.songs.length}곡 — 제목·키·송폼을 자유롭게 수정하세요)`, 3400);
      }
    }

    $('quickMultiSheetInput')?.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      await handleDirectSheetFilesUpload(files);
    });

    // Drag & Drop JPG/PNG/WebP/HEIC/PDF directly onto the "찬송가 · 찬양 · CCM 악보 검색" card!
    const searchDropzone = $('searchCardDropzone');
    if (searchDropzone) {
      ['dragenter', 'dragover'].forEach((evtName) => {
        searchDropzone.addEventListener(evtName, (e) => {
          e.preventDefault();
          e.stopPropagation();
          searchDropzone.classList.add('is-drag-over');
        });
      });
      ['dragleave', 'drop'].forEach((evtName) => {
        searchDropzone.addEventListener(evtName, (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (evtName === 'drop' || e.target === searchDropzone) {
            searchDropzone.classList.remove('is-drag-over');
          }
        });
      });
      searchDropzone.addEventListener('drop', async (e) => {
        const dtFiles = e.dataTransfer && e.dataTransfer.files;
        if (dtFiles && dtFiles.length) {
          await handleDirectSheetFilesUpload(dtFiles);
        }
      });
    }
    $('clearSetlistBtn')?.addEventListener('click', () => {
      if (!state.conti.songs.length) return;
      if (!window.confirm('현재 콘티 곡 목록을 모두 비울까요?')) return;
      state.conti.songs = [];
      saveLocalStorage();
      recalcPendingChanges();
      renderSetlist();
      renderFinalView();
    });

    $('toggleStageZoomBtn')?.addEventListener('click', () => {
      state.zoomedSheet = !state.zoomedSheet;
      $('toggleStageZoomBtn').textContent = state.zoomedSheet ? '🔎 기본 크기' : '🔍 크게 보기';
      $('finalSheetsContainer')?.classList.toggle('zoomed', state.zoomedSheet);
    });
    $('printSheetBtn')?.addEventListener('click', () => window.print());

    $('finalJumpBar')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action="jump-song"]');
      if (!btn) return;
      state.focusedSongIdx = parseInt(btn.dataset.idx, 10);
      renderFinalView();
    });

    async function handleConvertImageToOmr(idx) {
      const song = state.conti.songs[idx];
      if (!song || !song.customImageDataUrl || !OMR) return;
      if (convertingOmrIdxSet.has(idx)) return;
      convertingOmrIdxSet.add(idx);
      renderFinalView();
      showToast('✨ 오선지·음표·코드·한글 가사를 읽어 새 악보로 변환하는 중입니다... (최초 1회 약 10~20초)', 4200);
      try {
        const res = await OMR.convertImageToVectorScore(
          song.customImageDataUrl,
          { originalKey: song.originalKey || 'G' },
          (msg) => {
            const btn = document.querySelector(`button[data-action="convert-img-omr"][data-idx="${idx}"]`);
            if (btn) btn.textContent = `⏳ ${msg}`;
          }
        );
        song.originalImageBackup = song.customImageDataUrl;
        song.customImageDataUrl = '';
        song.sections = res.sections;
        song.hasMelody = true;
        if (res.detectedKey) {
          song.originalKey = res.detectedKey;
          song.currentKey = res.detectedKey;
        }
        if (res.songForm) song.songForm = res.songForm;
        song.detectedChords = [];
        activeChordPinIdx = -1;
        saveLocalStorage();
        recalcPendingChanges();
        const st = res.stats || {};
        showToast(`✅ 오선지 악보 변환 완료! (단 ${st.staves} · 마디 ${st.bars} · 음표 ${st.notes}개 · 코드 ${st.chords}개 · 가사 ${st.syllables}음절) 이제 키를 바꾸면 음표·조표·코드가 함께 바뀝니다!`, 4800);
      } catch (err) {
        showToast(`❌ 변환 오류: ${err && err.message ? err.message : '더 선명한 이미지를 올려주세요.'}`, 4000);
      } finally {
        convertingOmrIdxSet.delete(idx);
        renderFinalView();
      }
    }

    async function handleScanImageChords(idx) {
      const song = state.conti.songs[idx];
      if (!song || !song.customImageDataUrl || !IMGTR) return;
      if (scanningSheetIdxSet.has(idx)) return;
      scanningSheetIdxSet.add(idx);
      renderFinalView();
      showToast('🧠 악보 이미지를 분석해 코드 위치를 찾는 중입니다... (최초 1회 약 5~10초)', 3200);
      try {
        const res = await IMGTR.scanSheetImageForChords(song.customImageDataUrl, (msg) => {
          const btn = document.querySelector(`button[data-action="scan-img-chords"][data-idx="${idx}"]`);
          if (btn) btn.textContent = `⏳ ${msg}`;
        });
        song.detectedChords = res.detectedChords || [];
        if (res.detectedChords && res.detectedChords.length > 0 && res.detectedKey) {
          song.originalKey = res.detectedKey;
          song.currentKey = res.detectedKey;
        }
        saveLocalStorage();
        recalcPendingChanges();
        if (res.detectedChords.length > 0) {
          showToast(`✅ 코드 ${res.detectedChords.length}개 인식 완료! (원키 추정: ${M.getKeyMeta(song.originalKey).shortLabel}키) 이제 키를 바꾸면 이미지 위 코드가 직접 바뀝니다!`, 4000);
        } else {
          showToast('⚠️ 코드를 자동 인식하지 못했습니다. [📍 코드 직접 찍기]로 악보 위 코드를 직접 지정해 주세요.', 3800);
        }
      } catch (err) {
        showToast(`❌ 이미지 분석 실패: ${err && err.message ? err.message : '네트워크 확인'}`, 3500);
      } finally {
        scanningSheetIdxSet.delete(idx);
        renderFinalView();
      }
    }

    function handleSongControlsClick(e) {
      // Handle tap-to-add manual chord pin directly on the uploaded sheet image canvas
      if (activeChordPinIdx >= 0) {
        const wrap = e.target.closest('[data-pin-wrap]');
        if (wrap && parseInt(wrap.dataset.pinWrap, 10) === activeChordPinIdx) {
          const canvas = wrap.querySelector('canvas[data-img-sheet-idx]');
          const song = state.conti.songs[activeChordPinIdx];
          if (canvas && song) {
            const rect = canvas.getBoundingClientRect();
            const relX = Math.max(0.01, Math.min(0.95, (e.clientX - rect.left) / rect.width));
            const relY = Math.max(0.01, Math.min(0.95, (e.clientY - rect.top) / rect.height));
            const rawChord = window.prompt('이 위치의 원본 코드를 입력하세요 (예: G, D/F#, Em7, C, A7sus4):');
            if (rawChord && rawChord.trim()) {
              if (!Array.isArray(song.detectedChords)) song.detectedChords = [];
              song.detectedChords.push({
                id: 'ch-' + Math.random().toString(36).slice(2, 8),
                orig: rawChord.trim(),
                x: +relX.toFixed(5),
                y: +(Math.max(0, relY - 0.012)).toFixed(5),
                w: 0.048,
                h: 0.026,
                manual: true
              });
              saveLocalStorage();
              recalcPendingChanges();
              renderFinalView();
              showToast(`📍 [${rawChord.trim()}] 코드 위치 저장 완료! 이제 키를 바꾸면 이 자리에서 자동 이조됩니다.`);
            }
          }
          return;
        }
      }

      // Check freehand markup toolbar clicks FIRST (works for BOTH leader & team member!)
      if (MK && MK.handleToolbarClick(e)) return;

      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const idx = parseInt(btn.dataset.idx, 10);
      const scope = btn.dataset.scope || 'builder';

      if (action === 'convert-img-omr') {
        handleConvertImageToOmr(idx);
        return;
      }
      if (action === 'toggle-orig-ref') {
        if (showOriginalImgIdxSet.has(idx)) showOriginalImgIdxSet.delete(idx);
        else showOriginalImgIdxSet.add(idx);
        renderFinalView();
        return;
      }
      if (action === 'restore-orig-img') {
        const song = state.conti.songs[idx];
        if (!song || !song.originalImageBackup) return;
        song.customImageDataUrl = song.originalImageBackup;
        song.hasMelody = false;
        showOriginalImgIdxSet.delete(idx);
        saveLocalStorage();
        recalcPendingChanges();
        renderFinalView();
        showToast('↩ 원본 이미지 악보로 복귀했습니다.');
        return;
      }
      if (action === 'scan-img-chords') {
        handleScanImageChords(idx);
        return;
      }
      if (action === 'toggle-chord-pin') {
        activeChordPinIdx = activeChordPinIdx === idx ? -1 : idx;
        renderFinalView();
        if (activeChordPinIdx === idx) showToast('📍 악보 이미지에서 코드가 있는 자리를 탭해 코드를 지정하세요.', 2800);
        return;
      }
      if (action === 'clear-img-chords') {
        const song = state.conti.songs[idx];
        if (!song) return;
        song.detectedChords = [];
        activeChordPinIdx = -1;
        saveLocalStorage();
        recalcPendingChanges();
        renderFinalView();
        showToast('↺ 이미지 코드 인식을 초기화했습니다.');
        return;
      }

      if (action === 'toggle-play-sheet') {
        const song = state.conti.songs[idx];
        if (!song) return;
        if (playingSheetIdx === idx) {
          M.stopMelodyPlayback();
          playingSheetIdx = -1;
          renderFinalView();
        } else {
          playingSheetIdx = idx;
          playingPreview = false;
          renderFinalView();
          M.playSongMelody(song, () => {
            if (playingSheetIdx === idx) {
              playingSheetIdx = -1;
              renderFinalView();
            }
          });
        }
        return;
      }
      if (action === 'set-key') setSongKey(idx, btn.dataset.key, scope);
      else if (action === 'toggle-range-editor') {
        const k = `${scope}:${idx}`;
        if (openRangeEditors.has(k)) openRangeEditors.delete(k);
        else openRangeEditors.add(k);
        if (scope === 'final') renderFinalView();
        else renderSetlist();
      } else if (action === 'shift-boundary') {
        shiftSectionBoundary(idx, parseInt(btn.dataset.bidx, 10), parseInt(btn.dataset.dir, 10), scope);
      } else if (action === 'merge-prev-sec') {
        mergeSectionWithPrevious(idx, parseInt(btn.dataset.sidx, 10), scope);
      } else if (action === 'toggle-bar-boundary') {
        toggleBarBoundary(idx, parseInt(btn.dataset.globalBar, 10), scope);
      } else if (action === 'reset-sec-ranges') {
        resetSectionRanges(idx, scope);
      } else if (action === 'sf-append') appendSongFormToken(idx, btn.dataset.token, scope);
      else if (action === 'sf-back') popSongFormToken(idx, scope);
      else if (action === 'sf-clear') setSongForm(idx, '', scope, false);
      else if (action === 'sf-preset') setSongForm(idx, btn.dataset.preset, scope, false);
      else if (action === 'edit-song') openSongEditorModal(idx);
      else if (action === 'move-up' && idx > 0) {
        const arr = state.conti.songs;
        [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
        saveLocalStorage(); recalcPendingChanges(); renderSetlist();
      } else if (action === 'move-down' && idx < state.conti.songs.length - 1) {
        const arr = state.conti.songs;
        [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
        saveLocalStorage(); recalcPendingChanges(); renderSetlist();
      } else if (action === 'remove-song') {
        const removed = state.conti.songs.splice(idx, 1)[0];
        saveLocalStorage(); recalcPendingChanges(); renderSetlist(); renderFinalView();
        if (removed) showToast(`[${removed.title}] 콘티에서 제외됨`);
      }
    }

    function handleSongControlsInput(e) {
      const inp = e.target.closest('input[data-action]');
      if (!inp) return;
      const action = inp.dataset.action;
      const idx = parseInt(inp.dataset.idx, 10);
      const scope = inp.dataset.scope || 'builder';

      if (action === 'input-songform') {
        setSongForm(idx, inp.value, scope, true);
      } else if (action === 'input-sec-label') {
        const song = state.conti.songs[idx];
        const sIdx = parseInt(inp.dataset.sidx, 10);
        if (!song || !song.sections || !song.sections[sIdx]) return;
        song.sections[sIdx].label = inp.value;
        saveLocalStorage();
        recalcPendingChanges();
        if (scope === 'final') refreshSingleFinalSheetCanvas(idx);
      } else if (action === 'input-note') {
        const song = state.conti.songs[idx];
        if (!song) return;
        song.leaderNote = inp.value;
        saveLocalStorage();
        recalcPendingChanges();
        if (scope === 'final') refreshSingleFinalSheetCanvas(idx);
      }
    }

    $('setlistContainer')?.addEventListener('click', handleSongControlsClick);
    $('setlistContainer')?.addEventListener('input', handleSongControlsInput);
    $('finalSheetsContainer')?.addEventListener('click', handleSongControlsClick);
    $('finalSheetsContainer')?.addEventListener('input', handleSongControlsInput);

    // Song Editor Modal
    $('edMusicXmlInput')?.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file || !MXML) return;
      try {
        const text = await file.text();
        const parsed = MXML.parseMusicXML(text, file.name);
        $('edTitle').value = parsed.title;
        $('edArtist').value = parsed.artist;
        $('edOrigKey').value = M.normalizeKeyId(parsed.originalKey);
        $('edBpm').value = parsed.bpm || 76;
        $('edTimeSig').value = parsed.timeSignature || '4/4';
        $('edSongForm').value = parsed.songForm || 'A B A B';
        const secHost = $('edSectionsContainer');
        secHost.innerHTML = '';
        parsed.sections.forEach((sec) => {
          addEditorSectionRow(sec.code, sec.label, serializeBarsToText(sec.bars), serializeMelodyBarsToText(sec.bars));
        });
        const totalN = countNotesInSong(parsed);
        showToast(`🎼 MusicXML 불러오기 완료! (${parsed.sections.length}구간 · 음표 ${totalN}개 · ${M.getKeyMeta(parsed.originalKey).shortLabel}키 — 12키 자동 이조 가능)`, 3600);
      } catch (err) {
        showToast(`❌ MusicXML 오류: ${err && err.message ? err.message : '파일을 확인해 주세요.'}`, 3400);
      }
    });
    $('parsePastedChordsBtn')?.addEventListener('click', handleParsePastedChords);
    $('addSectionRowBtn')?.addEventListener('click', () => {
      const count = document.querySelectorAll('#edSectionsContainer .ed-sec-row').length;
      const nextCode = String.fromCharCode(65 + Math.min(25, count));
      addEditorSectionRow(nextCode, `구간 ${nextCode}`, '', '');
    });
    $('edSheetImageInput')?.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
          showToast('📄 PDF 악보를 고화질로 변환하는 중...', 2000);
          const res = await renderPdfFileToSheetImage(file);
          state.editingCustomImage = res.dataUrl;
          updateEditorImagePreview();
          showToast(`📄 PDF 악보(${res.pageCount}쪽 중 최대 2쪽)가 첨부되었습니다!`);
        } else {
          state.editingCustomImage = await compressUploadedImage(file);
          updateEditorImagePreview();
          showToast('🖼️ 악보 이미지가 첨부되었습니다.');
        }
      } catch (err) {
        showToast(err && err.message ? err.message : '악보 파일을 읽을 수 없습니다.');
      }
    });
    $('clearSheetImageBtn')?.addEventListener('click', () => {
      state.editingCustomImage = '';
      $('edSheetImageInput').value = '';
      updateEditorImagePreview();
    });
    // Support Ctrl+V / Cmd+V pasting a screenshot/image directly inside the Song Editor Modal
    window.addEventListener('paste', async (e) => {
      const modal = $('songEditorModal');
      if (!modal || modal.classList.contains('hidden')) return;
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (const item of items) {
        if (item.type && item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (!blob) continue;
          try {
            state.editingCustomImage = await compressUploadedImage(blob);
            updateEditorImagePreview();
            showToast('📋 클립보드 악보 이미지가 바로 첨부되었습니다!');
          } catch (_) {}
          break;
        }
      }
    });
    $('closeEditorModalBtn')?.addEventListener('click', () => $('songEditorModal').classList.add('hidden'));
    $('cancelEditorBtn')?.addEventListener('click', () => $('songEditorModal').classList.add('hidden'));
    $('saveEditorBtn')?.addEventListener('click', saveSongEditorModal);

    // Preview Modal
    $('previewKeyBar')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-preview-key]');
      if (!btn) return;
      if (playingPreview) { M.stopMelodyPlayback(); playingPreview = false; }
      state.previewKey = btn.dataset.previewKey;
      renderPreviewModalContent();
    });
    $('previewPlayBtn')?.addEventListener('click', () => {
      if (!state.previewSong) return;
      if (playingPreview) {
        M.stopMelodyPlayback();
        playingPreview = false;
        renderPreviewModalContent();
      } else {
        playingSheetIdx = -1;
        playingPreview = true;
        renderPreviewModalContent();
        M.playSongMelody(state.previewSong, () => {
          playingPreview = false;
          renderPreviewModalContent();
        });
      }
    });
    const closePreview = () => {
      if (playingPreview) { M.stopMelodyPlayback(); playingPreview = false; }
      $('previewModal').classList.add('hidden');
    };
    $('closePreviewModalBtn')?.addEventListener('click', closePreview);
    $('closePreviewBtn2')?.addEventListener('click', closePreview);
    $('addFromPreviewBtn')?.addEventListener('click', () => {
      if (!state.previewSong) return;
      state.previewSong.uid = makeUid('song');
      state.previewSong.currentKey = state.previewKey;
      state.conti.songs.push(deepClone(state.previewSong));
      $('previewModal').classList.add('hidden');
      saveLocalStorage();
      recalcPendingChanges();
      renderSetlist();
      showToast(`＋ [${state.previewSong.title}] (${M.getKeyMeta(state.previewKey).shortLabel}키) 콘티에 추가됨`);
    });

    // Settings Tab
    $('switchLeaderBtn')?.addEventListener('click', () => {
      state.role = 'leader';
      saveLocalStorage();
      applyRoleAndLayout();
      connectRealtime();
      showToast('🎼 인도자용으로 전환했습니다. 우측 상단 [전체 발송]이 활성화됩니다.');
    });
    $('switchMemberBtn')?.addEventListener('click', () => {
      state.role = 'member';
      state.activeTab = 'final';
      saveLocalStorage();
      applyRoleAndLayout();
      connectRealtime();
      showToast('🎵 팀원용으로 전환했습니다. 인도자 발송 악보를 실시간 수신합니다.');
    });
    $('saveRoomBtn')?.addEventListener('click', () => {
      const next = ($('settingsRoomInput').value || DEFAULT_ROOM_CODE).trim() || DEFAULT_ROOM_CODE;
      state.roomCode = next;
      state.published.rev = 0;
      saveLocalStorage();
      connectRealtime();
      showToast(`방 [${next}]에 새로 연결했습니다.`);
    });
    $('leaderNameInput')?.addEventListener('input', (e) => {
      state.userName = e.target.value.trim();
      saveLocalStorage();
    });
    $('shareMemberLinkBtn')?.addEventListener('click', () => shareRoleLink('member'));
    $('shareLeaderLinkBtn')?.addEventListener('click', () => shareRoleLink('leader'));

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && state.role) {
        fetchRoomStateHttp();
        if (!state.wsConnected) connectRealtime();
      }
    });
    window.addEventListener('online', () => {
      if (state.role) {
        fetchRoomStateHttp();
        if (!state.wsConnected) connectRealtime();
      }
    });
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
    }
  }

  function boot() {
    loadLocalStorage();
    bindEvents();
    registerServiceWorker();

    if ($('overlayRoomInput')) $('overlayRoomInput').value = state.roomCode;

    if (!state.role) {
      $('roleOverlay').classList.remove('hidden');
      updateTopbarUI();
    } else {
      $('roleOverlay').classList.add('hidden');
      state.activeTab = state.role === 'leader' ? 'builder' : 'final';
      applyRoleAndLayout();
      connectRealtime();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
