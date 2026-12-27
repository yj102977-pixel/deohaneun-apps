/**
 * LuminaConti On-Device OMR (Optical Music Recognition) Converter
 * - Converts uploaded JPG / PNG / PDF sheet music images into REAL editable vector staff scores!
 * - Pipeline:
 *     1. Horizontal dark-pixel projection -> detects every 5-line staff system (top, bottom, lineGap)
 *     2. Vertical projection within each staff -> detects measure barlines & splits into bars
 *     3. Staff-line suppression + oval blob connected-components -> detects filled/hollow noteheads
 *        and maps each notehead y-coordinate to its exact diatonic staff pitch (relative to E4 bottom line)
 *     4. Tesseract.js v5 (`eng`) above each staff -> extracts chord symbols per bar
 *     5. Tesseract.js v5 (`kor`) below each staff -> extracts Korean lyric syllables aligned to noteheads
 * - Output plugs directly into LuminaMusicEngine.renderSongSheetSVG() so changing the key
 *   moves the KEY SIGNATURE, MELODY NOTES, and CHORDS together while keeping lyrics aligned!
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

  // Automatic Otsu threshold so photographed, slightly shadowed or scanned JPG sheets binarize cleanly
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
    return Math.max(110, Math.min(205, threshold));
  }

  // 1. Detect 5-line staff systems
  function detectStaves(gray, w, h, thresh) {
    const darkLimit = thresh != null ? thresh : 165;
    const rowDark = new Float32Array(h);
    const xStart = Math.floor(w * 0.05);
    const xEnd = Math.floor(w * 0.95);
    const span = Math.max(1, xEnd - xStart);

    for (let y = 0; y < h; y++) {
      let dark = 0;
      const off = y * w;
      for (let x = xStart; x < xEnd; x++) {
        if (gray[off + x] < darkLimit) dark++;
      }
      rowDark[y] = dark / span;
    }

    const lines = [];
    let inRun = false, rs = 0;
    for (let y = 0; y < h; y++) {
      if (rowDark[y] >= 0.25) {
        if (!inRun) { inRun = true; rs = y; }
      } else if (inRun) {
        const thickness = y - rs;
        if (thickness <= Math.max(6, h * 0.008)) {
          lines.push((rs + y - 1) / 2);
        }
        inRun = false;
      }
    }

    // Group lines into 5-line staves using consistent spacing
    const staves = [];
    let cur = [];
    for (const ly of lines) {
      if (!cur.length) {
        cur.push(ly);
      } else {
        const diff = ly - cur[cur.length - 1];
        if (diff >= 3 && diff <= Math.max(26, h * 0.032)) {
          cur.push(ly);
        } else if (diff > Math.max(26, h * 0.032)) {
          if (cur.length >= 4) {
            staves.push(normalizeStaffBand(cur.slice(0, 5)));
          }
          cur = [ly];
        }
      }
    }
    if (cur.length >= 4) staves.push(normalizeStaffBand(cur.slice(0, 5)));
    return staves.filter((s) => s.lineGap >= 4 && s.lineGap <= 32);
  }

  function normalizeStaffBand(lineYs) {
    const top = lineYs[0];
    const bottom = lineYs[lineYs.length - 1];
    const lineGap = (bottom - top) / Math.max(1, lineYs.length - 1);
    return { top, bottom, lineGap, lineYs };
  }

  // 2. Detect vertical barlines within a staff band
  function detectBarlines(gray, w, staff) {
    const y0 = Math.max(0, Math.floor(staff.top));
    const y1 = Math.min(Math.floor(gray.length / w) - 1, Math.ceil(staff.bottom));
    const sh = Math.max(1, y1 - y0 + 1);
    const xStart = Math.floor(w * 0.08);
    const xEnd = Math.floor(w * 0.98);

    const colDark = new Float32Array(w);
    for (let x = xStart; x < xEnd; x++) {
      let dark = 0;
      for (let y = y0; y <= y1; y++) {
        if (gray[y * w + x] < 150) dark++;
      }
      colDark[x] = dark / sh;
    }

    const rawBars = [];
    let inRun = false, rs = 0;
    for (let x = xStart; x < xEnd; x++) {
      if (colDark[x] >= 0.80) {
        if (!inRun) { inRun = true; rs = x; }
      } else if (inRun) {
        if (x - rs <= 6) rawBars.push(Math.round((rs + x - 1) / 2));
        inRun = false;
      }
    }
    if (inRun) rawBars.push(Math.round((rs + xEnd - 1) / 2));

    // Filter out clef/double-barlines too close together (< 8% of width)
    const minGap = Math.max(45, w * 0.085);
    const clean = [];
    for (const bx of rawBars) {
      if (!clean.length || bx - clean[clean.length - 1] >= minGap) clean.push(bx);
    }

    // If fewer than 2 barlines detected, evenly split staff into 4 bars after clef area
    if (clean.length < 2) {
      const left = Math.floor(w * 0.14);
      const right = Math.floor(w * 0.96);
      const step = (right - left) / 4;
      return [left, Math.round(left + step), Math.round(left + step * 2), Math.round(left + step * 3), right];
    }

    // Ensure leftmost content start exists (skip treble clef & key signature area cleanly)
    const clefSafeX = Math.floor(w * 0.115);
    if (clean[0] > w * 0.24) clean.unshift(clefSafeX);
    else if (clean[0] < clefSafeX) clean[0] = clefSafeX;
    return clean;
  }

  // 3. Detect noteheads inside a single bar using adaptive threshold + staff-line suppression + connected components
  function detectNoteheadsInBar(gray, w, h, staff, x0, x1, keyMeta, thresh) {
    const inkCut = thresh != null ? thresh : 155;
    const lg = staff.lineGap;
    const padY = Math.round(lg * 1.9);
    const y0 = Math.max(0, Math.floor(staff.top - padY));
    const y1 = Math.min(h - 1, Math.ceil(staff.bottom + padY));
    const bw = Math.max(1, x1 - x0);
    const bh = Math.max(1, y1 - y0);

    // Local binary image with thin horizontal staff lines removed
    const bin = new Uint8Array(bw * bh);
    for (let y = 0; y < bh; y++) {
      const gy = y0 + y;
      const isStaffRow = staff.lineYs.some((ly) => Math.abs(gy - ly) <= Math.max(1.2, lg * 0.14));
      for (let x = 0; x < bw; x++) {
        const gx = x0 + x;
        const val = gray[gy * w + gx];
        if (val >= inkCut) continue;
        if (isStaffRow) {
          // Keep ink on a staff line ONLY if pixels directly above or below are also dark (notehead body!)
          const upDark = gy > 0 && gray[(gy - 2 >= 0 ? gy - 2 : gy - 1) * w + gx] < inkCut + 6;
          const dnDark = gy < h - 1 && gray[(gy + 2 < h ? gy + 2 : gy + 1) * w + gx] < inkCut + 6;
          if (!upDark && !dnDark) continue;
        }
        bin[y * bw + x] = 1;
      }
    }

    // Connected components (flood fill) for notehead-sized blobs
    const visited = new Uint8Array(bw * bh);
    const blobs = [];
    const stack = [];
    const minArea = Math.max(12, lg * lg * 0.22);
    const maxArea = lg * lg * 3.8;

    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        const idx = y * bw + x;
        if (!bin[idx] || visited[idx]) continue;
        visited[idx] = 1;
        stack.length = 0;
        stack.push(idx);
        let minX = x, maxX = x, minY = y, maxY = y, sumX = 0, sumY = 0, area = 0;

        while (stack.length) {
          const cur = stack.pop();
          const cy = Math.floor(cur / bw);
          const cx = cur - cy * bw;
          area++;
          sumX += cx;
          sumY += cy;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;

          const nbrs = [cur - 1, cur + 1, cur - bw, cur + bw];
          for (const ni of nbrs) {
            if (ni < 0 || ni >= bw * bh) continue;
            const ny = Math.floor(ni / bw);
            const nx = ni - ny * bw;
            if (Math.abs(nx - cx) + Math.abs(ny - cy) !== 1) continue;
            if (bin[ni] && !visited[ni]) {
              visited[ni] = 1;
              stack.push(ni);
            }
          }
        }

        const cw = maxX - minX + 1;
        const ch = maxY - minY + 1;
        // Skip stems, wide beams, and tiny dots
        if (cw < lg * 0.55 || cw > lg * 2.2) continue;
        if (ch < lg * 0.45 || ch > lg * 2.0) continue;
        if (area < minArea || area > maxArea) continue;
        const fillRatio = area / (cw * ch);
        if (fillRatio < 0.25) continue;

        const cx = x0 + sumX / area;
        const cy = y0 + sumY / area;
        // Check center pixel darkness to distinguish hollow (half) vs filled (quarter/8th) notehead
        const midX = Math.round((minX + maxX) / 2);
        const midY = Math.round((minY + maxY) / 2);
        const isHollow = gray[(y0 + midY) * w + (x0 + midX)] > 175 && fillRatio < 0.62;

        // Map y to exact diatonic step relative to E4 (bottom staff line = 0)
        const rawStep = (staff.bottom - cy) / (lg / 2);
        const step = Math.max(-4, Math.min(12, Math.round(rawStep)));
        const pitch = stepToPitchWithKeySig(step, keyMeta);

        blobs.push({
          cx,
          cy,
          step,
          p: pitch,
          d: isHollow ? 2 : 1
        });
      }
    }

    // Sort left-to-right and merge vertically aligned duplicate blobs within same x column
    blobs.sort((a, b) => a.cx - b.cx);
    const merged = [];
    for (const b of blobs) {
      if (merged.length && Math.abs(b.cx - merged[merged.length - 1].cx) < lg * 0.72) {
        // Keep highest (melody) notehead in a stacked chord column
        if (b.step > merged[merged.length - 1].step) merged[merged.length - 1] = b;
      } else {
        merged.push(b);
      }
    }

    // Refine durations slightly using inter-note spacing (tightly spaced pairs -> eighth notes)
    if (merged.length >= 2) {
      const gaps = [];
      for (let i = 1; i < merged.length; i++) gaps.push(merged[i].cx - merged[i - 1].cx);
      const avgGap = gaps.reduce((s, g) => s + g, 0) / gaps.length;
      for (let i = 0; i < merged.length; i++) {
        if (merged[i].d === 2) continue;
        const leftG = i > 0 ? merged[i].cx - merged[i - 1].cx : avgGap;
        const rightG = i < merged.length - 1 ? merged[i + 1].cx - merged[i].cx : avgGap;
        const minG = Math.min(leftG, rightG);
        if (minG < avgGap * 0.68 && merged.length >= 4) merged[i].d = 0.5;
        else if (rightG > avgGap * 1.48 && merged.length <= 3) merged[i].d = 2;
      }
    }

    return merged;
  }

  function stepToPitchWithKeySig(step, keyMeta) {
    // E4 bottom staff line = step 0 (octave 4, diatonic index 2)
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

  function cropToCanvas(srcCanvas, x, y, w, h) {
    const cx = Math.max(0, Math.floor(x));
    const cy = Math.max(0, Math.floor(y));
    const cw = Math.max(8, Math.min(srcCanvas.width - cx, Math.ceil(w)));
    const ch = Math.max(8, Math.min(srcCanvas.height - cy, Math.ceil(h)));
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(srcCanvas, cx, cy, cw, ch, 0, 0, cw, ch);
    return c;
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

    if (typeof onProgress === 'function') onProgress('오선지 및 마디 구조 분석 중...');
    const [Tesseract, img] = await Promise.all([ensureTesseract(), loadImageEl(dataUrl)]);

    const baseW = img.naturalWidth || img.width;
    const baseH = img.naturalHeight || img.height;
    const scale = baseW < 1200 ? 1.5 : 1.0;
    const off = document.createElement('canvas');
    off.width = Math.round(baseW * scale);
    off.height = Math.round(baseH * scale);
    const ctx = off.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, off.width, off.height);
    ctx.drawImage(img, 0, 0, off.width, off.height);

    const imgData = ctx.getImageData(0, 0, off.width, off.height);
    const gray = buildGrayscale(imgData.data, off.width, off.height);
    const otsuThresh = computeOtsuThreshold(gray);
    const staves = detectStaves(gray, off.width, off.height, otsuThresh);
    if (!staves.length) {
      throw new Error('오선지(5줄)를 찾지 못했습니다. 선명한 악보 이미지나 .musicxml 파일을 올려주세요.');
    }

    if (typeof onProgress === 'function') onProgress(`오선지 ${staves.length}단 발견 · 코드 OCR 인식 중...`);
    const engWorker = await Tesseract.createWorker('eng', 1);
    let korWorker = null;

    const allBars = [];
    try {
      await engWorker.setParameters({
        tessedit_char_whitelist: 'ABCDEFGmMjJauidns0123456789#/b()',
        tessedit_pageseg_mode: '11'
      });

      if (typeof onProgress === 'function') onProgress('한글 가사 OCR 엔진 준비 중...');
      try {
        korWorker = await Tesseract.createWorker('kor', 1);
        await korWorker.setParameters({ tessedit_pageseg_mode: '6' });
      } catch (_) {
        korWorker = null;
      }

      for (let sIdx = 0; sIdx < staves.length; sIdx++) {
        const staff = staves[sIdx];
        const barlines = detectBarlines(gray, off.width, staff);
        const lg = staff.lineGap;
        if (typeof onProgress === 'function') {
          onProgress(`${sIdx + 1} / ${staves.length}단 음표·코드·가사 추출 중...`);
        }

        // Crop chord strip above staff & lyric strip below staff
        const chordTop = Math.max(0, staff.top - lg * 2.5);
        const chordH = lg * 2.4;
        const chordCanvas = cropToCanvas(off, 0, chordTop, off.width, chordH);

        const nextStaffTop = sIdx + 1 < staves.length ? staves[sIdx + 1].top - lg * 2.3 : off.height;
        const lyrTop = staff.bottom + lg * 0.9;
        const lyrH = Math.max(lg * 1.8, Math.min(lg * 4.2, nextStaffTop - lyrTop));
        const lyrCanvas = korWorker ? cropToCanvas(off, 0, lyrTop, off.width, lyrH) : null;

        const chordRes = await engWorker.recognize(chordCanvas);
        const chordWords = (chordRes && chordRes.data && Array.isArray(chordRes.data.words)) ? chordRes.data.words : [];

        let lyricChars = [];
        if (korWorker && lyrCanvas) {
          try {
            const lyrRes = await korWorker.recognize(lyrCanvas);
            const rawText = (lyrRes && lyrRes.data && lyrRes.data.text) ? lyrRes.data.text : '';
            const lyrWords = (lyrRes && lyrRes.data && Array.isArray(lyrRes.data.words)) ? lyrRes.data.words : [];
            if (lyrWords.length) {
              lyrWords.forEach((wd) => {
                const txt = String(wd.text || '').replace(/[^\uAC00-\uD7A3a-zA-Z0-9]/g, '');
                if (!txt || !wd.bbox) return;
                const wSpan = Math.max(1, wd.bbox.x1 - wd.bbox.x0);
                const chars = txt.split('');
                chars.forEach((ch, ci) => {
                  lyricChars.push({
                    ch,
                    cx: wd.bbox.x0 + ((ci + 0.5) / chars.length) * wSpan
                  });
                });
              });
            } else {
              const pure = rawText.replace(/[^\uAC00-\uD7A3]/g, '').split('');
              pure.forEach((ch, ci) => lyricChars.push({ ch, cx: ((ci + 0.5) / Math.max(1, pure.length)) * off.width }));
            }
          } catch (_) {}
        }

        for (let bIdx = 0; bIdx < barlines.length - 1; bIdx++) {
          const bx0 = barlines[bIdx] + 2;
          const bx1 = barlines[bIdx + 1] - 2;
          if (bx1 - bx0 < 24) continue;

          // Notes inside this bar (adaptive threshold + clef-safe left boundary)
          const barLeftSafe = bIdx === 0 ? Math.max(bx0, Math.floor(off.width * 0.115)) : bx0;
          const detectedNotes = detectNoteheadsInBar(gray, off.width, off.height, staff, barLeftSafe, bx1, keyMeta, otsuThresh);

          // Chords sitting over this bar
          const barChords = [];
          chordWords.forEach((wd) => {
            if (!wd.bbox) return;
            const wcx = (wd.bbox.x0 + wd.bbox.x1) / 2;
            if (wcx < bx0 - 8 || wcx > bx1 + 8) return;
            const c = cleanChordToken(wd.text);
            if (!c) return;
            if ((c.length === 1 && (wd.confidence || 0) < 58) || (c.length > 1 && (wd.confidence || 0) < 42)) return;
            barChords.push({ x: wcx, c });
          });
          barChords.sort((a, b) => a.x - b.x);

          // Korean lyric syllables aligned directly to nearest noteheads in this bar!
          const barLyricChars = lyricChars.filter((lc) => lc.cx >= bx0 - 6 && lc.cx <= bx1 + 6);
          const notesOut = detectedNotes.map((n) => ({ p: n.p, d: n.d }));
          if (notesOut.length > 0 && barLyricChars.length > 0) {
            barLyricChars.forEach((lc, li) => {
              // Find closest notehead x-coordinate in this bar
              let bestIdx = Math.min(li, notesOut.length - 1);
              let bestDist = Infinity;
              detectedNotes.forEach((dn, ni) => {
                const dist = Math.abs(dn.cx - lc.cx);
                if (dist < bestDist) { bestDist = dist; bestIdx = ni; }
              });
              notesOut[bestIdx].l = (notesOut[bestIdx].l || '') + lc.ch;
            });
          }

          const fallbackLyric = (!notesOut.length && barLyricChars.length)
            ? barLyricChars.map((x) => x.ch).join('')
            : '';

          allBars.push({
            chords: barChords.length ? barChords.slice(0, 4).map((x) => x.c) : [],
            notes: notesOut,
            lyric: fallbackLyric
          });
        }
      }
    } finally {
      await engWorker.terminate().catch(() => {});
      if (korWorker) await korWorker.terminate().catch(() => {});
    }

    if (!allBars.length) throw new Error('추출된 마디가 없습니다. 좀 더 선명한 악보 이미지를 사용해 주세요.');

    // Guess original key from detected chords
    let detectedKey = origKey;
    if (M) {
      const firstChord = allBars.find((b) => b.chords.length > 0)?.chords[0];
      const lastChord = [...allBars].reverse().find((b) => b.chords.length > 0)?.chords[0];
      const pLast = lastChord ? M.parseChordParts(lastChord) : null;
      const pFirst = firstChord ? M.parseChordParts(firstChord) : null;
      if (pLast) detectedKey = M.normalizeKeyId(pLast.rootNote);
      else if (pFirst) detectedKey = M.normalizeKeyId(pFirst.rootNote);
    }

    // Group into clean 8-bar sections (A, B, C, D...) — user can freely edit A/B boundaries right after!
    const sections = [];
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for (let i = 0; i < allBars.length; i += 8) {
      const code = alphabet[Math.min(25, sections.length)];
      sections.push({
        code,
        label: `${code} 구간`,
        bars: allBars.slice(i, i + 8)
      });
    }

    const totalNotes = allBars.reduce((s, b) => s + (b.notes ? b.notes.length : 0), 0);
    const totalChords = allBars.reduce((s, b) => s + (b.chords ? b.chords.length : 0), 0);
    const totalSyls = allBars.reduce((s, b) => s + (b.notes ? b.notes.filter((n) => n.l).length : 0), 0);

    return {
      sections,
      detectedKey,
      songForm: sections.map((s) => s.code).join(' '),
      stats: {
        staves: staves.length,
        bars: allBars.length,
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
