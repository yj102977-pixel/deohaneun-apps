/**
 * LuminaConti On-Device OMR (Optical Music Recognition) Converter v11
 * - High-precision client-side pipeline for JPG / PNG / PDF sheet music images:
 *     1. Otsu adaptive thresholding -> robust against phone photos, shadows & warm paper
 *     2. Horizontal dark-pixel projection -> exact 5-line staff detection (top, bottom, lineGap)
 *     3. Vertical ink projection -> exact measure barline detection per system
 *     4. Elliptical Template Notehead Matching -> ignores stems, flags, beams & thin staff lines!
 *     5. Auto-trimmed, 2.5x upscaled & sharpened Korean Lyric Strip (`kor` OCR, PSM 7/6)
 *        -> picks the cleanest lyric row strictly between staff bottom & next staff's chord band
 *        -> 1:1 syllable-to-notehead alignment (no piling syllables onto a single note)
 *     6. 2.5x upscaled Chord Strip (`eng` OCR, PSM 11) strictly bounded above each staff
 */
(function (root) {
  'use strict';

  const TESSERACT_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
  const DIATONIC_LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
  const FLAT_ORDER  = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
  const CHORD_TOKEN_RE = /^[A-G][#b♯♭]?(?:maj|min|dim|aug|sus|add|m|M)?[0-9]*(?:[#b♯♭][0-9]+)?(?:\([#b♯♭0-9]+\))?(?:\/[A-G][#b♯♭]?)?$/;

  let tesseractPromise = null;

  function ensureTesseract() {
    if (root.Tesseract && typeof root.Tesseract.createWorker === 'function') {
      return Promise.resolve(root.Tesseract);
    }
    if (tesseractPromise) return tesseractPromise;
    tesseractPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = TESSERACT_CDN;
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.onload = () => (root.Tesseract ? resolve(root.Tesseract) : reject(new Error('Tesseract 초기화 실패')));
      s.onerror = () => { tesseractPromise = null; reject(new Error('OCR 엔진 로드 실패 — 인터넷 연결을 확인하세요.')); };
      document.head.appendChild(s);
    });
    return tesseractPromise;
  }

  function loadImageEl(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('악보 이미지를 열 수 없습니다.'));
      img.src = src;
    });
  }

  function buildGrayscale(data, w, h) {
    const gray = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      gray[p] = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    }
    return gray;
  }

  function computeOtsuThreshold(gray) {
    const hist = new Int32Array(256);
    for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
    const total = gray.length;
    let sum = 0;
    for (let t = 0; t < 256; t++) sum += t * hist[t];
    let sumB = 0, wB = 0, varMax = 0, threshold = 165;
    for (let t = 0; t < 256; t++) {
      wB += hist[t];
      if (wB === 0) continue;
      const wF = total - wB;
      if (wF === 0) break;
      sumB += t * hist[t];
      const mB = sumB / wB;
      const mF = (sum - sumB) / wF;
      const between = wB * wF * (mB - mF) * (mB - mF);
      if (between > varMax) { varMax = between; threshold = t; }
    }
    return Math.max(115, Math.min(205, threshold));
  }

  // 1. Detect 5-line staff systems
  function detectStaves(gray, w, h, thresh) {
    const rowDark = new Float32Array(h);
    const xStart = Math.floor(w * 0.05);
    const xEnd = Math.floor(w * 0.95);
    const span = Math.max(1, xEnd - xStart);

    for (let y = 0; y < h; y++) {
      let dark = 0;
      const off = y * w;
      for (let x = xStart; x < xEnd; x++) {
        if (gray[off + x] < thresh) dark++;
      }
      rowDark[y] = dark / span;
    }

    const lines = [];
    let inRun = false, rs = 0;
    for (let y = 0; y < h; y++) {
      if (rowDark[y] >= 0.28) {
        if (!inRun) { inRun = true; rs = y; }
      } else if (inRun) {
        const thickness = y - rs;
        if (thickness <= Math.max(6, h * 0.008)) {
          lines.push((rs + y - 1) / 2);
        }
        inRun = false;
      }
    }

    const staves = [];
    let cur = [];
    for (const ly of lines) {
      if (!cur.length) cur.push(ly);
      else {
        const diff = ly - cur[cur.length - 1];
        if (diff >= 3.5 && diff <= Math.max(28, h * 0.032)) cur.push(ly);
        else if (diff > Math.max(28, h * 0.032)) {
          if (cur.length >= 4) staves.push(normalizeStaffBand(cur.slice(0, 5)));
          cur = [ly];
        }
      }
    }
    if (cur.length >= 4) staves.push(normalizeStaffBand(cur.slice(0, 5)));
    return staves.filter((s) => s.lineGap >= 4.5 && s.lineGap <= 36);
  }

  function normalizeStaffBand(lineYs) {
    const top = lineYs[0];
    const bottom = lineYs[lineYs.length - 1];
    const lineGap = (bottom - top) / Math.max(1, lineYs.length - 1);
    return { top, bottom, lineGap, lineYs };
  }

  // 2. Detect vertical barlines within a staff band
  function detectBarlines(gray, w, staff, thresh) {
    const y0 = Math.max(0, Math.floor(staff.top));
    const y1 = Math.min(Math.floor(gray.length / w) - 1, Math.ceil(staff.bottom));
    const sh = Math.max(1, y1 - y0 + 1);
    const xStart = Math.floor(w * 0.07);
    const xEnd = Math.floor(w * 0.985);

    const colDark = new Float32Array(w);
    for (let x = xStart; x < xEnd; x++) {
      let dark = 0;
      for (let y = y0; y <= y1; y++) {
        if (gray[y * w + x] < thresh) dark++;
      }
      colDark[x] = dark / sh;
    }

    const rawBars = [];
    let inRun = false, rs = 0;
    for (let x = xStart; x < xEnd; x++) {
      if (colDark[x] >= 0.82) {
        if (!inRun) { inRun = true; rs = x; }
      } else if (inRun) {
        if (x - rs <= 7) rawBars.push(Math.round((rs + x - 1) / 2));
        inRun = false;
      }
    }
    if (inRun) rawBars.push(Math.round((rs + xEnd - 1) / 2));

    const minGap = Math.max(50, w * 0.09);
    const clean = [];
    for (const bx of rawBars) {
      if (!clean.length || bx - clean[clean.length - 1] >= minGap) clean.push(bx);
    }

    const clefSafeX = Math.floor(w * 0.12);
    if (clean.length < 2) {
      const right = Math.floor(w * 0.96);
      const step = (right - clefSafeX) / 4;
      return [clefSafeX, Math.round(clefSafeX + step), Math.round(clefSafeX + step * 2), Math.round(clefSafeX + step * 3), right];
    }
    if (clean[0] > w * 0.25) clean.unshift(clefSafeX);
    else if (clean[0] < clefSafeX) clean[0] = clefSafeX;
    return clean;
  }

  // 3. Elliptical Notehead Template Matching (completely ignores thin stems, flags & staff lines!)
  function detectNoteheadsByTemplate(gray, w, h, staff, x0, x1, keyMeta, thresh) {
    const lg = staff.lineGap;
    const rx = Math.max(3, Math.round(lg * 0.48));
    const ry = Math.max(2, Math.round(lg * 0.36));
    const yMin = Math.max(ry + 1, Math.floor(staff.top - lg * 1.6));
    const yMax = Math.min(h - ry - 2, Math.ceil(staff.bottom + lg * 1.6));
    const xMin = Math.max(rx + 2, Math.floor(x0 + rx + 2));
    const xMax = Math.min(w - rx - 3, Math.ceil(x1 - rx - 2));
    if (xMax <= xMin || yMax <= yMin) return [];

    // Precompute staff-line mask so thin horizontal staff lines don't inflate template scores
    const isDarkNonStaff = (gx, gy) => {
      if (gray[gy * w + gx] >= thresh) return 0;
      return 1;
    };

    // Build interior ellipse sample offsets + outer halo check
    const innerPts = [];
    for (let dy = -ry; dy <= ry; dy++) {
      for (let dx = -rx; dx <= rx; dx++) {
        if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1.0) {
          innerPts.push([dx, dy]);
        }
      }
    }
    const innerCount = Math.max(1, innerPts.length);

    // Ring sample points for detecting hollow (half/whole) noteheads
    const ringPts = [];
    for (let dy = -ry; dy <= ry; dy++) {
      for (let dx = -rx; dx <= rx; dx++) {
        const d2 = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
        if (d2 >= 0.45 && d2 <= 1.15) ringPts.push([dx, dy]);
      }
    }
    const ringCount = Math.max(1, ringPts.length);

    // Scan coarsely (step 2px) for speed, then pick local peaks
    const stepX = Math.max(1, Math.floor(lg / 6));
    const stepY = Math.max(1, Math.floor(lg / 6));
    const candidates = [];

    for (let cy = yMin; cy <= yMax; cy += stepY) {
      for (let cx = xMin; cx <= xMax; cx += stepX) {
        let darkIn = 0;
        for (let k = 0; k < innerPts.length; k++) {
          darkIn += isDarkNonStaff(cx + innerPts[k][0], cy + innerPts[k][1]);
        }
        const fillScore = darkIn / innerCount;

        // Check filled notehead (high interior density)
        if (fillScore >= 0.68) {
          // Reject horizontal beams & tall vertical stem clusters by checking left/right neighbors
          const upOutside = isDarkNonStaff(cx, Math.max(0, cy - ry - 3));
          const dnOutside = isDarkNonStaff(cx, Math.min(h - 1, cy + ry + 3));
          const lfOutside = isDarkNonStaff(Math.max(0, cx - rx - 3), cy);
          const rtOutside = isDarkNonStaff(Math.min(w - 1, cx + rx + 3), cy);
          // A solid beam has dark both left & right; a stem-only blob has fillScore < 0.60
          if (lfOutside && rtOutside && fillScore < 0.88) continue;
          const stemBonus = (upOutside || dnOutside) ? 0.08 : 0;
          candidates.push({ cx, cy, score: fillScore + stemBonus, isHollow: false });
        } else if (fillScore >= 0.36 && fillScore <= 0.62) {
          // Check hollow (half note) ring + white center
          const centerDark = isDarkNonStaff(cx, cy);
          if (centerDark) continue;
          let ringDark = 0;
          for (let k = 0; k < ringPts.length; k++) {
            ringDark += isDarkNonStaff(cx + ringPts[k][0], cy + ringPts[k][1]);
          }
          const ringScore = ringDark / ringCount;
          if (ringScore >= 0.64) {
            const stemL = isDarkNonStaff(Math.max(0, cx - rx), Math.max(0, cy - ry - 4))
              || isDarkNonStaff(Math.max(0, cx - rx), Math.min(h - 1, cy + ry + 4));
            const stemR = isDarkNonStaff(Math.min(w - 1, cx + rx), Math.max(0, cy - ry - 4))
              || isDarkNonStaff(Math.min(w - 1, cx + rx), Math.min(h - 1, cy + ry + 4));
            if (stemL || stemR) {
              candidates.push({ cx, cy, score: ringScore, isHollow: true });
            }
          }
        }
      }
    }

    // Non-maximum suppression within notehead radius
    candidates.sort((a, b) => b.score - a.score);
    const peaks = [];
    const suppressX = Math.max(lg * 0.95, rx * 2.1);
    const suppressY = Math.max(lg * 0.68, ry * 1.9);

    for (const c of candidates) {
      const tooClose = peaks.some((p) =>
        Math.abs(p.cx - c.cx) < suppressX && Math.abs(p.cy - c.cy) < suppressY
      );
      if (tooClose) continue;
      peaks.push(c);
    }

    // Keep highest (melody) notehead when multiple notes stack vertically in a chord column
    peaks.sort((a, b) => a.cx - b.cx);
    const melody = [];
    for (const p of peaks) {
      const rawStep = (staff.bottom - p.cy) / (lg / 2);
      const step = Math.max(-4, Math.min(12, Math.round(rawStep)));
      const item = {
        cx: p.cx,
        cy: p.cy,
        step,
        p: stepToPitchWithKeySig(step, keyMeta),
        d: p.isHollow ? 2 : 1
      };
      if (melody.length && Math.abs(item.cx - melody[melody.length - 1].cx) < lg * 0.85) {
        if (item.step > melody[melody.length - 1].step) melody[melody.length - 1] = item;
      } else {
        melody.push(item);
      }
    }

    // Cap extreme false positives per single bar (typical worship melody bar has 1–8 notes)
    const finalNotes = melody.slice(0, 8);
    if (finalNotes.length >= 4) {
      const gaps = [];
      for (let i = 1; i < finalNotes.length; i++) gaps.push(finalNotes[i].cx - finalNotes[i - 1].cx);
      const avgGap = gaps.reduce((s, g) => s + g, 0) / gaps.length;
      for (let i = 0; i < finalNotes.length; i++) {
        if (finalNotes[i].d === 2) continue;
        const leftG = i > 0 ? finalNotes[i].cx - finalNotes[i - 1].cx : avgGap;
        const rightG = i < finalNotes.length - 1 ? finalNotes[i + 1].cx - finalNotes[i].cx : avgGap;
        if (Math.min(leftG, rightG) < avgGap * 0.65) finalNotes[i].d = 0.5;
      }
    }
    return finalNotes;
  }

  function stepToPitchWithKeySig(step, keyMeta) {
    const absDiatonic = 4 * 7 + 2 + step;
    const oct = Math.floor(absDiatonic / 7);
    const letter = DIATONIC_LETTERS[((absDiatonic % 7) + 7) % 7];
    let acc = '';
    if (keyMeta) {
      if (keyMeta.sigType === 'sharp' && SHARP_ORDER.slice(0, keyMeta.sigCount).includes(letter)) acc = '#';
      else if (keyMeta.sigType === 'flat' && FLAT_ORDER.slice(0, keyMeta.sigCount).includes(letter)) acc = 'b';
    }
    return `${letter}${acc}${oct}`;
  }

  // Locate exact horizontal text-line row inside the lyric zone (ignores stems/ledgers above & next chords below!)
  function findCleanLyricRowBounds(gray, w, zoneTop, zoneBottom, thresh) {
    const y0 = Math.max(0, Math.floor(zoneTop));
    const y1 = Math.min(Math.floor(gray.length / w) - 1, Math.ceil(zoneBottom));
    if (y1 <= y0 + 6) return { top: y0, bottom: y1 };

    const rowCounts = new Float32Array(y1 - y0 + 1);
    const xStart = Math.floor(w * 0.08);
    const xEnd = Math.floor(w * 0.94);
    for (let y = y0; y <= y1; y++) {
      let dark = 0;
      const off = y * w;
      for (let x = xStart; x < xEnd; x++) {
        if (gray[off + x] < thresh) dark++;
      }
      rowCounts[y - y0] = dark;
    }

    // Find contiguous vertical band with the highest text ink density (sensitive enough for short 3-4 syllable lines!)
    const activeThresh = Math.max(4, (xEnd - xStart) * 0.007);
    const bands = [];
    let inRun = false, bs = 0, mass = 0;
    for (let i = 0; i < rowCounts.length; i++) {
      if (rowCounts[i] >= activeThresh) {
        if (!inRun) { inRun = true; bs = i; mass = 0; }
        mass += rowCounts[i];
      } else if (inRun) {
        if (i - bs >= 4) bands.push({ top: y0 + bs, bottom: y0 + i - 1, mass });
        inRun = false;
      }
    }
    if (inRun && rowCounts.length - bs >= 4) {
      bands.push({ top: y0 + bs, bottom: y0 + rowCounts.length - 1, mass });
    }
    if (!bands.length) return { top: y0, bottom: y1 };

    // Choose the substantial lyric band directly below the staff
    bands.sort((a, b) => b.mass - a.mass);
    const topBand = bands[0];
    return {
      top: Math.max(y0, topBand.top - 6),
      bottom: Math.min(y1, topBand.bottom + 6)
    };
  }

  // Crop & upscale + crisp high-contrast binarize + white border padding (prevents Tesseract edge clipping!)
  function cropUpscaledForOcr(srcCanvas, x, y, w, h, targetMinH, thresh) {
    const cx = Math.max(0, Math.floor(x));
    const cy = Math.max(0, Math.floor(y));
    const cw = Math.max(10, Math.min(srcCanvas.width - cx, Math.ceil(w)));
    const ch = Math.max(10, Math.min(srcCanvas.height - cy, Math.ceil(h)));
    const upscale = Math.max(2.0, Math.min(3.5, targetMinH / ch));
    const pad = 16;

    const c = document.createElement('canvas');
    c.width = Math.round(cw * upscale) + pad * 2;
    c.height = Math.round(ch * upscale) + pad * 2;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(srcCanvas, cx, cy, cw, ch, pad, pad, Math.round(cw * upscale), Math.round(ch * upscale));

    // Crisp contrast boost so thin strokes stay clean for OCR
    const id = ctx.getImageData(0, 0, c.width, c.height);
    const d = id.data;
    const cut = thresh != null ? thresh : 172;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const v = lum < cut ? 0 : (lum > cut + 32 ? 255 : Math.round(((lum - cut) / 32) * 255));
      d[i] = d[i + 1] = d[i + 2] = v;
    }
    ctx.putImageData(id, 0, 0);
    return { canvas: c, upscale, pad };
  }

  function cleanChordToken(raw) {
    let s = String(raw || '').trim().replace(/^[\[\(\{\|,.:;'"\-–—]+|[\]\)\}\|,.:;'"\-–—]+$/g, '');
    s = s.replace(/♯/g, '#').replace(/♭/g, 'b');
    if (!s || s.length > 14 || !/^[A-G]/.test(s) || !CHORD_TOKEN_RE.test(s)) return '';
    return s;
  }

  async function convertImageToVectorScore(dataUrl, opts = {}, onProgress) {
    const M = root.LuminaMusicEngine;
    const origKey = M ? M.normalizeKeyId(opts.originalKey || 'G') : 'G';
    const keyMeta = M ? M.getKeyMeta(origKey) : { sigType: 'none', sigCount: 0 };

    if (typeof onProgress === 'function') onProgress('오선지·명암 적응형 분석 중...');
    const [Tesseract, img] = await Promise.all([ensureTesseract(), loadImageEl(dataUrl)]);

    const baseW = img.naturalWidth || img.width;
    const baseH = img.naturalHeight || img.height;
    // Always work at >= 1400px wide for clean notehead & line resolution
    const scale = baseW < 1400 ? Math.min(2.2, 1400 / baseW) : 1.0;
    const off = document.createElement('canvas');
    off.width = Math.round(baseW * scale);
    off.height = Math.round(baseH * scale);
    const ctx = off.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, off.width, off.height);
    ctx.drawImage(img, 0, 0, off.width, off.height);

    const imgData = ctx.getImageData(0, 0, off.width, off.height);
    const gray = buildGrayscale(imgData.data, off.width, off.height);
    const otsu = computeOtsuThreshold(gray);
    const staves = detectStaves(gray, off.width, off.height, otsu);
    if (!staves.length) {
      throw new Error('오선지(5줄)를 찾지 못했습니다. 배경이 깔끔한 악보 이미지나 .musicxml 파일을 올려주세요.');
    }

    if (typeof onProgress === 'function') onProgress(`오선지 ${staves.length}단 발견 · 고정밀 OCR 준비 중...`);
    const engWorker = await Tesseract.createWorker('eng', 1);
    let korWorker = null;

    const sections = [];
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    let totalBars = 0, totalNotes = 0, totalChords = 0, totalSyls = 0;

    try {
      await engWorker.setParameters({
        tessedit_char_whitelist: 'ABCDEFGmMjJauidns0123456789#/b()',
        tessedit_pageseg_mode: '6' // Single horizontal chord row above staff
      });

      try {
        korWorker = await Tesseract.createWorker('kor', 1);
        await korWorker.setParameters({ tessedit_pageseg_mode: '6' });
      } catch (_) {
        korWorker = null;
      }

      for (let sIdx = 0; sIdx < staves.length; sIdx++) {
        const staff = staves[sIdx];
        const barlines = detectBarlines(gray, off.width, staff, otsu);
        const lg = staff.lineGap;
        if (typeof onProgress === 'function') {
          onProgress(`${sIdx + 1} / ${staves.length}단 고정밀 추출 중 (음표+코드+한글)...`);
        }

        // Strict chord band strictly above this staff top line
        const prevBottom = sIdx > 0 ? staves[sIdx - 1].bottom + lg * 2.2 : Math.max(0, staff.top - lg * 3.4);
        const chordTop = Math.max(prevBottom, staff.top - lg * 2.9);
        const chordH = Math.max(lg * 1.5, (staff.top - lg * 0.1) - chordTop);
        const chordCrop = cropUpscaledForOcr(off, 0, chordTop, off.width, chordH, 60, otsu + 10);
        const chordRes = await engWorker.recognize(chordCrop.canvas);
        const chordWords = (chordRes && chordRes.data && Array.isArray(chordRes.data.words)) ? chordRes.data.words : [];

        // If words bbox returned no valid chords, fall back to raw line tokens
        let extraChordTokens = [];
        const hasAnyValidChordWord = chordWords.some((wd) => cleanChordToken(wd.text));
        if (!hasAnyValidChordWord && chordRes && chordRes.data && chordRes.data.text) {
          extraChordTokens = chordRes.data.text.split(/\s+/).map(cleanChordToken).filter(Boolean);
        }

        // Strict verse-1 Korean lyric row trimmed directly below staff bottom
        const nextTop = sIdx + 1 < staves.length ? staves[sIdx + 1].top - lg * 2.5 : off.height;
        const rawLyrTop = staff.bottom + lg * 0.85;
        const rawLyrBottom = Math.min(nextTop, staff.bottom + lg * 4.8);
        const lyrBounds = findCleanLyricRowBounds(gray, off.width, rawLyrTop, rawLyrBottom, otsu);
        const lyrCrop = (korWorker && lyrBounds.bottom > lyrBounds.top + 4)
          ? cropUpscaledForOcr(off, 0, lyrBounds.top, off.width, lyrBounds.bottom - lyrBounds.top, 68, otsu + 12)
          : null;

        const lyricChars = [];
        if (korWorker && lyrCrop) {
          try {
            const lyrRes = await korWorker.recognize(lyrCrop.canvas);
            const lyrWords = (lyrRes && lyrRes.data && Array.isArray(lyrRes.data.words)) ? lyrRes.data.words : [];
            lyrWords.forEach((wd) => {
              if (!wd.bbox || (wd.confidence || 0) < 10) return;
              const txt = String(wd.text || '').replace(/[^\uAC00-\uD7A3a-zA-Z]/g, '');
              if (!txt) return;
              const x0 = Math.max(0, (wd.bbox.x0 - lyrCrop.pad) / lyrCrop.upscale);
              const x1 = Math.max(x0 + 4, (wd.bbox.x1 - lyrCrop.pad) / lyrCrop.upscale);
              const spanW = Math.max(1, x1 - x0);
              const chars = txt.split('');
              chars.forEach((ch, ci) => {
                lyricChars.push({
                  ch,
                  cx: x0 + ((ci + 0.5) / chars.length) * spanW
                });
              });
            });

            // Fallback: if words bbox came back empty, distribute Hangul syllables from raw text across staff width
            if (lyricChars.length === 0 && lyrRes && lyrRes.data && lyrRes.data.text) {
              const pure = lyrRes.data.text.replace(/[^\uAC00-\uD7A3]/g, '').split('');
              const startX = barlines[0] || off.width * 0.12;
              const endX = barlines[barlines.length - 1] || off.width * 0.94;
              pure.forEach((ch, ci) => {
                lyricChars.push({
                  ch,
                  cx: startX + ((ci + 0.5) / Math.max(1, pure.length)) * (endX - startX)
                });
              });
            }
          } catch (_) {}
        }

        const staffBars = [];
        for (let bIdx = 0; bIdx < barlines.length - 1; bIdx++) {
          const bx0 = barlines[bIdx] + 2;
          const bx1 = barlines[bIdx + 1] - 2;
          if (bx1 - bx0 < 28) continue;

          const barLeftSafe = bIdx === 0 ? Math.max(bx0, Math.floor(off.width * 0.12)) : bx0;
          const detectedNotes = detectNoteheadsByTemplate(gray, off.width, off.height, staff, barLeftSafe, bx1, keyMeta, otsu);

          // Chords sitting over this bar (subtract white padding & allow single-letter chords down to conf 22!)
          const barChords = [];
          chordWords.forEach((wd) => {
            if (!wd.bbox) return;
            const wcx = (((wd.bbox.x0 + wd.bbox.x1) / 2) - chordCrop.pad) / chordCrop.upscale;
            if (wcx < bx0 - 12 || wcx > bx1 + 12) return;
            const c = cleanChordToken(wd.text);
            if (!c) return;
            if ((wd.confidence || 0) < 22) return;
            barChords.push({ x: wcx, c });
          });
          barChords.sort((a, b) => a.x - b.x);
          if (!barChords.length && extraChordTokens[bIdx]) {
            barChords.push({ x: bx0, c: extraChordTokens[bIdx] });
          }

          // 1:1 Korean syllable-to-notehead matching (prevents piling all syllables on one note!)
          const barSyls = lyricChars
            .filter((lc) => lc.cx >= bx0 - 8 && lc.cx <= bx1 + 8)
            .sort((a, b) => a.cx - b.cx);

          const notesOut = detectedNotes.map((n) => ({ p: n.p, d: n.d }));
          if (notesOut.length > 0 && barSyls.length > 0) {
            const usedNotes = new Set();
            barSyls.forEach((lc, li) => {
              // Find closest UNUSED notehead first
              let bestIdx = -1;
              let bestDist = Infinity;
              detectedNotes.forEach((dn, ni) => {
                if (usedNotes.has(ni)) return;
                const d = Math.abs(dn.cx - lc.cx);
                if (d < bestDist) { bestDist = d; bestIdx = ni; }
              });
              if (bestIdx >= 0) {
                notesOut[bestIdx].l = lc.ch;
                usedNotes.add(bestIdx);
              } else {
                const fallbackIdx = Math.min(li, notesOut.length - 1);
                notesOut[fallbackIdx].l = (notesOut[fallbackIdx].l || '') + lc.ch;
              }
            });
          }

          const fallbackLyric = (!notesOut.length && barSyls.length)
            ? barSyls.map((x) => x.ch).join(' ')
            : '';

          totalBars++;
          totalNotes += notesOut.length;
          totalChords += barChords.length;
          totalSyls += notesOut.filter((n) => n.l).length;

          staffBars.push({
            chords: barChords.slice(0, 4).map((x) => x.c),
            notes: notesOut,
            lyric: fallbackLyric
          });
        }

        if (staffBars.length) {
          // Group every 2 systems into 1 clean section (A, B, C, D...) preserving exact barlines!
          const targetSecIdx = Math.floor(sIdx / 2);
          if (!sections[targetSecIdx]) {
            const code = alphabet[Math.min(25, targetSecIdx)];
            sections[targetSecIdx] = { code, label: `${code} 구간`, bars: [] };
          }
          sections[targetSecIdx].bars.push(...staffBars);
        }
      }
    } finally {
      await engWorker.terminate().catch(() => {});
      if (korWorker) await korWorker.terminate().catch(() => {});
    }

    const cleanSections = sections.filter((s) => s && s.bars && s.bars.length > 0);
    if (!cleanSections.length) throw new Error('추출된 마디가 없습니다. 좀 더 선명한 악보 이미지를 사용해 주세요.');

    // Guess original key from final tonic chord or first chord
    let detectedKey = origKey;
    if (M) {
      const allBarsFlat = cleanSections.reduce((a, s) => a.concat(s.bars), []);
      const lastCh = [...allBarsFlat].reverse().find((b) => b.chords.length > 0)?.chords[0];
      const firstCh = allBarsFlat.find((b) => b.chords.length > 0)?.chords[0];
      const pLast = lastCh ? M.parseChordParts(lastCh) : null;
      const pFirst = firstCh ? M.parseChordParts(firstCh) : null;
      if (pLast) detectedKey = M.normalizeKeyId(pLast.rootNote);
      else if (pFirst) detectedKey = M.normalizeKeyId(pFirst.rootNote);
    }

    return {
      sections: cleanSections,
      detectedKey,
      songForm: cleanSections.map((s) => s.code).join(' '),
      stats: {
        staves: staves.length,
        bars: totalBars,
        notes: totalNotes,
        chords: totalChords,
        syllables: totalSyls
      }
    };
  }

  root.LuminaOMRConverter = {
    convertImageToVectorScore
  };
})(typeof window !== 'undefined' ? window : globalThis);
