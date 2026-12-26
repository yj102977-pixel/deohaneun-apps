(function () {
  'use strict';

  const FE = window.LuminaFaceEngine;
  const R = window.LuminaRenderer;

  const TEAM_COLORS = ['#38bdf8', '#34d399', '#fbbf24', '#a78bfa', '#fb7185', '#60a5fa'];

  const state = {
    step: 0,
    items: [], // { id, file, url, fileName, kind, captureTime, dateKey, displayDate, stampDateText, width, height, duration, thumbUrl, colorStats, dHash, isAnalyzed, isSelectedAsACut, quality }
    extractedFaces: [], // cached 128D face descriptors so sensitivity/filter toggles re-cluster instantly
    profiles: [], // { id, displayName, isCustomNamed, avatarDataUrl, representativeMediaId, mediaIds, mode, centroid }
    mergeSuggestions: [],
    teams: [], // { id, name, memberPersonIds, accentColor, mode }
    colorCorrections: {}, // itemId -> correction
    deleteMode: false,
    deleteSelectedIds: new Set(),
    teamMode: false,
    teamPickedPersonIds: new Set(),
    personPage: 0,
    curationTab: 'byDate', // byDate | byPerson | byTeam
    isAnalyzedOnce: false,
    analysisSettings: {
      aiSpeedMode: FE.isMobileDevice() ? 'fast' : 'accurate',
      sensitivity: 'balanced',
      onlyMainCenteredPerson: true,
      ignoreTinyBackgroundFaces: true,
      maxPerPerson: 3
    },
    config: {
      aspectRatio: 'portrait9x16',
      targetRuntime: 0,
      transitionDuration: 0.55,
      transitionStyle: 'crossDissolve',
      motionStyle: 'autoDynamic',
      dateStampStyle: 'glassPill',
      timelineOrder: 'chronological',
      enableColorHarmony: true,
      colorHarmonyMode: 'balancedAverage',
      colorHarmonyStrength: 0.78,
      colorGrade: 'natural',
      introVfx: 'liquidGlassBloom',
      outroVfx: 'liquidGlassFade',
      videoTitle: '더하는교회 은혜의 순간',
      videoSubtitle: '2026 주일 스케치',
      outroText: '함께해 주셔서 감사합니다',
      outroSubText: '더하는교회 · LuminaCut',
      bgmPreset: 'lofiGlass',
      bgmVolume: 0.55,
      bgmStartSec: 0,
      bgmFadeIn: 1.2,
      bgmFadeOut: 1.6,
      fxStyle: 'none',
      fxIntensity: 0.55,
      exposure: 0,
      saturation: 1.0,
      captionPos: 'bottom',
      selectedCcmTrack: null
    },
    customAudioBuffer: null,
    customAudioName: '',
    // Preview & export state
    previewPlaying: false,
    previewTime: 0,
    previewRaf: null,
    previewLastTs: 0,
    previewAudioCtx: null,
    previewBgmHandle: null,
    mediaCache: {}, // itemId -> HTMLImageElement | HTMLVideoElement
    exportedBlob: null,
    exportedUrl: null,
    exportedExt: 'mp4',
    lightboxItemId: null,
    faceModalPersonId: null
  };

  // DOM helpers
  const $ = (id) => document.getElementById(id);
  const qsa = (sel) => Array.from(document.querySelectorAll(sel));

  let toastTimer = null;
  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function formatDateKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function formatKoreanDate(date) {
    const days = ['일', '월', '화', '수', '목', '금', '토'];
    return `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일 (${days[date.getDay()]})`;
  }

  function formatStampDate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}.${m}.${d}`;
  }

  function uid() {
    return 'm_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  }

  // MARK: - Media Ingestion & Thumbnail Creation

  async function ingestFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) =>
      (f.type && (f.type.startsWith('image/') || f.type.startsWith('video/'))) ||
      /\.(jpe?g|png|webp|heic|gif|mp4|mov|m4v|webm)$/i.test(f.name)
    );
    if (files.length === 0) {
      showToast('지원되는 사진 또는 영상 파일을 선택해 주세요');
      return;
    }

    showToast(`${files.length}개 파일 빠르게 날짜 정리 중...`);
    // Parallel batch of 4 for 3x faster phone gallery import
    const batchSize = 4;
    for (let i = 0; i < files.length; i += batchSize) {
      const slice = files.slice(i, i + batchSize);
      const settled = await Promise.all(
        slice.map((f) => readMediaItem(f).catch((err) => { console.warn('Failed to import:', f.name, err); return null; }))
      );
      for (const item of settled) {
        if (item) state.items.push(item);
      }
    }

    // Sort chronologically
    state.items.sort((a, b) => a.captureTime - b.captureTime);
    renderStep1();
    updateDock();
    showToast(`${files.length}개 파일이 날짜별로 정리되었습니다`);
  }

  async function readMediaItem(file) {
    const isVideo = file.type.startsWith('video/') || /\.(mp4|mov|m4v|webm)$/i.test(file.name);
    const url = URL.createObjectURL(file);
    let captureDate = new Date(file.lastModified || Date.now());

    // Extract JPEG EXIF DateTimeOriginal if photo
    if (!isVideo && (file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name))) {
      try {
        const slice = file.slice(0, 131072);
        const buf = await slice.arrayBuffer();
        const exifDate = FE.parseExifDateFromBuffer(buf);
        if (exifDate) captureDate = exifDate;
      } catch (_) {}
    }

    let width = 1080;
    let height = 1080;
    let duration = 0;
    let thumbUrl = '';

    if (isVideo) {
      const meta = await captureVideoThumb(url);
      width = meta.width;
      height = meta.height;
      duration = meta.duration;
      thumbUrl = meta.thumbUrl;
    } else {
      const meta = await captureImageThumb(url, 360);
      width = meta.width;
      height = meta.height;
      thumbUrl = meta.thumbUrl;
    }

    return {
      id: uid(),
      file,
      url,
      fileName: file.name,
      kind: isVideo ? 'video' : 'photo',
      captureTime: captureDate.getTime(),
      dateKey: formatDateKey(captureDate),
      displayDate: formatKoreanDate(captureDate),
      stampDateText: formatStampDate(captureDate),
      width,
      height,
      duration,
      thumbUrl,
      colorStats: null,
      dHash: null,
      isAnalyzed: false,
      isSelectedAsACut: false,
      quality: {
        sharpnessScore: 0,
        exposureScore: 0,
        compositionScore: 0,
        totalScore: 0,
        hasFaces: false,
        faceCount: 0,
        personClusterIds: [],
        dominantPersonId: null,
        isMainSubjectDetected: false,
        mainSubjectCentralOccupancy: 0,
        isDuplicate: false,
        isSkippedForPersonLimit: false,
        isExcludedByPersonRule: false,
        isForcedIncludeByPersonRule: false,
        summaryReason: 'AI 분석 대기 중'
      }
    };
  }

  function loadImageElement(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  }

  async function captureImageThumb(url, maxDim) {
    // Prefer hardware-accelerated createImageBitmap when available (much faster on mobile Safari/Chrome)
    if (typeof createImageBitmap === 'function') {
      try {
        const resp = await fetch(url);
        const blob = await resp.blob();
        const bmp = await createImageBitmap(blob);
        const w = bmp.width || 1080;
        const h = bmp.height || 1080;
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const cw = Math.max(16, Math.round(w * scale));
        const ch = Math.max(16, Math.round(h * scale));
        const c = document.createElement('canvas');
        c.width = cw;
        c.height = ch;
        c.getContext('2d').drawImage(bmp, 0, 0, cw, ch);
        if (typeof bmp.close === 'function') bmp.close();
        return { width: w, height: h, thumbUrl: c.toDataURL('image/jpeg', 0.78) };
      } catch (_) {}
    }
    const img = await loadImageElement(url);
    const w = img.naturalWidth || img.width || 1080;
    const h = img.naturalHeight || img.height || 1080;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    const cw = Math.max(16, Math.round(w * scale));
    const ch = Math.max(16, Math.round(h * scale));
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    c.getContext('2d').drawImage(img, 0, 0, cw, ch);
    return { width: w, height: h, thumbUrl: c.toDataURL('image/jpeg', 0.78) };
  }

  function captureVideoThumb(url) {
    return new Promise((resolve) => {
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.preload = 'metadata';
      video.src = url;
      let settled = false;
      const done = (w, h, dur, thumb) => {
        if (settled) return;
        settled = true;
        resolve({ width: w, height: h, duration: dur, thumbUrl: thumb });
      };
      video.onloadeddata = () => {
        const dur = Number.isFinite(video.duration) ? video.duration : 3;
        video.currentTime = Math.min(Math.max(0.2, dur * 0.25), Math.max(0.2, dur - 0.1));
      };
      video.onseeked = () => {
        const w = video.videoWidth || 1280;
        const h = video.videoHeight || 720;
        const scale = Math.min(1, 360 / Math.max(w, h));
        const c = document.createElement('canvas');
        c.width = Math.max(16, Math.round(w * scale));
        c.height = Math.max(16, Math.round(h * scale));
        c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
        done(w, h, Number.isFinite(video.duration) ? video.duration : 3, c.toDataURL('image/jpeg', 0.8));
      };
      video.onerror = () => done(1280, 720, 3, '');
      setTimeout(() => done(video.videoWidth || 1280, video.videoHeight || 720, video.duration || 3, ''), 4000);
    });
  }

  async function renderItemToAnalysisCanvas(item, maxDim) {
    const c = document.createElement('canvas');
    if (item.kind === 'video') {
      const img = await loadImageElement(item.thumbUrl);
      c.width = img.naturalWidth || 360;
      c.height = img.naturalHeight || 360;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c;
    }
    const img = await loadImageElement(item.url);
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    c.width = Math.max(32, Math.round(w * scale));
    c.height = Math.max(32, Math.round(h * scale));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c;
  }

  // MARK: - AI Face & A-Cut Full Analysis Pipeline

  function showAnalysisModal(title, sub, pct) {
    $('analysisModal').classList.add('open');
    $('analysisTitle').textContent = title;
    $('analysisSub').textContent = sub;
    const clamped = Math.max(0, Math.min(100, Math.round(pct * 100)));
    $('analysisFill').style.width = clamped + '%';
    $('analysisPct').textContent = clamped + '%';
  }

  function hideAnalysisModal() {
    $('analysisModal').classList.remove('open');
  }

  function updateAiModelPill(status, text) {
    const pill = $('aiModelPill');
    pill.className = 'status-pill' + (status === 'ready' ? ' ready' : status === 'warn' ? ' warn' : '');
    pill.textContent = text;
  }

  async function runFullAnalysis() {
    if (state.items.length === 0) {
      showToast('먼저 사진이나 영상을 올려주세요');
      return;
    }

    const speedMode = state.analysisSettings.aiSpeedMode || 'fast';
    const isFast = speedMode === 'fast';
    showAnalysisModal(
      isFast ? '⚡ 고속 AI 얼굴 모델 준비 중...' : '🎯 초정밀 AI 얼굴 모델 준비 중...',
      isFast ? '모바일 고속 모델(약 6MB, 1회 캐시)을 병렬 로드합니다.' : '정밀 모델(약 12MB, 1회 캐시)을 병렬 로드합니다.',
      0.08
    );

    let faceAiAvailable = false;
    try {
      await FE.ensureFaceApiLoaded((msg, ratio) => {
        showAnalysisModal('AI 얼굴 모델 로드 중...', msg, ratio * 0.28);
      }, speedMode);
      faceAiAvailable = true;
      updateAiModelPill('ready', isFast ? '⚡ 고속 AI 준비완료' : '🎯 정밀 AI 준비완료');
    } catch (err) {
      console.warn('Face API unavailable, falling back to visual-only analysis:', err);
      updateAiModelPill('warn', '⚠️ 오프라인 (화질 분석 모드)');
      showToast('얼굴 AI 모델 로드 실패 — 화질 기반 A컷 선별로 진행합니다');
    }

    const total = state.items.length;
    const analysisDim = isFast ? 600 : 840;
    state.extractedFaces = [];

    for (let i = 0; i < total; i++) {
      const item = state.items[i];
      showAnalysisModal(
        `AI 인물·화질 분석 중 (${i + 1} / ${total})`,
        `${item.fileName} — 얼굴 감지 및 선명도·색감 측정 중`,
        0.30 + (i / total) * 0.62
      );
      // Let UI repaint smoothly on iOS/Android
      await new Promise((r) => setTimeout(r, 8));

      try {
        const canvas = await renderItemToAnalysisCanvas(item, analysisDim);
        const res = await FE.extractFacesFromCanvas(canvas, item.id);
        item.colorStats = res.colorStats;
        item.dHash = res.dHash;
        item.isAnalyzed = true;
        item.quality.sharpnessScore = res.sharpnessScore;
        item.quality.exposureScore = res.exposureScore;
        item.quality.compositionScore = res.compositionScore;
        item.quality.baseScore =
          res.sharpnessScore * 0.36 + res.exposureScore * 0.24 + res.compositionScore * 0.25 + 15;
        item.quality.hasFaces = res.faces.length > 0;
        item.quality.faceCount = res.faces.length;
        state.extractedFaces.push(...res.faces);
      } catch (err) {
        console.warn('Analyze item failed:', item.fileName, err);
        item.isAnalyzed = true;
        item.quality.sharpnessScore = 55;
        item.quality.exposureScore = 55;
        item.quality.compositionScore = 55;
        item.quality.baseScore = 55;
      }
    }

    showAnalysisModal('인물 클러스터링 · A컷 자동 선별 중...', '중앙 메인 인물 판별 및 균형 배분 적용', 0.96);
    await new Promise((r) => setTimeout(r, 30));

    reclusterFromCache(true);
    state.isAnalyzedOnce = true;
    hideAnalysisModal();
    goToStep(1);
    showToast(
      faceAiAvailable
        ? `분석 완료! 인물 ${state.profiles.length}명 분류 · A컷 ${getACuts().length}장 자동 선별`
        : `화질 분석 완료! A컷 ${getACuts().length}장 자동 선별`
    );
  }

  // Instant re-clustering without re-running neural network
  function reclusterFromCache(resetCustomNames) {
    // Preserve custom names & modes keyed by representativeMediaId if not resetting
    const prevByRep = {};
    if (!resetCustomNames) {
      for (const p of state.profiles) {
        if (p.representativeMediaId) {
          prevByRep[p.representativeMediaId] = {
            displayName: p.isCustomNamed ? p.displayName : null,
            mode: p.mode
          };
        }
      }
    }

    const validItemIds = new Set(state.items.map((it) => it.id));
    const activeFaces = state.extractedFaces.filter((f) => validItemIds.has(f.itemId));

    const result = FE.clusterFaceDescriptors(activeFaces, {
      sensitivity: state.analysisSettings.sensitivity,
      onlyMainCenteredPerson: state.analysisSettings.onlyMainCenteredPerson,
      ignoreTinyBackgroundFaces: state.analysisSettings.ignoreTinyBackgroundFaces
    });

    state.profiles = result.profiles.map((p) => {
      const prev = prevByRep[p.representativeMediaId];
      if (prev) {
        if (prev.displayName) {
          p.displayName = prev.displayName;
          p.isCustomNamed = true;
        }
        p.mode = prev.mode || 'auto';
      }
      return p;
    });
    state.mergeSuggestions = result.mergeSuggestions;
    state.personPage = 0;

    // Prune deleted person IDs from teams
    const validPids = new Set(state.profiles.map((p) => p.id));
    state.teams = state.teams
      .map((t) => ({ ...t, memberPersonIds: t.memberPersonIds.filter((pid) => validPids.has(pid)) }))
      .filter((t) => t.memberPersonIds.length > 0);

    // Apply cluster IDs & main-subject flags onto media items
    for (const item of state.items) {
      const cl = result.itemClusters[item.id] || [];
      const mainFlag = result.itemMainMap[item.id] || { isMain: false, occupancy: 0 };
      item.quality.personClusterIds = cl;
      item.quality.dominantPersonId = cl.length > 0 ? cl[0] : null;
      item.quality.isMainSubjectDetected = mainFlag.isMain;
      item.quality.mainSubjectCentralOccupancy = mainFlag.occupancy;
    }

    recomputeACuts();
    renderStep2();
  }

  function recomputeACuts() {
    const decisions = FE.selectBalancedACuts(state.items, state.profiles, state.teams, {
      maxPerPerson: state.analysisSettings.maxPerPerson
    });
    for (const item of state.items) {
      const d = decisions[item.id];
      if (!d) continue;
      item.isSelectedAsACut = d.selected;
      item.quality.totalScore = d.totalScore;
      item.quality.isDuplicate = d.isDuplicate;
      item.quality.isSkippedForPersonLimit = d.isSkippedForPersonLimit;
      item.quality.isExcludedByPersonRule = d.isExcludedByPersonRule;
      item.quality.isForcedIncludeByPersonRule = d.isForcedIncludeByPersonRule;
      item.quality.summaryReason = d.reason;
    }
    recomputeColorHarmony();
    updateDock();
  }

  function recomputeColorHarmony() {
    const aCuts = getACuts();
    state.colorCorrections = state.config.enableColorHarmony
      ? FE.computeColorHarmonization(
          aCuts,
          state.config.colorHarmonyMode,
          state.config.colorHarmonyStrength
        )
      : {};
  }

  function getACuts() {
    return state.items.filter((it) => it.isSelectedAsACut);
  }

  function getProfile(pid) {
    return state.profiles.find((p) => p.id === pid) || null;
  }

  // MARK: - Person Rename, Auto-Merge, Manual Merge, Detach

  function renamePerson(personId, rawName) {
    const name = (rawName || '').trim();
    const target = getProfile(personId);
    if (!target) return;
    if (!name) {
      target.displayName = `인물 ${target.id}`;
      target.isCustomNamed = false;
      renderStep2();
      return;
    }

    // Check if another person already has this exact name -> auto-merge!
    const existingSame = state.profiles.find(
      (p) => p.id !== personId && p.displayName.trim().toLowerCase() === name.toLowerCase()
    );
    if (existingSame) {
      mergePersons(existingSame.id, personId);
      showToast(`"${name}" 이름으로 자동 병합되었습니다`);
      return;
    }

    target.displayName = name;
    target.isCustomNamed = true;
    renderStep2();
  }

  function mergePersons(keepId, dropId) {
    if (keepId === dropId) return;
    const keep = getProfile(keepId);
    const drop = getProfile(dropId);
    if (!keep || !drop) return;

    keep.mediaIds = [...new Set([...keep.mediaIds, ...drop.mediaIds])];
    if (drop.mode === 'mustInclude') keep.mode = 'mustInclude';

    // Update all media item cluster IDs
    for (const item of state.items) {
      const ids = item.quality.personClusterIds || [];
      if (ids.includes(dropId)) {
        const next = [...new Set(ids.map((id) => (id === dropId ? keepId : id)))];
        item.quality.personClusterIds = next;
        item.quality.dominantPersonId = next[0] || null;
      }
    }

    // Update teams
    for (const t of state.teams) {
      if (t.memberPersonIds.includes(dropId)) {
        t.memberPersonIds = [...new Set(t.memberPersonIds.map((id) => (id === dropId ? keepId : id)))];
      }
    }

    // Remove dropped profile & stale suggestions
    state.profiles = state.profiles.filter((p) => p.id !== dropId);
    state.mergeSuggestions = state.mergeSuggestions.filter(
      (s) => s.personA !== dropId && s.personB !== dropId
    );
    recomputeACuts();
    renderStep2();
    showToast(`${keep.displayName} 인물과 통합되었습니다`);
  }

  function detachPersonFromItem(itemId, personId) {
    const item = state.items.find((it) => it.id === itemId);
    const prof = getProfile(personId);
    if (!item || !prof) return;
    item.quality.personClusterIds = item.quality.personClusterIds.filter((id) => id !== personId);
    item.quality.dominantPersonId = item.quality.personClusterIds[0] || null;
    prof.mediaIds = prof.mediaIds.filter((id) => id !== itemId);
    if (prof.mediaIds.length === 0) {
      state.profiles = state.profiles.filter((p) => p.id !== personId);
    }
    recomputeACuts();
    renderStep2();
    if (state.lightboxItemId === itemId) openLightbox(itemId);
    showToast('해당 사진에서 인물 연결을 해제했습니다');
  }

  function deleteItemsByIds(idSet) {
    const removeIds = idSet instanceof Set ? idSet : new Set(idSet);
    if (removeIds.size === 0) return;

    for (const it of state.items) {
      if (removeIds.has(it.id)) {
        try { URL.revokeObjectURL(it.url); } catch (_) {}
        delete state.mediaCache[it.id];
      }
    }

    state.items = state.items.filter((it) => !removeIds.has(it.id));
    state.extractedFaces = state.extractedFaces.filter((f) => !removeIds.has(f.itemId));
    state.deleteSelectedIds.clear();

    // Update profile media lists
    for (const p of state.profiles) {
      p.mediaIds = p.mediaIds.filter((id) => !removeIds.has(id));
    }
    state.profiles = state.profiles.filter((p) => p.mediaIds.length > 0);

    if (state.isAnalyzedOnce) {
      recomputeACuts();
    }
    renderStep1();
    if (state.step === 1) renderStep2();
    updateDock();
    showToast(`${removeIds.size}개 파일을 삭제했습니다`);
  }

  // MARK: - Navigation

  function goToStep(stepIdx) {
    if (stepIdx > 0 && state.items.length === 0) {
      showToast('먼저 사진이나 영상을 올려주세요');
      return;
    }
    if (stepIdx === 1 && !state.isAnalyzedOnce) {
      runFullAnalysis();
      return;
    }
    if (stepIdx >= 2 && getACuts().length === 0) {
      showToast('최소 1장 이상의 A컷을 선택해 주세요');
      return;
    }

    stopPreviewPlayback();
    state.step = stepIdx;

    qsa('.step-panel').forEach((p, idx) => p.classList.toggle('active', idx === stepIdx));
    qsa('.step-btn').forEach((b, idx) => {
      b.classList.toggle('active', idx === stepIdx);
      b.classList.toggle('done', idx < stepIdx);
    });

    if (stepIdx === 0) renderStep1();
    if (stepIdx === 1) renderStep2();
    if (stepIdx === 2) renderStep3();
    if (stepIdx === 3) renderStep4();
    updateDock();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function updateDock() {
    const total = state.items.length;
    const acuts = getACuts().length;
    const people = state.profiles.length;
    const info = $('dockInfo');
    const prev = $('btnPrevStep');
    const next = $('btnNextStep');

    prev.style.display = state.step > 0 ? 'inline-flex' : 'none';

    if (state.step === 0) {
      info.innerHTML = total > 0 ? `<b>${total}개 파일</b> 준비됨 · 선별 전 정리 가능` : '사진·영상을 선택해 시작하세요';
      next.textContent = '✨ AI 인물분석 시작 ▶';
      next.style.display = total > 0 ? 'inline-flex' : 'none';
    } else if (state.step === 1) {
      info.innerHTML = `인물 <b>${people}명</b> · A컷 <b>${acuts} / ${total}</b>`;
      next.textContent = '세부조건 설정 ▶';
      next.style.display = 'inline-flex';
    } else if (state.step === 2) {
      const asp = R.ASPECT_PRESETS[state.config.aspectRatio];
      info.innerHTML = `A컷 <b>${acuts}장</b> · ${asp ? asp.label : ''} · 색감통일 ${state.config.enableColorHarmony ? 'ON' : 'OFF'}`;
      next.textContent = '최종 컨펌 · 프리뷰 ▶';
      next.style.display = 'inline-flex';
    } else {
      info.innerHTML = `최종 A컷 <b>${acuts}장</b> · 영상 제작 준비 완료`;
      next.style.display = 'none';
    }
  }

  // MARK: - Step 1 Renderer

  function renderStep1() {
    const hasItems = state.items.length > 0;
    $('step1Stats').style.display = hasItems ? 'grid' : 'none';
    $('step1Toolbar').style.display = hasItems ? 'block' : 'none';
    $('btnAddMoreTop').style.display = hasItems ? 'inline-flex' : 'none';

    const grouped = groupItemsByDate(state.items);
    $('statTotal').textContent = state.items.length;
    $('statDates').textContent = grouped.length;
    $('statPhotos').textContent = state.items.filter((i) => i.kind === 'photo').length;
    $('statVideos').textContent = state.items.filter((i) => i.kind === 'video').length;

    $('btnToggleDeleteMode').textContent = state.deleteMode ? '✅ 선택 모드 종료' : '☑️ 다중 선택 삭제';
    $('btnDeleteSelected').style.display = state.deleteMode && state.deleteSelectedIds.size > 0 ? 'inline-flex' : 'none';
    $('delSelCount').textContent = state.deleteSelectedIds.size;

    const listEl = $('step1DateList');
    listEl.innerHTML = '';

    for (const grp of grouped) {
      const card = document.createElement('div');
      card.className = 'glass date-group';
      card.innerHTML = `
        <div class="group-header">
          <div class="group-title">📅 ${escapeHtml(grp.title)} <span class="chip cyan">${grp.items.length}개</span></div>
          <button class="btn btn-xs btn-danger btn-del-date" data-date="${grp.dateKey}" type="button">이 날짜 삭제</button>
        </div>
        <div class="media-grid"></div>
      `;
      const grid = card.querySelector('.media-grid');
      for (const item of grp.items) {
        grid.appendChild(buildMediaCardEl(item, true));
      }
      card.querySelector('.btn-del-date').addEventListener('click', () => {
        const ids = grp.items.map((it) => it.id);
        deleteItemsByIds(ids);
      });
      listEl.appendChild(card);
    }
  }

  function groupItemsByDate(items) {
    const map = {};
    for (const it of items) {
      if (!map[it.dateKey]) {
        map[it.dateKey] = { dateKey: it.dateKey, title: it.displayDate, items: [] };
      }
      map[it.dateKey].items.push(it);
    }
    return Object.values(map).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  }

  function buildMediaCardEl(item, isStep1) {
    const card = document.createElement('div');
    const isDelSel = state.deleteSelectedIds.has(item.id);
    card.className = 'media-card' + (!isStep1 && item.isSelectedAsACut ? ' acut' : '') + (isStep1 && isDelSel ? ' delete-selected' : '');

    const domProf = item.quality.dominantPersonId ? getProfile(item.quality.dominantPersonId) : null;
    const mainBadge = item.quality.isMainSubjectDetected
      ? `<span class="mini-pill main-pill">메인 ${Math.round(item.quality.mainSubjectCentralOccupancy * 100)}%</span>`
      : '';
    const scoreBadge = item.isAnalyzed ? `<span class="mini-pill">${Math.round(item.quality.totalScore)}점</span>` : '';
    const kindBadge = item.kind === 'video' ? `<span class="mini-pill">🎬 ${Math.round(item.duration)}s</span>` : '';

    const topRightBtn = isStep1
      ? state.deleteMode
        ? `<button class="card-icon-btn ${isDelSel ? 'del' : ''}" type="button">${isDelSel ? '✓' : ''}</button>`
        : `<button class="card-icon-btn del" title="삭제" type="button">✕</button>`
      : `<button class="card-icon-btn ${item.isSelectedAsACut ? 'checked' : ''}" title="A컷 토글" type="button">${item.isSelectedAsACut ? '✓' : '+'}</button>`;

    card.innerHTML = `
      <div class="media-thumb-wrap">
        <img class="media-thumb" src="${item.thumbUrl}" alt="${escapeHtml(item.fileName)}" loading="lazy" />
        <div class="thumb-badge-tl">${kindBadge}${!isStep1 && item.isSelectedAsACut ? '<span class="mini-pill acut-pill">A컷</span>' : ''}${!isStep1 ? mainBadge : ''}</div>
        <div class="thumb-badge-tr">${topRightBtn}</div>
        <div class="thumb-badge-bl">
          ${!isStep1 && domProf ? `<span class="mini-pill">👤 ${escapeHtml(domProf.displayName)}</span>` : '<span></span>'}
          ${!isStep1 ? scoreBadge : ''}
        </div>
      </div>
      <div class="media-meta">
        <div class="media-name">${escapeHtml(item.fileName)}</div>
        <div class="media-reason">${escapeHtml(isStep1 ? item.stampDateText : item.quality.summaryReason)}</div>
      </div>
    `;

    const thumbWrap = card.querySelector('.media-thumb-wrap');
    const actionBtn = card.querySelector('.card-icon-btn');

    actionBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isStep1) {
        if (state.deleteMode) {
          toggleDeleteSelect(item.id);
        } else {
          deleteItemsByIds([item.id]);
        }
      } else {
        item.isSelectedAsACut = !item.isSelectedAsACut;
        recomputeColorHarmony();
        renderStep2();
        updateDock();
      }
    });

    thumbWrap.addEventListener('click', () => {
      if (isStep1 && state.deleteMode) {
        toggleDeleteSelect(item.id);
      } else {
        openLightbox(item.id);
      }
    });

    return card;
  }

  function toggleDeleteSelect(id) {
    if (state.deleteSelectedIds.has(id)) state.deleteSelectedIds.delete(id);
    else state.deleteSelectedIds.add(id);
    renderStep1();
  }

  // MARK: - Step 2 Renderer (4x4 Person Grid + Teams + Curation List)

  function renderStep2() {
    // Sync controls
    qsa('#sensitivityBtns .seg-pill').forEach((b) =>
      b.classList.toggle('active', b.dataset.sens === state.analysisSettings.sensitivity)
    );
    const sCfg = FE.SENSITIVITY_CONFIG[state.analysisSettings.sensitivity];
    $('sensBadge').textContent = sCfg ? sCfg.label.split(' ')[0] : '균형';
    $('maxPerPersonSlider').value = state.analysisSettings.maxPerPerson;
    $('maxPerPersonLabel').textContent =
      state.analysisSettings.maxPerPerson === 0 ? '제한 없음' : `최대 ${state.analysisSettings.maxPerPerson}컷`;
    $('chkMainCentered').checked = state.analysisSettings.onlyMainCenteredPerson;
    $('chkIgnoreTiny').checked = state.analysisSettings.ignoreTinyBackgroundFaces;

    // Merge suggestions
    const msCard = $('mergeSuggestCard');
    const msList = $('mergeSuggestList');
    if (state.mergeSuggestions.length > 0) {
      msCard.style.display = 'block';
      msList.innerHTML = '';
      for (const s of state.mergeSuggestions) {
        const pA = getProfile(s.personA);
        const pB = getProfile(s.personB);
        if (!pA || !pB) continue;
        const row = document.createElement('div');
        row.className = 'merge-item';
        row.innerHTML = `
          <div class="merge-pair">
            <img class="merge-mini-img" src="${pA.avatarDataUrl}" alt="" />
            <b>${escapeHtml(pA.displayName)}</b>
            <span>+</span>
            <img class="merge-mini-img" src="${pB.avatarDataUrl}" alt="" />
            <b>${escapeHtml(pB.displayName)}</b>
            <span class="chip amber">유사도 ${s.similarityPercent}%</span>
          </div>
          <div class="btn-row">
            <button class="btn btn-xs btn-emerald btn-do-merge" type="button">🤝 같은 사람으로 합치기</button>
            <button class="btn btn-xs btn-skip-merge" type="button">무시</button>
          </div>
        `;
        row.querySelector('.btn-do-merge').addEventListener('click', () => mergePersons(pA.id, pB.id));
        row.querySelector('.btn-skip-merge').addEventListener('click', () => {
          state.mergeSuggestions = state.mergeSuggestions.filter((x) => x.id !== s.id);
          renderStep2();
        });
        msList.appendChild(row);
      }
    } else {
      msCard.style.display = 'none';
    }

    // Teams bar & list
    $('teamBuilderBar').style.display = state.teamMode ? 'block' : 'none';
    $('teamPickedCount').textContent = state.teamPickedPersonIds.size;
    $('btnTeamMode').textContent = state.teamMode ? '✅ 팀 선택 중' : '🏷️ 팀으로 묶기';

    const teamsContainer = $('teamsContainer');
    const teamsList = $('teamsList');
    if (state.teams.length > 0) {
      teamsContainer.style.display = 'block';
      qsa('#timelineOrderBtns .seg-pill').forEach((b) =>
        b.classList.toggle('active', b.dataset.order === state.config.timelineOrder)
      );
      teamsList.innerHTML = '';
      for (const t of state.teams) {
        const names = t.memberPersonIds
          .map((pid) => {
            const p = getProfile(pid);
            return p ? p.displayName : '';
          })
          .filter(Boolean)
          .join(', ');
        const el = document.createElement('div');
        el.className = 'team-pill-card';
        el.style.borderColor = t.accentColor;
        el.innerHTML = `
          <span style="width:9px;height:9px;border-radius:99px;background:${t.accentColor};display:inline-block;"></span>
          <span>${escapeHtml(t.name)} (${t.memberPersonIds.length}명: ${escapeHtml(names)})</span>
          <button class="btn btn-xs btn-team-mode" type="button">${t.mode === 'mustInclude' ? '추가' : t.mode === 'excluded' ? '제외' : '자동'}</button>
          <button class="btn btn-xs btn-danger btn-team-del" type="button">✕</button>
        `;
        el.querySelector('.btn-team-mode').addEventListener('click', () => {
          const order = ['auto', 'mustInclude', 'excluded'];
          t.mode = order[(order.indexOf(t.mode) + 1) % order.length];
          recomputeACuts();
          renderStep2();
        });
        el.querySelector('.btn-team-del').addEventListener('click', () => {
          state.teams = state.teams.filter((x) => x.id !== t.id);
          recomputeACuts();
          renderStep2();
        });
        teamsList.appendChild(el);
      }
    } else {
      teamsContainer.style.display = 'none';
    }

    // 4x4 Vertical Paginated Person Grid (16 per page)
    const perPage = 16;
    const totalPeople = state.profiles.length;
    const totalPages = Math.max(1, Math.ceil(totalPeople / perPage));
    state.personPage = Math.max(0, Math.min(state.personPage, totalPages - 1));
    $('personCountChip').textContent = `${totalPeople}명`;

    const grid = $('personGrid4x4');
    grid.innerHTML = '';
    $('personEmptyState').style.display = totalPeople === 0 ? 'block' : 'none';
    $('personPager').style.display = totalPages > 1 ? 'flex' : 'none';
    $('personPageInfo').textContent = `${state.personPage + 1} / ${totalPages} 페이지 (4×4)`;
    $('btnPersonPrev').disabled = state.personPage <= 0;
    $('btnPersonNext').disabled = state.personPage >= totalPages - 1;

    const slice = state.profiles.slice(state.personPage * perPage, (state.personPage + 1) * perPage);
    for (const prof of slice) {
      const pickedForTeam = state.teamPickedPersonIds.has(prof.id);
      const card = document.createElement('div');
      card.className =
        'person-card' +
        (prof.mode === 'mustInclude' ? ' mode-include' : prof.mode === 'excluded' ? ' mode-exclude' : '') +
        (state.teamMode && pickedForTeam ? ' team-picked' : '');

      const aCutForPerson = state.items.filter(
        (it) => it.isSelectedAsACut && (it.quality.personClusterIds || []).includes(prof.id)
      ).length;

      card.innerHTML = `
        <button class="person-avatar-btn" type="button" title="클릭하여 얼굴 확대 및 이름 수정">
          <img src="${prof.avatarDataUrl}" alt="${escapeHtml(prof.displayName)}" />
          <span class="person-zoom-hint">${state.teamMode ? (pickedForTeam ? '✓' : '+팀') : '🔍'}</span>
        </button>
        <input class="person-name-input" type="text" value="${escapeHtml(prof.displayName)}" aria-label="인물 이름" />
        <div class="person-count">${prof.mediaIds.length}장 · A컷 ${aCutForPerson}</div>
        <div class="person-mode-row">
          <button class="pm-btn ${prof.mode === 'auto' ? 'active-auto' : ''}" data-m="auto" type="button">자동</button>
          <button class="pm-btn ${prof.mode === 'mustInclude' ? 'active-include' : ''}" data-m="mustInclude" type="button">추가</button>
          <button class="pm-btn ${prof.mode === 'excluded' ? 'active-exclude' : ''}" data-m="excluded" type="button">제외</button>
        </div>
      `;

      card.querySelector('.person-avatar-btn').addEventListener('click', () => {
        if (state.teamMode) {
          if (state.teamPickedPersonIds.has(prof.id)) state.teamPickedPersonIds.delete(prof.id);
          else state.teamPickedPersonIds.add(prof.id);
          renderStep2();
        } else {
          openFaceModal(prof.id);
        }
      });

      const nameInput = card.querySelector('.person-name-input');
      nameInput.addEventListener('change', () => renamePerson(prof.id, nameInput.value));
      nameInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          nameInput.blur();
        }
      });

      card.querySelectorAll('.pm-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          prof.mode = btn.dataset.m;
          recomputeACuts();
          renderStep2();
        });
      });

      grid.appendChild(card);
    }

    // Curation Media Groups
    const acutCount = getACuts().length;
    $('acutSummaryChip').textContent = `${acutCount} / ${state.items.length} A컷`;
    qsa('#curationTabBtns .seg-pill').forEach((b) =>
      b.classList.toggle('active', b.dataset.tab === state.curationTab)
    );

    const groupsContainer = $('curationGroupsList');
    groupsContainer.innerHTML = '';

    let sections = [];
    if (state.curationTab === 'byDate') {
      sections = groupItemsByDate(state.items).map((g) => ({
        title: `📅 ${g.title}`,
        badge: `${g.items.filter((i) => i.isSelectedAsACut).length} / ${g.items.length} A컷`,
        items: g.items
      }));
    } else if (state.curationTab === 'byPerson') {
      for (const p of state.profiles) {
        const items = state.items.filter((it) => (it.quality.personClusterIds || []).includes(p.id));
        if (items.length === 0) continue;
        sections.push({
          title: `👤 ${p.displayName}`,
          avatar: p.avatarDataUrl,
          badge: `${items.filter((i) => i.isSelectedAsACut).length} / ${items.length} A컷`,
          items
        });
      }
      const noFace = state.items.filter((it) => (it.quality.personClusterIds || []).length === 0);
      if (noFace.length > 0) {
        sections.push({
          title: '🌄 풍경 · 단체 · 기타 (메인 인물 없음)',
          badge: `${noFace.filter((i) => i.isSelectedAsACut).length} / ${noFace.length} A컷`,
          items: noFace
        });
      }
    } else {
      // byTeam
      const assignedIds = new Set();
      for (const t of state.teams) {
        const mSet = new Set(t.memberPersonIds);
        const items = state.items.filter((it) =>
          (it.quality.personClusterIds || []).some((pid) => mSet.has(pid))
        );
        items.forEach((it) => assignedIds.add(it.id));
        sections.push({
          title: `👥 ${t.name}`,
          badge: `${items.filter((i) => i.isSelectedAsACut).length} / ${items.length} A컷`,
          items
        });
      }
      const unassigned = state.items.filter((it) => !assignedIds.has(it.id));
      if (unassigned.length > 0) {
        sections.push({
          title: '📂 팀 미배정 사진·영상',
          badge: `${unassigned.filter((i) => i.isSelectedAsACut).length} / ${unassigned.length} A컷`,
          items: unassigned
        });
      }
    }

    for (const sec of sections) {
      const box = document.createElement('div');
      box.className = 'glass-sub date-group';
      box.innerHTML = `
        <div class="group-header">
          <div class="group-title">
            ${sec.avatar ? `<img src="${sec.avatar}" style="width:28px;height:28px;border-radius:9px;object-fit:cover;border:1px solid rgba(255,255,255,0.35);" />` : ''}
            <span>${escapeHtml(sec.title)}</span>
            <span class="chip mint">${escapeHtml(sec.badge)}</span>
          </div>
        </div>
        <div class="media-grid"></div>
      `;
      const g = box.querySelector('.media-grid');
      for (const it of sec.items) g.appendChild(buildMediaCardEl(it, false));
      groupsContainer.appendChild(box);
    }
  }

  // MARK: - Step 3 Renderer (Color Harmony, Aspect, Runtime, VFX, BGM)

  function renderStep3() {
    const cfg = state.config;
    $('chkColorHarmony').checked = cfg.enableColorHarmony;
    $('colorHarmonyStatus').textContent = cfg.enableColorHarmony ? '자동 색감 통일 ON' : '색감 통일 OFF';
    $('colorHarmonyStatus').className = 'chip ' + (cfg.enableColorHarmony ? 'mint' : 'amber');
    qsa('#harmonyModeBtns .seg-pill').forEach((b) =>
      b.classList.toggle('active', b.dataset.hmode === cfg.colorHarmonyMode)
    );
    $('harmonyStrengthSlider').value = Math.round(cfg.colorHarmonyStrength * 100);
    $('harmonyStrengthLabel').textContent = Math.round(cfg.colorHarmonyStrength * 100) + '%';

    // Color Grades
    const cgGrid = $('colorGradeGrid');
    cgGrid.innerHTML = '';
    for (const g of Object.values(R.COLOR_GRADES)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option-card' + (cfg.colorGrade === g.id ? ' active' : '');
      btn.innerHTML = `<div class="option-swatch" style="background:${g.swatch}"></div><div class="option-title">${g.label}</div>`;
      btn.addEventListener('click', () => {
        cfg.colorGrade = g.id;
        renderStep3();
      });
      cgGrid.appendChild(btn);
    }

    // Aspect Ratio
    const aspGrid = $('aspectGrid');
    aspGrid.innerHTML = '';
    for (const a of Object.values(R.ASPECT_PRESETS)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option-card' + (cfg.aspectRatio === a.id ? ' active' : '');
      btn.innerHTML = `<div class="option-title">${a.label}</div><div class="option-sub">${a.sub}</div>`;
      btn.addEventListener('click', () => {
        cfg.aspectRatio = a.id;
        renderStep3();
        updateDock();
      });
      aspGrid.appendChild(btn);
    }

    // Runtime & Transitions
    qsa('#runtimeBtns .seg-pill').forEach((b) =>
      b.classList.toggle('active', Number(b.dataset.rt) === Number(cfg.targetRuntime))
    );
    $('runtimeLabel').textContent = cfg.targetRuntime > 0 ? `${cfg.targetRuntime}초` : '자동';
    $('transDurSlider').value = cfg.transitionDuration;
    $('transDurLabel').textContent = Number(cfg.transitionDuration).toFixed(2) + '초';
    $('transitionSelect').value = cfg.transitionStyle;
    $('motionSelect').value = cfg.motionStyle;
    $('dateStampSelect').value = cfg.dateStampStyle;

    // VFX Grids
    const introGrid = $('introVfxGrid');
    introGrid.innerHTML = '';
    for (const v of R.INTRO_VFX) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option-card' + (cfg.introVfx === v.id ? ' active' : '');
      btn.innerHTML = `<div class="option-swatch" style="background:${v.swatch}"></div><div class="option-title">${v.label}</div><div class="option-sub">${v.sub}</div>`;
      btn.addEventListener('click', () => {
        cfg.introVfx = v.id;
        renderStep3();
      });
      introGrid.appendChild(btn);
    }

    const outroGrid = $('outroVfxGrid');
    outroGrid.innerHTML = '';
    for (const v of R.OUTRO_VFX) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option-card' + (cfg.outroVfx === v.id ? ' active' : '');
      btn.innerHTML = `<div class="option-swatch" style="background:${v.swatch}"></div><div class="option-title">${v.label}</div><div class="option-sub">${v.sub}</div>`;
      btn.addEventListener('click', () => {
        cfg.outroVfx = v.id;
        renderStep3();
      });
      outroGrid.appendChild(btn);
    }

    // BGM Grid
    const bgmGrid = $('bgmGrid');
    bgmGrid.innerHTML = '';
    for (const b of R.BGM_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option-card' + (cfg.bgmPreset === b.id ? ' active' : '');
      btn.innerHTML = `<div class="option-title">${b.label}</div><div class="option-sub">${b.sub}</div>`;
      btn.addEventListener('click', () => {
        cfg.bgmPreset = b.id;
        renderStep3();
      });
      bgmGrid.appendChild(btn);
    }
    $('ccmSearchBox').style.display = cfg.bgmPreset === 'ccmSearch' ? 'block' : 'none';
    $('customAudioBox').style.display = cfg.bgmPreset === 'customFile' ? 'block' : 'none';
    $('bgmVolSlider').value = Math.round(cfg.bgmVolume * 100);
    $('bgmVolLabel').textContent = Math.round(cfg.bgmVolume * 100) + '%';
  }

  // MARK: - CCM & YouTube Link Search (Zero-CORS JSONP + Deezer Backup)

  function jsonpQuery(baseUrl, cbParam = 'callback', timeoutMs = 6000) {
    return new Promise((resolve, reject) => {
      const cb = `__stJsonp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const sep = baseUrl.includes('?') ? '&' : '?';
      const s = document.createElement('script');
      let done = false;
      const clean = () => {
        try { delete window[cb]; } catch (_) { window[cb] = undefined; }
        if (s.parentNode) s.parentNode.removeChild(s);
      };
      const t = setTimeout(() => {
        if (done) return;
        done = true;
        clean();
        reject(new Error('검색 응답 시간 초과'));
      }, timeoutMs);
      window[cb] = (data) => {
        if (done) return;
        done = true;
        clearTimeout(t);
        clean();
        resolve(data);
      };
      s.onerror = () => {
        if (done) return;
        done = true;
        clearTimeout(t);
        clean();
        reject(new Error('검색 서버 연결 실패'));
      };
      s.async = true;
      s.src = `${baseUrl}${sep}${cbParam}=${cb}`;
      document.head.appendChild(s);
    });
  }

  async function searchCCMSongs() {
    let q = ($('ccmQueryInput').value || '').trim() || '마커스워십';
    const box = $('ccmResults');
    const isYT = /youtube\.com\/|youtu\.be\/|music\.youtube\.com\//i.test(q);
    box.innerHTML = `<div class="control-desc">${isYT ? '유튜브 링크 제목 확인 및 CCM 매칭 중...' : 'CCM 음원 검색 중...'}</div>`;

    let resolvedLabel = '';
    if (isYT) {
      try {
        const oe = await jsonpQuery(`https://noembed.com/embed?url=${encodeURIComponent(q)}`, 'callback', 4500);
        if (oe && oe.title) {
          q = oe.title
            .replace(/\[[^\]]*\]/g, ' ')
            .replace(/\([^)]*(?:official|mv|live|lyrics|가사|mr|inst|ver|버전|full|hd|4k)[^)]*\)/gi, ' ')
            .replace(/[|｜\-–—]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          resolvedLabel = `✓ 유튜브 제목 인식: ${q}`;
        }
      } catch (_) {}
    }

    const hasWorship = /ccm|찬양|워십|worship|마커스|어노인팅|제이어스|위러브|히즈윌|손경민|예수전도단|은혜/i.test(q);
    const term = isYT || hasWorship ? q : `${q} CCM`;

    let tracks = [];
    // 1. Apple iTunes KR/US via JSONP (Zero CORS errors on iOS Safari!)
    try {
      const data = await jsonpQuery(
        `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&country=KR&limit=10`
      );
      tracks = (data && data.results ? data.results : [])
        .filter((t) => t.previewUrl)
        .map((t) => ({ trackId: `it-${t.trackId}`, trackName: t.trackName, artistName: t.artistName, previewUrl: t.previewUrl }));
      if (!tracks.length && term !== q) {
        const d2 = await jsonpQuery(
          `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&country=KR&limit=10`
        );
        tracks = (d2 && d2.results ? d2.results : [])
          .filter((t) => t.previewUrl)
          .map((t) => ({ trackId: `it-${t.trackId}`, trackName: t.trackName, artistName: t.artistName, previewUrl: t.previewUrl }));
      }
    } catch (_) {}

    // 2. Deezer JSONP Backup
    if (!tracks.length) {
      try {
        const dz = await jsonpQuery(
          `https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=10&output=jsonp`
        );
        tracks = (dz && dz.data ? dz.data : [])
          .filter((t) => t.preview)
          .map((t) => ({ trackId: `dz-${t.id}`, trackName: t.title, artistName: (t.artist && t.artist.name) || 'CCM', previewUrl: t.preview }));
      } catch (_) {}
    }

    if (tracks.length === 0) {
      box.innerHTML = '<div class="control-desc">검색 결과가 없습니다. 찬양 제목(예: 주 은혜임을, 꽃들도)을 입력하거나 내 오디오 파일을 선택해 주세요.</div>';
      return;
    }

    box.innerHTML = resolvedLabel ? `<div class="control-desc" style="color:#7dd3fc; margin-bottom:4px;">${escapeHtml(resolvedLabel)}</div>` : '';
    for (const tr of tracks) {
      const isSel = state.config.selectedCcmTrack && state.config.selectedCcmTrack.trackId === tr.trackId;
      const row = document.createElement('div');
      row.className = 'ccm-row' + (isSel ? ' selected' : '');
      row.innerHTML = `
        <div style="min-width:0; flex:1;">
          <div class="media-name">${escapeHtml(tr.trackName)}</div>
          <div class="media-reason">${escapeHtml(tr.artistName)} · 30초 미리듣기</div>
        </div>
        <button class="btn btn-xs ${isSel ? 'btn-emerald' : 'btn-primary'}" type="button">${isSel ? '✓ 적용됨' : '선택'}</button>
      `;
      row.querySelector('button').addEventListener('click', async () => {
        showToast(`"${tr.trackName}" CCM 적용 중...`);
        state.config.selectedCcmTrack = tr;
        state.config.bgmPreset = 'ccmSearch';
        state.customAudioBuffer = null;

        // Fetch via direct or whitelisted Cloudflare CORS audio proxy so Safari decodes the REAL CCM song into AudioBuffer!
        try {
          const arr = window.LuminaProMP4
            ? await window.LuminaProMP4.fetchAudioWithCorsFallback(tr.previewUrl, 7000)
            : await (await fetch(tr.previewUrl)).arrayBuffer();
          const ctx = new (window.AudioContext || window.webkitAudioContext)();
          state.customAudioBuffer = await ctx.decodeAudioData(arr.slice(0));
          ctx.close().catch(() => {});
        } catch (_) {}

        showToast(`✓ "${tr.trackName}" 적용 완료! 미리듣기로 확인해 보세요`);
        searchCCMSongs();
      });
      box.appendChild(row);
    }
  }

  async function loadCustomAudioFile(file) {
    if (!file) return;
    try {
      const arr = await file.arrayBuffer();
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      state.customAudioBuffer = await ctx.decodeAudioData(arr);
      ctx.close().catch(() => {});
      state.customAudioName = file.name;
      $('customAudioName').textContent = `✓ ${file.name} (${Math.round(state.customAudioBuffer.duration)}초)`;
      showToast(`"${file.name}" 오디오 적용 완료`);
    } catch (_) {
      showToast('오디오 파일을 해석하지 못했습니다 (MP3/M4A/WAV 권장)');
    }
  }

  // MARK: - Step 4 Renderer (Live Canvas Preview + Video Export)

  async function preloadMediaElements(aCuts) {
    for (const item of aCuts) {
      if (state.mediaCache[item.id]) continue;
      try {
        if (item.kind === 'video') {
          const v = document.createElement('video');
          v.src = item.url;
          v.muted = true;
          v.playsInline = true;
          v.loop = true;
          await new Promise((res) => {
            v.onloadeddata = () => res();
            v.onerror = () => res();
            setTimeout(res, 2000);
          });
          state.mediaCache[item.id] = v;
        } else {
          state.mediaCache[item.id] = await loadImageElement(item.url);
        }
      } catch (_) {}
    }
  }

  async function renderStep4() {
    recomputeColorHarmony();
    const aCuts = getACuts();
    const asp = R.ASPECT_PRESETS[state.config.aspectRatio] || R.ASPECT_PRESETS.portrait9x16;
    const canvas = $('previewCanvas');
    canvas.width = asp.w;
    canvas.height = asp.h;

    await preloadMediaElements(aCuts);
    const tl = R.buildTimeline(aCuts, state.config, state.teams, state.profiles);
    state.previewTime = 0;
    $('previewScrubber').max = Math.max(0.1, tl.totalDuration).toFixed(1);
    $('previewScrubber').value = 0;
    $('previewTimeLabel').textContent = `0.0초 / ${tl.totalDuration.toFixed(1)}초`;
    $('confirmSummaryBadge').textContent = `${aCuts.length}컷 · ${tl.totalDuration.toFixed(1)}초`;

    // Render summary tiles
    const includedNames = state.profiles
      .filter((p) => p.mode !== 'excluded')
      .slice(0, 3)
      .map((p) => p.displayName)
      .join(', ');
    const bgmLabel =
      state.config.bgmPreset === 'ccmSearch' && state.config.selectedCcmTrack
        ? state.config.selectedCcmTrack.trackName
        : (R.BGM_PRESETS.find((b) => b.id === state.config.bgmPreset) || {}).label || 'BGM';

    $('finalSummaryGrid').innerHTML = `
      <div class="stat-box"><div class="stat-val">${aCuts.length}컷</div><div class="stat-lbl">최종 A컷</div></div>
      <div class="stat-box"><div class="stat-val">${tl.totalDuration.toFixed(1)}초</div><div class="stat-lbl">${asp.label}</div></div>
      <div class="stat-box"><div class="stat-val">${state.profiles.length}명</div><div class="stat-lbl">${escapeHtml(includedNames || '풍경/전체')}</div></div>
      <div class="stat-box"><div class="stat-val">${state.config.enableColorHarmony ? 'ON' : 'OFF'}</div><div class="stat-lbl">색감통일 · ${escapeHtml(bgmLabel.slice(0, 10))}</div></div>
    `;

    const ctx = canvas.getContext('2d');
    R.renderFrameAtTime(ctx, 0.4, tl, state.config, state.colorCorrections, state.mediaCache);
  }

  function startPreviewPlayback() {
    const aCuts = getACuts();
    if (aCuts.length === 0) return;
    if (state.previewPlaying) {
      stopPreviewPlayback();
      return;
    }

    const tl = R.buildTimeline(aCuts, state.config, state.teams, state.profiles);
    if (state.previewTime >= tl.totalDuration - 0.1) state.previewTime = 0;

    state.previewPlaying = true;
    $('btnPlayPreview').textContent = '⏸ 일시정지';
    state.previewLastTs = performance.now();

    // Start BGM audio
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      state.previewAudioCtx = new AudioCtx();
      state.previewAudioCtx.resume();
      state.previewBgmHandle = R.createBGMPlayback(
        state.previewAudioCtx,
        state.previewAudioCtx.destination,
        state.config,
        Math.max(1, tl.totalDuration - state.previewTime),
        state.customAudioBuffer
      );
    } catch (_) {}

    const canvas = $('previewCanvas');
    const ctx = canvas.getContext('2d');

    const tick = (ts) => {
      if (!state.previewPlaying) return;
      const dt = Math.min(0.1, (ts - state.previewLastTs) / 1000);
      state.previewLastTs = ts;
      state.previewTime += dt;

      if (state.previewTime >= tl.totalDuration) {
        state.previewTime = tl.totalDuration;
        R.renderFrameAtTime(ctx, state.previewTime, tl, state.config, state.colorCorrections, state.mediaCache);
        $('previewScrubber').value = state.previewTime.toFixed(1);
        $('previewTimeLabel').textContent = `${state.previewTime.toFixed(1)}초 / ${tl.totalDuration.toFixed(1)}초`;
        stopPreviewPlayback();
        return;
      }

      // Sync any active video element
      for (const seg of tl.segments) {
        if (seg.item.kind === 'video' && state.previewTime >= seg.start && state.previewTime <= seg.end) {
          const v = state.mediaCache[seg.item.id];
          if (v && v.paused) v.play().catch(() => {});
        }
      }

      R.renderFrameAtTime(ctx, state.previewTime, tl, state.config, state.colorCorrections, state.mediaCache);
      $('previewScrubber').value = state.previewTime.toFixed(1);
      $('previewTimeLabel').textContent = `${state.previewTime.toFixed(1)}초 / ${tl.totalDuration.toFixed(1)}초`;
      state.previewRaf = requestAnimationFrame(tick);
    };
    state.previewRaf = requestAnimationFrame(tick);
  }

  function stopPreviewPlayback() {
    state.previewPlaying = false;
    $('btnPlayPreview').textContent = '▶ 프리뷰 재생';
    if (state.previewRaf) cancelAnimationFrame(state.previewRaf);
    state.previewRaf = null;
    if (state.previewBgmHandle) {
      state.previewBgmHandle.stop();
      state.previewBgmHandle = null;
    }
    if (state.previewAudioCtx) {
      state.previewAudioCtx.close().catch(() => {});
      state.previewAudioCtx = null;
    }
    for (const el of Object.values(state.mediaCache)) {
      if (el && el.tagName === 'VIDEO' && !el.paused) {
        try { el.pause(); } catch (_) {}
      }
    }
  }

  // Broadcast-Standard ProPresenter-Compatible H.264 + AAC fastStart MP4 Export
  // (Uses WebCodecs + mp4-muxer for CFR 30fps H.264/AAC MP4; falls back cleanly to fixed MediaRecorder)
  async function renderAndExportVideo() {
    const aCuts = getACuts();
    if (aCuts.length === 0) {
      showToast('A컷이 1장 이상 필요합니다');
      return;
    }

    stopPreviewPlayback();

    // Unlock AudioContext synchronously inside user click gesture (required by iOS Safari!)
    let fallbackAudioCtx = null;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      fallbackAudioCtx = new AudioCtx();
      fallbackAudioCtx.resume().catch(() => {});
    } catch (_) {}

    await preloadMediaElements(aCuts);

    const tl = R.buildTimeline(aCuts, state.config, state.teams, state.profiles);
    const asp = R.ASPECT_PRESETS[state.config.aspectRatio] || R.ASPECT_PRESETS.portrait9x16;
    const canvas = $('previewCanvas');
    canvas.width = asp.w & ~1;
    canvas.height = asp.h & ~1;
    const ctx = canvas.getContext('2d');

    $('btnRenderVideo').disabled = true;
    $('renderProgressWrap').style.display = 'block';
    $('exportResultCard').style.display = 'none';
    $('renderProgressPct').textContent = '0%';
    $('renderProgressFill').style.width = '0%';

    // Mount any embedded <video> clips in a viewport-visible micro-compositor so iOS Safari decodes real frames
    const videoHost = document.createElement('div');
    videoHost.style.cssText = 'position:fixed;top:0;left:0;width:2px;height:2px;opacity:0.01;pointer-events:none;overflow:hidden;z-index:-1;';
    document.body.appendChild(videoHost);
    for (const el of Object.values(state.mediaCache)) {
      if (el && el.tagName === 'VIDEO' && !el.parentNode) {
        el.muted = true;
        el.playsInline = true;
        videoHost.appendChild(el);
      }
    }

    let blob = null;
    let codecSummary = 'H.264 + AAC (표준 MP4)';
    state.exportedExt = 'mp4';

    try {
      // PATH 1 (PREFERRED): Broadcast-Standard H.264 + AAC fastStart MP4 via WebCodecs + mp4-muxer
      // 100% compatible with ProPresenter (프로영사), QuickTime, macOS, Windows, iPhone & YouTube!
      const proEnc = window.LuminaProMP4;
      const canProMP4 = proEnc && await proEnc.isProMP4Supported(canvas.width, canvas.height, 30);

      if (canProMP4) {
        if (fallbackAudioCtx) { fallbackAudioCtx.close().catch(() => {}); fallbackAudioCtx = null; }
        const fps = 30;
        const totalFrames = Math.max(1, Math.ceil(tl.totalDuration * fps));
        const hasAudio = state.config.bgmPreset !== 'none';
        $('renderProgressText').textContent = `프로영사 호환 H.264/AAC MP4 인코더 준비 중 (${canvas.width}×${canvas.height})...`;

        // If user selected a searched CCM track whose AudioBuffer wasn't decoded yet, fetch via CORS proxy now!
        if (hasAudio && state.config.bgmPreset === 'ccmSearch' && !state.customAudioBuffer && state.config.selectedCcmTrack && state.config.selectedCcmTrack.previewUrl) {
          try {
            $('renderProgressText').textContent = `선택한 CCM("${state.config.selectedCcmTrack.trackName}") 음원 불러오는 중...`;
            const arr = await proEnc.fetchAudioWithCorsFallback(state.config.selectedCcmTrack.previewUrl, 8000);
            const tmpCtx = new (window.AudioContext || window.webkitAudioContext)();
            state.customAudioBuffer = await tmpCtx.decodeAudioData(arr.slice(0));
            tmpCtx.close().catch(() => {});
          } catch (_) {}
        }

        const session = await proEnc.createProMP4Session({
          canvas,
          width: canvas.width,
          height: canvas.height,
          fps,
          bitrate: 5_000_000,
          hasAudio,
          sampleRate: 44100
        });
        codecSummary = `${session.codecLabel} · 프로영사 호환`;

        try {
          // 1. Render & encode 44.1kHz stereo AAC audio offline (fast, sample-accurate)
          if (session.hasAudio) {
            $('renderProgressText').textContent = '오디오(AAC 44.1kHz) 믹싱 중...';
            const OffCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
            if (OffCtx) {
              const totalSamples = Math.max(44100, Math.ceil(tl.totalDuration * 44100));
              const offCtx = new OffCtx(2, totalSamples, 44100);
              R.createBGMPlayback(offCtx, offCtx.destination, state.config, tl.totalDuration, state.customAudioBuffer);
              const renderedBuf = await offCtx.startRendering();
              await session.encodeAudioBuffer(renderedBuf);
            }
          }

          // 2. Render & encode every frame offline at exact constant 30fps (3~6x faster than real-time!)
          for (let f = 0; f < totalFrames; f++) {
            const t = Math.min(tl.totalDuration, f / fps);

            // Sync embedded video clips to exact frame timestamp
            for (const seg of tl.segments) {
              if (seg.item.kind === 'video' && t >= seg.start && t <= seg.end) {
                const v = state.mediaCache[seg.item.id];
                if (v && Number.isFinite(v.duration) && v.duration > 0) {
                  const targetT = Math.min(v.duration - 0.04, Math.max(0, t - seg.start));
                  if (Math.abs((v.currentTime || 0) - targetT) > 0.035) {
                    await new Promise((res) => {
                      let done = false;
                      const fin = () => { if (!done) { done = true; res(); } };
                      const tm = setTimeout(fin, 180);
                      v.addEventListener('seeked', () => { clearTimeout(tm); fin(); }, { once: true });
                      try { v.currentTime = targetT; } catch (_) { clearTimeout(tm); fin(); }
                    });
                  }
                }
              }
            }

            R.renderFrameAtTime(ctx, t, tl, state.config, state.colorCorrections, state.mediaCache);
            await session.encodeCanvasFrame(canvas, f);

            if (f % 3 === 0 || f === totalFrames - 1) {
              const pct = Math.min(98, Math.round(((f + 1) / totalFrames) * 96));
              $('renderProgressText').textContent = `프로영사 표준 H.264 MP4 제작 중 (${f + 1}/${totalFrames} 프레임)...`;
              $('renderProgressFill').style.width = pct + '%';
              $('renderProgressPct').textContent = pct + '%';
              $('previewScrubber').value = t.toFixed(1);
              $('previewTimeLabel').textContent = `${t.toFixed(1)}초 / ${tl.totalDuration.toFixed(1)}초`;
              await new Promise((r) => setTimeout(r, 0));
            }
          }

          $('renderProgressText').textContent = 'MP4 파일 마무리 중 (fastStart)...';
          $('renderProgressFill').style.width = '99%';
          $('renderProgressPct').textContent = '99%';
          blob = await session.finalize();
        } catch (proErr) {
          console.warn('Pro MP4 path failed, falling back to MediaRecorder:', proErr);
          session.abort();
          blob = null;
        }
      }

      // PATH 2 (SAFE FALLBACK): Non-timesliced MediaRecorder if WebCodecs unavailable
      if (!blob) {
        if (typeof MediaRecorder === 'undefined') {
          throw new Error('이 브라우저는 영상 내보내기를 지원하지 않습니다. 최신 Safari 또는 Chrome을 사용해 주세요.');
        }
        const mimeType = MediaRecorder.isTypeSupported('video/mp4') ? 'video/mp4' : R.pickSupportedRecorderMime();
        const isMp4 = mimeType.includes('mp4');
        state.exportedExt = isMp4 ? 'mp4' : 'webm';
        codecSummary = isMp4 ? 'MP4 (호환 모드)' : 'WebM (호환 모드)';
        $('renderProgressText').textContent = `영상 제작 중 (${canvas.width}×${canvas.height} · ${state.exportedExt.toUpperCase()})...`;

        const canvasStream = canvas.captureStream(30);
        let bgmHandle = null;
        const tracks = [...canvasStream.getVideoTracks()];
        try {
          if (!fallbackAudioCtx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            fallbackAudioCtx = new AudioCtx();
          }
          await fallbackAudioCtx.resume();
          const dest = fallbackAudioCtx.createMediaStreamDestination();
          bgmHandle = R.createBGMPlayback(fallbackAudioCtx, dest, state.config, tl.totalDuration, state.customAudioBuffer);
          tracks.push(...dest.stream.getAudioTracks());
        } catch (_) {}

        const combinedStream = new MediaStream(tracks);
        const chunks = [];
        const recOpts = { videoBitsPerSecond: 4500000 };
        if (mimeType) recOpts.mimeType = mimeType;
        let recorder;
        try { recorder = new MediaRecorder(combinedStream, recOpts); }
        catch (_) { recorder = new MediaRecorder(combinedStream); }

        recorder.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };
        const finishedPromise = new Promise((resolve) => { recorder.onstop = () => resolve(); });

        // Start WITHOUT fragmented timeslice so Safari emits a cleaner single moov container
        recorder.start();
        const startWall = performance.now();

        await new Promise((resolve) => {
          const stepFrame = () => {
            const elapsed = (performance.now() - startWall) / 1000;
            const t = Math.min(tl.totalDuration, elapsed);
            for (const seg of tl.segments) {
              if (seg.item.kind === 'video') {
                const v = state.mediaCache[seg.item.id];
                if (v) {
                  if (t >= seg.start && t <= seg.end && v.paused) { v.currentTime = 0; v.play().catch(() => {}); }
                  else if ((t < seg.start || t > seg.end) && !v.paused) { v.pause(); }
                }
              }
            }
            R.renderFrameAtTime(ctx, t, tl, state.config, state.colorCorrections, state.mediaCache);
            const pct = Math.min(100, Math.round((t / Math.max(0.1, tl.totalDuration)) * 100));
            $('renderProgressFill').style.width = pct + '%';
            $('renderProgressPct').textContent = pct + '%';
            $('previewScrubber').value = t.toFixed(1);
            $('previewTimeLabel').textContent = `${t.toFixed(1)}초 / ${tl.totalDuration.toFixed(1)}초`;
            if (elapsed >= tl.totalDuration) resolve();
            else requestAnimationFrame(stepFrame);
          };
          requestAnimationFrame(stepFrame);
        });

        try { recorder.stop(); } catch (_) {}
        await finishedPromise;
        if (bgmHandle) bgmHandle.stop();
        blob = new Blob(chunks, { type: mimeType || (isMp4 ? 'video/mp4' : 'video/webm') });
      }

      if (state.exportedUrl) URL.revokeObjectURL(state.exportedUrl);
      state.exportedBlob = blob;
      state.exportedUrl = URL.createObjectURL(blob);

      const mb = (blob.size / (1024 * 1024)).toFixed(2);
      const filename = `LuminaCut_${formatDateKey(new Date())}.${state.exportedExt}`;

      $('exportedVideoEl').src = state.exportedUrl;
      $('btnDownloadVideo').href = state.exportedUrl;
      $('btnDownloadVideo').download = filename;
      $('exportResultMeta').textContent = `${filename} · ${mb} MB · ${canvas.width}×${canvas.height} · ${tl.totalDuration.toFixed(1)}초 · ${codecSummary}`;
      $('exportResultCard').style.display = 'block';
      $('renderProgressFill').style.width = '100%';
      $('renderProgressPct').textContent = '100%';
      $('renderProgressText').textContent = `✅ 완성! (${codecSummary})`;
      showToast('프로영사 호환 표준 MP4 영상이 완성되었습니다! 🎉');
    } catch (err) {
      showToast('영상 제작 오류: ' + (err && err.message ? err.message : String(err)));
      $('renderProgressText').textContent = '영상 제작 실패';
    } finally {
      if (fallbackAudioCtx) fallbackAudioCtx.close().catch(() => {});
      for (const el of Object.values(state.mediaCache)) {
        if (el && el.tagName === 'VIDEO') try { el.pause(); } catch (_) {}
      }
      if (videoHost.parentNode) videoHost.parentNode.removeChild(videoHost);
      $('btnRenderVideo').disabled = false;
    }
  }

  async function shareExportedVideo() {
    if (!state.exportedBlob) return;
    const filename = `LuminaCut_${formatDateKey(new Date())}.${state.exportedExt}`;
    const file = new File([state.exportedBlob], filename, { type: state.exportedBlob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: state.config.videoTitle || 'LuminaCut 완성 영상'
        });
        return;
      } catch (_) {}
    }
    $('btnDownloadVideo').click();
  }

  function exportClaudeEditPlanJson() {
    const aCuts = getACuts();
    const tl = R.buildTimeline(aCuts, state.config, state.teams, state.profiles);
    const payload = {
      app: 'LuminaCut Studio Web',
      generatedAt: new Date().toISOString(),
      config: state.config,
      people: state.profiles.map((p) => ({
        id: p.id,
        name: p.displayName,
        mode: p.mode,
        photoCount: p.mediaIds.length
      })),
      teams: state.teams,
      timelineSeconds: Number(tl.totalDuration.toFixed(2)),
      aCuts: tl.segments.map((s) => ({
        order: s.index + 1,
        fileName: s.item.fileName,
        kind: s.item.kind,
        date: s.item.displayDate,
        score: s.item.quality.totalScore,
        mainSubject: s.item.quality.isMainSubjectDetected,
        people: (s.item.quality.personClusterIds || []).map((id) => (getProfile(id) || {}).displayName || `인물 ${id}`),
        chapter: s.chapterLabel,
        colorCorrection: state.colorCorrections[s.item.id] || null,
        startSec: Number(s.start.toFixed(2)),
        endSec: Number(s.end.toFixed(2))
      }))
    };
    const jsonText = JSON.stringify(payload, null, 2);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(jsonText).catch(() => {});
    }
    const blob = new Blob([jsonText], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `LuminaCut_Claude_Plan_${formatDateKey(new Date())}.json`;
    a.click();
    showToast('클로드 편집 기획서 JSON이 복사 및 다운로드되었습니다');
  }

  // MARK: - Modals (Lightbox & Face Zoom)

  function openLightbox(itemId) {
    const item = state.items.find((it) => it.id === itemId);
    if (!item) return;
    state.lightboxItemId = itemId;
    $('lbTitle').textContent = item.fileName;
    $('lbSub').textContent = `${item.displayDate} · ${item.width}×${item.height}` +
      (item.isAnalyzed ? ` · 점수 ${Math.round(item.quality.totalScore)}점 · ${item.quality.summaryReason}` : '');

    const stage = $('lbStage');
    stage.innerHTML = '';
    if (item.kind === 'video') {
      const v = document.createElement('video');
      v.src = item.url;
      v.controls = true;
      v.playsInline = true;
      stage.appendChild(v);
      $('lbZoomBtns').style.display = 'none';
    } else {
      const img = document.createElement('img');
      img.id = 'lbZoomImg';
      img.src = item.url;
      img.alt = item.fileName;
      stage.appendChild(img);
      $('lbZoomBtns').style.display = 'flex';
    }

    $('lbToggleACut').textContent = item.isSelectedAsACut ? '✓ A컷 해제' : '+ A컷 포함';
    $('lbToggleACut').style.display = item.isAnalyzed ? 'inline-flex' : 'none';

    const pRow = $('lbPersonRow');
    const pChips = $('lbPersonChips');
    const pids = item.quality.personClusterIds || [];
    if (pids.length > 0) {
      pRow.style.display = 'block';
      pChips.innerHTML = '';
      for (const pid of pids) {
        const prof = getProfile(pid);
        if (!prof) continue;
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'btn btn-xs';
        chip.textContent = `👤 ${prof.displayName} · 분류 해제 ✕`;
        chip.addEventListener('click', () => detachPersonFromItem(item.id, pid));
        pChips.appendChild(chip);
      }
    } else {
      pRow.style.display = 'none';
    }

    $('lightboxModal').classList.add('open');
  }

  function closeLightbox() {
    $('lightboxModal').classList.remove('open');
    state.lightboxItemId = null;
    $('lbStage').innerHTML = '';
  }

  function openFaceModal(personId) {
    const prof = getProfile(personId);
    if (!prof) return;
    state.faceModalPersonId = personId;
    $('fmTitle').textContent = `${prof.displayName} · 얼굴 확대`;
    $('fmSub').textContent = `등장 사진 ${prof.mediaIds.length}장`;
    $('fmAvatarImg').src = prof.avatarDataUrl;
    $('fmNameInput').value = prof.displayName;

    qsa('#fmModeBtns .seg-pill').forEach((b) =>
      b.classList.toggle('active', b.dataset.pmode === prof.mode)
    );

    const others = state.profiles.filter((p) => p.id !== personId);
    const mergeBox = $('fmMergeBox');
    const mergeSel = $('fmMergeSelect');
    if (others.length > 0) {
      mergeBox.style.display = 'flex';
      mergeSel.innerHTML = others
        .map((o) => `<option value="${o.id}">${escapeHtml(o.displayName)} (${o.mediaIds.length}장)</option>`)
        .join('');
    } else {
      mergeBox.style.display = 'none';
    }

    $('faceModal').classList.add('open');
  }

  function closeFaceModal() {
    $('faceModal').classList.remove('open');
    state.faceModalPersonId = null;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // MARK: - Event Bindings

  function bindEvents() {
    // Stepper
    qsa('.step-btn').forEach((btn) =>
      btn.addEventListener('click', () => goToStep(Number(btn.dataset.step)))
    );
    $('btnPrevStep').addEventListener('click', () => goToStep(Math.max(0, state.step - 1)));
    $('btnNextStep').addEventListener('click', () => goToStep(Math.min(3, state.step + 1)));

    // File upload
    const triggerPick = () => $('fileInput').click();
    $('btnPickFiles').addEventListener('click', (e) => { e.stopPropagation(); triggerPick(); });
    $('btnAddMoreTop').addEventListener('click', (e) => { e.stopPropagation(); triggerPick(); });
    $('btnAddMore').addEventListener('click', triggerPick);
    $('dropzone').addEventListener('click', triggerPick);
    $('dropzone').addEventListener('dragover', (e) => { e.preventDefault(); $('dropzone').classList.add('dragover'); });
    $('dropzone').addEventListener('dragleave', () => $('dropzone').classList.remove('dragover'));
    $('dropzone').addEventListener('drop', (e) => {
      e.preventDefault();
      $('dropzone').classList.remove('dragover');
      ingestFiles(e.dataTransfer.files);
    });
    $('fileInput').addEventListener('change', (e) => {
      ingestFiles(e.target.files);
      e.target.value = '';
    });

    // Step 1 pre-curation delete controls
    $('btnToggleDeleteMode').addEventListener('click', () => {
      state.deleteMode = !state.deleteMode;
      state.deleteSelectedIds.clear();
      renderStep1();
    });
    $('btnDeleteSelected').addEventListener('click', () => deleteItemsByIds(state.deleteSelectedIds));
    $('btnClearAll').addEventListener('click', () => {
      if (state.items.length === 0) return;
      deleteItemsByIds(state.items.map((i) => i.id));
      state.isAnalyzedOnce = false;
    });
    $('btnStartAnalysis').addEventListener('click', runFullAnalysis);

    // Step 2 controls
    $('btnReAnalyzeAll').addEventListener('click', runFullAnalysis);
    $('btnAutoRePickACuts').addEventListener('click', () => {
      recomputeACuts();
      renderStep2();
      showToast(`A컷 ${getACuts().length}장 자동 재선별 완료`);
    });

    qsa('#sensitivityBtns .seg-pill').forEach((btn) =>
      btn.addEventListener('click', () => {
        state.analysisSettings.sensitivity = btn.dataset.sens;
        reclusterFromCache(false);
        showToast(`인물 분류 민감도: ${btn.textContent}`);
      })
    );
    $('maxPerPersonSlider').addEventListener('input', (e) => {
      state.analysisSettings.maxPerPerson = Number(e.target.value);
      recomputeACuts();
      renderStep2();
    });
    $('chkMainCentered').addEventListener('change', (e) => {
      state.analysisSettings.onlyMainCenteredPerson = e.target.checked;
      reclusterFromCache(false);
    });
    $('chkIgnoreTiny').addEventListener('change', (e) => {
      state.analysisSettings.ignoreTinyBackgroundFaces = e.target.checked;
      reclusterFromCache(false);
    });

    // 4x4 Person pager
    $('btnPersonPrev').addEventListener('click', () => { state.personPage--; renderStep2(); });
    $('btnPersonNext').addEventListener('click', () => { state.personPage++; renderStep2(); });

    // Team builder
    $('btnTeamMode').addEventListener('click', () => {
      state.teamMode = !state.teamMode;
      state.teamPickedPersonIds.clear();
      renderStep2();
    });
    $('btnCancelTeamMode').addEventListener('click', () => {
      state.teamMode = false;
      state.teamPickedPersonIds.clear();
      renderStep2();
    });
    $('btnCreateTeam').addEventListener('click', () => {
      const name = ($('teamNameInput').value || '').trim();
      if (!name) { showToast('팀 이름을 입력해 주세요'); return; }
      if (state.teamPickedPersonIds.size === 0) { showToast('팀에 포함할 인물을 1명 이상 선택해 주세요'); return; }
      state.teams.push({
        id: uid(),
        name,
        memberPersonIds: [...state.teamPickedPersonIds],
        accentColor: TEAM_COLORS[state.teams.length % TEAM_COLORS.length],
        mode: 'auto'
      });
      $('teamNameInput').value = '';
      state.teamMode = false;
      state.teamPickedPersonIds.clear();
      state.config.timelineOrder = 'byTeamChapters';
      recomputeACuts();
      renderStep2();
      showToast(`"${name}" 팀이 생성되었습니다`);
    });

    qsa('#timelineOrderBtns .seg-pill').forEach((btn) =>
      btn.addEventListener('click', () => {
        state.config.timelineOrder = btn.dataset.order;
        renderStep2();
      })
    );

    qsa('#curationTabBtns .seg-pill').forEach((btn) =>
      btn.addEventListener('click', () => {
        state.curationTab = btn.dataset.tab;
        renderStep2();
      })
    );

    // Step 3 controls
    $('chkColorHarmony').addEventListener('change', (e) => {
      state.config.enableColorHarmony = e.target.checked;
      recomputeColorHarmony();
      renderStep3();
      updateDock();
    });
    qsa('#harmonyModeBtns .seg-pill').forEach((btn) =>
      btn.addEventListener('click', () => {
        state.config.colorHarmonyMode = btn.dataset.hmode;
        recomputeColorHarmony();
        renderStep3();
      })
    );
    $('harmonyStrengthSlider').addEventListener('input', (e) => {
      state.config.colorHarmonyStrength = Number(e.target.value) / 100;
      $('harmonyStrengthLabel').textContent = e.target.value + '%';
      recomputeColorHarmony();
    });

    qsa('#runtimeBtns .seg-pill').forEach((btn) =>
      btn.addEventListener('click', () => {
        state.config.targetRuntime = Number(btn.dataset.rt);
        $('customRuntimeInput').value = '';
        renderStep3();
      })
    );
    $('customRuntimeInput').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      state.config.targetRuntime = v >= 5 ? v : 0;
      $('runtimeLabel').textContent = state.config.targetRuntime > 0 ? `${state.config.targetRuntime}초` : '자동';
    });
    $('transDurSlider').addEventListener('input', (e) => {
      state.config.transitionDuration = Number(e.target.value);
      $('transDurLabel').textContent = state.config.transitionDuration.toFixed(2) + '초';
    });
    $('transitionSelect').addEventListener('change', (e) => { state.config.transitionStyle = e.target.value; });
    $('motionSelect').addEventListener('change', (e) => { state.config.motionStyle = e.target.value; });
    $('dateStampSelect').addEventListener('change', (e) => { state.config.dateStampStyle = e.target.value; });

    $('videoTitleInput').addEventListener('input', (e) => { state.config.videoTitle = e.target.value; });
    $('videoSubtitleInput').addEventListener('input', (e) => { state.config.videoSubtitle = e.target.value; });
    $('outroTitleInput').addEventListener('input', (e) => { state.config.outroText = e.target.value; });
    $('outroSubInput').addEventListener('input', (e) => { state.config.outroSubText = e.target.value; });

    $('btnSearchCcm').addEventListener('click', searchCCMSongs);
    $('ccmQueryInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') searchCCMSongs(); });
    $('btnPickAudio').addEventListener('click', () => $('audioFileInput').click());
    $('audioFileInput').addEventListener('change', (e) => loadCustomAudioFile(e.target.files[0]));
    $('bgmVolSlider').addEventListener('input', (e) => {
      state.config.bgmVolume = Number(e.target.value) / 100;
      $('bgmVolLabel').textContent = e.target.value + '%';
    });

    let testBgmCtx = null;
    let testBgmHandle = null;
    let testRemoteAudio = null;
    $('btnTestBgm').addEventListener('click', () => {
      if (testBgmHandle || testRemoteAudio) {
        if (testBgmHandle) { testBgmHandle.stop(); testBgmHandle = null; }
        if (testBgmCtx) { testBgmCtx.close().catch(() => {}); testBgmCtx = null; }
        if (testRemoteAudio) { testRemoteAudio.pause(); testRemoteAudio = null; }
        $('btnTestBgm').textContent = '🔊 BGM 미리듣기';
        return;
      }
      if (state.config.bgmPreset === 'none') {
        showToast('BGM이 "없음"으로 설정되어 있습니다');
        return;
      }
      // If remote CCM track couldn't be CORS-fetched into AudioBuffer, play directly via native <audio>
      if (state.config.bgmPreset === 'ccmSearch' && !state.customAudioBuffer && state.config.selectedCcmTrack && state.config.selectedCcmTrack.previewUrl) {
        testRemoteAudio = new Audio(state.config.selectedCcmTrack.previewUrl);
        testRemoteAudio.volume = state.config.bgmVolume;
        testRemoteAudio.play().catch(() => showToast('오디오 재생을 시작할 수 없습니다'));
        $('btnTestBgm').textContent = '⏹ 미리듣기 정지';
        testRemoteAudio.onended = () => { testRemoteAudio = null; $('btnTestBgm').textContent = '🔊 BGM 미리듣기'; };
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      testBgmCtx = new AudioCtx();
      testBgmCtx.resume();
      testBgmHandle = R.createBGMPlayback(testBgmCtx, testBgmCtx.destination, state.config, 8, state.customAudioBuffer);
      $('btnTestBgm').textContent = '⏹ 미리듣기 정지';
      setTimeout(() => {
        if (testBgmHandle) {
          testBgmHandle.stop();
          testBgmHandle = null;
          if (testBgmCtx) testBgmCtx.close().catch(() => {});
          testBgmCtx = null;
          $('btnTestBgm').textContent = '🔊 BGM 미리듣기';
        }
      }, 8100);
    });

    // Step 4 controls
    $('btnPlayPreview').addEventListener('click', startPreviewPlayback);
    $('btnStopPreview').addEventListener('click', () => {
      stopPreviewPlayback();
      state.previewTime = 0;
      const tl = R.buildTimeline(getACuts(), state.config, state.teams, state.profiles);
      const canvas = $('previewCanvas');
      R.renderFrameAtTime(canvas.getContext('2d'), 0.4, tl, state.config, state.colorCorrections, state.mediaCache);
      $('previewScrubber').value = 0;
      $('previewTimeLabel').textContent = `0.0초 / ${tl.totalDuration.toFixed(1)}초`;
    });
    $('previewScrubber').addEventListener('input', (e) => {
      stopPreviewPlayback();
      const t = Number(e.target.value);
      state.previewTime = t;
      const tl = R.buildTimeline(getACuts(), state.config, state.teams, state.profiles);
      const canvas = $('previewCanvas');
      R.renderFrameAtTime(canvas.getContext('2d'), t, tl, state.config, state.colorCorrections, state.mediaCache);
      $('previewTimeLabel').textContent = `${t.toFixed(1)}초 / ${tl.totalDuration.toFixed(1)}초`;
    });

    $('btnRenderVideo').addEventListener('click', renderAndExportVideo);
    $('btnShareVideo').addEventListener('click', shareExportedVideo);
    $('btnExportClaudeJson').addEventListener('click', exportClaudeEditPlanJson);
    if ($('btnOpenDirectEdit')) $('btnOpenDirectEdit').addEventListener('click', openStudioDirectEditor);
    if ($('btnOpenDirectEditExport')) $('btnOpenDirectEditExport').addEventListener('click', openStudioDirectEditor);

    // Lightbox modal
    $('btnCloseLightbox').addEventListener('click', closeLightbox);
    $('lightboxModal').addEventListener('click', (e) => { if (e.target === $('lightboxModal')) closeLightbox(); });
    qsa('#lbZoomBtns button').forEach((b) =>
      b.addEventListener('click', () => {
        const img = $('lbZoomImg');
        if (img) img.style.transform = `scale(${b.dataset.zoom})`;
      })
    );
    $('lbToggleACut').addEventListener('click', () => {
      const it = state.items.find((x) => x.id === state.lightboxItemId);
      if (!it) return;
      it.isSelectedAsACut = !it.isSelectedAsACut;
      recomputeColorHarmony();
      if (state.step === 1) renderStep2();
      updateDock();
      openLightbox(it.id);
    });
    $('lbDeleteItem').addEventListener('click', () => {
      const id = state.lightboxItemId;
      closeLightbox();
      if (id) deleteItemsByIds([id]);
    });

    // Face Zoom modal
    $('btnCloseFaceModal').addEventListener('click', closeFaceModal);
    $('faceModal').addEventListener('click', (e) => { if (e.target === $('faceModal')) closeFaceModal(); });
    $('btnFmSaveName').addEventListener('click', () => {
      if (state.faceModalPersonId != null) {
        renamePerson(state.faceModalPersonId, $('fmNameInput').value);
        closeFaceModal();
      }
    });
    qsa('#fmModeBtns .seg-pill').forEach((b) =>
      b.addEventListener('click', () => {
        const prof = getProfile(state.faceModalPersonId);
        if (!prof) return;
        prof.mode = b.dataset.pmode;
        recomputeACuts();
        renderStep2();
        openFaceModal(prof.id);
      })
    );
    $('btnFmMerge').addEventListener('click', () => {
      const targetId = Number($('fmMergeSelect').value);
      if (state.faceModalPersonId != null && targetId) {
        mergePersons(state.faceModalPersonId, targetId);
        closeFaceModal();
      }
    });
    $('btnFmShowSource').addEventListener('click', () => {
      const prof = getProfile(state.faceModalPersonId);
      closeFaceModal();
      if (prof && prof.representativeMediaId) openLightbox(prof.representativeMediaId);
    });
  }

  // MARK: - Direct Timeline & Viewer Editor (Mini NLE after AI Edit)

  async function openStudioDirectEditor() {
    if (!window.LuminaTimelineEditor) return;
    const aCuts = getACuts();
    if (aCuts.length === 0) {
      showToast('A컷이 1장 이상 필요합니다');
      return;
    }

    stopPreviewPlayback();
    await preloadMediaElements(aCuts);

    let nleAudioCtx = null;
    let nleBgmHandle = null;
    let nleRemoteAudio = null;

    const stopNleAudio = () => {
      if (nleBgmHandle) { try { nleBgmHandle.stop(); } catch (_) {} nleBgmHandle = null; }
      if (nleAudioCtx) { nleAudioCtx.close().catch(() => {}); nleAudioCtx = null; }
      if (nleRemoteAudio) { try { nleRemoteAudio.pause(); } catch (_) {} nleRemoteAudio = null; }
    };

    const pauseCachedVideos = () => {
      for (const el of Object.values(state.mediaCache)) {
        if (el && el.tagName === 'VIDEO' && !el.paused) {
          try { el.pause(); } catch (_) {}
        }
      }
    };

    const getTL = () => R.buildTimeline(getACuts(), state.config, state.teams, state.profiles);

    window.LuminaTimelineEditor.open({
      title: '✂️ LuminaCut 인물편집 · 직접 수정 타임라인',
      getCanvasSize: () => {
        const asp = R.ASPECT_PRESETS[state.config.aspectRatio] || R.ASPECT_PRESETS.portrait9x16;
        return { w: asp.w, h: asp.h };
      },
      getTotalDuration: () => getTL().totalDuration,
      getClips: () => {
        const tl = getTL();
        return tl.segments.map((seg) => ({
          id: seg.item.id,
          label: seg.item.fileName || '사진/영상',
          thumbUrl: seg.item.thumbUrl || '',
          effectiveDuration: seg.duration,
          timelineStart: seg.start,
          canTrimRange: false,
          customCaption: seg.item.customCaption || '',
          captionPos: seg.item.captionPos || state.config.captionPos || 'bottom'
        }));
      },
      getSettings: () => {
        const bgmObj = R.BGM_PRESETS.find((b) => b.id === state.config.bgmPreset);
        const bgmTitle =
          state.config.bgmPreset === 'ccmSearch' && state.config.selectedCcmTrack
            ? state.config.selectedCcmTrack.trackName
            : state.config.bgmPreset === 'customFile' && state.customAudioName
              ? state.customAudioName
              : (bgmObj && bgmObj.label) || 'BGM';
        return {
          fxStyle: state.config.fxStyle || 'none',
          fxIntensity: state.config.fxIntensity != null ? state.config.fxIntensity : 0.55,
          transitionDuration: state.config.transitionDuration != null ? state.config.transitionDuration : 0.55,
          exposure: state.config.exposure != null ? state.config.exposure : 0,
          saturation: state.config.saturation != null ? state.config.saturation : 1.0,
          bgmVolume: state.config.bgmVolume != null ? state.config.bgmVolume : 0.55,
          originalAudioVolume: 0,
          supportsOriginalAudio: false,
          bgmFadeIn: state.config.bgmFadeIn != null ? state.config.bgmFadeIn : 1.2,
          bgmFadeOut: state.config.bgmFadeOut != null ? state.config.bgmFadeOut : 1.6,
          bgmStart: state.config.bgmStartSec || 0,
          bgmDuration: state.customAudioBuffer ? state.customAudioBuffer.duration : 0,
          bgmTitle,
          bgmAudioSrc: '',
          captionPos: state.config.captionPos || 'bottom'
        };
      },
      renderFrame: (ctx, timeSec, isPlayingNow) => {
        const tl = getTL();
        for (const seg of tl.segments) {
          if (seg.item.kind === 'video') {
            const v = state.mediaCache[seg.item.id];
            if (!v) continue;
            if (timeSec >= seg.start && timeSec <= seg.end) {
              const targetT = Math.max(0, Math.min((v.duration || 3) - 0.05, timeSec - seg.start));
              if (isPlayingNow) {
                if (v.paused) v.play().catch(() => {});
              } else {
                if (!v.paused) try { v.pause(); } catch (_) {}
                if (v.readyState >= 1 && Math.abs((v.currentTime || 0) - targetT) > 0.08) {
                  try { v.currentTime = targetT; } catch (_) {}
                }
              }
            } else if (!v.paused) {
              try { v.pause(); } catch (_) {}
            }
          }
        }
        R.renderFrameAtTime(ctx, timeSec, tl, state.config, state.colorCorrections, state.mediaCache);
      },
      onPauseVideos: pauseCachedVideos,
      onStartAudio: (fromSec, totalDur) => {
        stopNleAudio();
        if (state.config.bgmPreset === 'none' || (state.config.bgmVolume ?? 0.55) <= 0.01) return;
        if (state.config.bgmPreset === 'ccmSearch' && !state.customAudioBuffer && state.config.selectedCcmTrack && state.config.selectedCcmTrack.previewUrl) {
          nleRemoteAudio = new Audio(state.config.selectedCcmTrack.previewUrl);
          nleRemoteAudio.volume = Math.max(0, Math.min(1, state.config.bgmVolume ?? 0.55));
          nleRemoteAudio.currentTime = Math.max(0, (state.config.bgmStartSec || 0) + fromSec) % 30;
          nleRemoteAudio.play().catch(() => {});
          return;
        }
        try {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          nleAudioCtx = new AudioCtx();
          nleAudioCtx.resume();
          nleBgmHandle = R.createBGMPlayback(
            nleAudioCtx,
            nleAudioCtx.destination,
            state.config,
            Math.max(1, totalDur - fromSec),
            state.customAudioBuffer
          );
        } catch (_) {}
      },
      onStopAudio: stopNleAudio,
      updateClip: (clipId, patch) => {
        const item = state.items.find((it) => it.id === clipId);
        if (!item) return;
        if (typeof patch.customDuration === 'number') item.customDuration = patch.customDuration;
        if (typeof patch.customCaption === 'string') item.customCaption = patch.customCaption;
        if (typeof patch.captionPos === 'string') item.captionPos = patch.captionPos;
      },
      moveClip: (clipId, delta) => {
        const currentSegs = getTL().segments.map((s) => s.item);
        const idx = currentSegs.findIndex((it) => it.id === clipId);
        const dest = idx + delta;
        if (idx < 0 || dest < 0 || dest >= currentSegs.length) return;
        const moved = [...currentSegs];
        const tmp = moved[idx];
        moved[idx] = moved[dest];
        moved[dest] = tmp;
        const movedIds = new Set(moved.map((it) => it.id));
        const others = state.items.filter((it) => !movedIds.has(it.id));
        state.items = [...moved, ...others];
        state.config.timelineOrder = 'manual';
      },
      removeClip: (clipId) => {
        const item = state.items.find((it) => it.id === clipId);
        if (!item) return;
        item.isSelectedAsACut = false;
        recomputeColorHarmony();
        updateDock();
      },
      updateSettings: (patch) => {
        if (typeof patch.bgmStart === 'number') state.config.bgmStartSec = patch.bgmStart;
        const copy = { ...patch };
        delete copy.bgmStart;
        Object.assign(state.config, copy);
        if (nleRemoteAudio && typeof patch.bgmVolume === 'number') {
          nleRemoteAudio.volume = Math.max(0, Math.min(1, patch.bgmVolume));
        }
      },
      onClose: () => {
        stopNleAudio();
        pauseCachedVideos();
        renderStep4();
        showToast('✓ 타임라인 세부 수정이 적용되었습니다! 영상 제작하기를 눌러 저장하세요');
      },
      onExportNow: () => {
        renderAndExportVideo();
      }
    });
  }

  // Register Service Worker & quietly warm up AI model in background after page settles
  function init() {
    bindEvents();
    renderStep1();
    updateDock();

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    // Speed mode toggle
    qsa('#aiSpeedBtns .seg-pill').forEach((btn) =>
      btn.addEventListener('click', () => {
        state.analysisSettings.aiSpeedMode = btn.dataset.speed;
        qsa('#aiSpeedBtns .seg-pill').forEach((b) =>
          b.classList.toggle('active', b.dataset.speed === state.analysisSettings.aiSpeedMode)
        );
        showToast(btn.dataset.speed === 'fast' ? '⚡ 고속 AI 모드 (모바일 4배 빠름)' : '🎯 초정밀 AI 모드 (단체·고화질 추천)');
      })
    );
    qsa('#aiSpeedBtns .seg-pill').forEach((b) =>
      b.classList.toggle('active', b.dataset.speed === state.analysisSettings.aiSpeedMode)
    );

    // Background warmup so AI face model is ready by the time user finishes picking photos
    setTimeout(() => {
      const m = state.analysisSettings.aiSpeedMode;
      FE.ensureFaceApiLoaded((msg) => {
        updateAiModelPill('loading', '⚡ ' + msg.slice(0, 14));
      }, m)
        .then(() => updateAiModelPill('ready', m === 'fast' ? '⚡ 고속 AI 준비완료' : '🎯 정밀 AI 준비완료'))
        .catch(() => updateAiModelPill('warn', '🧠 분석 시 모델 로드'));
    }, 600);
  }

  init();
})();
