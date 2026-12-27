/**
 * LuminaConti Sheet Music Freehand Markup Layer (Apple Photos Markup Style)
 * - Works identically for BOTH Leader (인도자용) and Team Members (팀원용)
 * - Smooth Pointer-Event Pen, Highlighter, Typed Text & Vector Stroke Eraser
 * - Normalized 0..1 coordinates saved per device in localStorage so drawings
 *   survive screen rotation, zoom, and leader key/songform broadcasts!
 */
(function (root) {
  'use strict';

  const MARKUP_STORAGE_KEY = 'deohaneun_conti_markup_v1';

  const COLORS = [
    { id: 'red',    hex: '#ef4444', name: '빨강' },
    { id: 'blue',   hex: '#2563eb', name: '파랑' },
    { id: 'black',  hex: '#0f172a', name: '검정' },
    { id: 'green',  hex: '#059669', name: '초록' },
    { id: 'yellow', hex: '#facc15', name: '노랑' },
    { id: 'purple', hex: '#9333ea', name: '보라' }
  ];

  const SIZES = [
    { id: 'sm', label: '얇게', ratio: 0.0028 },
    { id: 'md', label: '보통', ratio: 0.0054 },
    { id: 'lg', label: '굵게', ratio: 0.0102 }
  ];

  const toolState = {
    tool: 'pen',          // 'pen' | 'highlighter' | 'text' | 'eraser'
    color: '#ef4444',
    sizeRatio: 0.0054,
    activeKeys: new Set() // Which sheet markupKeys currently have drawing enabled
  };

  let allMarkups = {};
  const mountedObservers = [];

  function loadAll() {
    try {
      const raw = localStorage.getItem(MARKUP_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') allMarkups = parsed;
      }
    } catch (_) {
      allMarkups = {};
    }
  }

  function saveAll() {
    try {
      localStorage.setItem(MARKUP_STORAGE_KEY, JSON.stringify(allMarkups));
    } catch (_) {}
  }

  function getStrokes(markupKey) {
    const rec = allMarkups[markupKey];
    return rec && Array.isArray(rec.strokes) ? rec.strokes : [];
  }

  function setStrokes(markupKey, strokes) {
    if (!strokes || !strokes.length) {
      delete allMarkups[markupKey];
    } else {
      allMarkups[markupKey] = { strokes, updatedAt: Date.now() };
    }
    saveAll();
  }

  function renderToolbarHtml(markupKey) {
    const isActive = toolState.activeKeys.has(markupKey);
    const count = getStrokes(markupKey).length;
    const esc = (s) => String(s || '').replace(/"/g, '&quot;');

    if (!isActive) {
      return `
        <div class="markup-bar collapsed no-print" data-markup-bar="${esc(markupKey)}">
          <button type="button" class="markup-toggle-btn" data-mk-action="toggle" data-mk-key="${esc(markupKey)}">
            ✏️ 악보 필기 · 그림 그리기${count > 0 ? ` <span class="mk-count">${count}</span>` : ''}
          </button>
          ${count > 0 ? `<span class="mk-saved-hint">내 기기에 자동 저장됨</span>` : `<span class="mk-saved-hint">펜·형광펜·글씨 (내 화면 전용)</span>`}
        </div>
      `;
    }

    return `
      <div class="markup-bar expanded no-print" data-markup-bar="${esc(markupKey)}">
        <div class="mk-row">
          <div class="mk-group">
            <button type="button" class="mk-tool ${toolState.tool === 'pen' ? 'active' : ''}" data-mk-action="tool" data-mk-tool="pen" data-mk-key="${esc(markupKey)}">🖊️ 펜</button>
            <button type="button" class="mk-tool ${toolState.tool === 'highlighter' ? 'active' : ''}" data-mk-action="tool" data-mk-tool="highlighter" data-mk-key="${esc(markupKey)}">🖍️ 형광펜</button>
            <button type="button" class="mk-tool ${toolState.tool === 'text' ? 'active' : ''}" data-mk-action="tool" data-mk-tool="text" data-mk-key="${esc(markupKey)}">📝 글씨</button>
            <button type="button" class="mk-tool ${toolState.tool === 'eraser' ? 'active' : ''}" data-mk-action="tool" data-mk-tool="eraser" data-mk-key="${esc(markupKey)}">🩹 지우개</button>
          </div>
          <div class="mk-group">
            <button type="button" class="mk-act" data-mk-action="undo" data-mk-key="${esc(markupKey)}" title="실행취소">↩️ 취소</button>
            <button type="button" class="mk-act danger" data-mk-action="clear" data-mk-key="${esc(markupKey)}" title="전체 지우기">🗑️ 지움</button>
            <button type="button" class="mk-done-btn" data-mk-action="toggle" data-mk-key="${esc(markupKey)}">✅ 필기 완료</button>
          </div>
        </div>
        <div class="mk-row mk-row-sub">
          <div class="mk-colors">
            ${COLORS.map((c) => `
              <button type="button" class="mk-color-dot ${toolState.color === c.hex ? 'active' : ''}"
                style="background:${c.hex}" title="${c.name}"
                data-mk-action="color" data-mk-color="${c.hex}" data-mk-key="${esc(markupKey)}"></button>
            `).join('')}
          </div>
          <div class="mk-sizes">
            ${SIZES.map((s) => `
              <button type="button" class="mk-size-btn ${Math.abs(toolState.sizeRatio - s.ratio) < 0.0005 ? 'active' : ''}"
                data-mk-action="size" data-mk-size="${s.ratio}" data-mk-key="${esc(markupKey)}">${s.label}</button>
            `).join('')}
          </div>
          <span class="mk-mode-tip">${toolState.tool === 'text' ? '악보 원하는 위치를 탭하면 글씨를 입력합니다' : (toolState.tool === 'eraser' ? '지울 선이나 글씨 위를 문지르세요' : '손가락·애플펜슬·마우스로 자유롭게 그리세요')}</span>
        </div>
      </div>
    `;
  }

  function redrawCanvas(canvas, markupKey, liveStroke) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    const w = rect.width;
    const h = rect.height;
    const strokes = getStrokes(markupKey);
    const all = liveStroke ? strokes.concat([liveStroke]) : strokes;

    for (const st of all) {
      if (st.tool === 'text') {
        const tx = st.x * w;
        const ty = st.y * h;
        const fontPx = Math.max(13, Math.round((st.sizeRatio || 0.0054) * w * 4.4));
        ctx.save();
        ctx.font = `800 ${fontPx}px -apple-system, 'Apple SD Gothic Neo', sans-serif`;
        ctx.textBaseline = 'middle';
        ctx.lineWidth = Math.max(3, fontPx * 0.22);
        ctx.strokeStyle = 'rgba(255,255,255,0.92)';
        ctx.lineJoin = 'round';
        ctx.strokeText(st.text || '', tx, ty);
        ctx.fillStyle = st.color || '#ef4444';
        ctx.fillText(st.text || '', tx, ty);
        ctx.restore();
        continue;
      }

      const pts = st.points || [];
      if (!pts.length) continue;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (st.tool === 'highlighter') {
        ctx.globalAlpha = 0.34;
        ctx.strokeStyle = st.color || '#facc15';
        ctx.lineWidth = Math.max(10, (st.sizeRatio || 0.0054) * w * 3.8);
      } else {
        ctx.globalAlpha = 0.96;
        ctx.strokeStyle = st.color || '#ef4444';
        ctx.lineWidth = Math.max(1.8, (st.sizeRatio || 0.0054) * w);
      }

      ctx.beginPath();
      if (pts.length === 1) {
        const p = pts[0];
        ctx.arc(p.x * w, p.y * h, ctx.lineWidth / 2, 0, Math.PI * 2);
        ctx.fillStyle = ctx.strokeStyle;
        ctx.fill();
      } else {
        ctx.moveTo(pts[0].x * w, pts[0].y * h);
        for (let i = 1; i < pts.length - 1; i++) {
          const xc = ((pts[i].x + pts[i + 1].x) / 2) * w;
          const yc = ((pts[i].y + pts[i + 1].y) / 2) * h;
          ctx.quadraticCurveTo(pts[i].x * w, pts[i].y * h, xc, yc);
        }
        const last = pts[pts.length - 1];
        ctx.lineTo(last.x * w, last.y * h);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  function eraseNearPoint(markupKey, nx, ny, canvas) {
    const strokes = getStrokes(markupKey);
    if (!strokes.length) return false;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const px = nx * w;
    const py = ny * h;
    const hitRadius = 18;

    let changed = false;
    const kept = strokes.filter((st) => {
      if (st.tool === 'text') {
        const tx = st.x * w;
        const ty = st.y * h;
        const approxW = Math.max(48, (st.text || '').length * 14);
        if (px >= tx - 14 && px <= tx + approxW + 14 && Math.abs(py - ty) <= 22) {
          changed = true;
          return false;
        }
        return true;
      }
      for (const p of (st.points || [])) {
        const dx = p.x * w - px;
        const dy = p.y * h - py;
        if (dx * dx + dy * dy <= hitRadius * hitRadius) {
          changed = true;
          return false;
        }
      }
      return true;
    });

    if (changed) {
      setStrokes(markupKey, kept);
    }
    return changed;
  }

  function refreshToolbarDom(markupKey) {
    const bar = document.querySelector(`[data-markup-bar="${CSS.escape(markupKey)}"]`);
    if (!bar) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = renderToolbarHtml(markupKey).trim();
    const nextBar = tmp.firstElementChild;
    bar.replaceWith(nextBar);

    const canvas = document.querySelector(`canvas[data-markup-key="${CSS.escape(markupKey)}"]`);
    if (canvas) {
      const isActive = toolState.activeKeys.has(markupKey);
      canvas.classList.toggle('drawing-active', isActive);
    }
  }

  function bindCanvasInteraction(canvas, markupKey) {
    if (canvas.dataset.bound === '1') return;
    canvas.dataset.bound = '1';

    let pointerId = null;
    let currentStroke = null;
    let isErasing = false;

    const getNormCoords = (e) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
        y: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)))
      };
    };

    canvas.addEventListener('pointerdown', (e) => {
      if (!toolState.activeKeys.has(markupKey)) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();

      const pt = getNormCoords(e);

      if (toolState.tool === 'text') {
        const label = window.prompt('악보에 적을 메모 글씨를 입력하세요 (예: 2절 피아노만, 반키UP, 숨표 V):');
        if (label && label.trim()) {
          const next = getStrokes(markupKey).concat([{
            tool: 'text',
            color: toolState.color,
            sizeRatio: toolState.sizeRatio,
            x: pt.x,
            y: pt.y,
            text: label.trim().slice(0, 60)
          }]);
          setStrokes(markupKey, next);
          redrawCanvas(canvas, markupKey, null);
        }
        return;
      }

      pointerId = e.pointerId;
      try { canvas.setPointerCapture(pointerId); } catch (_) {}

      if (toolState.tool === 'eraser') {
        isErasing = true;
        if (eraseNearPoint(markupKey, pt.x, pt.y, canvas)) {
          redrawCanvas(canvas, markupKey, null);
        }
        return;
      }

      // Apple Pencil / stylus subtle pressure scaling
      const pressureScale = (e.pointerType === 'pen' && e.pressure > 0.05)
        ? (0.72 + e.pressure * 0.56)
        : 1.0;

      currentStroke = {
        tool: toolState.tool,
        color: toolState.color,
        sizeRatio: toolState.sizeRatio * pressureScale,
        points: [pt]
      };
      redrawCanvas(canvas, markupKey, currentStroke);
    });

    canvas.addEventListener('pointermove', (e) => {
      if (pointerId == null || e.pointerId !== pointerId) return;
      e.preventDefault();
      const pt = getNormCoords(e);

      if (isErasing) {
        if (eraseNearPoint(markupKey, pt.x, pt.y, canvas)) {
          redrawCanvas(canvas, markupKey, null);
        }
        return;
      }

      if (!currentStroke) return;
      const last = currentStroke.points[currentStroke.points.length - 1];
      const dx = pt.x - last.x;
      const dy = pt.y - last.y;
      if (dx * dx + dy * dy < 0.000004) return; // Skip micro-jitter
      currentStroke.points.push(pt);
      redrawCanvas(canvas, markupKey, currentStroke);
    });

    const finishStroke = (e) => {
      if (pointerId == null || (e && e.pointerId !== pointerId)) return;
      try { canvas.releasePointerCapture(pointerId); } catch (_) {}
      pointerId = null;
      isErasing = false;

      if (currentStroke) {
        const saved = currentStroke;
        currentStroke = null;
        const next = getStrokes(markupKey).concat([saved]);
        setStrokes(markupKey, next);
        redrawCanvas(canvas, markupKey, null);
      }
    };

    canvas.addEventListener('pointerup', finishStroke);
    canvas.addEventListener('pointercancel', finishStroke);
  }

  function handleToolbarClick(e) {
    const btn = e.target.closest('button[data-mk-action]');
    if (!btn) return false;

    const action = btn.dataset.mkAction;
    const key = btn.dataset.mkKey;
    if (!key) return false;

    const canvas = document.querySelector(`canvas[data-markup-key="${CSS.escape(key)}"]`);

    if (action === 'toggle') {
      if (toolState.activeKeys.has(key)) toolState.activeKeys.delete(key);
      else toolState.activeKeys.add(key);
      refreshToolbarDom(key);
      if (canvas) redrawCanvas(canvas, key, null);
      return true;
    }

    if (action === 'tool') {
      toolState.tool = btn.dataset.mkTool || 'pen';
      if (toolState.tool === 'highlighter' && toolState.color === '#0f172a') {
        toolState.color = '#facc15';
      }
      refreshToolbarDom(key);
      return true;
    }

    if (action === 'color') {
      toolState.color = btn.dataset.mkColor || '#ef4444';
      if (toolState.tool === 'eraser') toolState.tool = 'pen';
      refreshToolbarDom(key);
      return true;
    }

    if (action === 'size') {
      toolState.sizeRatio = parseFloat(btn.dataset.mkSize || '0.0054') || 0.0054;
      refreshToolbarDom(key);
      return true;
    }

    if (action === 'undo') {
      const strokes = getStrokes(key);
      if (strokes.length > 0) {
        strokes.pop();
        setStrokes(key, strokes);
        if (canvas) redrawCanvas(canvas, key, null);
      }
      return true;
    }

    if (action === 'clear') {
      const strokes = getStrokes(key);
      if (!strokes.length) return true;
      if (window.confirm('이 곡에 그린 내 필기·그림을 모두 지울까요?')) {
        setStrokes(key, []);
        if (canvas) redrawCanvas(canvas, key, null);
      }
      return true;
    }

    return false;
  }

  function mountAll(container) {
    // Cleanup old observers before remounting
    while (mountedObservers.length) {
      try { mountedObservers.pop().disconnect(); } catch (_) {}
    }
    if (!container) return;

    const canvases = container.querySelectorAll('canvas[data-markup-key]');
    canvases.forEach((canvas) => {
      const key = canvas.dataset.markupKey;
      canvas.classList.toggle('drawing-active', toolState.activeKeys.has(key));
      bindCanvasInteraction(canvas, key);
      redrawCanvas(canvas, key, null);

      if (typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(() => redrawCanvas(canvas, key, null));
        ro.observe(canvas.parentElement || canvas);
        mountedObservers.push(ro);
      }
      // Also redraw when an attached custom sheet photo finishes loading
      const img = canvas.parentElement?.querySelector('img.custom-sheet-photo');
      if (img && !img.complete) {
        img.addEventListener('load', () => redrawCanvas(canvas, key, null), { once: true });
      }
    });
  }

  loadAll();

  root.LuminaSheetMarkup = {
    renderToolbarHtml,
    handleToolbarClick,
    mountAll,
    getStrokes,
    redrawCanvas
  };
})(typeof window !== 'undefined' ? window : globalThis);
