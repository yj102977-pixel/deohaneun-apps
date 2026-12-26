(function (root) {
  'use strict';

  const ASPECT_PRESETS = {
    portrait9x16: { id: 'portrait9x16', label: '세로형 (9:16)', sub: '릴스 · 쇼츠 · 틱톡', w: 720, h: 1280, hdW: 1080, hdH: 1920 },
    landscape16x9: { id: 'landscape16x9', label: '가로형 (16:9)', sub: '유튜브 · 예배 스케치', w: 1280, h: 720, hdW: 1920, hdH: 1080 },
    square1x1: { id: 'square1x1', label: '정방형 (1:1)', sub: '인스타 피드', w: 960, h: 960, hdW: 1080, hdH: 1080 },
    cinema21x9: { id: 'cinema21x9', label: '시네마 (21:9)', sub: '와이드 필름', w: 1260, h: 540, hdW: 1680, hdH: 720 }
  };

  const COLOR_GRADES = {
    natural: { id: 'natural', label: '원본 내추럴', swatch: 'linear-gradient(90deg,#38bdf8,#34d399)', filter: '', tint: null },
    warmFilm: { id: 'warmFilm', label: '코닥 웜 필름', swatch: 'linear-gradient(90deg,#f59e0b,#fde68a)', filter: 'contrast(1.06) saturate(1.08) sepia(0.14)', tint: 'rgba(255,190,110,0.08)' },
    cinemaTeal: { id: 'cinemaTeal', label: '시네마 틸&앰버', swatch: 'linear-gradient(90deg,#14b8a6,#f97316)', filter: 'contrast(1.12) saturate(1.05)', tint: 'rgba(20,160,175,0.08)' },
    softPastel: { id: 'softPastel', label: '소프트 글래스 파스텔', swatch: 'linear-gradient(90deg,#f472b6,#67e8f9)', filter: 'brightness(1.05) contrast(0.95) saturate(0.92)', tint: 'rgba(244,180,220,0.07)' },
    monoNoir: { id: 'monoNoir', label: '모노크롬 누아르', swatch: 'linear-gradient(90deg,#94a3b8,#0f172a)', filter: 'grayscale(1) contrast(1.18)', tint: null }
  };

  const INTRO_VFX = [
    { id: 'liquidGlassBloom', label: '리퀴드 글래스 블룸', sub: '유리 굴절 링 · 시안/민트 보케 블룸', swatch: 'linear-gradient(90deg,#38bdf8,#34d399,#6366f1)' },
    { id: 'worshipGoldenRays', label: '골든 워십 빛줄기', sub: '사선 황금빛 광선 · 부유하는 빛 입자', swatch: 'linear-gradient(90deg,#fde047,#f59e0b,#fef08a)' },
    { id: 'cinematicLightLeak', label: '시네마틱 라이트 리크', sub: '아나모픽 플레어 · 필름 빛 번짐', swatch: 'linear-gradient(90deg,#fb923c,#ec4899,#a855f7)' },
    { id: 'prismShockwave', label: '프리즘 글래스 웨이브', sub: 'RGB 프리즘 파동 · 임팩트 줌 오픈', swatch: 'linear-gradient(90deg,#22d3ee,#a855f7,#fb7185)' },
    { id: 'filmCountdown', label: '35mm 필름 카운트다운', sub: '레트로 3-2-1 레티클 · 필름 게이트', swatch: 'linear-gradient(90deg,#cbd5e1,#f59e0b,#334155)' },
    { id: 'none', label: '인트로 VFX 없음', sub: '특수효과 없이 깔끔하게 시작', swatch: 'linear-gradient(90deg,#475569,#1e293b)' }
  ];

  const OUTRO_VFX = [
    { id: 'liquidGlassFade', label: '리퀴드 글래스 엔딩', sub: '블러 엔딩 글래스 카드 · 보케 페이드', swatch: 'linear-gradient(90deg,#3b82f6,#38bdf8,#4f46e5)' },
    { id: 'goldenBlessingGlow', label: '골든 빛 번짐 엔딩', sub: '따뜻한 황금빛 확산 · 축복/감사 엔딩', swatch: 'linear-gradient(90deg,#f97316,#facc15,#fbbf24)' },
    { id: 'cinematicCredits', label: '시네마틱 크레딧 롤', sub: '부드럽게 올라가는 영화 크레딧 롤', swatch: 'linear-gradient(90deg,#334155,#38bdf8,#020617)' },
    { id: 'lensIrisClose', label: '시네마 아이리스 클로즈', sub: '원형 조리개 수축 · 시네마틱 클로징', swatch: 'linear-gradient(90deg,#6366f1,#a855f7,#020617)' },
    { id: 'prismEndCard', label: '프리즘 엔드카드', sub: '프리즘 빛 스윕 · 채널/교회 엔드배지', swatch: 'linear-gradient(90deg,#34d399,#38bdf8,#f472b6)' },
    { id: 'none', label: '아웃트로 VFX 없음', sub: '별도 아웃트로 없이 자연 페이드', swatch: 'linear-gradient(90deg,#475569,#1e293b)' }
  ];

  const BGM_PRESETS = [
    { id: 'lofiGlass', label: '로파이 글래스 피아노', sub: '감성 · 82 BPM · 내장 음원', bpm: 82, chords: [[261.6, 329.6, 392.0, 493.9], [220.0, 261.6, 329.6, 392.0], [174.6, 220.0, 261.6, 329.6], [196.0, 246.9, 293.7, 392.0]], wave: 'triangle' },
    { id: 'warmWorship', label: '따뜻한 어쿠스틱 워십', sub: '찬양/나눔 · 90 BPM · 내장 음원', bpm: 90, chords: [[293.7, 370.0, 440.0, 587.3], [246.9, 293.7, 370.0, 440.0], [196.0, 246.9, 293.7, 392.0], [220.0, 277.2, 329.6, 440.0]], wave: 'sine' },
    { id: 'upbeatSynth', label: '청량한 시티 신스', sub: '청년부/행사 · 112 BPM · 내장 음원', bpm: 112, chords: [[329.6, 392.0, 493.9, 659.3], [261.6, 329.6, 392.0, 523.3], [196.0, 246.9, 293.7, 392.0], [220.0, 261.6, 329.6, 440.0]], wave: 'triangle' },
    { id: 'minimalAmbient', label: '미니멀 시네마틱 앰비언트', sub: '묵상/기록 · 68 BPM · 내장 음원', bpm: 68, chords: [[261.6, 392.0, 493.9, 587.3], [220.0, 329.6, 392.0, 493.9], [174.6, 261.6, 329.6, 440.0], [196.0, 293.7, 392.0, 493.9]], wave: 'sine' },
    { id: 'ccmSearch', label: 'CCM 곡 검색 (미리듣기)', sub: 'Apple Music CCM 검색 적용' },
    { id: 'customFile', label: '내 오디오 파일 불러오기', sub: 'MP3 / M4A / WAV 직접 사용' },
    { id: 'none', label: 'BGM 없음', sub: '무음 / 영상 원본 중심' }
  ];

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function buildTimeline(aCuts, config, teams, profiles) {
    const introDur = config.introVfx === 'none' ? 0 : 2.6;
    const outroDur = config.outroVfx === 'none' ? 0 : 2.8;
    const transitionDur = config.transitionStyle === 'cleanCut' ? 0 : Number(config.transitionDuration || 0.55);

    // Order clips either chronologically or grouped by team chapters
    let ordered = [];
    if (config.timelineOrder === 'byTeamChapters' && teams && teams.length > 0) {
      const used = new Set();
      for (const team of teams) {
        if (team.mode === 'excluded') continue;
        const memberSet = new Set(team.memberPersonIds);
        const teamClips = aCuts.filter((it) => {
          if (used.has(it.id)) return false;
          return (it.quality.personClusterIds || []).some((pid) => memberSet.has(pid));
        });
        teamClips.sort((a, b) => a.captureTime - b.captureTime);
        teamClips.forEach((it, idx) => {
          used.add(it.id);
          ordered.push({ item: it, chapterLabel: idx === 0 ? team.name : null, teamAccent: team.accentColor || '#38bdf8' });
        });
      }
      const rest = aCuts.filter((it) => !used.has(it.id)).sort((a, b) => a.captureTime - b.captureTime);
      rest.forEach((it, idx) => {
        ordered.push({ item: it, chapterLabel: idx === 0 && ordered.length > 0 ? '함께한 순간들' : null, teamAccent: '#a78bfa' });
      });
    } else if (config.timelineOrder === 'manual') {
      ordered = [...aCuts].map((it) => ({ item: it, chapterLabel: null, teamAccent: '#38bdf8' }));
    } else {
      ordered = [...aCuts]
        .sort((a, b) => a.captureTime - b.captureTime)
        .map((it) => ({ item: it, chapterLabel: null, teamAccent: '#38bdf8' }));
    }

    if (ordered.length === 0) {
      return { segments: [], introDur: 0, outroDur: 0, totalDuration: 0, transitionDur: 0 };
    }

    // Per-clip duration based on target runtime
    const targetTotal = Number(config.targetRuntime || 0);
    let clipDur = 2.6;
    if (targetTotal > 0) {
      const avail = Math.max(ordered.length * 1.1, targetTotal - introDur - outroDur + transitionDur * Math.max(0, ordered.length - 1));
      clipDur = Math.max(1.1, Math.min(7.0, avail / ordered.length));
    }

    const segments = [];
    let cursor = introDur;
    ordered.forEach((entry, idx) => {
      const hasCustomDur = Number(entry.item.customDuration) > 0;
      const effectiveDur = hasCustomDur
        ? Math.max(0.8, Math.min(12.0, Number(entry.item.customDuration)))
        : entry.item.kind === 'video' && entry.item.duration > 0
          ? Math.min(Math.max(1.5, entry.item.duration), targetTotal > 0 ? clipDur : 4.2)
          : clipDur;
      const start = idx === 0 ? cursor : cursor - Math.min(transitionDur, effectiveDur * 0.4);
      const end = start + effectiveDur;
      segments.push({
        index: idx,
        item: entry.item,
        chapterLabel: entry.chapterLabel,
        teamAccent: entry.teamAccent,
        start,
        end,
        duration: effectiveDur
      });
      cursor = end;
    });

    const totalDuration = cursor + outroDur;
    return {
      segments,
      introDur,
      outroDur,
      transitionDur,
      totalDuration
    };
  }

  // MARK: - Canvas Drawing Primitives

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawClipFrame(ctx, seg, localT, W, H, config, colorCorrection, mediaElement) {
    if (!mediaElement) return;
    const srcW = mediaElement.videoWidth || mediaElement.naturalWidth || mediaElement.width || W;
    const srcH = mediaElement.videoHeight || mediaElement.naturalHeight || mediaElement.height || H;
    if (!srcW || !srcH) return;

    const p = Math.max(0, Math.min(1, localT / Math.max(0.1, seg.duration)));
    const ep = easeInOutCubic(p);

    // Motion / Ken Burns transform
    let motion = config.motionStyle || 'autoDynamic';
    if (motion === 'autoDynamic') {
      const cycle = ['gentleZoomIn', 'smoothPan', 'gentleZoomOut'];
      motion = cycle[seg.index % cycle.length];
    }

    let scale = 1.04;
    let panX = 0;
    let panY = 0;
    if (motion === 'gentleZoomIn') {
      scale = 1.02 + ep * 0.11;
    } else if (motion === 'gentleZoomOut') {
      scale = 1.13 - ep * 0.10;
    } else if (motion === 'smoothPan') {
      scale = 1.10;
      panX = (seg.index % 2 === 0 ? -1 : 1) * (ep - 0.5) * W * 0.06;
    } else {
      scale = 1.0;
    }

    // Build CSS filter string combining Global Color Harmonizer + Direct Editor Exposure/Saturation + Color Grade Preset
    const grade = COLOR_GRADES[config.colorGrade] || COLOR_GRADES.natural;
    const filterParts = [];
    const baseBright = config.enableColorHarmony && colorCorrection ? colorCorrection.brightness : 1.0;
    const expAdj = Number(config.exposure || 0);
    const finalBright = Math.max(0.55, Math.min(1.6, baseBright + expAdj * 0.45));
    const baseSat = config.enableColorHarmony && colorCorrection ? colorCorrection.saturation : 1.0;
    const satMult = Number(config.saturation == null ? 1.0 : config.saturation);
    const finalSat = Math.max(0.3, Math.min(1.8, baseSat * satMult));
    if (Math.abs(finalBright - 1.0) > 0.005) filterParts.push(`brightness(${finalBright.toFixed(3)})`);
    if (config.enableColorHarmony && colorCorrection && Math.abs(colorCorrection.contrast - 1.0) > 0.005) {
      filterParts.push(`contrast(${colorCorrection.contrast.toFixed(3)})`);
    }
    if (Math.abs(finalSat - 1.0) > 0.005) filterParts.push(`saturate(${finalSat.toFixed(3)})`);
    if (grade.filter) filterParts.push(grade.filter);
    const activeFilter = filterParts.join(' ') || 'none';

    ctx.save();
    // 1. Blurred ambient glass fill behind mismatched aspect ratios
    const srcAspect = srcW / srcH;
    const dstAspect = W / H;
    const needsBackdrop = Math.abs(srcAspect - dstAspect) > 0.14;

    if (needsBackdrop) {
      ctx.save();
      ctx.filter = `${activeFilter === 'none' ? '' : activeFilter + ' '}blur(26px) brightness(0.55)`;
      const coverScale = Math.max(W / srcW, H / srcH) * 1.15;
      const bw = srcW * coverScale;
      const bh = srcH * coverScale;
      ctx.drawImage(mediaElement, (W - bw) / 2, (H - bh) / 2, bw, bh);
      ctx.restore();
    }

    // 2. Main sharp image/video with Ken Burns motion
    ctx.save();
    ctx.filter = activeFilter;
    const fitScale = needsBackdrop
      ? Math.min(W / srcW, H / srcH) * 0.96
      : Math.max(W / srcW, H / srcH);
    const dw = srcW * fitScale * scale;
    const dh = srcH * fitScale * scale;
    const dx = (W - dw) / 2 + panX;
    const dy = (H - dh) / 2 + panY;

    if (needsBackdrop) {
      // Soft Liquid Glass card frame around contain-fitted photo
      const cardW = Math.min(W * 0.94, srcW * fitScale);
      const cardH = Math.min(H * 0.86, srcH * fitScale);
      const cx = (W - cardW) / 2;
      const cy = (H - cardH) / 2;
      drawRoundedRect(ctx, cx, cy, cardW, cardH, Math.min(W, H) * 0.03);
      ctx.clip();
      ctx.drawImage(mediaElement, dx, dy, dw, dh);
      ctx.restore();

      ctx.save();
      drawRoundedRect(ctx, cx, cy, cardW, cardH, Math.min(W, H) * 0.03);
      ctx.strokeStyle = 'rgba(255,255,255,0.34)';
      ctx.lineWidth = Math.max(2, Math.min(W, H) * 0.003);
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.drawImage(mediaElement, dx, dy, dw, dh);
      ctx.restore();
    }

    // 3. Subtle warmth balance & color grade tint overlay
    if (config.enableColorHarmony && colorCorrection && Math.abs(colorCorrection.warmthShift) > 0.015) {
      const alpha = Math.min(0.14, Math.abs(colorCorrection.warmthShift) * 0.7);
      ctx.fillStyle = colorCorrection.warmthShift > 0
        ? `rgba(255, 188, 112, ${alpha.toFixed(3)})`
        : `rgba(110, 185, 255, ${alpha.toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (grade.tint) {
      ctx.fillStyle = grade.tint;
      ctx.fillRect(0, 0, W, H);
    }

    // 4. Date Stamp Overlay
    drawDateStamp(ctx, seg.item, W, H, config.dateStampStyle);

    // 5. Team Chapter Badge (first 1.6s of a team chapter)
    if (seg.chapterLabel && localT < 1.8) {
      const a = localT < 0.3 ? localT / 0.3 : localT > 1.4 ? (1.8 - localT) / 0.4 : 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, a));
      const padX = W * 0.04;
      const fontSize = Math.round(Math.min(W, H) * 0.034);
      ctx.font = `800 ${fontSize}px -apple-system, 'Apple SD Gothic Neo', sans-serif`;
      const label = `👥 ${seg.chapterLabel}`;
      const tw = ctx.measureText(label).width;
      const bw = tw + padX * 1.5;
      const bh = fontSize * 2.05;
      const bx = (W - bw) / 2;
      const by = H * 0.075;
      drawRoundedRect(ctx, bx, by, bw, bh, bh / 2);
      ctx.fillStyle = 'rgba(10, 22, 46, 0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.75)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, W / 2, by + bh / 2);
      ctx.restore();
    }

    // 6. Direct Timeline Editor Visual FX Overlay & Per-Clip Caption
    if (typeof window !== 'undefined' && window.LuminaTimelineEditor && window.LuminaTimelineEditor.drawVisualFXAndCaption) {
      window.LuminaTimelineEditor.drawVisualFXAndCaption(
        ctx,
        W,
        H,
        config.fxStyle || 'none',
        config.fxIntensity != null ? config.fxIntensity : 0.55,
        seg.item.customCaption || '',
        seg.item.captionPos || config.captionPos || 'bottom',
        localT
      );
    }

    ctx.restore();
  }

  function drawDateStamp(ctx, item, W, H, style) {
    if (!style || style === 'none') return;
    const text = item.stampDateText || item.displayDate || '';
    if (!text) return;
    const base = Math.min(W, H);
    ctx.save();
    if (style === 'glassPill') {
      const fs = Math.round(base * 0.024);
      ctx.font = `700 ${fs}px -apple-system, 'Apple SD Gothic Neo', sans-serif`;
      const tw = ctx.measureText(text).width;
      const pw = tw + fs * 1.6;
      const ph = fs * 1.95;
      const x = W * 0.045;
      const y = H - ph - H * 0.045;
      drawRoundedRect(ctx, x, y, pw, ph, ph / 2);
      ctx.fillStyle = 'rgba(10, 18, 36, 0.56)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x + fs * 0.8, y + ph / 2);
    } else if (style === 'retroFilm') {
      const fs = Math.round(base * 0.028);
      ctx.font = `700 ${fs}px 'Courier New', monospace`;
      ctx.fillStyle = 'rgba(255, 165, 60, 0.92)';
      ctx.shadowColor = 'rgba(255, 110, 20, 0.75)';
      ctx.shadowBlur = 10;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(text, W * 0.95, H * 0.955);
    } else if (style === 'minimalCorner') {
      const fs = Math.round(base * 0.022);
      ctx.font = `600 ${fs}px -apple-system, sans-serif`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 6;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(text, W * 0.045, H * 0.96);
    }
    ctx.restore();
  }

  // MARK: - 10 Animated Intro / Outro VFX Renderers

  function drawIntroVFX(ctx, t, dur, W, H, config) {
    const p = Math.max(0, Math.min(1, t / Math.max(0.1, dur)));
    const style = config.introVfx;
    const base = Math.min(W, H);
    ctx.save();

    // Dark rich base
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#040a18');
    bgGrad.addColorStop(0.5, '#0b1936');
    bgGrad.addColorStop(1, '#110b26');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    if (style === 'liquidGlassBloom') {
      for (let i = 0; i < 4; i++) {
        const ang = p * Math.PI * 1.4 + i * 1.5;
        const r = base * (0.18 + i * 0.09) * (0.7 + 0.4 * easeOutCubic(p));
        const x = W / 2 + Math.cos(ang) * base * 0.14;
        const y = H / 2 + Math.sin(ang) * base * 0.12;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        const cols = ['rgba(56,189,248,0.42)', 'rgba(52,211,153,0.34)', 'rgba(167,139,250,0.34)', 'rgba(255,255,255,0.22)'];
        g.addColorStop(0, cols[i]);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = `rgba(186,230,253,${(1 - p * 0.5) * 0.55})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, base * (0.16 + easeOutCubic(p) * 0.28), 0, Math.PI * 2);
      ctx.stroke();
    } else if (style === 'worshipGoldenRays') {
      ctx.save();
      ctx.translate(W * 0.5, H * 0.15);
      for (let i = -3; i <= 3; i++) {
        ctx.save();
        ctx.rotate(i * 0.19 + Math.sin(p * 3 + i) * 0.04);
        const g = ctx.createLinearGradient(0, 0, 0, H * 1.1);
        g.addColorStop(0, 'rgba(254, 240, 138, 0.36)');
        g.addColorStop(0.5, 'rgba(251, 191, 36, 0.12)');
        g.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-base * 0.03, 0);
        ctx.lineTo(base * 0.03, 0);
        ctx.lineTo(base * 0.16, H * 1.1);
        ctx.lineTo(-base * 0.16, H * 1.1);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      // Floating golden dust motes
      for (let i = 0; i < 18; i++) {
        const px = ((i * 197.3) % W);
        const py = H - (((i * 93 + p * H * 0.65)) % H);
        ctx.fillStyle = `rgba(254, 243, 199, ${0.3 + 0.5 * Math.sin(p * 6 + i)})`;
        ctx.beginPath();
        ctx.arc(px, py, 2 + (i % 3) * 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (style === 'cinematicLightLeak') {
      const sweepX = W * (-0.2 + p * 1.4);
      const g = ctx.createRadialGradient(sweepX, H * 0.42, 0, sweepX, H * 0.42, base * 0.68);
      g.addColorStop(0, 'rgba(251, 146, 60, 0.72)');
      g.addColorStop(0.4, 'rgba(236, 72, 153, 0.36)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // Anamorphic horizontal flare
      ctx.fillStyle = `rgba(255, 224, 178, ${0.55 * Math.sin(p * Math.PI)})`;
      ctx.fillRect(0, H * 0.5 - 3, W, 6);
    } else if (style === 'prismShockwave') {
      const r = base * (0.05 + easeOutCubic(p) * 0.62);
      const rings = [
        { dr: -8, color: 'rgba(34,211,238,0.65)' },
        { dr: 0, color: 'rgba(168,85,247,0.65)' },
        { dr: 8, color: 'rgba(251,113,133,0.65)' }
      ];
      for (const ring of rings) {
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(W / 2, H / 2, Math.max(4, r + ring.dr), 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (style === 'filmCountdown') {
      const num = Math.max(1, 3 - Math.floor(p * 3));
      ctx.strokeStyle = 'rgba(248,250,252,0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, base * 0.26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(W / 2 - base * 0.32, H / 2);
      ctx.lineTo(W / 2 + base * 0.32, H / 2);
      ctx.moveTo(W / 2, H / 2 - base * 0.32);
      ctx.lineTo(W / 2, H / 2 + base * 0.32);
      ctx.stroke();
      // Rotating radar sweep
      const sweep = ((p * 3) % 1) * Math.PI * 2 - Math.PI / 2;
      ctx.fillStyle = 'rgba(251,191,36,0.22)';
      ctx.beginPath();
      ctx.moveTo(W / 2, H / 2);
      ctx.arc(W / 2, H / 2, base * 0.26, -Math.PI / 2, sweep);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fef3c7';
      ctx.font = `900 ${Math.round(base * 0.22)}px -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(num), W / 2, H / 2);
    }

    // Intro Title Glass Card (all intro styles except pure countdown center number)
    const title = (config.videoTitle || '더하는교회 은혜의 기록').trim();
    const subtitle = (config.videoSubtitle || '').trim();
    if (title && style !== 'filmCountdown') {
      const alpha = p < 0.2 ? p / 0.2 : p > 0.82 ? (1 - p) / 0.18 : 1;
      const scale = 0.92 + 0.08 * easeOutCubic(Math.min(1, p * 2.2));
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.translate(W / 2, H / 2);
      ctx.scale(scale, scale);

      const cardW = Math.min(W * 0.84, base * 0.92);
      const cardH = base * (subtitle ? 0.27 : 0.20);
      drawRoundedRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, base * 0.045);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tFs = Math.round(base * 0.062);
      ctx.font = `900 ${tFs}px -apple-system, 'Apple SD Gothic Neo', sans-serif`;
      ctx.fillText(title, 0, subtitle ? -tFs * 0.42 : 0, cardW * 0.88);
      if (subtitle) {
        ctx.fillStyle = 'rgba(224, 242, 254, 0.88)';
        ctx.font = `600 ${Math.round(base * 0.032)}px -apple-system, 'Apple SD Gothic Neo', sans-serif`;
        ctx.fillText(subtitle, 0, tFs * 0.65, cardW * 0.88);
      }
      ctx.restore();
    } else if (title && style === 'filmCountdown') {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = `800 ${Math.round(base * 0.04)}px -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(title, W / 2, H * 0.84, W * 0.86);
    }

    ctx.restore();
  }

  function drawOutroVFX(ctx, t, dur, W, H, config, lastFrameDrawFn) {
    const p = Math.max(0, Math.min(1, t / Math.max(0.1, dur)));
    const style = config.outroVfx;
    const base = Math.min(W, H);
    const title = (config.outroText || config.videoTitle || '함께해 주셔서 감사합니다').trim();
    const sub = (config.outroSubText || '더하는교회 · LuminaCut').trim();

    ctx.save();
    if (lastFrameDrawFn) {
      lastFrameDrawFn();
    } else {
      ctx.fillStyle = '#050b16';
      ctx.fillRect(0, 0, W, H);
    }

    if (style === 'lensIrisClose') {
      const r = Math.max(0, (1 - easeInOutCubic(p)) * Math.hypot(W, H) * 0.6);
      ctx.save();
      ctx.fillStyle = '#03060e';
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      ctx.arc(W / 2, H / 2, r, 0, Math.PI * 2, true);
      ctx.fill('evenodd');
      ctx.restore();
    } else {
      ctx.fillStyle = `rgba(4, 10, 24, ${Math.min(0.86, p * 1.15).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }

    if (style === 'goldenBlessingGlow') {
      const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, base * (0.2 + p * 0.55));
      g.addColorStop(0, `rgba(254, 240, 138, ${0.42 * (1 - p * 0.35)})`);
      g.addColorStop(0.55, `rgba(245, 158, 11, ${0.22 * (1 - p * 0.3)})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    } else if (style === 'prismEndCard') {
      const sweepX = W * p;
      const g = ctx.createLinearGradient(sweepX - W * 0.25, 0, sweepX + W * 0.25, H);
      g.addColorStop(0, 'rgba(52,211,153,0)');
      g.addColorStop(0.5, 'rgba(56,189,248,0.28)');
      g.addColorStop(1, 'rgba(244,114,182,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    if (style === 'cinematicCredits') {
      const lines = [title, '', sub, '', 'AI 인물 분석 · 색감 통일 자동편집', 'Created with LuminaCut Studio'];
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      const startY = H * 0.92 - p * H * 0.72;
      lines.forEach((line, idx) => {
        ctx.font = idx === 0
          ? `900 ${Math.round(base * 0.055)}px -apple-system, sans-serif`
          : `600 ${Math.round(base * 0.03)}px -apple-system, sans-serif`;
        ctx.fillStyle = idx === 0 ? '#ffffff' : 'rgba(224,242,254,0.82)';
        ctx.fillText(line, W / 2, startY + idx * base * 0.068, W * 0.86);
      });
    } else if (style !== 'none') {
      const a = Math.min(1, p * 2.2) * (p > 0.85 ? (1 - p) / 0.15 : 1);
      ctx.save();
      ctx.globalAlpha = Math.max(0, a);
      const cardW = Math.min(W * 0.84, base * 0.9);
      const cardH = base * 0.25;
      drawRoundedRect(ctx, (W - cardW) / 2, (H - cardH) / 2, cardW, cardH, base * 0.045);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.34)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `900 ${Math.round(base * 0.056)}px -apple-system, 'Apple SD Gothic Neo', sans-serif`;
      ctx.fillText(title, W / 2, H / 2 - base * 0.025, cardW * 0.88);
      ctx.fillStyle = 'rgba(224,242,254,0.84)';
      ctx.font = `600 ${Math.round(base * 0.03)}px -apple-system, 'Apple SD Gothic Neo', sans-serif`;
      ctx.fillText(sub, W / 2, H / 2 + base * 0.048, cardW * 0.88);
      ctx.restore();
    }

    ctx.restore();
  }

  // MARK: - Frame Compositor at Arbitrary Time `t`

  function renderFrameAtTime(ctx, t, timeline, config, colorCorrections, mediaElementsMap) {
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#040812';
    ctx.fillRect(0, 0, W, H);

    if (!timeline || timeline.segments.length === 0) return;

    // 1. Intro VFX
    if (timeline.introDur > 0 && t < timeline.introDur) {
      drawIntroVFX(ctx, t, timeline.introDur, W, H, config);
      return;
    }

    // 2. Outro VFX
    const lastSeg = timeline.segments[timeline.segments.length - 1];
    if (timeline.outroDur > 0 && t >= lastSeg.end) {
      const lastEl = mediaElementsMap[lastSeg.item.id];
      drawOutroVFX(ctx, t - lastSeg.end, timeline.outroDur, W, H, config, () => {
        drawClipFrame(ctx, lastSeg, lastSeg.duration, W, H, config, colorCorrections[lastSeg.item.id], lastEl);
      });
      return;
    }

    // 3. Active clip(s) + Transition blending
    const active = timeline.segments.filter((s) => t >= s.start && t <= s.end);
    if (active.length === 0) {
      const fallback = timeline.segments[0];
      drawClipFrame(ctx, fallback, 0, W, H, config, colorCorrections[fallback.item.id], mediaElementsMap[fallback.item.id]);
      return;
    }

    if (active.length === 1) {
      const seg = active[0];
      drawClipFrame(ctx, seg, t - seg.start, W, H, config, colorCorrections[seg.item.id], mediaElementsMap[seg.item.id]);
      return;
    }

    // Overlap transition between prevSeg and nextSeg
    const prevSeg = active[0];
    const nextSeg = active[1];
    const transDur = Math.max(0.05, prevSeg.end - nextSeg.start);
    const tp = Math.max(0, Math.min(1, (t - nextSeg.start) / transDur));
    const etp = easeInOutCubic(tp);
    const style = config.transitionStyle || 'crossDissolve';

    if (style === 'smoothSlide') {
      ctx.save();
      ctx.translate(-W * etp, 0);
      drawClipFrame(ctx, prevSeg, t - prevSeg.start, W, H, config, colorCorrections[prevSeg.item.id], mediaElementsMap[prevSeg.item.id]);
      ctx.restore();

      ctx.save();
      ctx.translate(W * (1 - etp), 0);
      drawClipFrame(ctx, nextSeg, t - nextSeg.start, W, H, config, colorCorrections[nextSeg.item.id], mediaElementsMap[nextSeg.item.id]);
      ctx.restore();
    } else if (style === 'zoomFlow') {
      ctx.save();
      ctx.globalAlpha = 1 - etp;
      ctx.translate(W / 2, H / 2);
      ctx.scale(1 + etp * 0.12, 1 + etp * 0.12);
      ctx.translate(-W / 2, -H / 2);
      drawClipFrame(ctx, prevSeg, t - prevSeg.start, W, H, config, colorCorrections[prevSeg.item.id], mediaElementsMap[prevSeg.item.id]);
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = etp;
      ctx.translate(W / 2, H / 2);
      ctx.scale(0.92 + etp * 0.08, 0.92 + etp * 0.08);
      ctx.translate(-W / 2, -H / 2);
      drawClipFrame(ctx, nextSeg, t - nextSeg.start, W, H, config, colorCorrections[nextSeg.item.id], mediaElementsMap[nextSeg.item.id]);
      ctx.restore();
    } else if (style === 'filmFlash') {
      const showNext = tp >= 0.5;
      const seg = showNext ? nextSeg : prevSeg;
      drawClipFrame(ctx, seg, t - seg.start, W, H, config, colorCorrections[seg.item.id], mediaElementsMap[seg.item.id]);
      const flashAlpha = Math.sin(tp * Math.PI) * 0.85;
      ctx.fillStyle = `rgba(255, 246, 224, ${flashAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    } else {
      // crossDissolve default
      drawClipFrame(ctx, prevSeg, t - prevSeg.start, W, H, config, colorCorrections[prevSeg.item.id], mediaElementsMap[prevSeg.item.id]);
      ctx.save();
      ctx.globalAlpha = etp;
      drawClipFrame(ctx, nextSeg, t - nextSeg.start, W, H, config, colorCorrections[nextSeg.item.id], mediaElementsMap[nextSeg.item.id]);
      ctx.restore();
    }
  }

  // MARK: - WebAudio Procedural Worship / Lo-Fi BGM & Custom Audio Mixer

  function createBGMPlayback(audioCtx, destNode, config, totalDuration, customAudioBuffer) {
    const masterGain = audioCtx.createGain();
    const vol = Math.max(0, Math.min(1, Number(config.bgmVolume == null ? 0.55 : config.bgmVolume)));
    const fadeInSec = Math.min(Number(config.bgmFadeIn == null ? 1.2 : config.bgmFadeIn), totalDuration * 0.3);
    const fadeOutSec = Math.min(Number(config.bgmFadeOut == null ? 1.6 : config.bgmFadeOut), totalDuration * 0.35);
    const now = audioCtx.currentTime;
    masterGain.gain.setValueAtTime(0.001, now);
    masterGain.gain.linearRampToValueAtTime(Math.max(0.001, vol), now + Math.max(0.03, fadeInSec));
    if (totalDuration > fadeInSec + fadeOutSec + 0.1 && fadeOutSec > 0.05) {
      masterGain.gain.setValueAtTime(Math.max(0.001, vol), now + totalDuration - fadeOutSec);
      masterGain.gain.linearRampToValueAtTime(0.001, now + totalDuration);
    }
    masterGain.connect(destNode);

    const stopFns = [];

    if (config.bgmPreset === 'none') {
      return { stop: () => { try { masterGain.disconnect(); } catch (_) {} } };
    }

    if ((config.bgmPreset === 'customFile' || config.bgmPreset === 'ccmSearch') && customAudioBuffer) {
      const src = audioCtx.createBufferSource();
      src.buffer = customAudioBuffer;
      src.loop = true;
      src.connect(masterGain);
      src.start(now, Math.max(0, Number(config.bgmStartSec || 0)) % Math.max(1, customAudioBuffer.duration));
      src.stop(now + totalDuration + 0.1);
      stopFns.push(() => { try { src.stop(); } catch (_) {} });
    } else {
      // Built-in gentle multi-voice chord pad + arpeggio synth
      const preset = BGM_PRESETS.find((b) => b.id === config.bgmPreset) || BGM_PRESETS[0];
      const chords = preset.chords || BGM_PRESETS[0].chords;
      const beatSec = 60 / (preset.bpm || 82);
      const barSec = beatSec * 4;
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1450;
      filter.connect(masterGain);

      let t = 0;
      let barIdx = 0;
      while (t < totalDuration) {
        const chord = chords[barIdx % chords.length];
        const segLen = Math.min(barSec, totalDuration - t);
        chord.forEach((freq, idx) => {
          const osc = audioCtx.createOscillator();
          const g = audioCtx.createGain();
          osc.type = idx === 0 ? 'sine' : (preset.wave || 'triangle');
          osc.frequency.setValueAtTime(idx === 0 ? freq * 0.5 : freq, now + t);
          const noteVol = idx === 0 ? 0.18 : 0.08;
          g.gain.setValueAtTime(0.0001, now + t);
          g.gain.linearRampToValueAtTime(noteVol, now + t + 0.18);
          g.gain.exponentialRampToValueAtTime(0.001, now + t + Math.max(0.25, segLen));
          osc.connect(g);
          g.connect(filter);
          osc.start(now + t);
          osc.stop(now + t + segLen + 0.05);
          stopFns.push(() => { try { osc.stop(); } catch (_) {} });
        });
        t += barSec;
        barIdx++;
      }
    }

    return {
      stop: () => {
        stopFns.forEach((fn) => fn());
        try { masterGain.disconnect(); } catch (_) {}
      }
    };
  }

  function pickSupportedRecorderMime() {
    if (typeof MediaRecorder === 'undefined') return '';
    const candidates = [
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4;codecs=avc1.42E01E',
      'video/mp4',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm'
    ];
    for (const mime of candidates) {
      if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    }
    return '';
  }

  root.LuminaRenderer = {
    ASPECT_PRESETS,
    COLOR_GRADES,
    INTRO_VFX,
    OUTRO_VFX,
    BGM_PRESETS,
    buildTimeline,
    renderFrameAtTime,
    createBGMPlayback,
    pickSupportedRecorderMime
  };
})(typeof window !== 'undefined' ? window : globalThis);
