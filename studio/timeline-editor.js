/**
 * LuminaCut Direct Timeline & Viewer Editor (Shared Apple Liquid Glass Mini NLE)
 * Lets users visually fine-tune AI-edited timelines: clip order, start/end trim,
 * live visual FX overlays, color sliders, audio mix/fades, and per-clip captions.
 */
(function (root) {
  'use strict';

  const FX_PRESETS = [
    { id: 'none', label: '없음 (원본)' },
    { id: 'worshipGlow', label: '✨ 워십 글로우' },
    { id: 'lightLeak', label: '🌅 라이트 리크' },
    { id: 'filmGrain', label: '🎞️ 필름 그레인' },
    { id: 'letterbox', label: '🎬 레터박스' },
    { id: 'softDream', label: '❄️ 몽환 글로우' }
  ];

  // Shared Canvas2D Live Visual FX + Caption Renderer (used in BOTH live viewer & final MP4 export!)
  function drawVisualFXAndCaption(ctx, W, H, fxStyle, fxIntensity, captionText, captionPos, timeSec) {
    const intensity = Math.max(0, Math.min(1, fxIntensity == null ? 0.55 : Number(fxIntensity)));
    const base = Math.min(W, H);

    ctx.save();
    if (fxStyle === 'worshipGlow' && intensity > 0.02) {
      const cx = W * (0.5 + Math.sin((timeSec || 0) * 0.6) * 0.08);
      const cy = H * 0.24;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, base * 0.85);
      g.addColorStop(0, `rgba(255, 244, 200, ${(0.34 * intensity).toFixed(3)})`);
      g.addColorStop(0.45, `rgba(251, 191, 36, ${(0.16 * intensity).toFixed(3)})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
    } else if (fxStyle === 'lightLeak' && intensity > 0.02) {
      const lx = W * (0.12 + 0.16 * Math.sin((timeSec || 0) * 0.9));
      const g = ctx.createRadialGradient(lx, H * 0.38, 0, lx, H * 0.38, base * 0.8);
      g.addColorStop(0, `rgba(255, 136, 56, ${(0.45 * intensity).toFixed(3)})`);
      g.addColorStop(0.5, `rgba(236, 72, 153, ${(0.2 * intensity).toFixed(3)})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
    } else if (fxStyle === 'filmGrain' && intensity > 0.02) {
      // Deterministic lightweight film grain + warm retro tint
      ctx.fillStyle = `rgba(245, 224, 188, ${(0.07 * intensity).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
      const seed = Math.floor((timeSec || 0) * 24) * 997;
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.09 * intensity).toFixed(3)})`;
      const specks = Math.round(90 * intensity);
      for (let i = 0; i < specks; i++) {
        const px = ((seed + i * 1931) % 9973) / 9973 * W;
        const py = ((seed + i * 4729) % 9967) / 9967 * H;
        ctx.fillRect(px, py, 2, 2);
      }
      // Subtle scanlines
      ctx.fillStyle = `rgba(0, 0, 0, ${(0.05 * intensity).toFixed(3)})`;
      for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 1);
    } else if (fxStyle === 'letterbox' && intensity > 0.02) {
      const barH = Math.round(H * 0.115 * (0.4 + 0.6 * intensity));
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, W, barH);
      ctx.fillRect(0, H - barH, W, barH);
    } else if (fxStyle === 'softDream' && intensity > 0.02) {
      const g = ctx.createRadialGradient(W / 2, H / 2, base * 0.25, W / 2, H / 2, base * 0.78);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(1, `rgba(210, 235, 255, ${(0.36 * intensity).toFixed(3)})`);
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
    }

    // Crisp Liquid Glass Caption Pill Overlay
    const txt = (captionText || '').trim();
    if (txt) {
      const fs = Math.round(base * 0.04);
      ctx.font = `800 ${fs}px -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif`;
      const maxW = W * 0.86;
      const tw = Math.min(maxW - fs * 1.4, ctx.measureText(txt).width);
      const pw = tw + fs * 1.6;
      const ph = fs * 1.95;
      const px = (W - pw) / 2;
      const py = captionPos === 'top' ? H * 0.09 : captionPos === 'center' ? (H - ph) / 2 : H * 0.80;
      const rr = ph / 2;

      ctx.beginPath();
      ctx.moveTo(px + rr, py);
      ctx.arcTo(px + pw, py, px + pw, py + ph, rr);
      ctx.arcTo(px + pw, py + ph, px, py + ph, rr);
      ctx.arcTo(px, py + ph, px, py, rr);
      ctx.arcTo(px, py, px + pw, py, rr);
      ctx.closePath();

      ctx.fillStyle = 'rgba(6, 14, 30, 0.66)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
      ctx.lineWidth = Math.max(1.5, base * 0.0025);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, W / 2, py + ph / 2, maxW - fs * 1.2);
    }
    ctx.restore();
  }

  // Interactive Modal Controller
  let overlayEl = null;
  let adapter = null;
  let activeTab = 'cut';
  let selectedClipId = null;
  let playheadSec = 0;
  let isPlaying = false;
  let rafId = null;
  let lastFrameWall = 0;
  let previewAudioEl = null;

  function fmtTime(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const m = Math.floor(s / 60);
    const rem = s - m * 60;
    return `${String(m).padStart(2, '0')}:${rem < 10 ? '0' : ''}${rem.toFixed(1)}`;
  }

  function ensureOverlayDOM() {
    if (overlayEl) return overlayEl;
    const div = document.createElement('div');
    div.className = 'nle-overlay';
    div.id = 'luminaNleOverlay';
    div.innerHTML = `
      <header class="nle-topbar">
        <div class="nle-title-wrap">
          <div class="nle-title" id="nleHeaderTitle">✂️ 직접 수정 · 타임라인 에디터</div>
          <div class="nle-sub" id="nleHeaderSub">컷 순서 · 길이 · 이펙트 · 사운드 · 자막 미세조정</div>
        </div>
        <div class="nle-top-actions">
          <button class="nle-btn" id="nleCloseBtn" type="button">✓ 적용·닫기</button>
          <button class="nle-btn primary" id="nleExportBtn" type="button">🎬 MP4 저장</button>
        </div>
      </header>

      <div class="nle-body">
        <!-- Viewer -->
        <section class="nle-viewer-card">
          <div class="nle-canvas-wrap">
            <canvas id="nleViewerCanvas" width="720" height="1280"></canvas>
          </div>
          <div class="nle-transport">
            <div class="nle-transport-left">
              <button class="nle-btn" id="nlePrevCutBtn" type="button">⏮</button>
              <button class="nle-btn cyan" id="nlePlayBtn" type="button">▶ 재생</button>
              <button class="nle-btn" id="nleNextCutBtn" type="button">⏭</button>
            </div>
            <span class="nle-timecode" id="nleTimecode">00:00.0 / 00:00.0</span>
          </div>
        </section>

        <!-- Multi-Track Timeline -->
        <section class="nle-timeline-card">
          <div class="nle-scrubber-row">
            <span style="font-size:10.5px;font-weight:800;color:#93c5fd;">탐색</span>
            <input id="nleScrubber" type="range" min="0" max="10" step="0.05" value="0" />
          </div>

          <div class="nle-tracks-wrap">
            <div class="nle-track-row">
              <div class="nle-track-label">🎬 컷</div>
              <div class="nle-track-lane" id="nleVideoLane">
                <div class="nle-playhead" id="nlePlayheadV" style="left:0%"></div>
              </div>
            </div>
            <div class="nle-track-row">
              <div class="nle-track-label">✨ FX</div>
              <div class="nle-track-lane slim" id="nleFxLane">
                <div class="nle-fx-bar" id="nleFxTrackBar">이펙트: 없음</div>
                <div class="nle-playhead" id="nlePlayheadFx" style="left:0%"></div>
              </div>
            </div>
            <div class="nle-track-row">
              <div class="nle-track-label">🎵 음향</div>
              <div class="nle-track-lane slim" id="nleAudioLane">
                <div class="nle-audio-bar" id="nleAudioTrackBar"><span>BGM</span><span>80%</span></div>
                <div class="nle-playhead" id="nlePlayheadA" style="left:0%"></div>
              </div>
            </div>
          </div>
        </section>

        <!-- 4-Tab Inspector -->
        <section class="nle-inspector-card">
          <div class="nle-tabs" id="nleTabs">
            <button class="nle-tab active" data-tab="cut" type="button">✂️ 컷·순서</button>
            <button class="nle-tab" data-tab="fx" type="button">✨ 이펙트</button>
            <button class="nle-tab" data-tab="sound" type="button">🎵 사운드</button>
            <button class="nle-tab" data-tab="text" type="button">🔤 자막</button>
          </div>

          <!-- Pane 1: Cut / Trim / Order -->
          <div class="nle-pane active" id="nlePaneCut">
            <div class="nle-action-row" style="justify-content:space-between;">
              <span style="font-size:12px;font-weight:850;" id="nleSelectedClipTitle">선택된 컷</span>
              <div class="nle-action-row">
                <button class="nle-btn" id="nleMoveLeftBtn" type="button">◀ 앞으로</button>
                <button class="nle-btn" id="nleMoveRightBtn" type="button">뒤로 ▶</button>
                <button class="nle-btn danger" id="nleRemoveClipBtn" type="button">🗑️ 제외</button>
              </div>
            </div>
            <div class="nle-grid-2" id="nleCutControls"></div>
          </div>

          <!-- Pane 2: Effects & Color -->
          <div class="nle-pane" id="nlePaneFx">
            <div class="nle-fx-grid" id="nleFxGrid"></div>
            <div class="nle-grid-2">
              <div class="nle-field">
                <div class="nle-field-head"><span>✨ 이펙트 강도</span><span class="nle-field-val" id="nleValFxInt">55%</span></div>
                <input id="nleSlFxInt" type="range" min="0" max="100" step="2" value="55" />
              </div>
              <div class="nle-field">
                <div class="nle-field-head"><span>🎞️ 전환 효과 · 길이</span><span class="nle-field-val" id="nleValTrans">0.45초</span></div>
                <input id="nleSlTrans" type="range" min="0.15" max="1.5" step="0.05" value="0.45" />
              </div>
              <div class="nle-field">
                <div class="nle-field-head"><span>☀️ 밝기 (노출)</span><span class="nle-field-val" id="nleValExp">0</span></div>
                <input id="nleSlExp" type="range" min="-0.5" max="0.5" step="0.02" value="0" />
              </div>
              <div class="nle-field">
                <div class="nle-field-head"><span>🌈 채도 · 색온도</span><span class="nle-field-val" id="nleValSat">1.0</span></div>
                <input id="nleSlSat" type="range" min="0.6" max="1.45" step="0.02" value="1.0" />
              </div>
            </div>
          </div>

          <!-- Pane 3: Sound & Mix -->
          <div class="nle-pane" id="nlePaneSound">
            <div class="nle-grid-2">
              <div class="nle-field">
                <div class="nle-field-head"><span>🎵 BGM / CCM 볼륨</span><span class="nle-field-val" id="nleValBgmVol">80%</span></div>
                <input id="nleSlBgmVol" type="range" min="0" max="100" step="2" value="80" />
              </div>
              <div class="nle-field" id="nleOrigVolBox">
                <div class="nle-field-head"><span>🎤 원본 영상 소리</span><span class="nle-field-val" id="nleValOrigVol">25%</span></div>
                <input id="nleSlOrigVol" type="range" min="0" max="100" step="2" value="25" />
              </div>
              <div class="nle-field">
                <div class="nle-field-head"><span>📈 페이드 인</span><span class="nle-field-val" id="nleValFadeIn">1.2초</span></div>
                <input id="nleSlFadeIn" type="range" min="0" max="3.0" step="0.1" value="1.2" />
              </div>
              <div class="nle-field">
                <div class="nle-field-head"><span>📉 페이드 아웃</span><span class="nle-field-val" id="nleValFadeOut">1.8초</span></div>
                <input id="nleSlFadeOut" type="range" min="0" max="3.0" step="0.1" value="1.8" />
              </div>
              <div class="nle-field" id="nleBgmStartBox">
                <div class="nle-field-head"><span>⏩ BGM 시작 위치</span><span class="nle-field-val" id="nleValBgmStart">0.0초</span></div>
                <input id="nleSlBgmStart" type="range" min="0" max="30" step="0.5" value="0" />
              </div>
            </div>
          </div>

          <!-- Pane 4: Caption / Text -->
          <div class="nle-pane" id="nlePaneText">
            <div class="nle-grid-2">
              <div class="nle-field">
                <div class="nle-field-head"><span>💬 선택된 컷 자막 문구</span></div>
                <input id="nleCaptionInput" type="text" maxlength="48" placeholder="예: 2026 주일예배 은혜의 순간" />
              </div>
              <div class="nle-field">
                <div class="nle-field-head"><span>📍 자막 위치</span></div>
                <select id="nleCaptionPosSelect">
                  <option value="bottom">하단 (추천)</option>
                  <option value="center">화면 중앙</option>
                  <option value="top">상단</option>
                </select>
              </div>
            </div>
            <div class="nle-action-row">
              <button class="nle-btn cyan" id="nleApplyCapAllBtn" type="button">모든 컷에 같은 자막 적용</button>
              <button class="nle-btn" id="nleClearCapBtn" type="button">이 컷 자막 지우기</button>
            </div>
          </div>
        </section>
      </div>
    `;
    document.body.appendChild(div);
    overlayEl = div;
    bindOverlayEvents();
    return overlayEl;
  }

  function $(id) { return document.getElementById(id); }

  function switchTab(tab) {
    activeTab = tab;
    overlayEl.querySelectorAll('.nle-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    $('nlePaneCut').classList.toggle('active', tab === 'cut');
    $('nlePaneFx').classList.toggle('active', tab === 'fx');
    $('nlePaneSound').classList.toggle('active', tab === 'sound');
    $('nlePaneText').classList.toggle('active', tab === 'text');
  }

  function computeTotalDuration() {
    if (!adapter) return 0;
    return Math.max(0.5, adapter.getTotalDuration());
  }

  function drawCurrentViewerFrame() {
    if (!adapter || !overlayEl) return;
    const canvas = $('nleViewerCanvas');
    const dims = adapter.getCanvasSize();
    if (canvas.width !== dims.w || canvas.height !== dims.h) {
      canvas.width = dims.w;
      canvas.height = dims.h;
    }
    const total = computeTotalDuration();
    playheadSec = Math.max(0, Math.min(total, playheadSec));
    const ctx = canvas.getContext('2d');
    adapter.renderFrame(ctx, playheadSec, isPlaying);

    $('nleTimecode').textContent = `${fmtTime(playheadSec)} / ${fmtTime(total)}`;
    $('nleScrubber').max = total.toFixed(2);
    $('nleScrubber').value = playheadSec.toFixed(2);
    const pct = `${Math.min(100, Math.max(0, (playheadSec / Math.max(0.1, total)) * 100)).toFixed(2)}%`;
    $('nlePlayheadV').style.left = pct;
    $('nlePlayheadFx').style.left = pct;
    $('nlePlayheadA').style.left = pct;
  }

  function stopPlayback() {
    isPlaying = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
    if (previewAudioEl) {
      try { previewAudioEl.pause(); } catch (_) {}
      previewAudioEl = null;
    }
    if (adapter && adapter.onStopAudio) adapter.onStopAudio();
    if (adapter && adapter.onPauseVideos) adapter.onPauseVideos();
    if ($('nlePlayBtn')) $('nlePlayBtn').textContent = '▶ 재생';
  }

  function togglePlayback() {
    if (!adapter) return;
    if (isPlaying) {
      stopPlayback();
      return;
    }
    const total = computeTotalDuration();
    if (playheadSec >= total - 0.08) playheadSec = 0;

    isPlaying = true;
    $('nlePlayBtn').textContent = '⏸ 정지';
    lastFrameWall = performance.now();

    // Sync BGM preview audio
    const s = adapter.getSettings();
    if (adapter.onStartAudio) {
      adapter.onStartAudio(playheadSec, total);
    } else if (s.bgmAudioSrc && s.bgmVolume > 0.01) {
      previewAudioEl = new Audio(s.bgmAudioSrc);
      previewAudioEl.volume = Math.max(0, Math.min(1, s.bgmVolume));
      previewAudioEl.currentTime = Math.max(0, (s.bgmStart || 0) + playheadSec) % Math.max(1, s.bgmDuration || 30);
      previewAudioEl.play().catch(() => {});
    }

    const step = (now) => {
      if (!isPlaying) return;
      const dt = Math.min(0.08, (now - lastFrameWall) / 1000);
      lastFrameWall = now;
      playheadSec += dt;
      const tot = computeTotalDuration();
      if (playheadSec >= tot) {
        playheadSec = tot;
        drawCurrentViewerFrame();
        stopPlayback();
        return;
      }
      drawCurrentViewerFrame();
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
  }

  function updateTrackSummaryBars() {
    if (!adapter || !overlayEl) return;
    const s = adapter.getSettings();
    const fxObj = FX_PRESETS.find((f) => f.id === (s.fxStyle || 'none')) || FX_PRESETS[0];
    $('nleFxTrackBar').textContent = `✨ 이펙트: ${fxObj.label} (${Math.round((s.fxIntensity ?? 0.55) * 100)}%) · 전환 ${Number(s.transitionDuration || 0.45).toFixed(2)}초`;
    $('nleAudioTrackBar').innerHTML = `<span>🎵 ${s.bgmTitle || 'BGM / CCM'}</span><span>볼륨 ${Math.round((s.bgmVolume ?? 0.8) * 100)}% · 페이드 ${Number(s.bgmFadeIn ?? 1.2).toFixed(1)}s/${Number(s.bgmFadeOut ?? 1.8).toFixed(1)}s</span>`;
  }

  function renderVideoTrackBlocks() {
    if (!adapter || !overlayEl) return;
    const clips = adapter.getClips();
    if (!clips.length) return;
    if (!selectedClipId || !clips.some((c) => c.id === selectedClipId)) {
      selectedClipId = clips[0].id;
    }

    const vLane = $('nleVideoLane');
    const phV = $('nlePlayheadV');
    vLane.innerHTML = '';
    vLane.appendChild(phV);

    clips.forEach((c, idx) => {
      const block = document.createElement('div');
      block.className = 'nle-clip-block' + (c.id === selectedClipId ? ' selected' : '');
      const dur = Math.max(0.4, c.effectiveDuration);
      block.style.flex = `${dur.toFixed(2)} 1 0`;
      block.innerHTML = `
        ${c.thumbUrl ? `<img src="${c.thumbUrl}" alt="" />` : ''}
        <span class="nle-clip-block-tag">#${idx + 1} · ${dur.toFixed(1)}s${c.customCaption ? ' 💬' : ''}</span>
      `;
      block.addEventListener('click', () => {
        stopPlayback();
        selectedClipId = c.id;
        playheadSec = c.timelineStart + 0.05;
        renderTimelineAndInspector();
        drawCurrentViewerFrame();
      });
      vLane.appendChild(block);
    });

    const selIdx = clips.findIndex((c) => c.id === selectedClipId);
    const sel = clips[selIdx] || clips[0];
    $('nleSelectedClipTitle').textContent = `컷 #${selIdx + 1} · ${sel.label} (${sel.effectiveDuration.toFixed(1)}초)`;
    $('nleMoveLeftBtn').disabled = selIdx <= 0;
    $('nleMoveRightBtn').disabled = selIdx >= clips.length - 1;
    $('nleRemoveClipBtn').disabled = clips.length <= 1;
  }

  function renderTimelineAndInspector() {
    if (!adapter || !overlayEl) return;
    const clips = adapter.getClips();
    const s = adapter.getSettings();

    if (!clips.length) return;
    if (!selectedClipId || !clips.some((c) => c.id === selectedClipId)) {
      selectedClipId = clips[0].id;
    }

    // 1. Render Video Track blocks proportionally + FX & Audio summary bars
    renderVideoTrackBlocks();
    updateTrackSummaryBars();

    // 3. Cut Inspector for selected clip
    const selIdx = clips.findIndex((c) => c.id === selectedClipId);
    const sel = clips[selIdx] || clips[0];

    const cutCtrl = $('nleCutControls');
    if (sel.canTrimRange) {
      cutCtrl.innerHTML = `
        <div class="nle-field">
          <div class="nle-field-head"><span>✂️ 시작점 (Trim In)</span><span class="nle-field-val" id="nleValTrimIn">${sel.trimStart.toFixed(1)}초</span></div>
          <input id="nleSlTrimIn" type="range" min="0" max="${Math.max(0.5, sel.maxDuration - 0.5).toFixed(2)}" step="0.1" value="${sel.trimStart.toFixed(2)}" />
        </div>
        <div class="nle-field">
          <div class="nle-field-head"><span>✂️ 끝점 (Trim Out)</span><span class="nle-field-val" id="nleValTrimOut">${sel.trimEnd.toFixed(1)}초</span></div>
          <input id="nleSlTrimOut" type="range" min="0.5" max="${Math.max(1, sel.maxDuration).toFixed(2)}" step="0.1" value="${sel.trimEnd.toFixed(2)}" />
        </div>
      `;
      $('nleSlTrimIn').addEventListener('input', (e) => {
        const cur = adapter.getClips().find((c) => c.id === sel.id) || sel;
        const val = Math.max(0, Math.min(cur.trimEnd - 0.5, Number(e.target.value)));
        $('nleValTrimIn').textContent = `${val.toFixed(1)}초`;
        adapter.updateClip(sel.id, { trimStart: Number(val.toFixed(2)) });
        renderVideoTrackBlocks();
        drawCurrentViewerFrame();
      });
      $('nleSlTrimOut').addEventListener('input', (e) => {
        const cur = adapter.getClips().find((c) => c.id === sel.id) || sel;
        const val = Math.min(cur.maxDuration, Math.max(cur.trimStart + 0.5, Number(e.target.value)));
        $('nleValTrimOut').textContent = `${val.toFixed(1)}초`;
        adapter.updateClip(sel.id, { trimEnd: Number(val.toFixed(2)) });
        renderVideoTrackBlocks();
        drawCurrentViewerFrame();
      });
    } else {
      cutCtrl.innerHTML = `
        <div class="nle-field">
          <div class="nle-field-head"><span>⏱️ 이 컷 표시 길이</span><span class="nle-field-val" id="nleValClipDur">${sel.effectiveDuration.toFixed(1)}초</span></div>
          <input id="nleSlClipDur" type="range" min="0.8" max="8.0" step="0.1" value="${sel.effectiveDuration.toFixed(1)}" />
        </div>
      `;
      $('nleSlClipDur').addEventListener('input', (e) => {
        const val = Number(e.target.value);
        $('nleValClipDur').textContent = `${val.toFixed(1)}초`;
        adapter.updateClip(sel.id, { customDuration: val });
        renderVideoTrackBlocks();
        drawCurrentViewerFrame();
      });
    }

    // 4. FX & Color Inspector
    const fxGrid = $('nleFxGrid');
    fxGrid.innerHTML = '';
    FX_PRESETS.forEach((f) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'nle-fx-chip' + ((s.fxStyle || 'none') === f.id ? ' active' : '');
      b.textContent = f.label;
      b.addEventListener('click', () => {
        adapter.updateSettings({ fxStyle: f.id });
        renderTimelineAndInspector();
        drawCurrentViewerFrame();
      });
      fxGrid.appendChild(b);
    });
    $('nleSlFxInt').value = Math.round((s.fxIntensity ?? 0.55) * 100);
    $('nleValFxInt').textContent = `${Math.round((s.fxIntensity ?? 0.55) * 100)}%`;
    $('nleSlTrans').value = Number(s.transitionDuration ?? 0.45);
    $('nleValTrans').textContent = `${Number(s.transitionDuration ?? 0.45).toFixed(2)}초`;
    $('nleSlExp').value = Number(s.exposure ?? 0);
    $('nleValExp').textContent = `${(s.exposure ?? 0) >= 0 ? '+' : ''}${Number(s.exposure ?? 0).toFixed(2)}`;
    $('nleSlSat').value = Number(s.saturation ?? 1.0);
    $('nleValSat').textContent = Number(s.saturation ?? 1.0).toFixed(2);

    // 5. Sound Inspector
    $('nleSlBgmVol').value = Math.round((s.bgmVolume ?? 0.8) * 100);
    $('nleValBgmVol').textContent = `${Math.round((s.bgmVolume ?? 0.8) * 100)}%`;
    $('nleOrigVolBox').style.display = s.supportsOriginalAudio ? 'flex' : 'none';
    $('nleSlOrigVol').value = Math.round((s.originalAudioVolume ?? 0.25) * 100);
    $('nleValOrigVol').textContent = `${Math.round((s.originalAudioVolume ?? 0.25) * 100)}%`;
    $('nleSlFadeIn').value = Number(s.bgmFadeIn ?? 1.2);
    $('nleValFadeIn').textContent = `${Number(s.bgmFadeIn ?? 1.2).toFixed(1)}초`;
    $('nleSlFadeOut').value = Number(s.bgmFadeOut ?? 1.8);
    $('nleValFadeOut').textContent = `${Number(s.bgmFadeOut ?? 1.8).toFixed(1)}초`;
    const maxBgmStart = Math.max(0, (s.bgmDuration || 30) - 4);
    $('nleBgmStartBox').style.display = maxBgmStart > 1 ? 'flex' : 'none';
    $('nleSlBgmStart').max = maxBgmStart.toFixed(1);
    $('nleSlBgmStart').value = Number(s.bgmStart ?? 0);
    $('nleValBgmStart').textContent = `${Number(s.bgmStart ?? 0).toFixed(1)}초`;

    // 6. Caption Inspector
    if (document.activeElement !== $('nleCaptionInput')) {
      $('nleCaptionInput').value = sel.customCaption || '';
    }
    $('nleCaptionPosSelect').value = sel.captionPos || s.captionPos || 'bottom';
  }

  function bindOverlayEvents() {
    $('nleCloseBtn').addEventListener('click', close);
    $('nleExportBtn').addEventListener('click', () => {
      const fn = adapter && adapter.onExportNow;
      close();
      if (fn) fn();
    });

    $('nlePlayBtn').addEventListener('click', togglePlayback);
    $('nlePrevCutBtn').addEventListener('click', () => {
      if (!adapter) return;
      stopPlayback();
      const clips = adapter.getClips();
      const idx = clips.findIndex((c) => c.id === selectedClipId);
      const prev = clips[Math.max(0, idx - 1)];
      if (prev) {
        selectedClipId = prev.id;
        playheadSec = prev.timelineStart + 0.05;
        renderTimelineAndInspector();
        drawCurrentViewerFrame();
      }
    });
    $('nleNextCutBtn').addEventListener('click', () => {
      if (!adapter) return;
      stopPlayback();
      const clips = adapter.getClips();
      const idx = clips.findIndex((c) => c.id === selectedClipId);
      const next = clips[Math.min(clips.length - 1, idx + 1)];
      if (next) {
        selectedClipId = next.id;
        playheadSec = next.timelineStart + 0.05;
        renderTimelineAndInspector();
        drawCurrentViewerFrame();
      }
    });

    $('nleScrubber').addEventListener('input', (e) => {
      stopPlayback();
      playheadSec = Number(e.target.value);
      drawCurrentViewerFrame();
    });

    $('nleFxLane').addEventListener('click', () => switchTab('fx'));
    $('nleAudioLane').addEventListener('click', () => switchTab('sound'));
    overlayEl.querySelectorAll('.nle-tab').forEach((b) =>
      b.addEventListener('click', () => switchTab(b.dataset.tab))
    );

    $('nleMoveLeftBtn').addEventListener('click', () => {
      if (!adapter || !selectedClipId) return;
      adapter.moveClip(selectedClipId, -1);
      renderTimelineAndInspector();
      drawCurrentViewerFrame();
    });
    $('nleMoveRightBtn').addEventListener('click', () => {
      if (!adapter || !selectedClipId) return;
      adapter.moveClip(selectedClipId, +1);
      renderTimelineAndInspector();
      drawCurrentViewerFrame();
    });
    $('nleRemoveClipBtn').addEventListener('click', () => {
      if (!adapter || !selectedClipId) return;
      adapter.removeClip(selectedClipId);
      selectedClipId = null;
      renderTimelineAndInspector();
      drawCurrentViewerFrame();
    });

    $('nleSlFxInt').addEventListener('input', (e) => {
      const v = Number(e.target.value) / 100;
      $('nleValFxInt').textContent = `${e.target.value}%`;
      adapter.updateSettings({ fxIntensity: v });
      updateTrackSummaryBars();
      drawCurrentViewerFrame();
    });
    $('nleSlTrans').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      $('nleValTrans').textContent = `${v.toFixed(2)}초`;
      adapter.updateSettings({ transitionDuration: v });
      updateTrackSummaryBars();
    });
    $('nleSlExp').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      $('nleValExp').textContent = `${v >= 0 ? '+' : ''}${v.toFixed(2)}`;
      adapter.updateSettings({ exposure: v });
      drawCurrentViewerFrame();
    });
    $('nleSlSat').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      $('nleValSat').textContent = v.toFixed(2);
      adapter.updateSettings({ saturation: v });
      drawCurrentViewerFrame();
    });

    $('nleSlBgmVol').addEventListener('input', (e) => {
      const v = Number(e.target.value) / 100;
      $('nleValBgmVol').textContent = `${e.target.value}%`;
      if (previewAudioEl) previewAudioEl.volume = v;
      adapter.updateSettings({ bgmVolume: v });
      updateTrackSummaryBars();
    });
    $('nleSlOrigVol').addEventListener('input', (e) => {
      const v = Number(e.target.value) / 100;
      $('nleValOrigVol').textContent = `${e.target.value}%`;
      adapter.updateSettings({ originalAudioVolume: v });
    });
    $('nleSlFadeIn').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      $('nleValFadeIn').textContent = `${v.toFixed(1)}초`;
      adapter.updateSettings({ bgmFadeIn: v });
      updateTrackSummaryBars();
    });
    $('nleSlFadeOut').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      $('nleValFadeOut').textContent = `${v.toFixed(1)}초`;
      adapter.updateSettings({ bgmFadeOut: v });
      updateTrackSummaryBars();
    });
    $('nleSlBgmStart').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      $('nleValBgmStart').textContent = `${v.toFixed(1)}초`;
      adapter.updateSettings({ bgmStart: v });
    });

    $('nleCaptionInput').addEventListener('input', (e) => {
      if (!adapter || !selectedClipId) return;
      adapter.updateClip(selectedClipId, { customCaption: e.target.value });
      renderVideoTrackBlocks();
      drawCurrentViewerFrame();
    });
    $('nleCaptionPosSelect').addEventListener('change', (e) => {
      if (!adapter || !selectedClipId) return;
      adapter.updateClip(selectedClipId, { captionPos: e.target.value });
      adapter.updateSettings({ captionPos: e.target.value });
      drawCurrentViewerFrame();
    });
    $('nleApplyCapAllBtn').addEventListener('click', () => {
      if (!adapter) return;
      const txt = $('nleCaptionInput').value;
      const pos = $('nleCaptionPosSelect').value;
      adapter.getClips().forEach((c) => adapter.updateClip(c.id, { customCaption: txt, captionPos: pos }));
      renderTimelineAndInspector();
      drawCurrentViewerFrame();
    });
    $('nleClearCapBtn').addEventListener('click', () => {
      if (!adapter || !selectedClipId) return;
      $('nleCaptionInput').value = '';
      adapter.updateClip(selectedClipId, { customCaption: '' });
      renderTimelineAndInspector();
      drawCurrentViewerFrame();
    });
  }

  function open(newAdapter) {
    ensureOverlayDOM();
    stopPlayback();
    adapter = newAdapter;
    playheadSec = 0;
    selectedClipId = null;
    $('nleHeaderTitle').textContent = newAdapter.title || '✂️ 직접 수정 · 타임라인 에디터';
    overlayEl.classList.add('open');
    switchTab('cut');
    renderTimelineAndInspector();
    drawCurrentViewerFrame();
  }

  function close() {
    stopPlayback();
    if (overlayEl) overlayEl.classList.remove('open');
    if (adapter && adapter.onClose) adapter.onClose();
    adapter = null;
  }

  root.LuminaTimelineEditor = {
    FX_PRESETS,
    drawVisualFXAndCaption,
    open,
    close,
    redraw: drawCurrentViewerFrame
  };
})(typeof window !== 'undefined' ? window : globalThis);
