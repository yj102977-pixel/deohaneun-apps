/* ==========================================================================
   LuminaCut Mobile — Unified Hybrid Controller (Phone Standalone + Mac Boost)
   Works 100% standalone on iPhone & Android even offline without a Mac,
   and automatically enhances with Mac Apple Silicon + YouTube CCM when linked.
   ========================================================================== */

(() => {
  'use strict';

  const TABS = ['import', 'curate', 'edit', 'ccm', 'publish'];
  const localEngine = new window.LuminaOnDeviceEngine();

  let engineMode = 'standalone'; // 'standalone' | 'mac'
  let macAvailable = false;
  let state = null;
  let activeTab = 'import';
  let activePreviewClipId = null;
  let compareOriginalMode = false;
  let settingsSyncTimer = null;
  let bgmWindowSyncTimer = null;
  let draftSyncTimer = null;
  let exportPollTimer = null;
  let publishPollTimer = null;
  let deferredInstallPrompt = null;
  let bgmRafId = null;

  const $ = (id) => document.getElementById(id);

  // Register Offline-First Service Worker so Home Screen app works anywhere without Mac!
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const btn = $('installPwaBtn');
    if (btn) btn.style.display = 'inline-flex';
  });

  // ========================================================================
  // Utilities & Engine Routing Helpers
  // ========================================================================

  function isStandalone() {
    return engineMode === 'standalone';
  }

  function formatSec(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const m = Math.floor(s / 60);
    const r = Math.floor(s % 60);
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  function formatSecDecimal(sec) {
    return `${(Math.max(0, Number(sec) || 0)).toFixed(1)}초`;
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $('glassToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }

  function showBusy(title, sub = '잠시만 기다려 주세요') {
    $('busyTitle').textContent = title;
    $('busySub').textContent = sub;
    $('busyOverlay').style.display = 'grid';
  }

  function hideBusy() {
    $('busyOverlay').style.display = 'none';
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function apiJSON(url, options = {}) {
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `요청 오류 (${res.status})`);
    }
    return data;
  }

  function getClipThumbSrc(clip) {
    if (isStandalone()) return localEngine.getClipThumbURL(clip.id) || clip.thumbnailPath;
    return `/api/thumb/${clip.id}?v=${clip.isAnalyzed ? 2 : 1}`;
  }

  function getClipVideoSrc(clip) {
    if (isStandalone()) return localEngine.getClipMediaURL(clip.id) || clip.storedPath;
    return `/api/media/${clip.id}`;
  }

  function getAudioSrc(bgm) {
    if (isStandalone()) return localEngine.getAudioURL(bgm.id) || bgm.previewURL || '';
    return `/api/audio/${bgm.id}`;
  }

  // ========================================================================
  // Auto-Detect Mac Companion vs 100% Standalone Phone Engine
  // ========================================================================

  async function bootEngine() {
    const isFileOrStatic = window.location.protocol === 'file:' || window.location.hostname.endsWith('.github.io');
    if (!isFileOrStatic) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1300);
      try {
        const res = await fetch('/api/state', { signal: controller.signal, cache: 'no-store' });
        clearTimeout(timeout);
        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.clips)) {
            macAvailable = true;
            engineMode = 'mac';
            state = data;
            updateEngineBadgeUI();
            renderAll();
            return;
          }
        }
      } catch {
        clearTimeout(timeout);
      }
    }

    // Automatically run 100% standalone on the phone!
    macAvailable = false;
    engineMode = 'standalone';
    state = localEngine.snapshot();
    updateEngineBadgeUI();
    renderAll();
  }

  function updateEngineBadgeUI() {
    const pill = $('engineModeToggleBtn');
    const sub = $('connectionSub');
    const ccmHeading = $('ccmSearchHeading');
    const ccmInput = $('ccmSearchInput');

    if (isStandalone()) {
      pill.textContent = '📱 폰 단독';
      pill.classList.add('standalone');
      pill.classList.remove('mac-linked');
      sub.textContent = '폰 자체 AI 엔진 · 맥 없이 오프라인 구동';
      if (ccmHeading) ccmHeading.textContent = '🔍 CCM · 유튜브 링크 검색 (폰 단독 지원)';
      if (ccmInput) ccmInput.placeholder = 'CCM 곡명·찬양팀 또는 유튜브 링크 붙여넣기...';
    } else {
      pill.textContent = '💻 맥 엔진';
      pill.classList.add('mac-linked');
      pill.classList.remove('standalone');
      sub.textContent = state && state.serverHostLabel
        ? `Apple Silicon 엔진 · ${state.serverHostLabel}`
        : 'Apple Silicon 고성능 엔진 연결됨';
      if (ccmHeading) ccmHeading.textContent = '🔍 CCM 검색 (유튜브 실시간 · 폰 음원)';
      if (ccmInput) ccmInput.placeholder = 'CCM 곡명·찬양팀 또는 유튜브 링크 붙여넣기...';
    }
  }

  async function refreshState() {
    if (isStandalone()) {
      state = localEngine.snapshot();
      renderAll();
      return;
    }
    try {
      state = await apiJSON('/api/state');
      renderAll();
    } catch {
      // Seamless automatic failover to phone-standalone mode if Mac went offline!
      engineMode = 'standalone';
      macAvailable = false;
      state = localEngine.snapshot();
      updateEngineBadgeUI();
      renderAll();
      showToast('맥 연결이 끊겨 폰 단독 모드로 자동 전환되었습니다.');
    }
  }

  // ========================================================================
  // Navigation (Floating Liquid Glass Pill Tab Bar)
  // ========================================================================

  function switchTab(tabName) {
    const idx = TABS.indexOf(tabName);
    if (idx < 0) return;
    activeTab = tabName;

    document.querySelectorAll('.tab-panel').forEach((p) => {
      p.classList.toggle('active', p.dataset.tab === tabName);
    });
    document.querySelectorAll('.tab-item').forEach((btn) => {
      const isAct = btn.dataset.tab === tabName;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
    });

    const capsule = $('tabActiveCapsule');
    if (capsule) {
      capsule.style.transform = `translateX(${idx * 100}%)`;
    }

    $('mainScroll').scrollTo({ top: 0, behavior: 'smooth' });

    if (tabName === 'edit') {
      renderProEditStage();
    } else if (tabName === 'ccm') {
      renderCCMStudio();
    } else if (tabName === 'publish') {
      renderPublishPanel();
    }
  }

  // ========================================================================
  // Video & Audio File Ingestion (Instant on Phone, Streamed on Mac)
  // ========================================================================

  function uploadFileRaw(endpoint, file, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', endpoint, true);
      xhr.setRequestHeader('X-Filename', encodeURIComponent(file.name || 'mobile_media.mp4'));
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && onProgress) onProgress(ev.loaded / ev.total);
      };
      xhr.onload = () => {
        try {
          const parsed = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300) resolve(parsed);
          else reject(new Error(parsed.error || `업로드 실패 (${xhr.status})`));
        } catch {
          reject(new Error('서버 응답을 해석할 수 없습니다.'));
        }
      };
      xhr.onerror = () => reject(new Error('네트워크 업로드 중 오류가 발생했습니다.'));
      xhr.send(file);
    });
  }

  async function handleVideoFilesSelected(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    const wrap = $('uploadProgressWrap');
    const bar = $('uploadProgressBar');
    const txt = $('uploadProgressText');
    const pct = $('uploadProgressPct');
    wrap.style.display = 'block';

    try {
      if (isStandalone()) {
        for (let i = 0; i < files.length; i++) {
          txt.textContent = `폰에서 영상 읽는 중 (${i + 1}/${files.length}): ${files[i].name}`;
          const p = ((i + 0.5) / files.length) * 100;
          bar.style.width = `${p.toFixed(0)}%`;
          pct.textContent = `${p.toFixed(0)}%`;
          await localEngine.addVideoFile(files[i]);
          const doneP = ((i + 1) / files.length) * 100;
          bar.style.width = `${doneP.toFixed(0)}%`;
          pct.textContent = `${doneP.toFixed(0)}%`;
        }
        state = localEngine.snapshot();
        renderAll();
        showToast(`영상 ${files.length}개를 폰에서 바로 불러왔습니다!`);
      } else {
        for (let i = 0; i < files.length; i++) {
          const file = files[i];
          txt.textContent = `업로드 중 (${i + 1}/${files.length}): ${file.name}`;
          await uploadFileRaw('/api/upload', file, (ratio) => {
            const overall = ((i + ratio) / files.length) * 100;
            bar.style.width = `${overall.toFixed(0)}%`;
            pct.textContent = `${overall.toFixed(0)}%`;
          });
        }
        showToast(`영상 ${files.length}개를 불러왔습니다!`);
        await refreshState();
      }
    } catch (err) {
      showToast(err.message);
    } finally {
      wrap.style.display = 'none';
      bar.style.width = '0%';
      $('videoFileInput').value = '';
    }
  }

  // ========================================================================
  // Master Render Functions
  // ========================================================================

  function renderAll() {
    if (!state) return;
    updateEngineBadgeUI();

    const aCuts = state.clips.filter((c) => c.isACut);
    const totalDur = aCuts.reduce((acc, c) => acc + Math.max(0.5, c.trimEnd - c.trimStart), 0);
    $('headerSummaryChip').textContent = `${aCuts.length}컷 · ${totalDur.toFixed(1)}초`;

    renderImportPanel();
    renderCuratePanel();
    renderProEditControls();
    if (activeTab === 'edit') renderProEditStage();
    renderCCMStudio();
    renderExportCard();
    renderPublishPanel();
  }

  // -------------------- TAB 1: IMPORT RENDER --------------------
  function renderImportPanel() {
    const clips = state.clips || [];
    const hasClips = clips.length > 0;

    $('importedSectionHeader').style.display = hasClips ? 'flex' : 'none';
    $('startAnalyzeCard').style.display = hasClips ? 'flex' : 'none';
    $('emptyFeaturePillars').style.display = hasClips ? 'none' : 'grid';
    $('importedCountPill').textContent = String(clips.length);

    const list = $('importClipList');
    list.innerHTML = '';

    clips.forEach((clip) => {
      const card = document.createElement('div');
      card.className = 'import-clip-card';
      const orient = clip.height > clip.width ? '세로' : '가로';
      card.innerHTML = `
        <div class="import-thumb-wrap">
          <img src="${escapeHtml(getClipThumbSrc(clip))}" alt="${escapeHtml(clip.filename)}" loading="lazy" />
          <button class="clip-delete-btn" type="button" aria-label="영상 삭제">✕</button>
          <span class="clip-dur-badge">${formatSecDecimal(clip.duration)}</span>
          <span class="clip-orient-badge">${orient}</span>
        </div>
        <div class="import-clip-meta">
          <div class="import-clip-name">${escapeHtml(clip.filename)}</div>
          <div class="import-clip-res">${clip.width}×${clip.height} · ${Math.round(clip.fps)}fps</div>
        </div>
      `;
      card.querySelector('.clip-delete-btn').addEventListener('click', async () => {
        try {
          if (isStandalone()) {
            state = localEngine.deleteClip(clip.id);
          } else {
            state = await apiJSON(`/api/clips/${clip.id}`, { method: 'DELETE' });
          }
          renderAll();
          showToast('영상을 목록에서 삭제했습니다.');
        } catch (e) {
          showToast(e.message);
        }
      });
      list.appendChild(card);
    });
  }

  // -------------------- TAB 2: A-CUT & SMART TRIM RENDER --------------------
  function renderCuratePanel() {
    const clips = state.clips || [];
    const list = $('curateClipList');
    const statsRow = $('curateStatsRow');
    list.innerHTML = '';
    statsRow.innerHTML = '';

    if (!clips.length) {
      $('curateHeadline').textContent = '아직 불러온 영상이 없어요';
      $('curateSubtext').textContent = '1단계 [불러오기]에서 휴대폰 영상을 먼저 선택해 주세요.';
      $('curateNextFooter').style.display = 'none';
      return;
    }

    const aCuts = clips.filter((c) => c.isACut);
    const bCuts = clips.filter((c) => !c.isACut);
    const totalTrimDur = aCuts.reduce((acc, c) => acc + Math.max(0.5, c.trimEnd - c.trimStart), 0);

    $('curateHeadline').textContent = `A컷 ${aCuts.length}개 자동 선별 완료`;
    $('curateSubtext').textContent =
      '흔들리는 초반·마무리 구간을 AI가 자연스럽게 다듬었습니다. 핸들을 드래그해 시작·끝점을 직접 미세 조절할 수도 있어요.';
    $('curateNextFooter').style.display = 'block';

    statsRow.innerHTML = `
      <span class="stat-pill mint">A컷 선택 ${aCuts.length}개</span>
      <span class="stat-pill">B컷 제외 ${bCuts.length}개</span>
      <span class="stat-pill gold">총 편집 길이 ${totalTrimDur.toFixed(1)}초</span>
    `;

    clips.forEach((clip) => {
      const card = document.createElement('div');
      card.className = `curate-card ${clip.isACut ? 'is-acut' : 'is-bcut'}`;

      const startPct = (clip.trimStart / Math.max(0.5, clip.duration)) * 100;
      const endPct = (clip.trimEnd / Math.max(0.5, clip.duration)) * 100;
      const widthPct = Math.max(8, endPct - startPct);

      const barsHtml = (clip.qualityCurve && clip.qualityCurve.length ? clip.qualityCurve : Array(24).fill(0.55))
        .map((v) => `<div class="trim-q-bar" style="height:${Math.max(16, Math.round(v * 100))}%"></div>`)
        .join('');

      card.innerHTML = `
        <div class="curate-top">
          <div class="curate-thumb">
            <img src="${escapeHtml(getClipThumbSrc(clip))}" alt="${escapeHtml(clip.filename)}" />
            <span class="acut-tag ${clip.isACut ? 'a' : 'b'}">${clip.isACut ? 'A컷' : 'B컷'}</span>
          </div>
          <div class="curate-info">
            <div class="curate-name-row">
              <div class="curate-name">${escapeHtml(clip.filename)}</div>
              <span class="score-badge">★ ${clip.qualityScore.toFixed(0)}점</span>
            </div>
            <div class="curate-reason">${escapeHtml(clip.aiReason)}</div>
            <div class="metrics-mini-row">
              <span class="metric-chip">선명 ${clip.sharpnessScore.toFixed(0)}</span>
              <span class="metric-chip">안정 ${clip.stabilityScore.toFixed(0)}</span>
              <span class="metric-chip">노출 ${clip.exposureScore.toFixed(0)}</span>
            </div>
          </div>
          <button class="acut-toggle-btn ${clip.isACut ? 'selected' : ''}" type="button">
            ${clip.isACut ? '✓ 사용' : '+ 포함'}
          </button>
        </div>

        <div class="trimmer-box">
          <div class="trimmer-header">
            <span class="trim-reason-pill">✂ ${escapeHtml(clip.trimReason || '자연스러운 구간 자동 다듬기')}</span>
            <button class="text-link-btn reset-trim-btn" type="button">AI 자동값</button>
          </div>
          <div class="trim-track" data-clip-id="${clip.id}">
            <div class="trim-quality-bars">${barsHtml}</div>
            <div class="trim-window" style="left:${startPct}%; width:${widthPct}%;">
              <div class="trim-handle left" data-side="left"></div>
              <div class="trim-handle right" data-side="right"></div>
            </div>
          </div>
          <div class="trimmer-footer">
            <span>시작 <strong class="t-start">${clip.trimStart.toFixed(1)}초</strong></span>
            <span>사용 구간 <strong class="t-len">${(clip.trimEnd - clip.trimStart).toFixed(1)}초</strong> / 원본 ${clip.duration.toFixed(1)}초</span>
            <span>끝 <strong class="t-end">${clip.trimEnd.toFixed(1)}초</strong></span>
          </div>
        </div>
      `;

      card.querySelector('.acut-toggle-btn').addEventListener('click', async () => {
        try {
          if (isStandalone()) {
            localEngine.patchClip(clip.id, { isACut: !clip.isACut });
            state = localEngine.snapshot();
            renderAll();
          } else {
            await apiJSON(`/api/clips/${clip.id}`, {
              method: 'PATCH',
              body: JSON.stringify({ isACut: !clip.isACut })
            });
            await refreshState();
          }
        } catch (e) {
          showToast(e.message);
        }
      });

      card.querySelector('.reset-trim-btn').addEventListener('click', async () => {
        try {
          if (isStandalone()) {
            localEngine.patchClip(clip.id, { trimStart: clip.autoTrimStart, trimEnd: clip.autoTrimEnd });
            state = localEngine.snapshot();
            renderAll();
          } else {
            await apiJSON(`/api/clips/${clip.id}`, {
              method: 'PATCH',
              body: JSON.stringify({ trimStart: clip.autoTrimStart, trimEnd: clip.autoTrimEnd })
            });
            await refreshState();
          }
          showToast('AI 추천 시작·끝점으로 복원했습니다.');
        } catch (e) {
          showToast(e.message);
        }
      });

      bindClipTrimInteractions(card, clip);
      list.appendChild(card);
    });
  }

  function bindClipTrimInteractions(card, clip) {
    const track = card.querySelector('.trim-track');
    const win = card.querySelector('.trim-window');
    const tStartEl = card.querySelector('.t-start');
    const tEndEl = card.querySelector('.t-end');
    const tLenEl = card.querySelector('.t-len');

    let localStart = clip.trimStart;
    let localEnd = clip.trimEnd;
    const minSpan = Math.min(1.0, clip.duration * 0.4);

    function updateVisual() {
      const sPct = (localStart / Math.max(0.5, clip.duration)) * 100;
      const ePct = (localEnd / Math.max(0.5, clip.duration)) * 100;
      win.style.left = `${sPct}%`;
      win.style.width = `${Math.max(5, ePct - sPct)}%`;
      tStartEl.textContent = `${localStart.toFixed(1)}초`;
      tEndEl.textContent = `${localEnd.toFixed(1)}초`;
      tLenEl.textContent = `${(localEnd - localStart).toFixed(1)}초`;
    }

    card.querySelectorAll('.trim-handle').forEach((handle) => {
      handle.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        handle.setPointerCapture(ev.pointerId);
        const side = handle.dataset.side;
        const rect = track.getBoundingClientRect();

        const onMove = (moveEv) => {
          const frac = Math.max(0, Math.min(1, (moveEv.clientX - rect.left) / rect.width));
          const sec = frac * clip.duration;
          if (side === 'left') {
            localStart = Math.max(0, Math.min(localEnd - minSpan, sec));
          } else {
            localEnd = Math.min(clip.duration, Math.max(localStart + minSpan, sec));
          }
          updateVisual();
        };

        const onUp = async () => {
          handle.removeEventListener('pointermove', onMove);
          handle.removeEventListener('pointerup', onUp);
          handle.removeEventListener('pointercancel', onUp);
          try {
            const payload = {
              trimStart: Number(localStart.toFixed(2)),
              trimEnd: Number(localEnd.toFixed(2))
            };
            if (isStandalone()) {
              localEngine.patchClip(clip.id, payload);
              state = localEngine.snapshot();
              renderAll();
            } else {
              await apiJSON(`/api/clips/${clip.id}`, {
                method: 'PATCH',
                body: JSON.stringify(payload)
              });
              await refreshState();
            }
          } catch (e) {
            showToast(e.message);
          }
        };

        handle.addEventListener('pointermove', onMove);
        handle.addEventListener('pointerup', onUp);
        handle.addEventListener('pointercancel', onUp);
      });
    });
  }

  // -------------------- TAB 3: PRO EDIT CONTROLS & LIVE STAGE --------------------
  function renderProEditControls() {
    if (!state || !state.settings) return;
    const s = state.settings;

    $('ratio9x16Btn').classList.toggle('active', s.aspectRatio === '9:16');
    $('ratio16x9Btn').classList.toggle('active', s.aspectRatio === '16:9');
    $('frameFillBtn').classList.toggle('active', s.framingMode === 'smartFill');
    $('frameGlassBtn').classList.toggle('active', s.framingMode === 'glassBlurFit');

    document.querySelectorAll('#stabSelector .choice-glass-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.stab === s.stabilization);
    });
    const stabMap = {
      off: '안정화 끔',
      standard: '부드러운 핸드헬드 보정',
      cinematic: '짐벌급 2-패스 안정화'
    };
    $('stabEffectBadge').textContent = stabMap[s.stabilization] || '안정화';

    document.querySelectorAll('#colorPresetStrip .preset-chip').forEach((b) => {
      b.classList.toggle('active', b.dataset.preset === s.colorPreset);
    });
    document.querySelectorAll('#transSelector .choice-glass-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.trans === s.transitionStyle);
    });

    $('sliderExposure').value = s.exposure;
    $('valExposure').textContent = `${s.exposure >= 0 ? '+' : ''}${Number(s.exposure).toFixed(2)}`;
    $('sliderContrast').value = s.contrast;
    $('valContrast').textContent = Number(s.contrast).toFixed(2);
    $('sliderSaturation').value = s.saturation;
    $('valSaturation').textContent = Number(s.saturation).toFixed(2);
    $('sliderWarmth').value = s.warmth;
    $('valWarmth').textContent = `${s.warmth >= 0 ? '+' : ''}${Number(s.warmth).toFixed(2)}`;
    $('sliderVignette').value = s.vignette;
    $('valVignette').textContent = `${Math.round(s.vignette * 100)}%`;

    $('sliderTransDur').value = s.transitionDuration;
    $('valTransDur').textContent = `${Number(s.transitionDuration).toFixed(2)}초`;
    $('valTransDurSlider').textContent = `${Number(s.transitionDuration).toFixed(2)}초`;

    $('sliderBgmVol').value = s.bgmVolume;
    $('valBgmVol').textContent = `${Math.round(s.bgmVolume * 100)}%`;
    $('sliderOrigVol').value = s.originalAudioVolume;
    $('valOrigVol').textContent = `${Math.round(s.originalAudioVolume * 100)}%`;

    applyLiveStageVisuals();
  }

  function renderProEditStage() {
    if (!state) return;
    const aCuts = state.clips.filter((c) => c.isACut);
    const pills = $('stageClipPills');
    pills.innerHTML = '';

    if (!aCuts.length) {
      $('previewEmptyMsg').style.display = 'grid';
      $('stagePreviewVideo').style.display = 'none';
      $('stageGpuPreviewImg').style.display = 'none';
      return;
    }

    $('previewEmptyMsg').style.display = 'none';
    if (!activePreviewClipId || !aCuts.some((c) => c.id === activePreviewClipId)) {
      activePreviewClipId = aCuts[0].id;
    }

    aCuts.forEach((c, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `clip-dot-btn ${c.id === activePreviewClipId ? 'active' : ''}`;
      btn.textContent = `A컷 ${idx + 1}`;
      btn.addEventListener('click', () => {
        activePreviewClipId = c.id;
        $('stageGpuPreviewImg').style.display = 'none';
        $('stagePreviewVideo').style.display = 'block';
        renderProEditStage();
      });
      pills.appendChild(btn);
    });

    const activeClip = aCuts.find((c) => c.id === activePreviewClipId) || aCuts[0];
    const video = $('stagePreviewVideo');
    const desiredSrc = getClipVideoSrc(activeClip);
    if (!video.dataset.clipId || video.dataset.clipId !== activeClip.id || video.dataset.mode !== engineMode) {
      video.dataset.clipId = activeClip.id;
      video.dataset.mode = engineMode;
      video.src = desiredSrc;
      video.onloadedmetadata = () => {
        video.currentTime = activeClip.trimStart;
      };
    }

    video.ontimeupdate = () => {
      if (video.currentTime < activeClip.trimStart - 0.1 || video.currentTime >= activeClip.trimEnd) {
        video.currentTime = activeClip.trimStart;
      }
    };

    applyLiveStageVisuals();
  }

  function applyLiveStageVisuals() {
    if (!state || !state.settings) return;
    const s = state.settings;
    const frame = $('livePreviewFrame');
    frame.classList.toggle('ratio-9-16', s.aspectRatio === '9:16');
    frame.classList.toggle('ratio-16-9', s.aspectRatio === '16:9');
    frame.classList.toggle('fit-blur', s.framingMode === 'glassBlurFit');

    $('hudRatioBadge').textContent = s.aspectRatio === '9:16' ? '9:16 세로' : '16:9 가로';
    const stabLabels = { off: '보정 끔', standard: '표준 보정', cinematic: '짐벌 안정화' };
    $('hudStabBadge').textContent = stabLabels[s.stabilization] || '안정화';
    const colorLabels = {
      worshipWarm: '워십 웜골드',
      naturalPro: '클린 프로',
      cinemaTeal: '시네마 틸',
      brightGrace: '브라이트 은혜',
      filmSoft: '필름 소프트',
      original: '원본'
    };
    $('hudColorBadge').textContent = compareOriginalMode ? '원본 비교 중' : (colorLabels[s.colorPreset] || '보정');

    const video = $('stagePreviewVideo');
    const vig = $('previewVignetteOverlay');
    if (compareOriginalMode) {
      video.style.filter = 'none';
      vig.style.opacity = '0';
      return;
    }

    video.style.filter = localEngine.buildCanvasColorFilter(s);
    vig.style.opacity = String(Math.min(0.85, s.vignette));
  }

  function scheduleSettingsSave() {
    if (isStandalone() && state) {
      localEngine.updateSettings(state.settings);
      renderExportCard();
      return;
    }
    clearTimeout(settingsSyncTimer);
    settingsSyncTimer = setTimeout(async () => {
      if (!state) return;
      try {
        await apiJSON('/api/settings', {
          method: 'PUT',
          body: JSON.stringify(state.settings)
        });
        renderExportCard();
      } catch (e) {
        showToast(e.message);
      }
    }, 180);
  }

  // -------------------- TAB 4: CCM BGM STUDIO & WAVEFORM EDITOR --------------------
  function renderCCMStudio() {
    if (!state) return;

    const mood = state.moodSummary;
    if (mood) {
      $('moodTitleText').textContent = mood.moodTitle;
      $('moodReasonText').textContent = mood.reason;
      $('moodDurationPill').textContent = `영상 길이 ${mood.totalACutDuration.toFixed(1)}초`;
    } else {
      const aDur = state.clips.filter((c) => c.isACut).reduce((a, c) => a + (c.trimEnd - c.trimStart), 0);
      $('moodDurationPill').textContent = `영상 길이 ${aDur.toFixed(1)}초`;
    }

    const bgm = state.activeBGM;
    const studio = $('activeBgmStudio');
    if (bgm) {
      studio.style.display = 'block';
      $('activeBgmTitle').textContent = bgm.title;
      $('activeBgmArtist').textContent = `${bgm.artist} · 전체 ${formatSec(bgm.duration)}`;
      $('activeBgmReason').textContent = bgm.recommendedReason;
      $('bgmMidTimeLabel').textContent = formatSec(bgm.duration * 0.5);
      $('bgmTotalTimeLabel').textContent = formatSec(bgm.duration);

      const audioEl = $('bgmPreviewAudio');
      const expectedSrc = getAudioSrc(bgm);
      if (audioEl.dataset.bgmId !== bgm.id || audioEl.dataset.mode !== engineMode) {
        audioEl.pause();
        audioEl.dataset.bgmId = bgm.id;
        audioEl.dataset.mode = engineMode;
        audioEl.src = expectedSrc;
        $('bgmPlayPauseBtn').textContent = '▶';
      }

      renderWaveformBarsAndWindow(bgm);
      renderSectionPresets(bgm);
    } else {
      studio.style.display = 'none';
    }

    const ccmList = $('curatedCcmList');
    ccmList.innerHTML = '';
    (state.recommendedCCM || []).slice(0, 12).forEach((track) => {
      const isSelected = bgm && (bgm.id === track.id || bgm.title === track.title);
      const row = document.createElement('div');
      row.className = `ccm-item-row ${isSelected ? 'active' : ''}`;
      const extLabel = isStandalone() ? `CCM ${track.matchScore}%` : `YouTube ${track.matchScore}%`;
      row.innerHTML = `
        <div class="ccm-icon-box">${track.isBuiltInRoyaltyFree ? '🎹' : '🎵'}</div>
        <div class="ccm-row-info">
          <div class="ccm-row-title">${escapeHtml(track.title)}</div>
          <div class="ccm-row-sub">${escapeHtml(track.artist)} · ${escapeHtml(track.description)}</div>
        </div>
        <span class="ccm-match-pill ${track.isBuiltInRoyaltyFree ? '' : 'yt'}">
          ${track.isBuiltInRoyaltyFree ? `바로적용 ${track.matchScore}%` : extLabel}
        </span>
      `;
      row.addEventListener('click', () => selectCuratedCCM(track));
      ccmList.appendChild(row);
    });
  }

  function renderWaveformBarsAndWindow(bgm) {
    const barsEl = $('waveformBars');
    const wf = bgm.waveform && bgm.waveform.length ? bgm.waveform : Array(120).fill(0.4);
    const dur = Math.max(5, bgm.duration);
    const sFrac = bgm.selectedStart / dur;
    const eFrac = bgm.selectedEnd / dur;

    if (barsEl.childElementCount !== wf.length) {
      barsEl.innerHTML = wf
        .map((v) => `<div class="wf-bar" style="height:${Math.max(12, Math.round(v * 95))}%"></div>`)
        .join('');
    }

    Array.from(barsEl.children).forEach((bar, i) => {
      const pos = i / wf.length;
      bar.classList.toggle('in-selection', pos >= sFrac && pos <= eFrac);
    });

    const ghost = $('waveformAiGhost');
    ghost.style.left = `${(bgm.recommendedStart / dur) * 100}%`;
    ghost.style.width = `${Math.max(4, ((bgm.recommendedEnd - bgm.recommendedStart) / dur) * 100)}%`;

    const win = $('waveformWindow');
    win.style.left = `${sFrac * 100}%`;
    win.style.width = `${Math.max(4, (eFrac - sFrac) * 100)}%`;

    $('bgmStartLabel').textContent = formatSec(bgm.selectedStart);
    $('bgmEndLabel').textContent = formatSec(bgm.selectedEnd);
    $('bgmWindowLenLabel').textContent = `선택 ${(bgm.selectedEnd - bgm.selectedStart).toFixed(1)}초`;
  }

  function renderSectionPresets(bgm) {
    const row = $('bgmSectionPresets');
    row.innerHTML = '';
    (bgm.sectionPresets || []).forEach((preset, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `section-preset-btn ${idx === 0 ? 'ai-primary' : ''}`;
      btn.textContent = `${idx === 0 ? '✦ ' : ''}${preset.label} (${formatSec(preset.start)})`;
      btn.addEventListener('click', () => {
        bgm.selectedStart = preset.start;
        bgm.selectedEnd = preset.end;
        renderWaveformBarsAndWindow(bgm);
        scheduleBgmWindowSave(bgm.selectedStart, bgm.selectedEnd);
        playBgmWindowFromStart(true);
        showToast(`${preset.label} 적용 (${formatSec(preset.start)} ~ ${formatSec(preset.end)})`);
      });
      row.appendChild(btn);
    });
  }

  function bindWaveformInteractions() {
    const stage = $('waveformStage');
    const leftH = $('wfHandleLeft');
    const rightH = $('wfHandleRight');
    const body = $('wfDragBody');

    function startDrag(mode, ev) {
      if (!state || !state.activeBGM) return;
      ev.preventDefault();
      ev.stopPropagation();
      const target = ev.currentTarget;
      target.setPointerCapture(ev.pointerId);

      const bgm = state.activeBGM;
      const dur = Math.max(5, bgm.duration);
      const rect = stage.getBoundingClientRect();
      const origClientX = ev.clientX;
      const origStart = bgm.selectedStart;
      const origEnd = bgm.selectedEnd;
      const origSpan = origEnd - origStart;
      const minSpan = Math.min(4.0, dur * 0.25);

      const onMove = (moveEv) => {
        const dxSec = ((moveEv.clientX - origClientX) / rect.width) * dur;
        if (mode === 'move') {
          let ns = Math.max(0, Math.min(dur - origSpan, origStart + dxSec));
          bgm.selectedStart = Number(ns.toFixed(1));
          bgm.selectedEnd = Number((ns + origSpan).toFixed(1));
        } else if (mode === 'left') {
          bgm.selectedStart = Number(Math.max(0, Math.min(bgm.selectedEnd - minSpan, origStart + dxSec)).toFixed(1));
        } else if (mode === 'right') {
          bgm.selectedEnd = Number(Math.min(dur, Math.max(bgm.selectedStart + minSpan, origEnd + dxSec)).toFixed(1));
        }
        renderWaveformBarsAndWindow(bgm);
      };

      const onUp = () => {
        target.removeEventListener('pointermove', onMove);
        target.removeEventListener('pointerup', onUp);
        target.removeEventListener('pointercancel', onUp);
        scheduleBgmWindowSave(bgm.selectedStart, bgm.selectedEnd);
        const audioEl = $('bgmPreviewAudio');
        if (!audioEl.paused) audioEl.currentTime = bgm.selectedStart;
      };

      target.addEventListener('pointermove', onMove);
      target.addEventListener('pointerup', onUp);
      target.addEventListener('pointercancel', onUp);
    }

    leftH.addEventListener('pointerdown', (e) => startDrag('left', e));
    rightH.addEventListener('pointerdown', (e) => startDrag('right', e));
    body.addEventListener('pointerdown', (e) => startDrag('move', e));
  }

  function scheduleBgmWindowSave(start, end) {
    if (isStandalone()) {
      localEngine.updateBGMWindow(start, end);
      renderExportCard();
      return;
    }
    clearTimeout(bgmWindowSyncTimer);
    bgmWindowSyncTimer = setTimeout(async () => {
      try {
        await apiJSON('/api/bgm/window', {
          method: 'PUT',
          body: JSON.stringify({ selectedStart: start, selectedEnd: end })
        });
        renderExportCard();
      } catch (e) {
        showToast(e.message);
      }
    }, 160);
  }

  function playBgmWindowFromStart(forcePlay = false) {
    const audioEl = $('bgmPreviewAudio');
    const btn = $('bgmPlayPauseBtn');
    const playhead = $('waveformPlayhead');
    if (!state || !state.activeBGM) return;
    const bgm = state.activeBGM;

    if (!forcePlay && !audioEl.paused) {
      audioEl.pause();
      btn.textContent = '▶';
      cancelAnimationFrame(bgmRafId);
      return;
    }

    audioEl.volume = state.settings ? state.settings.bgmVolume : 0.85;
    audioEl.currentTime = bgm.selectedStart;
    audioEl.play().then(() => {
      btn.textContent = '❚❚';
      playhead.style.display = 'block';
      const tick = () => {
        if (audioEl.paused || !state || !state.activeBGM) return;
        const active = state.activeBGM;
        if (audioEl.currentTime >= active.selectedEnd) {
          audioEl.currentTime = active.selectedStart;
        }
        const pct = Math.max(0, Math.min(100, (audioEl.currentTime / Math.max(1, active.duration)) * 100));
        playhead.style.left = `${pct}%`;
        bgmRafId = requestAnimationFrame(tick);
      };
      cancelAnimationFrame(bgmRafId);
      bgmRafId = requestAnimationFrame(tick);
    }).catch(() => {
      showToast('음원 재생 준비 중입니다. 한 번 더 탭해 주세요.');
    });
  }

  async function selectCuratedCCM(track) {
    showBusy(
      track.isBuiltInRoyaltyFree ? '워십 CCM 파형·구간 분석 중...' : 'CCM 음원 불러오는 중...',
      `${track.title} (${track.artist})`
    );
    try {
      let loaded;
      if (isStandalone()) {
        loaded = await localEngine.selectCuratedCCM(track.id);
        state = localEngine.snapshot();
      } else {
        loaded = await apiJSON('/api/ccm/select-curated', {
          method: 'POST',
          body: JSON.stringify({ trackID: track.id })
        });
        state.activeBGM = loaded;
      }
      renderCCMStudio();
      renderExportCard();
      showToast(`✦ ${loaded.title} · AI 추천 구간 적용 완료!`);
    } catch (e) {
      showToast(e.message);
    } finally {
      hideBusy();
    }
  }

  async function runCCMSearch(rawQuery) {
    const q = (rawQuery || '').trim();
    if (!q) return;

    const isYTUrl = q.includes('youtube.com/') || q.includes('youtu.be/') || q.includes('music.youtube.com/');

    if (!isStandalone() && isYTUrl) {
      showBusy('유튜브 CCM 링크에서 음원 추출 중...', '파형을 분석해 최적 하이라이트 구간을 추천합니다.');
      try {
        const loaded = await apiJSON('/api/ccm/select-youtube', {
          method: 'POST',
          body: JSON.stringify({ url: q })
        });
        state.activeBGM = loaded;
        renderCCMStudio();
        renderExportCard();
        showToast(`✦ ${loaded.title} 로드 및 구간 추천 완료!`);
      } catch (e) {
        showToast(e.message);
      } finally {
        hideBusy();
      }
      return;
    }

    const box = $('ytSearchResults');
    box.innerHTML = `<div class="mini-hint" style="padding:8px 2px;">${isYTUrl ? '유튜브 링크 제목 확인 및 CCM 매칭 중...' : 'CCM 음원 검색 중...'}</div>`;
    try {
      const results = isStandalone()
        ? await localEngine.searchOnlineCCM(q)
        : await apiJSON(`/api/ccm/search?q=${encodeURIComponent(q)}`);

      box.innerHTML = '';
      if (!results.length) {
        box.innerHTML = `<div class="mini-hint" style="padding:8px 2px;">검색 결과가 없습니다. 찬양 제목이나 찬양팀 이름을 입력해 보세요.</div>`;
        return;
      }
      if (results[0] && results[0].resolvedNote) {
        const noteEl = document.createElement('div');
        noteEl.className = 'mini-hint';
        noteEl.style.cssText = 'padding:4px 4px 8px; color:#7dd3fc;';
        noteEl.textContent = `✓ ${results[0].resolvedNote}`;
        box.appendChild(noteEl);
      }

      results.forEach((item) => {
        const row = document.createElement('div');
        row.className = 'ccm-item-row';
        const thumbHtml = item.thumbnailURL
          ? `<img class="ccm-thumb" src="${escapeHtml(item.thumbnailURL)}" alt="" loading="lazy" />`
          : `<div class="ccm-icon-box">🎵</div>`;
        row.innerHTML = `
          ${thumbHtml}
          <div class="ccm-row-info">
            <div class="ccm-row-title">${escapeHtml(item.title)}</div>
            <div class="ccm-row-sub">${escapeHtml(item.channel)} · ${formatSec(item.duration)}</div>
          </div>
          <span class="ccm-match-pill yt">불러오기</span>
        `;
        row.addEventListener('click', async () => {
          showBusy('CCM 음원 로드 및 파형 분석 중...', item.title);
          try {
            let loaded;
            if (isStandalone()) {
              const mood = state.moodSummary ? state.moodSummary.recommendedMood : 'warmGrace';
              loaded = await localEngine.loadRemotePreviewCCM(item, mood, localEngine.getTotalACutDuration());
              state = localEngine.snapshot();
            } else {
              loaded = await apiJSON('/api/ccm/select-youtube', {
                method: 'POST',
                body: JSON.stringify({ url: item.url, title: item.title, artist: item.channel })
              });
              state.activeBGM = loaded;
            }
            renderCCMStudio();
            renderExportCard();
            showToast(`✦ ${loaded.title} · 추천 구간 적용!`);
          } catch (e) {
            showToast(e.message);
          } finally {
            hideBusy();
          }
        });
        box.appendChild(row);
      });
    } catch (e) {
      box.innerHTML = `<div class="mini-hint" style="color:#ff8ea3; padding:8px 2px;">${escapeHtml(e.message)}</div>`;
    }
  }

  // -------------------- EXPORT SUMMARY & RENDERING --------------------
  function renderExportCard() {
    if (!state) return;
    const aCuts = state.clips.filter((c) => c.isACut);
    const totalDur = aCuts.reduce((a, c) => a + Math.max(0.5, c.trimEnd - c.trimStart), 0);
    const s = state.settings;
    const bgm = state.activeBGM;

    const stabText = { off: '끄기', standard: '표준 보정', cinematic: '짐벌 안정화' }[s.stabilization] || '보정';
    const colorText = {
      worshipWarm: '워십 웜골드',
      naturalPro: '클린 프로',
      cinemaTeal: '시네마 틸',
      brightGrace: '브라이트 은혜',
      filmSoft: '필름 소프트',
      original: '원본'
    }[s.colorPreset] || '보정';
    const resTag = isStandalone() ? 'HD (폰 자체)' : 'FHD (맥 엔진)';

    $('exportSummaryGrid').innerHTML = `
      <div class="exp-stat">
        <div class="exp-stat-k">선택된 A컷 · 길이</div>
        <div class="exp-stat-v">${aCuts.length}컷 · 약 ${totalDur.toFixed(1)}초</div>
      </div>
      <div class="exp-stat">
        <div class="exp-stat-k">화면 비율 · 화질</div>
        <div class="exp-stat-v">${s.aspectRatio === '9:16' ? '세로 9:16' : '가로 16:9'} · ${resTag}</div>
      </div>
      <div class="exp-stat">
        <div class="exp-stat-k">보정 · 안정화</div>
        <div class="exp-stat-v">${colorText} · ${stabText}</div>
      </div>
      <div class="exp-stat">
        <div class="exp-stat-k">CCM 배경음악</div>
        <div class="exp-stat-v">${bgm ? `${escapeHtml(bgm.title.slice(0, 12))} (${formatSec(bgm.selectedStart)}~)` : '미선택 (현장음)'}</div>
      </div>
    `;

    if (state.exportJob && state.exportJob.state === 'completed') {
      showCompletedExport(state.exportJob);
    }
  }

  async function startProExport() {
    if (!state || !state.clips.some((c) => c.isACut)) {
      showToast('먼저 영상을 불러오고 A컷을 선택해 주세요.');
      return;
    }

    $('exportProgressBox').style.display = 'block';
    $('exportCompleteBox').style.display = 'none';
    $('startExportBtn').disabled = true;

    if (isStandalone()) {
      try {
        localEngine.updateSettings(state.settings);
        const job = await localEngine.renderProVideoOnDevice((prog, msg) => {
          const pct = Math.round(prog * 100);
          $('exportStageMsg').textContent = msg;
          $('exportPctLabel').textContent = `${pct}%`;
          $('exportProgressBar').style.width = `${pct}%`;
        });
        state = localEngine.snapshot();
        $('exportProgressBox').style.display = 'none';
        $('startExportBtn').disabled = false;
        showCompletedExport(job);
        showToast('🎬 폰에서 프로 편집 영상이 완성되었습니다!');
      } catch (e) {
        $('exportProgressBox').style.display = 'none';
        $('startExportBtn').disabled = false;
        showToast('렌더링 오류: ' + e.message);
      }
      return;
    }

    try {
      await apiJSON('/api/settings', { method: 'PUT', body: JSON.stringify(state.settings) });
      const job = await apiJSON('/api/export', { method: 'POST' });
      pollExportJob(job.jobID);
    } catch (e) {
      $('startExportBtn').disabled = false;
      showToast(e.message);
    }
  }

  function pollExportJob() {
    clearInterval(exportPollTimer);
    exportPollTimer = setInterval(async () => {
      try {
        const job = await apiJSON('/api/export/status');
        const pct = Math.round((job.progress || 0) * 100);
        $('exportStageMsg').textContent = job.stageMessage || '렌더링 중...';
        $('exportPctLabel').textContent = `${pct}%`;
        $('exportProgressBar').style.width = `${pct}%`;

        if (job.state === 'completed') {
          clearInterval(exportPollTimer);
          $('startExportBtn').disabled = false;
          $('exportProgressBox').style.display = 'none';
          state.exportJob = job;
          showCompletedExport(job);
          showToast('🎬 프로 편집 영상이 완성되었습니다!');
        } else if (job.state === 'failed') {
          clearInterval(exportPollTimer);
          $('startExportBtn').disabled = false;
          $('exportProgressBox').style.display = 'none';
          showToast('렌더링 실패: ' + (job.errorMessage || '오류'));
        }
      } catch {}
    }, 500);
  }

  function showCompletedExport(job) {
    if (!job || !job.outputURL) return;
    $('exportCompleteBox').style.display = 'flex';
    const video = $('finalExportVideo');
    if (video.dataset.url !== job.outputURL) {
      video.dataset.url = job.outputURL;
      video.src = job.outputURL;
    }
    const mb = ((job.fileSizeBytes || 0) / 1048576).toFixed(1);
    const engineTag = isStandalone() ? '폰 자체 완성' : 'Apple Silicon H.264/AAC';
    $('exportCompleteMeta').textContent =
      `${job.outputFilename} · ${mb} MB · ${(job.durationSeconds || 0).toFixed(1)}초 (${engineTag})`;

    const dl = $('directDownloadLink');
    dl.href = isStandalone() ? job.outputURL : `${job.outputURL}?download=1`;
    dl.download = job.outputFilename || 'LuminaCut_Pro.mp4';
  }

  async function handleShareOrSaveVideo() {
    const job = state && state.exportJob;
    if (!job || !job.outputURL) return;

    if (navigator.canShare) {
      showBusy('사진첩 저장 준비 중...', '완성 영상을 모바일 공유 시트로 전달합니다.');
      try {
        const blob = job.blob || (await (await fetch(job.outputURL)).blob());
        const mime = blob.type || 'video/mp4';
        const file = new File([blob], job.outputFilename || 'LuminaCut_Pro.mp4', { type: mime });
        if (navigator.canShare({ files: [file] })) {
          hideBusy();
          await navigator.share({ files: [file], title: 'LuminaCut 완성 영상' });
          return;
        }
      } catch (err) {
        hideBusy();
        if (err && err.name === 'AbortError') return;
      } finally {
        hideBusy();
      }
    }

    $('directDownloadLink').click();
    showToast('영상 다운로드를 시작했습니다.');
  }

  // ========================================================================
  // Event Binding & Boot
  // ========================================================================

  function bindAllEvents() {
    document.querySelectorAll('.tab-item').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Engine Mode Toggle Pill (Switch between Phone Standalone & Mac Boost anytime!)
    $('engineModeToggleBtn').addEventListener('click', async () => {
      if (isStandalone()) {
        if (!macAvailable) {
          showToast('현재 맥 연결이 없어 폰 단독 자체 AI 엔진으로 동작 중입니다.');
          return;
        }
        engineMode = 'mac';
        updateEngineBadgeUI();
        await refreshState();
        showToast('💻 맥 Apple Silicon 엔진 모드로 전환했습니다.');
      } else {
        engineMode = 'standalone';
        state = localEngine.snapshot();
        updateEngineBadgeUI();
        renderAll();
        showToast('📱 100% 폰 단독 모드(오프라인 가능)로 전환했습니다.');
      }
    });

    $('installPwaBtn').addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      $('installPwaBtn').style.display = 'none';
    });

    $('videoFileInput').addEventListener('change', (e) => handleVideoFilesSelected(e.target.files));

    $('loadDemoBtn').addEventListener('click', async () => {
      showBusy('샘플 예배·교제 영상 생성 중...', '흔들리는 핸드헬드 컷 + B컷 포함 4개 클립');
      try {
        if (isStandalone()) {
          state = await localEngine.loadDemoVideos((msg) => { $('busySub').textContent = msg; });
        } else {
          state = await apiJSON('/api/demo', { method: 'POST' });
        }
        renderAll();
        showToast('샘플 영상 4개가 준비되었습니다! AI 선별을 눌러보세요.');
      } catch (e) {
        showToast(e.message);
      } finally {
        hideBusy();
      }
    });

    $('clearAllBtn').addEventListener('click', async () => {
      try {
        if (isStandalone()) {
          state = localEngine.clearAllClips();
        } else {
          state = await apiJSON('/api/clips', { method: 'DELETE' });
        }
        activePreviewClipId = null;
        renderAll();
        showToast('영상 목록을 비웠습니다.');
      } catch (e) {
        showToast(e.message);
      }
    });

    const triggerAnalyze = async () => {
      if (!state || !state.clips.length) {
        showToast('먼저 영상을 선택해 주세요.');
        return;
      }
      showBusy(
        'AI A컷 선별 & 구간 다듬기 중...',
        isStandalone()
          ? '폰 내부 AI 엔진으로 선명도·흔들림·노출을 분석하고 있습니다.'
          : 'Apple Silicon Vision으로 선명도·흔들림·노출을 분석하고 있습니다.'
      );
      try {
        if (isStandalone()) {
          state = await localEngine.runAIAnalysis((_, msg) => { $('busySub').textContent = msg; });
        } else {
          state = await apiJSON('/api/analyze', { method: 'POST' });
        }
        renderAll();
        switchTab('curate');
        showToast('✦ AI A컷 선별 및 시작·끝점 정리 완료!');
      } catch (e) {
        showToast(e.message);
      } finally {
        hideBusy();
      }
    };
    $('runAnalyzeBtn').addEventListener('click', triggerAnalyze);
    $('reAnalyzeBtn').addEventListener('click', triggerAnalyze);

    $('goToProEditBtn').addEventListener('click', () => switchTab('edit'));
    $('goToCcmBtn').addEventListener('click', () => switchTab('ccm'));

    ['ratio9x16Btn', 'ratio16x9Btn'].forEach((id) => {
      $(id).addEventListener('click', (e) => {
        if (!state) return;
        state.settings.aspectRatio = e.currentTarget.dataset.ratio;
        $('stageGpuPreviewImg').style.display = 'none';
        $('stagePreviewVideo').style.display = 'block';
        renderProEditControls();
        scheduleSettingsSave();
      });
    });

    ['frameFillBtn', 'frameGlassBtn'].forEach((id) => {
      $(id).addEventListener('click', (e) => {
        if (!state) return;
        state.settings.framingMode = e.currentTarget.dataset.framing;
        renderProEditControls();
        scheduleSettingsSave();
      });
    });

    $('compareBeforeAfterBtn').addEventListener('click', () => {
      compareOriginalMode = !compareOriginalMode;
      $('compareBeforeAfterBtn').classList.toggle('active-toggle', compareOriginalMode);
      $('compareBeforeAfterBtn').textContent = compareOriginalMode ? '보정 보기' : '원본 비교';
      $('stageGpuPreviewImg').style.display = 'none';
      $('stagePreviewVideo').style.display = 'block';
      applyLiveStageVisuals();
    });

    $('stagePlayToggleBtn').addEventListener('click', () => {
      const v = $('stagePreviewVideo');
      $('stageGpuPreviewImg').style.display = 'none';
      v.style.display = 'block';
      if (v.paused) {
        v.play().catch(() => {});
        $('stagePlayToggleBtn').textContent = '❚❚';
      } else {
        v.pause();
        $('stagePlayToggleBtn').textContent = '▶';
      }
    });

    $('refreshGpuFrameBtn').addEventListener('click', async () => {
      if (!activePreviewClipId || !state) return;
      const v = $('stagePreviewVideo');
      const img = $('stageGpuPreviewImg');

      if (isStandalone()) {
        v.pause();
        $('stagePlayToggleBtn').textContent = '▶';
        const outW = state.settings.aspectRatio === '9:16' ? 540 : 960;
        const outH = state.settings.aspectRatio === '9:16' ? 960 : 540;
        const c = document.createElement('canvas');
        c.width = outW;
        c.height = outH;
        const ctx = c.getContext('2d');
        const tempSettings = compareOriginalMode
          ? { ...state.settings, colorPreset: 'original', exposure: 0, contrast: 1, saturation: 1, warmth: 0, vignette: 0 }
          : state.settings;
        localEngine.drawGradedVideoFrame(ctx, v, outW, outH, tempSettings, { x: 0, y: 0 }, 1.0);
        img.src = c.toDataURL('image/jpeg', 0.88);
        v.style.display = 'none';
        img.style.display = 'block';
        showToast('실제 캔버스 GPU 보정 프레임을 표시했습니다.');
        return;
      }

      showBusy('CoreImage GPU 실제 색보정 렌더링...', '맥 그래픽 엔진으로 보정 프레임을 생성합니다.');
      try {
        await apiJSON('/api/settings', { method: 'PUT', body: JSON.stringify(state.settings) });
        v.pause();
        $('stagePlayToggleBtn').textContent = '▶';
        img.src = `/api/preview-frame/${activePreviewClipId}?t=${(v.currentTime || 0).toFixed(2)}&graded=${compareOriginalMode ? 0 : 1}&_=${Date.now()}`;
        img.onload = () => {
          v.style.display = 'none';
          img.style.display = 'block';
          hideBusy();
          showToast('실제 CoreImage GPU 색보정 결과를 표시했습니다.');
        };
        img.onerror = () => { hideBusy(); showToast('미리보기 생성 실패'); };
      } catch (e) {
        hideBusy();
        showToast(e.message);
      }
    });

    document.querySelectorAll('#stabSelector .choice-glass-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!state) return;
        state.settings.stabilization = btn.dataset.stab;
        renderProEditControls();
        scheduleSettingsSave();
      });
    });

    document.querySelectorAll('#colorPresetStrip .preset-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!state) return;
        state.settings.colorPreset = btn.dataset.preset;
        $('stageGpuPreviewImg').style.display = 'none';
        $('stagePreviewVideo').style.display = 'block';
        renderProEditControls();
        scheduleSettingsSave();
      });
    });

    $('resetColorBtn').addEventListener('click', () => {
      if (!state) return;
      state.settings.colorPreset = 'worshipWarm';
      state.settings.exposure = 0.08;
      state.settings.contrast = 1.06;
      state.settings.saturation = 1.08;
      state.settings.warmth = 0.12;
      state.settings.vignette = 0.22;
      renderProEditControls();
      scheduleSettingsSave();
      showToast('워십 프로 기본 색보정으로 초기화했습니다.');
    });

    const bindSlider = (elId, key) => {
      $(elId).addEventListener('input', (e) => {
        if (!state) return;
        state.settings[key] = parseFloat(e.target.value);
        $('stageGpuPreviewImg').style.display = 'none';
        $('stagePreviewVideo').style.display = 'block';
        renderProEditControls();
        scheduleSettingsSave();
      });
    };
    bindSlider('sliderExposure', 'exposure');
    bindSlider('sliderContrast', 'contrast');
    bindSlider('sliderSaturation', 'saturation');
    bindSlider('sliderWarmth', 'warmth');
    bindSlider('sliderVignette', 'vignette');
    bindSlider('sliderTransDur', 'transitionDuration');
    bindSlider('sliderBgmVol', 'bgmVolume');
    bindSlider('sliderOrigVol', 'originalAudioVolume');

    $('sliderBgmVol').addEventListener('input', (e) => {
      $('bgmPreviewAudio').volume = parseFloat(e.target.value);
    });

    document.querySelectorAll('#transSelector .choice-glass-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!state) return;
        state.settings.transitionStyle = btn.dataset.trans;
        renderProEditControls();
        scheduleSettingsSave();
      });
    });

    $('ccmSearchBtn').addEventListener('click', () => runCCMSearch($('ccmSearchInput').value));
    $('ccmSearchInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runCCMSearch($('ccmSearchInput').value);
      }
    });
    document.querySelectorAll('#quickCcmTags .tag-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        $('ccmSearchInput').value = chip.dataset.q;
        runCCMSearch(chip.dataset.q);
      });
    });

    $('customAudioInput').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      showBusy('내 CCM 음원 파형 분석 중...', file.name);
      try {
        let loaded;
        if (isStandalone()) {
          loaded = await localEngine.addCustomAudioFile(file);
          state = localEngine.snapshot();
        } else {
          loaded = await uploadFileRaw('/api/bgm/upload', file);
          state.activeBGM = loaded;
        }
        renderCCMStudio();
        renderExportCard();
        showToast(`✦ ${loaded.title} · AI 구간 추천 완료!`);
      } catch (err) {
        showToast(err.message);
      } finally {
        hideBusy();
        e.target.value = '';
      }
    });

    bindWaveformInteractions();
    $('bgmPlayPauseBtn').addEventListener('click', () => playBgmWindowFromStart(false));
    $('startExportBtn').addEventListener('click', startProExport);
    $('shareSaveVideoBtn').addEventListener('click', handleShareOrSaveVideo);
    if ($('openDirectEditStageBtn')) $('openDirectEditStageBtn').addEventListener('click', openMobileDirectEditor);
    if ($('openDirectEditExportBtn')) $('openDirectEditExportBtn').addEventListener('click', openMobileDirectEditor);
    bindPublishEvents();
  }

  // ========================================================================
  // DIRECT TIMELINE & VIEWER EDITOR (Mini NLE for fine-tuning after Pro Edit)
  // ========================================================================

  function openMobileDirectEditor() {
    if (!window.LuminaTimelineEditor) return;
    if (!state || !state.clips.some((c) => c.isACut)) {
      showToast('먼저 영상을 불러오고 A컷을 선택해 주세요.');
      return;
    }

    // Pause background preview elements cleanly
    const stVid = $('stagePreviewVideo');
    if (stVid && !stVid.paused) stVid.pause();
    const bgmAud = $('bgmPreviewAudio');
    if (bgmAud && !bgmAud.paused) bgmAud.pause();

    // DOM-mounted micro compositor host so iOS Safari decodes real <video> frames
    const nleHost = document.createElement('div');
    nleHost.style.cssText = 'position:fixed;top:0;left:0;width:2px;height:2px;opacity:0.01;pointer-events:none;overflow:hidden;z-index:-1;';
    document.body.appendChild(nleHost);

    const videoCache = new Map();
    const thumbCache = new Map();

    const getOrderedACuts = () => {
      const list = (state.clips || [])
        .filter((c) => c.isACut)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      let cursor = 0;
      return list.map((c) => {
        const dur = Math.max(0.5, (c.trimEnd || c.duration || 3) - (c.trimStart || 0));
        const obj = {
          raw: c,
          id: c.id,
          label: c.filename || '클립',
          thumbUrl: getClipThumbSrc(c),
          effectiveDuration: dur,
          timelineStart: cursor,
          canTrimRange: true,
          trimStart: Number(c.trimStart || 0),
          trimEnd: Number(c.trimEnd || c.duration || 3),
          maxDuration: Number(c.duration || 4),
          customCaption: c.customCaption || '',
          captionPos: c.captionPos || (state.settings && state.settings.captionPos) || 'bottom'
        };
        cursor += dur;
        return obj;
      });
    };

    const ensureVideo = (clipObj) => {
      let v = videoCache.get(clipObj.id);
      if (v) return v;
      v = document.createElement('video');
      v.muted = true;
      v.playsInline = true;
      v.setAttribute('playsinline', '');
      v.setAttribute('webkit-playsinline', '');
      v.preload = 'auto';
      v.src = getClipVideoSrc(clipObj.raw);
      const triggerRedraw = () => {
        if (window.LuminaTimelineEditor && window.LuminaTimelineEditor.redraw) {
          window.LuminaTimelineEditor.redraw();
        }
      };
      v.addEventListener('loadeddata', triggerRedraw);
      v.addEventListener('seeked', triggerRedraw);
      nleHost.appendChild(v);
      videoCache.set(clipObj.id, v);
      return v;
    };

    const ensureThumbImg = (clipObj) => {
      if (thumbCache.has(clipObj.id)) return thumbCache.get(clipObj.id);
      const img = new Image();
      img.src = clipObj.thumbUrl || '';
      img.onload = () => {
        if (window.LuminaTimelineEditor && window.LuminaTimelineEditor.redraw) {
          window.LuminaTimelineEditor.redraw();
        }
      };
      thumbCache.set(clipObj.id, img);
      return img;
    };

    const initialClips = getOrderedACuts();
    if (initialClips[0]) {
      ensureVideo(initialClips[0]);
      ensureThumbImg(initialClips[0]);
    }

    const pauseAllVideos = () => {
      for (const v of videoCache.values()) {
        if (!v.paused) {
          try { v.pause(); } catch (_) {}
        }
      }
    };

    window.LuminaTimelineEditor.open({
      title: '✂️ LuminaCut 직접 수정 · 타임라인 에디터',
      getCanvasSize: () => (state.settings.aspectRatio === '9:16' ? { w: 540, h: 960 } : { w: 960, h: 540 }),
      getTotalDuration: () => {
        const list = getOrderedACuts();
        return list.reduce((a, c) => a + c.effectiveDuration, 0);
      },
      getClips: () => getOrderedACuts(),
      getSettings: () => {
        const s = state.settings;
        const bgm = state.activeBGM;
        return {
          fxStyle: s.fxStyle || 'none',
          fxIntensity: s.fxIntensity != null ? s.fxIntensity : 0.55,
          transitionDuration: s.transitionDuration != null ? s.transitionDuration : 0.45,
          exposure: s.exposure != null ? s.exposure : 0.08,
          saturation: s.saturation != null ? s.saturation : 1.08,
          bgmVolume: s.bgmVolume != null ? s.bgmVolume : 0.82,
          originalAudioVolume: s.originalAudioVolume != null ? s.originalAudioVolume : 0.28,
          supportsOriginalAudio: true,
          bgmFadeIn: s.bgmFadeIn != null ? s.bgmFadeIn : 1.2,
          bgmFadeOut: s.bgmFadeOut != null ? s.bgmFadeOut : 1.8,
          bgmStart: bgm ? bgm.selectedStart : 0,
          bgmDuration: bgm ? bgm.duration : 0,
          bgmTitle: bgm ? bgm.title : '원본 현장음',
          bgmAudioSrc: bgm ? getAudioSrc(bgm) : '',
          captionPos: s.captionPos || 'bottom'
        };
      },
      renderFrame: (ctx, timeSec, isPlayingNow) => {
        const W = ctx.canvas.width;
        const H = ctx.canvas.height;
        const list = getOrderedACuts();
        if (!list.length) {
          ctx.fillStyle = '#050811';
          ctx.fillRect(0, 0, W, H);
          return;
        }
        let active = list[list.length - 1];
        for (const c of list) {
          if (timeSec >= c.timelineStart && timeSec <= c.timelineStart + c.effectiveDuration) {
            active = c;
            break;
          }
        }
        const localT = Math.max(0, timeSec - active.timelineStart);
        const targetT = Math.min(Math.max(0, active.trimEnd - 0.02), active.trimStart + localT);

        for (const [id, vid] of videoCache.entries()) {
          if (id !== active.id && !vid.paused) {
            try { vid.pause(); } catch (_) {}
          }
        }

        const v = ensureVideo(active);
        const origVol = Math.max(0, Math.min(1, Number(state.settings.originalAudioVolume ?? 0.25)));
        if (isPlayingNow) {
          v.muted = origVol <= 0.02;
          v.volume = origVol;
          if (v.readyState >= 1 && Math.abs((v.currentTime || 0) - targetT) > 0.34) {
            try { v.currentTime = targetT; } catch (_) {}
          }
          if (v.paused) v.play().catch(() => {});
        } else {
          if (!v.paused) { try { v.pause(); } catch (_) {} }
          if (v.readyState >= 1 && Math.abs((v.currentTime || 0) - targetT) > 0.06) {
            try { v.currentTime = targetT; } catch (_) {}
          }
        }

        if (v.readyState >= 2) {
          localEngine.drawGradedVideoFrame(ctx, v, W, H, state.settings, { x: 0, y: 0 }, 1.0, active.raw, timeSec);
        } else {
          ctx.fillStyle = '#050811';
          ctx.fillRect(0, 0, W, H);
          const thumb = ensureThumbImg(active);
          if (thumb && thumb.complete && thumb.naturalWidth > 0) {
            const sc = Math.max(W / thumb.naturalWidth, H / thumb.naturalHeight);
            const dw = thumb.naturalWidth * sc;
            const dh = thumb.naturalHeight * sc;
            ctx.save();
            ctx.filter = localEngine.buildCanvasColorFilter(state.settings);
            ctx.drawImage(thumb, (W - dw) / 2, (H - dh) / 2, dw, dh);
            ctx.restore();
          }
          window.LuminaTimelineEditor.drawVisualFXAndCaption(
            ctx, W, H, state.settings.fxStyle || 'none', state.settings.fxIntensity ?? 0.55,
            active.customCaption, active.captionPos, timeSec
          );
        }
      },
      onPauseVideos: pauseAllVideos,
      updateClip: (clipId, patch) => {
        if (isStandalone()) {
          localEngine.patchClip(clipId, patch);
          state = localEngine.snapshot();
        } else {
          const target = state.clips.find((c) => c.id === clipId);
          if (target) Object.assign(target, patch);
          if (typeof patch.trimStart === 'number' || typeof patch.trimEnd === 'number') {
            apiJSON(`/api/clips/${clipId}`, { method: 'PATCH', body: JSON.stringify(patch) }).catch(() => {});
          }
        }
      },
      moveClip: (clipId, delta) => {
        if (isStandalone()) {
          state = localEngine.moveClipOrder(clipId, delta);
        } else {
          const aCuts = state.clips.filter((c) => c.isACut).sort((a, b) => a.sortOrder - b.sortOrder);
          const idx = aCuts.findIndex((c) => c.id === clipId);
          const dest = idx + delta;
          if (idx >= 0 && dest >= 0 && dest < aCuts.length) {
            const tmp = aCuts[idx].sortOrder;
            aCuts[idx].sortOrder = aCuts[dest].sortOrder;
            aCuts[dest].sortOrder = tmp;
          }
        }
      },
      removeClip: (clipId) => {
        if (isStandalone()) {
          localEngine.patchClip(clipId, { isACut: false });
          state = localEngine.snapshot();
        } else {
          const target = state.clips.find((c) => c.id === clipId);
          if (target) target.isACut = false;
          apiJSON(`/api/clips/${clipId}`, { method: 'PATCH', body: JSON.stringify({ isACut: false }) }).catch(() => {});
        }
      },
      updateSettings: (patch) => {
        const sPatch = { ...patch };
        if (typeof sPatch.bgmStart === 'number' && state.activeBGM) {
          const newStart = sPatch.bgmStart;
          const span = Math.max(4, (state.activeBGM.selectedEnd || 15) - (state.activeBGM.selectedStart || 0));
          const newEnd = Math.min(state.activeBGM.duration || 30, newStart + span);
          state.activeBGM.selectedStart = Number(newStart.toFixed(1));
          state.activeBGM.selectedEnd = Number(newEnd.toFixed(1));
          scheduleBgmWindowSave(state.activeBGM.selectedStart, state.activeBGM.selectedEnd);
          delete sPatch.bgmStart;
        }
        Object.assign(state.settings, sPatch);
        if (isStandalone()) {
          localEngine.updateSettings(state.settings);
          state = localEngine.snapshot();
        } else {
          scheduleSettingsSave();
        }
      },
      onClose: () => {
        pauseAllVideos();
        for (const v of videoCache.values()) {
          try {
            v.removeAttribute('src');
            v.load();
          } catch (_) {}
        }
        videoCache.clear();
        if (nleHost.parentNode) nleHost.parentNode.removeChild(nleHost);
        if (isStandalone()) state = localEngine.snapshot();
        renderAll();
        showToast('✓ 타임라인 수정사항이 적용되었습니다! MP4 저장으로 반영하세요.');
      },
      onExportNow: () => {
        switchTab('ccm');
        startProExport();
      }
    });
  }

  // ========================================================================
  // TAB 5: SNS ACCOUNT LINKING, AI CAPTION, CONFIRM MODAL & AUTO-PUBLISH
  // ========================================================================

  function ensureDraftObject() {
    if (!state) return null;
    if (!state.publishDraft) {
      state.publishDraft = localEngine.generateSmartDraft();
    }
    return state.publishDraft;
  }

  function renderPublishPanel() {
    if (!state) return;
    const social = state.socialAccounts || {
      youtube: { isConnected: false },
      instagram: { isConnected: false },
      youtubeRedirectURI: '',
      instagramRedirectURI: ''
    };
    const draft = ensureDraftObject();

    const modeHint = $('socialEngineModeHint');
    if (modeHint) {
      modeHint.textContent = isStandalone()
        ? '폰 단독 토큰 연동 · 앱 직접 공유 지원'
        : '맥 엔진 OAuth 2.0 · Resumable 자동 업로드';
    }

    // Hide/show OAuth Client ID/Secret sections depending on mode
    $('ytOAuthFields').style.display = isStandalone() ? 'none' : 'flex';
    $('igOAuthFields').style.display = isStandalone() ? 'none' : 'flex';

    // YouTube account card
    const yt = social.youtube || {};
    const ytBadge = $('ytStatusBadge');
    ytBadge.textContent = yt.isConnected ? '✓ 연동됨' : '미연결';
    ytBadge.classList.toggle('connected', Boolean(yt.isConnected));
    $('ytAccountDetail').textContent = yt.isConnected
      ? `${yt.accountName || 'YouTube 채널'} ${yt.accountHandle ? `(${yt.accountHandle})` : ''} · 자동 업로드 준비 완료`
      : '채널을 연결하면 Shorts/영상을 자동 업로드합니다.';
    $('toggleYtSetupBtn').textContent = yt.isConnected ? '설정' : '연동';
    $('disconnectYtBtn').style.display = yt.isConnected ? 'inline-block' : 'none';
    $('ytRedirectCode').textContent = social.youtubeRedirectURI || 'http://127.0.0.1:8765/api/social/youtube/callback';

    // Instagram account card
    const ig = social.instagram || {};
    const igBadge = $('igStatusBadge');
    igBadge.textContent = ig.isConnected ? '✓ 연동됨' : '미연결';
    igBadge.classList.toggle('connected', Boolean(ig.isConnected));
    $('igAccountDetail').textContent = ig.isConnected
      ? `${ig.accountHandle || ig.accountName || 'Instagram'} · Reels 자동 게시 준비 완료`
      : '프로페셔널(크리에이터/비즈니스) 계정에 릴스를 자동 게시합니다.';
    $('toggleIgSetupBtn').textContent = ig.isConnected ? '설정' : '연동';
    $('disconnectIgBtn').style.display = ig.isConnected ? 'inline-block' : 'none';
    $('igRedirectCode').textContent = social.instagramRedirectURI || 'http://127.0.0.1:8765/api/social/instagram/callback';

    // Platform toggle buttons
    $('togglePubYouTubeBtn').classList.toggle('active', Boolean(draft.uploadToYouTube));
    $('togglePubInstagramBtn').classList.toggle('active', Boolean(draft.uploadToInstagram));
    $('pubYtSubLabel').textContent = state.settings.aspectRatio === '9:16'
      ? '세로 9:16 · YouTube Shorts 자동'
      : '가로 16:9 · 일반 YouTube 영상';
    $('pubIgSubLabel').textContent = draft.instagramShareToFeed ? '릴스 + 피드 동시 게시' : '릴스 탭에만 게시';

    // Sync inputs only when not actively focused so typing is silky smooth
    if (document.activeElement !== $('pubTitleInput')) $('pubTitleInput').value = draft.title || '';
    if (document.activeElement !== $('pubCaptionInput')) $('pubCaptionInput').value = draft.caption || '';
    if (document.activeElement !== $('pubHashtagsInput')) $('pubHashtagsInput').value = draft.hashtags || '';
    $('pubPrivacySelect').value = draft.youtubePrivacy || 'unlisted';
    $('pubShareToFeedCheck').checked = draft.instagramShareToFeed !== false;

    if (state.publishJob && state.publishJob.state && state.publishJob.state !== 'idle') {
      renderPublishJobProgress(state.publishJob);
    }
  }

  function scheduleDraftSave() {
    if (!state || !state.publishDraft) return;
    if (isStandalone()) {
      localEngine.publishDraft = { ...state.publishDraft };
      return;
    }
    clearTimeout(draftSyncTimer);
    draftSyncTimer = setTimeout(async () => {
      try {
        await apiJSON('/api/social/draft', {
          method: 'PUT',
          body: JSON.stringify(state.publishDraft)
        });
      } catch {}
    }, 220);
  }

  function openConfirmPublishModal() {
    if (!state || !state.clips.some((c) => c.isACut)) {
      showToast('먼저 영상을 불러오고 A컷을 선별해 주세요.');
      return;
    }
    const draft = ensureDraftObject();
    if (!draft.uploadToYouTube && !draft.uploadToInstagram) {
      showToast('YouTube 또는 Instagram 중 최소 1개 플랫폼을 선택해 주세요.');
      return;
    }

    const social = state.socialAccounts || { youtube: {}, instagram: {} };
    const aCuts = state.clips.filter((c) => c.isACut);
    const totalDur = aCuts.reduce((a, c) => a + Math.max(0.5, c.trimEnd - c.trimStart), 0);
    const privMap = { unlisted: '일부 공개', public: '전체 공개', private: '비공개' };

    const targets = [];
    const warnings = [];
    if (draft.uploadToYouTube) {
      if (social.youtube && social.youtube.isConnected) {
        targets.push(`▶ YouTube (${social.youtube.accountName || '연동 채널'} · ${privMap[draft.youtubePrivacy] || '일부 공개'})`);
      } else {
        targets.push('▶ YouTube (미연결)');
        warnings.push('• YouTube 계정이 아직 연결되지 않았습니다.');
      }
    }
    if (draft.uploadToInstagram) {
      if (social.instagram && social.instagram.isConnected) {
        targets.push(`◎ Instagram (${social.instagram.accountHandle || social.instagram.accountName} · Reels)`);
      } else {
        targets.push('◎ Instagram (미연결)');
        warnings.push('• Instagram 계정이 아직 연결되지 않았습니다.');
      }
    }

    const bgmLabel = state.activeBGM ? `${state.activeBGM.title} (${formatSec(state.activeBGM.selectedStart)}~)` : '원본 현장음';
    const fullCaption = [draft.caption, draft.hashtags].filter(Boolean).join('\n\n');

    $('confirmSummaryBox').innerHTML = `
      <div class="confirm-row"><span>업로드 영상</span><span>${aCuts.length}컷 · 약 ${totalDur.toFixed(1)}초 (${state.settings.aspectRatio})</span></div>
      <div class="confirm-row"><span>CCM 배경음악</span><span>${escapeHtml(bgmLabel)}</span></div>
      <div class="confirm-row"><span>대상 계정</span><span>${targets.map(escapeHtml).join('<br/>')}</span></div>
      <div class="confirm-row"><span>제목</span><span>${escapeHtml(draft.title || '(제목 없음)')}</span></div>
      <div class="confirm-caption-preview">${escapeHtml(fullCaption || '(설명 없음)')}</div>
    `;

    const warnBox = $('confirmWarningBox');
    const execBtn = $('executeConfirmedPublishBtn');
    if (warnings.length) {
      warnBox.style.display = 'block';
      warnBox.innerHTML = `${warnings.join('<br/>')}<br/>위 SNS 연동 카드에서 계정을 먼저 연결하거나, 아래 <b>앱으로 바로 공유</b> 버튼을 사용해 주세요.`;
      execBtn.disabled = true;
      execBtn.style.opacity = '0.5';
    } else {
      warnBox.style.display = 'none';
      execBtn.disabled = false;
      execBtn.style.opacity = '1';
    }

    $('confirmPublishModal').style.display = 'grid';
  }

  async function executeConfirmedPublish() {
    $('confirmPublishModal').style.display = 'none';
    const draft = ensureDraftObject();
    $('publishStatusPanel').style.display = 'flex';
    $('openConfirmPublishBtn').disabled = true;

    if (isStandalone()) {
      try {
        const job = await localEngine.confirmAndPublishStandalone(draft, (uJob) => {
          state.publishJob = uJob;
          renderPublishJobProgress(uJob);
        });
        state = localEngine.snapshot();
        renderPublishJobProgress(job);
        showToast(job.stageMessage);
      } catch (err) {
        showToast(err.message);
      } finally {
        $('openConfirmPublishBtn').disabled = false;
      }
      return;
    }

    try {
      await apiJSON('/api/settings', { method: 'PUT', body: JSON.stringify(state.settings) });
      const job = await apiJSON('/api/social/publish', {
        method: 'POST',
        body: JSON.stringify({ confirmed: true, draft })
      });
      state.publishJob = job;
      renderPublishJobProgress(job);
      pollPublishStatus();
    } catch (err) {
      $('openConfirmPublishBtn').disabled = false;
      showToast(err.message);
    }
  }

  function pollPublishStatus() {
    clearInterval(publishPollTimer);
    publishPollTimer = setInterval(async () => {
      try {
        const job = await apiJSON('/api/social/publish/status');
        state.publishJob = job;
        renderPublishJobProgress(job);
        if (['completed', 'partial', 'failed'].includes(job.state)) {
          clearInterval(publishPollTimer);
          $('openConfirmPublishBtn').disabled = false;
          showToast(job.stageMessage || '업로드 작업이 종료되었습니다.');
        }
      } catch {}
    }, 800);
  }

  function renderPublishJobProgress(job) {
    if (!job || job.state === 'idle') return;
    $('publishStatusPanel').style.display = 'flex';
    $('publishOverallMsg').textContent = job.stageMessage || '처리 중...';

    const renderPlat = (plat, cardId, msgId, pctId, barId, linkId, errId) => {
      const card = $(cardId);
      if (!plat || !plat.enabled) {
        card.style.display = 'none';
        return;
      }
      card.style.display = 'block';
      $(msgId).textContent = plat.message || plat.state;
      const pct = Math.round((plat.progress || 0) * 100);
      $(pctId).textContent = `${pct}%`;
      $(barId).style.width = `${pct}%`;

      const link = $(linkId);
      if (plat.publishedURL) {
        link.href = plat.publishedURL;
        link.style.display = 'inline-flex';
      } else {
        link.style.display = 'none';
      }

      const errEl = $(errId);
      if (plat.errorMessage) {
        errEl.textContent = plat.errorMessage;
        errEl.style.display = 'block';
      } else {
        errEl.style.display = 'none';
      }
    };

    renderPlat(job.youtube, 'ytPubProgressCard', 'ytPubMsg', 'ytPubPct', 'ytPubBar', 'ytPubLink', 'ytPubErr');
    renderPlat(job.instagram, 'igPubProgressCard', 'igPubMsg', 'igPubPct', 'igPubBar', 'igPubLink', 'igPubErr');
  }

  async function handleQuickNativeShareWithCaption() {
    const draft = ensureDraftObject();
    const shareText = [draft.title, draft.caption, draft.hashtags].filter(Boolean).join('\n\n');
    try {
      if (navigator.clipboard && shareText) {
        await navigator.clipboard.writeText(shareText);
      }
    } catch {}

    // If video isn't rendered yet, render first!
    let expJob = state && state.exportJob && state.exportJob.state === 'completed' ? state.exportJob : null;
    if (!expJob) {
      showToast('캡션을 복사했습니다! 먼저 영상을 완성한 뒤 공유 시트를 엽니다...');
      await startProExport();
      if (isStandalone()) {
        expJob = state && state.exportJob && state.exportJob.state === 'completed' ? state.exportJob : null;
      } else {
        return;
      }
    }

    if (expJob && expJob.outputURL && navigator.canShare) {
      try {
        const blob = expJob.blob || (await (await fetch(expJob.outputURL)).blob());
        const file = new File([blob], expJob.outputFilename || 'LuminaCut_Pro.mp4', { type: blob.type || 'video/mp4' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: draft.title || 'LuminaCut 영상',
            text: shareText
          });
          showToast('캡션이 클립보드에 복사되었습니다. 앱에서 바로 붙여넣기 하세요!');
          return;
        }
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    showToast('제목·캡션·해시태그가 복사되었습니다! 완성된 MP4를 인스타/유튜브 앱에 바로 올려주세요.');
  }

  function bindPublishEvents() {
    // Jump from Tab 4 completed export directly into Tab 5
    const goPub = $('goToPublishFromExportBtn');
    if (goPub) goPub.addEventListener('click', () => switchTab('publish'));

    // Toggle account setup drawers
    $('toggleYtSetupBtn').addEventListener('click', () => {
      const d = $('ytSetupDrawer');
      d.style.display = d.style.display === 'none' ? 'flex' : 'none';
    });
    $('toggleIgSetupBtn').addEventListener('click', () => {
      const d = $('igSetupDrawer');
      d.style.display = d.style.display === 'none' ? 'flex' : 'none';
    });

    // Copy Redirect URIs
    $('copyYtRedirectBtn').addEventListener('click', () => {
      navigator.clipboard?.writeText($('ytRedirectCode').textContent).catch(() => {});
      showToast('YouTube 리디렉션 URI가 복사되었습니다.');
    });
    $('copyIgRedirectBtn').addEventListener('click', () => {
      navigator.clipboard?.writeText($('igRedirectCode').textContent).catch(() => {});
      showToast('Instagram 리디렉션 URI가 복사되었습니다.');
    });

    // Save YouTube OAuth keys & Launch Google OAuth
    $('saveYtCredsBtn').addEventListener('click', async () => {
      if (isStandalone()) {
        showToast('웹 단독 모드에서는 아래 [Access Token 직접 입력] 또는 영상 저장 후 유튜브 앱 공유를 이용해 주세요.');
        return;
      }
      try {
        const updated = await apiJSON('/api/social/youtube/configure', {
          method: 'POST',
          body: JSON.stringify({
            clientID: $('ytClientIdInput').value,
            clientSecret: $('ytClientSecretInput').value
          })
        });
        state.socialAccounts = updated;
        renderPublishPanel();
        showToast('Google OAuth 키 저장 완료! 이제 Google 로그인으로 연결을 누르세요.');
      } catch (e) { showToast(e.message); }
    });

    $('startYtOAuthBtn').addEventListener('click', async () => {
      if (isStandalone()) {
        showToast('웹 단독 모드에서는 아래 [Access Token 직접 입력] 또는 완성 영상 공유로 업로드할 수 있습니다.');
        return;
      }
      try {
        if ($('ytClientIdInput').value.trim()) {
          await apiJSON('/api/social/youtube/configure', {
            method: 'POST',
            body: JSON.stringify({
              clientID: $('ytClientIdInput').value,
              clientSecret: $('ytClientSecretInput').value
            })
          });
        }
        const { authURL } = await apiJSON('/api/social/youtube/auth-url');
        window.open(authURL, '_blank', 'width=540,height=680');
        showToast('Google 로그인 창에서 YouTube 업로드 권한을 승인해 주세요.');
      } catch (e) { showToast(e.message); }
    });

    $('connectYtTokenBtn').addEventListener('click', async () => {
      const tok = $('ytAccessTokenInput').value.trim();
      if (!tok) { showToast('YouTube Access Token을 입력해 주세요.'); return; }
      showBusy('YouTube 채널 확인 중...', '입력한 토큰으로 채널 정보를 검증합니다.');
      try {
        const updated = isStandalone()
          ? await localEngine.configureYouTubeStandalone({ accessToken: tok })
          : await apiJSON('/api/social/youtube/configure', { method: 'POST', body: JSON.stringify({ accessToken: tok }) });
        state.socialAccounts = updated;
        $('ytAccessTokenInput').value = '';
        $('ytSetupDrawer').style.display = 'none';
        renderPublishPanel();
        showToast(`✓ YouTube [${updated.youtube.accountName}] 연결 완료!`);
      } catch (e) { showToast(e.message); } finally { hideBusy(); }
    });

    $('disconnectYtBtn').addEventListener('click', async () => {
      try {
        state.socialAccounts = isStandalone()
          ? localEngine.disconnectYouTubeStandalone()
          : await apiJSON('/api/social/youtube', { method: 'DELETE' });
        renderPublishPanel();
        showToast('YouTube 연결이 해제되었습니다.');
      } catch (e) { showToast(e.message); }
    });

    // Save Instagram Meta OAuth keys & Launch Meta OAuth
    $('saveIgCredsBtn').addEventListener('click', async () => {
      if (isStandalone()) {
        showToast('웹 단독 모드에서는 아래 [Access Token 직접 입력] 또는 완성 영상 공유로 릴스 업로드가 가능합니다.');
        return;
      }
      try {
        const updated = await apiJSON('/api/social/instagram/configure', {
          method: 'POST',
          body: JSON.stringify({
            appID: $('igAppIdInput').value,
            appSecret: $('igAppSecretInput').value
          })
        });
        state.socialAccounts = updated;
        renderPublishPanel();
        showToast('Meta App 키 저장 완료! 이제 Meta 로그인으로 연결을 누르세요.');
      } catch (e) { showToast(e.message); }
    });

    $('startIgOAuthBtn').addEventListener('click', async () => {
      if (isStandalone()) {
        showToast('웹 단독 모드에서는 아래 [Access Token 직접 입력] 또는 완성 영상 공유를 이용해 주세요.');
        return;
      }
      try {
        if ($('igAppIdInput').value.trim()) {
          await apiJSON('/api/social/instagram/configure', {
            method: 'POST',
            body: JSON.stringify({
              appID: $('igAppIdInput').value,
              appSecret: $('igAppSecretInput').value
            })
          });
        }
        const { authURL } = await apiJSON('/api/social/instagram/auth-url');
        window.open(authURL, '_blank', 'width=540,height=680');
        showToast('Meta 로그인 창에서 Instagram Reels 게시 권한을 승인해 주세요.');
      } catch (e) { showToast(e.message); }
    });

    $('connectIgTokenBtn').addEventListener('click', async () => {
      const tok = $('igAccessTokenInput').value.trim();
      const uid = $('igUserIdInput').value.trim();
      if (!tok) { showToast('Instagram Access Token을 입력해 주세요.'); return; }
      showBusy('Instagram 계정 확인 중...', '프로페셔널 계정 정보를 확인하고 있습니다.');
      try {
        const updated = isStandalone()
          ? await localEngine.configureInstagramStandalone({ accessToken: tok, igUserID: uid })
          : await apiJSON('/api/social/instagram/configure', { method: 'POST', body: JSON.stringify({ accessToken: tok, igUserID: uid }) });
        state.socialAccounts = updated;
        $('igAccessTokenInput').value = '';
        $('igSetupDrawer').style.display = 'none';
        renderPublishPanel();
        showToast(`✓ Instagram [${updated.instagram.accountHandle || updated.instagram.accountName}] 연결 완료!`);
      } catch (e) { showToast(e.message); } finally { hideBusy(); }
    });

    $('disconnectIgBtn').addEventListener('click', async () => {
      try {
        state.socialAccounts = isStandalone()
          ? localEngine.disconnectInstagramStandalone()
          : await apiJSON('/api/social/instagram', { method: 'DELETE' });
        renderPublishPanel();
        showToast('Instagram 연결이 해제되었습니다.');
      } catch (e) { showToast(e.message); }
    });

    // Listen for OAuth popup completion
    window.addEventListener('message', (ev) => {
      if (ev.data && ev.data.type === 'lumina-oauth-done') {
        refreshState();
        switchTab('publish');
        showToast('✓ SNS 계정 연동 상태가 업데이트되었습니다!');
      }
    });

    // AI Smart Title / Caption / Hashtag Generator
    $('generateAiDraftBtn').addEventListener('click', async () => {
      try {
        const draft = isStandalone()
          ? (localEngine.publishDraft = localEngine.generateSmartDraft())
          : await apiJSON('/api/social/draft/generate', { method: 'POST' });
        state.publishDraft = draft;
        renderPublishPanel();
        showToast('✦ 영상 분위기와 CCM에 맞는 제목·캡션·해시태그를 작성했어요!');
      } catch (e) { showToast(e.message); }
    });

    // Platform toggle & form bindings
    $('togglePubYouTubeBtn').addEventListener('click', () => {
      const d = ensureDraftObject();
      if (!d) return;
      d.uploadToYouTube = !d.uploadToYouTube;
      renderPublishPanel();
      scheduleDraftSave();
    });
    $('togglePubInstagramBtn').addEventListener('click', () => {
      const d = ensureDraftObject();
      if (!d) return;
      d.uploadToInstagram = !d.uploadToInstagram;
      renderPublishPanel();
      scheduleDraftSave();
    });

    $('pubTitleInput').addEventListener('input', (e) => { const d = ensureDraftObject(); if (d) { d.title = e.target.value; scheduleDraftSave(); } });
    $('pubCaptionInput').addEventListener('input', (e) => { const d = ensureDraftObject(); if (d) { d.caption = e.target.value; scheduleDraftSave(); } });
    $('pubHashtagsInput').addEventListener('input', (e) => { const d = ensureDraftObject(); if (d) { d.hashtags = e.target.value; scheduleDraftSave(); } });
    $('pubPrivacySelect').addEventListener('change', (e) => { const d = ensureDraftObject(); if (d) { d.youtubePrivacy = e.target.value; scheduleDraftSave(); } });
    $('pubShareToFeedCheck').addEventListener('change', (e) => { const d = ensureDraftObject(); if (d) { d.instagramShareToFeed = e.target.checked; renderPublishPanel(); scheduleDraftSave(); } });

    // Final Confirm Modal & Execute Auto-Upload
    $('openConfirmPublishBtn').addEventListener('click', openConfirmPublishModal);
    $('cancelConfirmPublishBtn').addEventListener('click', () => { $('confirmPublishModal').style.display = 'none'; });
    $('executeConfirmedPublishBtn').addEventListener('click', executeConfirmedPublish);
    $('quickNativeShareBtn').addEventListener('click', handleQuickNativeShareWithCaption);

    if (window.location.hash === '#publish') {
      setTimeout(() => switchTab('publish'), 300);
    }
  }

  bindAllEvents();
  bootEngine();
})();
