/**
 * LuminaConti On-Device Sheet Image Chord Recognizer & In-Place Transposer
 * - Uses Tesseract.js v5 OCR (lazy-loaded on demand) + Staff-line horizontal projection detector
 * - Locates printed chord symbols directly on uploaded JPG/PNG/PDF sheet music images
 * - Repaints each chord in-place on the image with the transposed chord (matching local paper background color!)
 * - Supports interactive tap-to-add / fix chord pins directly on the image
 */
(function (root) {
  'use strict';

  const TESSERACT_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
  const CHORD_TOKEN_RE = /^[A-G][#b♯♭]?(?:maj|min|dim|aug|sus|add|m|M)?[0-9]*(?:[#b♯♭][0-9]+)?(?:\([#b♯♭0-9]+\))?(?:\/[A-G][#b♯♭]?)?$/;

  let tesseractLoadPromise = null;

  function ensureTesseract() {
    if (root.Tesseract && typeof root.Tesseract.createWorker === 'function') {
      return Promise.resolve(root.Tesseract);
    }
    if (tesseractLoadPromise) return tesseractLoadPromise;
    tesseractLoadPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = TESSERACT_CDN;
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.onload = () => {
        if (root.Tesseract) resolve(root.Tesseract);
        else reject(new Error('Tesseract.js 초기화 실패'));
      };
      s.onerror = () => {
        tesseractLoadPromise = null;
        reject(new Error('OCR 엔진(Tesseract.js) 다운로드 실패 — 인터넷 연결을 확인해 주세요.'));
      };
      document.head.appendChild(s);
    });
    return tesseractLoadPromise;
  }

  function loadImageEl(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('악보 이미지를 불러오지 못했습니다.'));
      img.src = src;
    });
  }

  // Horizontal dark-pixel projection to locate 5-line staff bands on sheet music
  function detectStaffBands(imageData, w, h) {
    const data = imageData.data;
    const rowDark = new Float32Array(h);
    const stepX = Math.max(1, Math.floor(w / 450));
    let sampledCols = 0;
    for (let x = Math.floor(w * 0.06); x < w * 0.94; x += stepX) sampledCols++;

    for (let y = 0; y < h; y++) {
      let dark = 0;
      const rowOff = y * w * 4;
      for (let x = Math.floor(w * 0.06); x < w * 0.94; x += stepX) {
        const i = rowOff + x * 4;
        const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        if (lum < 155) dark++;
      }
      rowDark[y] = dark / Math.max(1, sampledCols);
    }

    // Any row with >= 24% dark ink across the width is likely a staff line
    const lineYs = [];
    let inRun = false;
    let runStart = 0;
    for (let y = 0; y < h; y++) {
      if (rowDark[y] >= 0.24) {
        if (!inRun) { inRun = true; runStart = y; }
      } else if (inRun) {
        lineYs.push(Math.round((runStart + y - 1) / 2));
        inRun = false;
      }
    }

    // Group nearby staff lines into 5-line staff bands
    const bands = [];
    let cur = [];
    for (const y of lineYs) {
      if (!cur.length || (y - cur[cur.length - 1]) <= Math.max(18, h * 0.03)) {
        cur.push(y);
      } else {
        if (cur.length >= 3) bands.push({ top: cur[0], bottom: cur[cur.length - 1] });
        cur = [y];
      }
    }
    if (cur.length >= 3) bands.push({ top: cur[0], bottom: cur[cur.length - 1] });
    return bands;
  }

  function cleanOcrChordToken(raw) {
    let s = String(raw || '').trim();
    if (!s) return '';
    // Strip surrounding punctuation/barlines
    s = s.replace(/^[\[\(\{\|,.:;'"\-–—]+|[\]\)\}\|,.:;'"\-–—]+$/g, '');
    if (!s || s.length > 14) return '';
    // Normalize unicode accidentals & common OCR glitches on musical chords
    s = s.replace(/♯/g, '#').replace(/♭/g, 'b');
    // Only keep single-letter chord roots or valid chord suffixes
    if (!/^[A-G]/.test(s)) return '';
    if (!CHORD_TOKEN_RE.test(s)) return '';
    return s;
  }

  function guessOriginalKeyFromChords(chords) {
    const M = root.LuminaMusicEngine;
    if (!M || !chords.length) return 'G';
    // Prefer the very first chord root; otherwise most frequent root
    const counts = {};
    chords.forEach((c) => {
      const p = M.parseChordParts(c.orig);
      if (!p) return;
      const k = M.normalizeKeyId(p.rootNote);
      counts[k] = (counts[k] || 0) + 1;
    });
    const lastChord = chords[chords.length - 1];
    const lastP = lastChord ? M.parseChordParts(lastChord.orig) : null;
    if (lastP) return M.normalizeKeyId(lastP.rootNote);
    const firstP = M.parseChordParts(chords[0].orig);
    if (firstP) return M.normalizeKeyId(firstP.rootNote);
    const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    return best ? best[0] : 'G';
  }

  function isLikelyInsideChordZone(yCenter, bands, h) {
    if (!bands.length) return true; // If no staves detected, keep high-confidence OCR chords
    for (const b of bands) {
      const staffH = Math.max(20, b.bottom - b.top);
      // Chord symbols typically appear from 1.6×staffHeight above the staff down to just inside top line
      if (yCenter >= b.top - staffH * 1.9 && yCenter <= b.top + staffH * 0.25) {
        return true;
      }
    }
    return yCenter > h * 0.11; // Fallback: avoid replacing big song title area unless near staff
  }

  async function scanSheetImageForChords(dataUrl, onProgress) {
    if (typeof onProgress === 'function') onProgress('OCR 엔진 불러오는 중...');
    const [Tesseract, img] = await Promise.all([ensureTesseract(), loadImageEl(dataUrl)]);

    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    // Upscale slightly for crisp OCR of small chord symbols
    const scale = w < 1100 ? 1.5 : 1.0;
    const off = document.createElement('canvas');
    off.width = Math.round(w * scale);
    off.height = Math.round(h * scale);
    const ctx = off.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, off.width, off.height);
    ctx.drawImage(img, 0, 0, off.width, off.height);

    // High-contrast grayscale preprocessing for cleaner chord OCR
    const imgData = ctx.getImageData(0, 0, off.width, off.height);
    const bands = detectStaffBands(imgData, off.width, off.height);

    if (typeof onProgress === 'function') onProgress('악보 이미지에서 코드 위치 분석 중...');
    const worker = await Tesseract.createWorker('eng', 1, {
      logger: (m) => {
        if (m && m.status === 'recognizing text' && typeof onProgress === 'function') {
          onProgress(`코드 인식 중... ${Math.round((m.progress || 0) * 100)}%`);
        }
      }
    });

    try {
      await worker.setParameters({
        tessedit_char_whitelist: 'ABCDEFGmMjJauidns0123456789#/b()',
        tessedit_pageseg_mode: '11' // Sparse text — ideal for scattered chord symbols on sheet music!
      });
      const result = await worker.recognize(off);
      const words = (result && result.data && Array.isArray(result.data.words)) ? result.data.words : [];

      const detected = [];
      for (const word of words) {
        const cleaned = cleanOcrChordToken(word.text);
        if (!cleaned) continue;
        const conf = Number(word.confidence || 0);
        // Require higher confidence for single-letter chords to avoid false positives
        const minConf = cleaned.length === 1 ? 62 : 46;
        if (conf < minConf) continue;

        const bb = word.bbox;
        if (!bb) continue;
        const bx = bb.x0 / scale;
        const by = bb.y0 / scale;
        const bw = (bb.x1 - bb.x0) / scale;
        const bh = (bb.y1 - bb.y0) / scale;

        // Ignore huge title letters or microscopic specks
        if (bh < 7 || bh > h * 0.08 || bw < 4 || bw > w * 0.22) continue;

        const cy = (bb.y0 + bb.y1) / 2;
        if (!isLikelyInsideChordZone(cy, bands, off.height)) continue;

        // Avoid duplicate overlapping detections
        const overlaps = detected.some((d) =>
          Math.abs(d.x - bx) < Math.max(d.w, bw) * 0.55 &&
          Math.abs(d.y - by) < Math.max(d.h, bh) * 0.65
        );
        if (overlaps) continue;

        detected.push({
          id: 'ch-' + Math.random().toString(36).slice(2, 8),
          orig: cleaned,
          x: +(bx / w).toFixed(5),
          y: +(by / h).toFixed(5),
          w: +(bw / w).toFixed(5),
          h: +(bh / h).toFixed(5),
          conf: Math.round(conf)
        });
      }

      // Sort top-to-bottom, left-to-right
      detected.sort((a, b) => (Math.abs(a.y - b.y) < 0.025 ? a.x - b.x : a.y - b.y));

      return {
        detectedChords: detected,
        detectedKey: guessOriginalKeyFromChords(detected),
        staffCount: bands.length
      };
    } finally {
      await worker.terminate().catch(() => {});
    }
  }

  function sampleLocalPaperBg(ctx, px, py, pw, ph, cw, ch) {
    // Sample white/lightest pixels around chord edges to match scanned or warm paper seamlessly
    const samples = [];
    const pts = [
      [Math.max(0, px - 4), Math.max(0, py - 2)],
      [Math.min(cw - 1, px + pw + 3), Math.max(0, py - 2)],
      [Math.max(0, px - 4), Math.min(ch - 1, py + ph + 2)],
      [Math.min(cw - 1, px + pw + 3), Math.min(ch - 1, py + ph + 2)]
    ];
    for (const [sx, sy] of pts) {
      try {
        const d = ctx.getImageData(Math.round(sx), Math.round(sy), 1, 1).data;
        const lum = 0.299 * d[0] + 0.587 * d[1] + 0.114 * d[2];
        if (lum > 185) samples.push([d[0], d[1], d[2]]);
      } catch (_) {}
    }
    if (!samples.length) return '#ffffff';
    const avg = samples.reduce((acc, s) => [acc[0] + s[0], acc[1] + s[1], acc[2] + s[2]], [0, 0, 0]);
    const r = Math.round(avg[0] / samples.length);
    const g = Math.round(avg[1] / samples.length);
    const b = Math.round(avg[2] / samples.length);
    return `rgb(${r},${g},${b})`;
  }

  async function renderTransposedSheetCanvas(canvas, song) {
    const M = root.LuminaMusicEngine;
    if (!canvas || !song || !song.customImageDataUrl) return;
    const img = await loadImageEl(song.customImageDataUrl);
    const cw = img.naturalWidth || img.width;
    const ch = img.naturalHeight || img.height;
    canvas.width = cw;
    canvas.height = ch;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, cw, ch);

    const origKey = M ? M.normalizeKeyId(song.originalKey || 'G') : 'G';
    const curKey = M ? M.normalizeKeyId(song.currentKey || origKey) : origKey;
    const keyChanged = origKey !== curKey;
    const chords = Array.isArray(song.detectedChords) ? song.detectedChords : [];
    if (!chords.length) return;

    chords.forEach((c) => {
      const px = c.x * cw;
      const py = c.y * ch;
      const pw = Math.max(12, c.w * cw);
      const ph = Math.max(10, c.h * ch);
      const transposed = M ? M.transposeChord(c.orig, origKey, curKey) : c.orig;

      // Only erase & repaint when transposed OR manually added pin
      if (!keyChanged && !c.manual) return;

      const padX = Math.max(3, pw * 0.14);
      const padY = Math.max(2, ph * 0.18);
      const bg = sampleLocalPaperBg(ctx, px, py, pw, ph, cw, ch);

      ctx.fillStyle = bg;
      ctx.fillRect(px - padX, py - padY, pw + padX * 2, ph + padY * 2);

      // Fit crisp bold chord text cleanly inside original chord position
      const fontSize = Math.max(11, Math.min(34, ph * 1.16));
      ctx.font = `900 ${fontSize.toFixed(1)}px -apple-system, 'SF Pro Display', 'Apple SD Gothic Neo', sans-serif`;
      ctx.fillStyle = keyChanged ? '#1d4ed8' : '#0f172a';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(transposed, px - 1, py + ph * 0.52);
    });
  }

  root.LuminaImageSheetTransposer = {
    scanSheetImageForChords,
    renderTransposedSheetCanvas
  };
})(typeof window !== 'undefined' ? window : globalThis);
