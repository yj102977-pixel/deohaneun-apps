(function (root) {
  'use strict';

  const MODEL_MIRRORS = [
    'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model',
    'https://unpkg.com/@vladmandic/face-api/model'
  ];

  const SCRIPT_MIRRORS = [
    'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/dist/face-api.js',
    'https://unpkg.com/@vladmandic/face-api/dist/face-api.js'
  ];

  const SENSITIVITY_CONFIG = {
    strict: {
      label: '엄격 (오병합 차단)',
      corePairMax: 0.50,
      centroidMax: 0.45,
      angleBonus: 0.04,
      suggestMin: 0.45,
      suggestMax: 0.54
    },
    balanced: {
      label: '균형 (추천)',
      corePairMax: 0.55,
      centroidMax: 0.50,
      angleBonus: 0.05,
      suggestMin: 0.50,
      suggestMax: 0.60
    },
    lenient: {
      label: '유연 (넓게 묶기)',
      corePairMax: 0.61,
      centroidMax: 0.55,
      angleBonus: 0.06,
      suggestMin: 0.55,
      suggestMax: 0.64
    }
  };

  let modelsReady = false;
  let loadedMode = ''; // 'fast' | 'accurate'
  let modelsLoadingPromise = null;
  let activeModelSource = '';

  function isMobileDevice() {
    if (typeof navigator === 'undefined') return false;
    return /iPhone|iPad|iPod|Android|Mobile/i.test(navigator.userAgent || '') || (typeof window !== 'undefined' && window.innerWidth <= 820);
  }

  function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[data-faceapi-src="${src}"]`);
      if (existing && root.faceapi) {
        resolve();
        return;
      }
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.dataset.faceapiSrc = src;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('Script load failed: ' + src));
      document.head.appendChild(s);
    });
  }

  async function ensureFaceApiLoaded(onStatus, requestedMode) {
    const mode = requestedMode || (isMobileDevice() ? 'fast' : 'accurate');
    if (modelsReady && root.faceapi && (loadedMode === mode || (loadedMode === 'accurate' && mode === 'fast'))) {
      return { ready: true, source: activeModelSource, mode: loadedMode };
    }
    if (modelsLoadingPromise && loadedMode === mode) return modelsLoadingPromise;

    modelsLoadingPromise = (async () => {
      if (!root.faceapi) {
        let loaded = false;
        for (const src of SCRIPT_MIRRORS) {
          try {
            if (onStatus) onStatus('얼굴 AI 엔진 다운로드 중...', 0.15);
            await loadScriptOnce(src);
            if (root.faceapi) {
              loaded = true;
              break;
            }
          } catch (_) {
            // try next mirror
          }
        }
        if (!loaded || !root.faceapi) {
          throw new Error('네트워크 연결을 확인해 주세요 (face-api 라이브러리 로드 실패)');
        }
      }

      const fa = root.faceapi;
      let lastErr = null;
      for (const mirror of MODEL_MIRRORS) {
        try {
          if (mode === 'fast') {
            if (onStatus) onStatus('고속 얼굴 AI 모델 병렬 로드 중 (약 6MB, 1회 캐시)...', 0.45);
            await Promise.all([
              fa.nets.tinyFaceDetector.loadFromUri(mirror),
              fa.nets.faceLandmark68TinyNet.loadFromUri(mirror),
              fa.nets.faceRecognitionNet.loadFromUri(mirror)
            ]);
          } else {
            if (onStatus) onStatus('초정밀 얼굴 AI 모델 병렬 로드 중 (약 12MB, 1회 캐시)...', 0.45);
            await Promise.all([
              fa.nets.ssdMobilenetv1.loadFromUri(mirror),
              fa.nets.faceLandmark68Net.loadFromUri(mirror),
              fa.nets.faceRecognitionNet.loadFromUri(mirror)
            ]);
          }
          modelsReady = true;
          loadedMode = mode;
          activeModelSource = mirror;
          if (onStatus) onStatus(mode === 'fast' ? '⚡ 고속 AI 준비 완료' : '🎯 정밀 AI 준비 완료', 1.0);
          return { ready: true, source: mirror, mode };
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr || new Error('얼굴 AI 모델 가중치 로드 실패');
    })().catch((err) => {
      modelsLoadingPromise = null;
      throw err;
    });

    return modelsLoadingPromise;
  }

  // MARK: - Lightweight JPEG EXIF DateTimeOriginal Parser

  function parseExifDateFromBuffer(arrayBuffer) {
    try {
      const view = new DataView(arrayBuffer);
      if (view.byteLength < 12 || view.getUint16(0, false) !== 0xFFD8) return null;
      let offset = 2;
      const length = Math.min(view.byteLength, 131072);
      while (offset + 4 < length) {
        if (view.getUint8(offset) !== 0xFF) break;
        const marker = view.getUint8(offset + 1);
        offset += 2;
        if (marker === 0xD9 || marker === 0xDA) break;
        const segLen = view.getUint16(offset, false);
        if (marker === 0xE1 && offset + 8 < length) {
          // Check "Exif\0\0"
          if (
            view.getUint32(offset + 2, false) === 0x45786966 &&
            view.getUint16(offset + 6, false) === 0x0000
          ) {
            const tiffStart = offset + 8;
            const littleEndian = view.getUint16(tiffStart, false) === 0x4949;
            const firstIfdOffset = view.getUint32(tiffStart + 4, littleEndian);
            const ifd0 = tiffStart + firstIfdOffset;
            const dateStr =
              findExifDateTag(view, tiffStart, ifd0, littleEndian, 0x8769, true) ||
              findExifDateTag(view, tiffStart, ifd0, littleEndian, 0x0132, false);
            if (dateStr) {
              const parsed = parseExifDateString(dateStr);
              if (parsed) return parsed;
            }
          }
          break;
        }
        if (segLen < 2) break;
        offset += segLen;
      }
    } catch (_) {
      return null;
    }
    return null;
  }

  function findExifDateTag(view, tiffStart, ifdOffset, littleEndian, targetTag, followExifSubIfd) {
    if (ifdOffset + 2 > view.byteLength) return null;
    const entries = view.getUint16(ifdOffset, littleEndian);
    for (let i = 0; i < entries; i++) {
      const entry = ifdOffset + 2 + i * 12;
      if (entry + 12 > view.byteLength) break;
      const tag = view.getUint16(entry, littleEndian);
      if (followExifSubIfd && tag === 0x8769) {
        const subOffset = tiffStart + view.getUint32(entry + 8, littleEndian);
        const orig = findExifDateTag(view, tiffStart, subOffset, littleEndian, 0x9003, false);
        if (orig) return orig;
        const digi = findExifDateTag(view, tiffStart, subOffset, littleEndian, 0x9004, false);
        if (digi) return digi;
      } else if (!followExifSubIfd && tag === targetTag) {
        const count = view.getUint32(entry + 4, littleEndian);
        const valOffset = count <= 4 ? entry + 8 : tiffStart + view.getUint32(entry + 8, littleEndian);
        if (valOffset + count <= view.byteLength) {
          let str = '';
          for (let c = 0; c < Math.min(count, 24); c++) {
            const code = view.getUint8(valOffset + c);
            if (code === 0) break;
            str += String.fromCharCode(code);
          }
          return str.trim();
        }
      }
    }
    return null;
  }

  function parseExifDateString(str) {
    const m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(str);
    if (!m) return null;
    const d = new Date(
      Number(m[1]),
      Number(m[2]) - 1,
      Number(m[3]),
      Number(m[4]),
      Number(m[5]),
      Number(m[6])
    );
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // MARK: - Math & Vector Utilities

  function normalizeVec(vec) {
    const out = new Float32Array(vec.length);
    let sumSq = 0;
    for (let i = 0; i < vec.length; i++) sumSq += vec[i] * vec[i];
    const norm = Math.sqrt(sumSq) || 1;
    for (let i = 0; i < vec.length; i++) out[i] = vec[i] / norm;
    return out;
  }

  function euclideanDist(a, b) {
    let sum = 0;
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) {
      const d = a[i] - b[i];
      sum += d * d;
    }
    return Math.sqrt(sum);
  }

  function cosineSim(a, b) {
    let dot = 0;
    let na = 0;
    let nb = 0;
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) {
      dot += a[i] * b[i];
      na += a[i] * a[i];
      nb += b[i] * b[i];
    }
    const denom = Math.sqrt(na) * Math.sqrt(nb);
    return denom > 0 ? dot / denom : 0;
  }

  function computeDHashDistance(hashA, hashB) {
    if (!hashA || !hashB || hashA.length !== hashB.length) return 64;
    let diff = 0;
    for (let i = 0; i < hashA.length; i++) {
      if (hashA[i] !== hashB[i]) diff++;
    }
    return diff;
  }

  // MARK: - Image Quality Metrics (Sharpness, Exposure, Color Stats, dHash)

  function analyzeImageMetricsFromRGBA(data, width, height) {
    // 1. Exposure, mean RGB, saturation, contrast
    let sumR = 0, sumG = 0, sumB = 0, sumL = 0, sumL2 = 0, sumSat = 0;
    let count = 0;
    const step = Math.max(1, Math.floor((width * height) / 14000));
    for (let p = 0; p < width * height; p += step) {
      const i = p * 4;
      const r = data[i] / 255;
      const g = data[i + 1] / 255;
      const b = data[i + 2] / 255;
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      const sat = mx > 0.001 ? (mx - mn) / mx : 0;
      sumR += r;
      sumG += g;
      sumB += b;
      sumL += l;
      sumL2 += l * l;
      sumSat += sat;
      count++;
    }
    count = Math.max(1, count);
    const meanR = sumR / count;
    const meanG = sumG / count;
    const meanB = sumB / count;
    const meanL = sumL / count;
    const stdL = Math.sqrt(Math.max(0, sumL2 / count - meanL * meanL));
    const meanSat = sumSat / count;

    // 2. Laplacian edge variance for sharpness
    let lapSum = 0;
    let lapSq = 0;
    let lapCnt = 0;
    const stride = Math.max(1, Math.floor(Math.min(width, height) / 160));
    const lumaAt = (x, y) => {
      const idx = (y * width + x) * 4;
      return 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
    };
    for (let y = stride; y < height - stride; y += stride) {
      for (let x = stride; x < width - stride; x += stride) {
        const c = lumaAt(x, y);
        const lap =
          4 * c -
          lumaAt(x - stride, y) -
          lumaAt(x + stride, y) -
          lumaAt(x, y - stride) -
          lumaAt(x, y + stride);
        lapSum += lap;
        lapSq += lap * lap;
        lapCnt++;
      }
    }
    lapCnt = Math.max(1, lapCnt);
    const lapMean = lapSum / lapCnt;
    const lapVar = Math.max(0, lapSq / lapCnt - lapMean * lapMean);
    const sharpnessScore = Math.max(0, Math.min(100, Math.sqrt(lapVar) * 2.65));

    // Exposure score: ideal meanL ~0.48, ideal stdL ~0.22
    const lumaDist = Math.abs(meanL - 0.48);
    const exposureScore = Math.max(
      12,
      Math.min(100, 100 - lumaDist * 135 - Math.abs(stdL - 0.22) * 85)
    );

    // Composition base score (contrast + color richness)
    const compositionBase = Math.max(
      30,
      Math.min(92, 58 + stdL * 72 + Math.min(0.45, meanSat) * 48)
    );

    // 3. 8x8 dHash (64 bits) for near-duplicate burst shot detection
    const dHash = [];
    const gw = 9;
    const gh = 8;
    const grid = new Float32Array(gw * gh);
    for (let gy = 0; gy < gh; gy++) {
      const sy = Math.min(height - 1, Math.floor(((gy + 0.5) / gh) * height));
      for (let gx = 0; gx < gw; gx++) {
        const sx = Math.min(width - 1, Math.floor(((gx + 0.5) / gw) * width));
        grid[gy * gw + gx] = lumaAt(sx, sy);
      }
    }
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < 8; gx++) {
        dHash.push(grid[gy * gw + gx] > grid[gy * gw + gx + 1] ? 1 : 0);
      }
    }

    return {
      sharpnessScore: Math.round(sharpnessScore * 10) / 10,
      exposureScore: Math.round(exposureScore * 10) / 10,
      compositionBase: Math.round(compositionBase * 10) / 10,
      colorStats: {
        meanR,
        meanG,
        meanB,
        meanL,
        stdL,
        meanSat,
        warmth: meanR - meanB
      },
      dHash
    };
  }

  // MARK: - Central 50%+ Main Subject Evaluator
  // Checks whether a detected person occupies >= 50% of the central 50% screen zone
  // and rejects edge-clipped or small background faces.

  function rectIntersectionArea(a, b) {
    const x1 = Math.max(a.x, b.x);
    const y1 = Math.max(a.y, b.y);
    const x2 = Math.min(a.x + a.w, b.x + b.w);
    const y2 = Math.min(a.y + a.h, b.y + b.h);
    if (x2 <= x1 || y2 <= y1) return 0;
    return (x2 - x1) * (y2 - y1);
  }

  function evaluateCentralMainSubjects(normFaceBoxes) {
    if (!normFaceBoxes || normFaceBoxes.length === 0) return [];
    const centralZone = { x: 0.25, y: 0.25, w: 0.5, h: 0.5 }; // central 50% width x 50% height (area = 0.25)
    const centralArea = 0.25;
    let largestFaceArea = 0;
    for (const b of normFaceBoxes) {
      const a = b.w * b.h;
      if (a > largestFaceArea) largestFaceArea = a;
    }

    return normFaceBoxes.map((box) => {
      const faceArea = box.w * box.h;
      const cx = box.x + box.w * 0.5;
      const cy = box.y + box.h * 0.5;

      // Estimate full head+torso bounding box from face geometry
      const bodyW = Math.min(1.0, box.w * 2.65);
      const bodyH = Math.min(1.0, box.h * 4.75);
      const bodyX = Math.max(0, Math.min(1 - bodyW, cx - bodyW * 0.5));
      const bodyY = Math.max(0, box.y - box.h * 0.28);
      const bodyBox = {
        x: bodyX,
        y: bodyY,
        w: bodyW,
        h: Math.min(1.0 - bodyY, bodyH)
      };

      const overlap = rectIntersectionArea(bodyBox, centralZone);
      const centralOccupancy = Math.min(1.0, overlap / centralArea);

      // Edge-clipping guard: face center must stay away from extreme outer edges
      const isEdgeClipped =
        cx < 0.14 || cx > 0.86 || cy < 0.08 || cy > 0.92 ||
        box.x < 0.015 || box.x + box.w > 0.985;

      // Relative size guard: background bystander significantly smaller than foreground subject
      const isTinyRelative = largestFaceArea > 0 && faceArea < largestFaceArea * 0.28;

      const isMainSubject =
        centralOccupancy >= 0.50 &&
        !isEdgeClipped &&
        !isTinyRelative &&
        faceArea >= 0.0045;

      return {
        centralOccupancy: Math.round(centralOccupancy * 1000) / 1000,
        isMainSubject,
        isEdgeClipped,
        isTinyRelative
      };
    });
  }

  // MARK: - Yaw & Lighting Estimation from Landmarks + Face Patch

  function estimateYawFromLandmarks(landmarks, box) {
    try {
      if (!landmarks || !landmarks.getLeftEye || !landmarks.getRightEye || !landmarks.getNose) {
        return 0;
      }
      const leftEye = landmarks.getLeftEye();
      const rightEye = landmarks.getRightEye();
      const nose = landmarks.getNose();
      if (!leftEye.length || !rightEye.length || !nose.length) return 0;
      const avgX = (pts) => pts.reduce((s, p) => s + p.x, 0) / pts.length;
      const lx = avgX(leftEye);
      const rx = avgX(rightEye);
      const nx = nose[Math.min(3, nose.length - 1)].x;
      const eyeSpan = Math.max(1, Math.abs(rx - lx));
      const midX = (lx + rx) * 0.5;
      const ratio = (nx - midX) / eyeSpan; // 0 = frontal, ~0.45+ = strong 3/4 or side profile
      return Math.max(-1.0, Math.min(1.0, ratio * 1.4));
    } catch (_) {
      return 0;
    }
  }

  function estimateFacePatchMetrics(canvas, box) {
    try {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const x = Math.max(0, Math.floor(box.x));
      const y = Math.max(0, Math.floor(box.y));
      const w = Math.max(4, Math.min(canvas.width - x, Math.floor(box.width)));
      const h = Math.max(4, Math.min(canvas.height - y, Math.floor(box.height)));
      const img = ctx.getImageData(x, y, w, h);
      const m = analyzeImageMetricsFromRGBA(img.data, w, h);
      const luma = m.colorStats.meanL;
      // Left-right shadow asymmetry
      let leftL = 0, rightL = 0, lc = 0, rc = 0;
      for (let py = 0; py < h; py += 2) {
        for (let px = 0; px < w; px += 2) {
          const i = (py * w + px) * 4;
          const l = (0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2]) / 255;
          if (px < w / 2) { leftL += l; lc++; } else { rightL += l; rc++; }
        }
      }
      const asym = Math.abs(leftL / Math.max(1, lc) - rightL / Math.max(1, rc));
      const exposureExtreme = Math.max(0, Math.abs(luma - 0.52) - 0.16) * 2.2;
      const lightingSeverity = Math.min(1.0, asym * 2.4 + exposureExtreme);
      return {
        faceSharpness: m.sharpnessScore,
        faceLuma: luma,
        lightingSeverity
      };
    } catch (_) {
      return { faceSharpness: 55, faceLuma: 0.5, lightingSeverity: 0.15 };
    }
  }

  function makeEqualizedFaceCanvas(sourceCanvas, box) {
    const padX = box.width * 0.55;
    const padY = box.height * 0.55;
    const sx = Math.max(0, Math.floor(box.x - padX));
    const sy = Math.max(0, Math.floor(box.y - padY));
    const sw = Math.min(sourceCanvas.width - sx, Math.ceil(box.width + padX * 2));
    const sh = Math.min(sourceCanvas.height - sy, Math.ceil(box.height + padY * 2));
    if (sw < 24 || sh < 24) return null;

    const outW = Math.min(320, sw);
    const outH = Math.max(24, Math.round((sh / sw) * outW));
    const c = document.createElement('canvas');
    c.width = outW;
    c.height = outH;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, outW, outH);

    // Gentle auto-gamma & white-balance stretch so backlit/warm stage photos align better
    const imgData = ctx.getImageData(0, 0, outW, outH);
    const d = imgData.data;
    let sumL = 0, sumR = 0, sumG = 0, sumB = 0;
    const n = outW * outH;
    for (let i = 0; i < d.length; i += 4) {
      sumR += d[i];
      sumG += d[i + 1];
      sumB += d[i + 2];
      sumL += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    }
    const meanL = Math.max(12, sumL / n) / 255;
    const gamma = Math.max(0.55, Math.min(1.65, Math.log(0.52) / Math.log(Math.max(0.05, Math.min(0.95, meanL)))));
    const avgRGB = (sumR + sumG + sumB) / (3 * n);
    const gainR = Math.max(0.84, Math.min(1.18, avgRGB / Math.max(10, sumR / n)));
    const gainG = Math.max(0.88, Math.min(1.14, avgRGB / Math.max(10, sumG / n)));
    const gainB = Math.max(0.84, Math.min(1.18, avgRGB / Math.max(10, sumB / n)));
    // Blend 50% original + 50% WB so natural skin tones stay realistic
    const rScale = 0.5 + 0.5 * gainR;
    const gScale = 0.5 + 0.5 * gainG;
    const bScale = 0.5 + 0.5 * gainB;

    const lut = new Uint8Array(256);
    for (let v = 0; v < 256; v++) {
      lut[v] = Math.max(0, Math.min(255, Math.round(Math.pow(v / 255, gamma) * 255)));
    }
    for (let i = 0; i < d.length; i += 4) {
      d[i] = Math.min(255, Math.round(lut[d[i]] * rScale));
      d[i + 1] = Math.min(255, Math.round(lut[d[i + 1]] * gScale));
      d[i + 2] = Math.min(255, Math.round(lut[d[i + 2]] * bScale));
    }
    ctx.putImageData(imgData, 0, 0);
    return c;
  }

  function cropPortraitAvatar(sourceCanvas, box, size) {
    const cx = box.x + box.width * 0.5;
    const cy = box.y + box.height * 0.48;
    const side = Math.max(box.width, box.height) * 1.65;
    let sx = cx - side * 0.5;
    let sy = cy - side * 0.5;
    const sw = Math.min(side, sourceCanvas.width);
    const sh = Math.min(side, sourceCanvas.height);
    const actualSide = Math.max(24, Math.min(sw, sh));
    sx = Math.max(0, Math.min(sourceCanvas.width - actualSide, sx));
    sy = Math.max(0, Math.min(sourceCanvas.height - actualSide, sy));

    const out = document.createElement('canvas');
    out.width = size;
    out.height = size;
    const ctx = out.getContext('2d');
    ctx.drawImage(sourceCanvas, sx, sy, actualSide, actualSide, 0, 0, size, size);
    return out.toDataURL('image/jpeg', 0.86);
  }

  // MARK: - Single Media Item Face + Quality Extraction (Browser)

  async function extractFacesFromCanvas(canvas, itemId) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const metrics = analyzeImageMetricsFromRGBA(imgData.data, canvas.width, canvas.height);

    let extractedFaces = [];
    if (modelsReady && root.faceapi) {
      const fa = root.faceapi;
      const useTiny = loadedMode === 'fast';
      const options = useTiny
        ? new fa.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.40 })
        : new fa.SsdMobilenetv1Options({ minConfidence: 0.40, maxResults: 10 });
      const detections = await fa
        .detectAllFaces(canvas, options)
        .withFaceLandmarks(useTiny)
        .withFaceDescriptors();

      // Sort largest face first
      detections.sort((a, b) => {
        const areaA = a.detection.box.width * a.detection.box.height;
        const areaB = b.detection.box.width * b.detection.box.height;
        return areaB - areaA;
      });

      const normBoxes = detections.map((d) => ({
        x: d.detection.box.x / canvas.width,
        y: d.detection.box.y / canvas.height,
        w: d.detection.box.width / canvas.width,
        h: d.detection.box.height / canvas.height
      }));
      const mainEvals = evaluateCentralMainSubjects(normBoxes);

      for (let idx = 0; idx < detections.length; idx++) {
        const det = detections[idx];
        const box = det.detection.box;
        const norm = normBoxes[idx];
        const mainEval = mainEvals[idx];
        const faceArea = norm.w * norm.h;
        if (faceArea < 0.0009) continue;

        const patchMetrics = estimateFacePatchMetrics(canvas, box);
        const signedYaw = estimateYawFromLandmarks(det.landmarks, box);
        const absYaw = Math.abs(signedYaw);
        let descriptor = Array.from(det.descriptor);

        // Adaptive Lighting-Normalized 2nd View Fusion when strongly backlit/dark/warm
        if (patchMetrics.lightingSeverity >= 0.36 && idx < (useTiny ? 2 : 4)) {
          try {
            const eqCanvas = makeEqualizedFaceCanvas(canvas, box);
            if (eqCanvas) {
              const eqOpts = useTiny
                ? new fa.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.35 })
                : new fa.SsdMobilenetv1Options({ minConfidence: 0.36 });
              const eqDet = await fa
                .detectSingleFace(eqCanvas, eqOpts)
                .withFaceLandmarks(useTiny)
                .withFaceDescriptor();
              if (eqDet && eqDet.descriptor && eqDet.descriptor.length === 128) {
                // Weighted mean in raw dlib 128D metric space (preserves native Euclidean calibration)
                const fused = new Float32Array(128);
                for (let k = 0; k < 128; k++) {
                  fused[k] = descriptor[k] * 0.58 + eqDet.descriptor[k] * 0.42;
                }
                descriptor = Array.from(fused);
              }
            }
          } catch (_) {
            // keep primary aligned descriptor
          }
        }

        const facePx = Math.min(box.width, box.height);
        const avatarDataUrl = cropPortraitAvatar(canvas, box, 220);

        extractedFaces.push({
          faceId: `${itemId}_f${idx}`,
          itemId,
          faceRank: idx,
          boxNorm: norm,
          faceArea,
          facePixelSize: Math.round(facePx),
          score: det.detection.score,
          faceSharpness: patchMetrics.faceSharpness,
          faceLuma: patchMetrics.faceLuma,
          lightingSeverity: patchMetrics.lightingSeverity,
          signedYaw,
          absYaw,
          centralOccupancy: mainEval.centralOccupancy,
          isMainSubject: mainEval.isMainSubject,
          isEdgeClipped: mainEval.isEdgeClipped,
          isTinyRelative: mainEval.isTinyRelative,
          descriptor,
          avatarDataUrl
        });
      }
    }

    // Face presence boosts composition score
    const hasMainFace = extractedFaces.some((f) => f.isMainSubject);
    const faceBonus = hasMainFace ? 16 : extractedFaces.length > 0 ? 8 : 0;
    const compositionScore = Math.min(100, Math.round((metrics.compositionBase + faceBonus) * 10) / 10);

    return {
      sharpnessScore: metrics.sharpnessScore,
      exposureScore: metrics.exposureScore,
      compositionScore,
      colorStats: metrics.colorStats,
      dHash: metrics.dHash,
      faces: extractedFaces
    };
  }

  // MARK: - 2-Stage Quality-Gated Complete-Linkage Face Clustering
  // Prevents different people from getting merged while grouping same person across angles/lighting.

  function clusterFaceDescriptors(allFaces, options) {
    const opts = Object.assign(
      {
        sensitivity: 'balanced',
        onlyMainCenteredPerson: true,
        ignoreTinyBackgroundFaces: true
      },
      options || {}
    );
    const cfg = SENSITIVITY_CONFIG[opts.sensitivity] || SENSITIVITY_CONFIG.balanced;

    // 1. Filter eligible faces according to main-subject & background rules
    const eligible = [];
    const itemMainMap = {};

    for (const f of allFaces) {
      if (!itemMainMap[f.itemId] || f.centralOccupancy > itemMainMap[f.itemId].occupancy) {
        itemMainMap[f.itemId] = {
          isMain: f.isMainSubject,
          occupancy: f.centralOccupancy
        };
      }
      if (opts.onlyMainCenteredPerson && !f.isMainSubject) continue;
      if (opts.ignoreTinyBackgroundFaces && (f.faceArea < 0.004 || f.isTinyRelative || f.facePixelSize < 34)) {
        continue;
      }
      if (!f.descriptor || f.descriptor.length !== 128) continue;
      eligible.push(f);
    }

    // Quality weight for each face (sharp, frontal, evenly-lit faces act as strong identity anchors)
    function faceWeight(f) {
      const yawW = Math.max(0.35, 1.0 - (f.absYaw || 0) * 0.55);
      const sharpW = Math.min(1.0, Math.max(0.35, (f.faceSharpness || 50) / 80));
      const lightW = Math.max(0.45, 1.0 - (f.lightingSeverity || 0) * 0.45);
      return yawW * sharpW * lightW;
    }

    function isAnchorFace(f) {
      return (f.absYaw || 0) <= 0.42 && (f.faceSharpness || 50) >= 34 && (f.facePixelSize || 50) >= 42;
    }

    // Sort anchors first, highest quality & biggest first
    const anchors = eligible
      .filter(isAnchorFace)
      .sort((a, b) => (faceWeight(b) * b.faceArea) - (faceWeight(a) * a.faceArea));
    const secondary = eligible
      .filter((f) => !isAnchorFace(f))
      .sort((a, b) => (faceWeight(b) * b.faceArea) - (faceWeight(a) * a.faceArea));

    const clusters = []; // { id, members: [], coreMembers: [], centroid: Float32Array(128) }

    function recomputeCentroid(cluster) {
      const source = cluster.coreMembers.length > 0 ? cluster.coreMembers : cluster.members;
      const sum = new Float32Array(128);
      let weightTotal = 0;
      for (const m of source) {
        const w = faceWeight(m);
        weightTotal += w;
        for (let k = 0; k < 128; k++) sum[k] += m.descriptor[k] * w;
      }
      const invW = weightTotal > 0 ? 1 / weightTotal : 1;
      for (let k = 0; k < 128; k++) sum[k] *= invW;
      cluster.centroid = sum;
    }

    function canJoinCluster(face, cluster, isStage2) {
      // Never put two faces from the EXACT SAME photo into the same person cluster!
      if (cluster.members.some((m) => m.itemId === face.itemId)) return { ok: false, dist: 99 };

      const cDist = euclideanDist(face.descriptor, cluster.centroid);
      const angleLightBonus = isStage2
        ? Math.min(cfg.angleBonus, (face.absYaw || 0) * 0.06 + (face.lightingSeverity || 0) * 0.04)
        : 0;
      const allowedCentroid = cfg.centroidMax + angleLightBonus;
      if (cDist > allowedCentroid) return { ok: false, dist: cDist };

      // Strict complete-linkage wall against crisp core members (stops transitive chain drift!)
      const checkMembers = cluster.coreMembers.length > 0 ? cluster.coreMembers : cluster.members;
      let maxPair = 0;
      for (const m of checkMembers) {
        const d = euclideanDist(face.descriptor, m.descriptor);
        if (d > maxPair) maxPair = d;
      }
      const allowedPair = cfg.corePairMax + angleLightBonus * 1.15;
      if (maxPair > allowedPair) return { ok: false, dist: cDist };

      return { ok: true, dist: cDist };
    }

    // Stage 1: Build crisp identity cores
    for (const face of anchors) {
      let bestCluster = null;
      let bestDist = 99;
      for (const cl of clusters) {
        const res = canJoinCluster(face, cl, false);
        if (res.ok && res.dist < bestDist) {
          bestDist = res.dist;
          bestCluster = cl;
        }
      }
      if (bestCluster) {
        bestCluster.members.push(face);
        bestCluster.coreMembers.push(face);
        recomputeCentroid(bestCluster);
      } else {
        const newCl = {
          id: clusters.length + 1,
          members: [face],
          coreMembers: [face],
          centroid: Float32Array.from(face.descriptor)
        };
        clusters.push(newCl);
      }
    }

    // Stage 2: Attach side-angle / dim-lighting faces to best matching core
    for (const face of secondary) {
      let bestCluster = null;
      let bestDist = 99;
      for (const cl of clusters) {
        const res = canJoinCluster(face, cl, true);
        if (res.ok && res.dist < bestDist) {
          bestDist = res.dist;
          bestCluster = cl;
        }
      }
      if (bestCluster) {
        bestCluster.members.push(face);
        if (bestCluster.coreMembers.length === 0) {
          recomputeCentroid(bestCluster);
        }
      } else {
        const newCl = {
          id: clusters.length + 1,
          members: [face],
          coreMembers: [],
          centroid: Float32Array.from(face.descriptor)
        };
        clusters.push(newCl);
      }
    }

    // Stage 3: Safe cluster-to-cluster consolidation (only if centroids AND complete-linkage pairs satisfy strict wall)
    let merged = true;
    while (merged) {
      merged = false;
      outer: for (let i = 0; i < clusters.length; i++) {
        for (let j = i + 1; j < clusters.length; j++) {
          const a = clusters[i];
          const b = clusters[j];
          // Cannot merge if they co-appear in the same photo
          const aItems = new Set(a.members.map((m) => m.itemId));
          if (b.members.some((m) => aItems.has(m.itemId))) continue;

          const cDist = euclideanDist(a.centroid, b.centroid);
          if (cDist > cfg.centroidMax * 0.96) continue;

          let maxPair = 0;
          const aCore = a.coreMembers.length ? a.coreMembers : a.members;
          const bCore = b.coreMembers.length ? b.coreMembers : b.members;
          for (const ma of aCore) {
            for (const mb of bCore) {
              const d = euclideanDist(ma.descriptor, mb.descriptor);
              if (d > maxPair) maxPair = d;
            }
          }
          if (maxPair <= cfg.corePairMax) {
            a.members.push(...b.members);
            a.coreMembers.push(...b.coreMembers);
            recomputeCentroid(a);
            clusters.splice(j, 1);
            merged = true;
            break outer;
          }
        }
      }
    }

    // Sort clusters by photo count descending, reassign clean 1-based IDs
    clusters.sort((a, b) => b.members.length - a.members.length);
    const profiles = [];
    const itemClusters = {};

    clusters.forEach((cl, idx) => {
      const personId = idx + 1;
      cl.id = personId;
      // Pick clearest frontal avatar as representative
      const sortedMembers = [...cl.members].sort((a, b) => {
        const scoreA = (a.isMainSubject ? 2 : 1) * faceWeight(a) * Math.sqrt(a.faceArea);
        const scoreB = (b.isMainSubject ? 2 : 1) * faceWeight(b) * Math.sqrt(b.faceArea);
        return scoreB - scoreA;
      });
      const rep = sortedMembers[0];
      const uniqueMediaIds = [...new Set(cl.members.map((m) => m.itemId))];

      profiles.push({
        id: personId,
        displayName: `인물 ${personId}`,
        isCustomNamed: false,
        avatarDataUrl: rep.avatarDataUrl || '',
        representativeMediaId: rep.itemId,
        mediaIds: uniqueMediaIds,
        mode: 'auto', // 'auto' | 'mustInclude' | 'excluded'
        centroid: Array.from(cl.centroid)
      });

      for (const m of cl.members) {
        if (!itemClusters[m.itemId]) itemClusters[m.itemId] = [];
        if (!itemClusters[m.itemId].includes(personId)) {
          itemClusters[m.itemId].push(personId);
        }
      }
    });

    // Build merge suggestions for borderline cross-angle/lighting pairs
    const mergeSuggestions = [];
    for (let i = 0; i < clusters.length; i++) {
      for (let j = i + 1; j < clusters.length; j++) {
        const a = clusters[i];
        const b = clusters[j];
        const aItems = new Set(a.members.map((m) => m.itemId));
        if (b.members.some((m) => aItems.has(m.itemId))) continue;
        const cDist = euclideanDist(a.centroid, b.centroid);
        if (cDist >= cfg.suggestMin * 0.92 && cDist <= cfg.suggestMax) {
          const simPct = Math.max(55, Math.min(96, Math.round((1 - cDist / 1.15) * 100)));
          mergeSuggestions.push({
            id: `${a.id}-${b.id}`,
            personA: a.id,
            personB: b.id,
            distance: Math.round(cDist * 1000) / 1000,
            similarityPercent: simPct,
            reason: '다른 각도·조명의 동일 인물 후보'
          });
        }
      }
    }
    mergeSuggestions.sort((x, y) => x.distance - y.distance);

    return {
      profiles,
      itemClusters,
      itemMainMap,
      mergeSuggestions: mergeSuggestions.slice(0, 8)
    };
  }

  // MARK: - Duplicate Burst Detection & Balanced A-Cut Selection

  function detectBurstDuplicates(items) {
    const byDate = {};
    for (const item of items) {
      if (!byDate[item.dateKey]) byDate[item.dateKey] = [];
      byDate[item.dateKey].push(item);
    }
    const dupMap = {};
    for (const dayKey of Object.keys(byDate)) {
      const sorted = [...byDate[dayKey]].sort((a, b) => (b.quality.baseScore || 0) - (a.quality.baseScore || 0));
      const kept = [];
      for (const cand of sorted) {
        let matched = null;
        for (const primary of kept) {
          const dist = computeDHashDistance(cand.dHash, primary.dHash);
          if (dist <= 7) {
            matched = primary.id;
            break;
          }
        }
        if (matched) {
          dupMap[cand.id] = matched;
        } else {
          kept.push(cand);
        }
      }
    }
    return dupMap;
  }

  function selectBalancedACuts(items, profiles, teams, options) {
    const opts = Object.assign(
      {
        maxPerPerson: 3, // 0 = unlimited
        keepRatio: 0.65,
        minTotal: 3
      },
      options || {}
    );

    const profileMap = {};
    for (const p of profiles) profileMap[p.id] = p;

    // Effective mode for each person (team exclude/include overrides 'auto')
    const effectiveMode = {};
    for (const p of profiles) effectiveMode[p.id] = p.mode || 'auto';
    for (const t of (teams || [])) {
      if (t.mode === 'excluded' || t.mode === 'mustInclude') {
        for (const pid of t.memberPersonIds) {
          if (effectiveMode[pid] === 'auto') effectiveMode[pid] = t.mode;
        }
      }
    }

    const dupMap = detectBurstDuplicates(items);

    // Compute final score + rule flags
    const scored = items.map((item) => {
      const isDup = Boolean(dupMap[item.id]);
      const uniq = isDup ? 22 : 100;
      const totalScore = Math.round(
        Math.min(
          100,
          Math.max(
            0,
            (item.quality.sharpnessScore || 50) * 0.36 +
              (item.quality.exposureScore || 50) * 0.24 +
              (item.quality.compositionScore || 50) * 0.25 +
              uniq * 0.15
          )
        ) * 10
      ) / 10;

      const pids = item.quality.personClusterIds || [];
      const hasExcluded = pids.some((id) => effectiveMode[id] === 'excluded');
      const hasMustInclude = pids.some((id) => effectiveMode[id] === 'mustInclude');
      return {
        item,
        isDup,
        totalScore,
        pids,
        dominantPersonId: pids.length > 0 ? pids[0] : null,
        hasExcluded,
        hasMustInclude
      };
    });

    // Sort descending by quality
    scored.sort((a, b) => b.totalScore - a.totalScore);

    const personAppearances = {};
    const targetCount = Math.max(
      Math.min(items.length, opts.minTotal),
      Math.round(items.length * opts.keepRatio)
    );
    let pickedCount = 0;

    const decisions = {};

    // Pass 1: Must-include people (still skip excluded & exact burst duplicates unless needed)
    for (const entry of scored) {
      if (entry.hasExcluded) {
        decisions[entry.item.id] = {
          selected: false,
          totalScore: entry.totalScore,
          isDuplicate: entry.isDup,
          isSkippedForPersonLimit: false,
          isExcludedByPersonRule: true,
          isForcedIncludeByPersonRule: false,
          reason: '제외된 인물 포함'
        };
        continue;
      }
      if (entry.hasMustInclude && !entry.isDup) {
        decisions[entry.item.id] = {
          selected: true,
          totalScore: entry.totalScore,
          isDuplicate: false,
          isSkippedForPersonLimit: false,
          isExcludedByPersonRule: false,
          isForcedIncludeByPersonRule: true,
          reason: '필수 포함 인물 우선 선별'
        };
        if (entry.dominantPersonId) {
          personAppearances[entry.dominantPersonId] = (personAppearances[entry.dominantPersonId] || 0) + 1;
        }
        pickedCount++;
      }
    }

    // Pass 2: High-quality non-duplicate items respecting same-person cap
    for (const entry of scored) {
      if (decisions[entry.item.id]) continue;
      if (entry.isDup) {
        decisions[entry.item.id] = {
          selected: false,
          totalScore: entry.totalScore,
          isDuplicate: true,
          isSkippedForPersonLimit: false,
          isExcludedByPersonRule: false,
          isForcedIncludeByPersonRule: false,
          reason: '유사 연사 컷 자동 정리'
        };
        continue;
      }

      const domId = entry.dominantPersonId;
      if (domId && opts.maxPerPerson > 0 && (personAppearances[domId] || 0) >= opts.maxPerPerson) {
        decisions[entry.item.id] = {
          selected: false,
          totalScore: entry.totalScore,
          isDuplicate: false,
          isSkippedForPersonLimit: true,
          isExcludedByPersonRule: false,
          isForcedIncludeByPersonRule: false,
          reason: `같은 인물 상한(${opts.maxPerPerson}컷) 도달`
        };
        continue;
      }

      const shouldSelect = pickedCount < targetCount || entry.totalScore >= 68;
      if (shouldSelect) {
        pickedCount++;
        if (domId) {
          personAppearances[domId] = (personAppearances[domId] || 0) + 1;
        }
      }

      decisions[entry.item.id] = {
        selected: shouldSelect,
        totalScore: entry.totalScore,
        isDuplicate: false,
        isSkippedForPersonLimit: false,
        isExcludedByPersonRule: false,
        isForcedIncludeByPersonRule: false,
        reason: shouldSelect
          ? entry.item.quality.isMainSubjectDetected
            ? '메인 인물 선명 · A컷 추천'
            : '선명도·노출 우수 · A컷 추천'
          : '후순위 컷 (직접 체크 가능)'
      };
    }

    return decisions;
  }

  // MARK: - Global A-Cut Color Tone Harmonizer

  function computeColorHarmonization(aCutItems, mode, strength) {
    const corrections = {};
    if (!aCutItems || aCutItems.length === 0) return corrections;

    const valid = aCutItems.filter((it) => it.colorStats);
    if (valid.length === 0) return corrections;

    let targetL = 0, targetWarmth = 0, targetSat = 0, targetStd = 0;

    if (mode === 'matchHeroCut') {
      const hero = [...valid].sort((a, b) => (b.quality.totalScore || 0) - (a.quality.totalScore || 0))[0];
      targetL = hero.colorStats.meanL;
      targetWarmth = hero.colorStats.warmth;
      targetSat = hero.colorStats.meanSat;
      targetStd = hero.colorStats.stdL;
    } else {
      for (const it of valid) {
        targetL += it.colorStats.meanL;
        targetWarmth += it.colorStats.warmth;
        targetSat += it.colorStats.meanSat;
        targetStd += it.colorStats.stdL;
      }
      targetL /= valid.length;
      targetWarmth /= valid.length;
      targetSat /= valid.length;
      targetStd /= valid.length;
    }

    // Clamp target into pleasing cinematic range
    targetL = Math.max(0.38, Math.min(0.62, targetL));
    targetWarmth = Math.max(-0.08, Math.min(0.12, targetWarmth));
    targetSat = Math.max(0.18, Math.min(0.46, targetSat));
    const s = Math.max(0, Math.min(1, strength == null ? 0.78 : strength));

    for (const it of valid) {
      const c = it.colorStats;
      const dL = (targetL - c.meanL) * s;
      const dW = (targetWarmth - c.warmth) * s;
      const dSat = (targetSat - c.meanSat) * s;
      const dCon = (targetStd - c.stdL) * s;

      const brightness = Math.max(0.82, Math.min(1.22, 1 + dL * 0.95));
      const contrast = Math.max(0.90, Math.min(1.16, 1 + dCon * 0.85));
      const saturation = Math.max(0.84, Math.min(1.22, 1 + dSat * 0.95));
      const warmthShift = Math.max(-0.18, Math.min(0.18, dW * 1.1));

      const ev = Math.round((brightness - 1) * 2.4 * 100) / 100;
      const kelvin = Math.round(warmthShift * 3800);
      corrections[it.id] = {
        brightness,
        contrast,
        saturation,
        warmthShift,
        summary: `노출 ${ev >= 0 ? '+' : ''}${ev.toFixed(2)}EV · 색온도 ${kelvin >= 0 ? '+' : ''}${kelvin}K`
      };
    }

    return corrections;
  }

  root.LuminaFaceEngine = {
    SENSITIVITY_CONFIG,
    isMobileDevice,
    getLoadedMode: () => loadedMode,
    ensureFaceApiLoaded,
    isReady: () => modelsReady,
    parseExifDateFromBuffer,
    analyzeImageMetricsFromRGBA,
    evaluateCentralMainSubjects,
    extractFacesFromCanvas,
    clusterFaceDescriptors,
    detectBurstDuplicates,
    selectBalancedACuts,
    computeColorHarmonization,
    euclideanDist,
    cosineSim,
    computeDHashDistance
  };
})(typeof window !== 'undefined' ? window : globalThis);
