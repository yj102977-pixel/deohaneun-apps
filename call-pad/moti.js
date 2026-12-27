/**
 * Moti Spring Motion Controller (Shared for Phone /call/ & Pad /call-pad/)
 * - Global tactile MotiPressable spring compression + rebound + emerald touch ripple
 * - AnimatePresence-style Modal & Overlay Enter/Exit animations (waits for exit before hiding!)
 * - Staggered View entrance for call grids, role cards & overlay tiles
 */
(function (root) {
  'use strict';

  const PRESSABLE_SELECTOR = [
    '.call-btn',
    '.call-tile',
    '.role-glass-card',
    '.choice-pill-btn',
    '.primary-glass-btn',
    '.secondary-glass-btn',
    '.btn-emerald-lg',
    '.btn-emerald-sm',
    '.btn-emerald-xs',
    '.btn-glass-lg',
    '.btn-glass-sm',
    '.btn-glass-xs',
    '.btn-danger-sm',
    '.btn-android-overlay',
    '.btn-android-dl',
    '.glass-chip',
    '.toggle-glass-pill',
    '.filter-pill',
    '.tab-item',
    '.icon-pill',
    '.floating-call-handle',
    '.ack-btn',
    '.done-btn',
    '.mon-mini-btn',
    '.ac-cancel-btn',
    '.emoji-opt',
    '.emo-btn',
    '.c-swatch',
    '.c-dot',
    '.dsp-card',
    '.seg-btn',
    '.dm-btn'
  ].join(',');

  const exitTimers = new WeakMap();
  let activePressedEl = null;

  function spawnRipple(el, clientX, clientY) {
    if (!el || el.classList.contains('c-swatch') || el.classList.contains('c-dot')) return;
    const rect = el.getBoundingClientRect();
    if (rect.width < 16 || rect.height < 16) return;

    const cs = window.getComputedStyle(el);
    if (cs.position === 'static') el.style.position = 'relative';
    if (!el.classList.contains('floating-call-handle') && cs.overflow !== 'hidden') {
      el.style.overflow = 'hidden';
    }

    const dot = document.createElement('span');
    dot.className = 'moti-ripple-dot';
    const size = Math.max(rect.width, rect.height) * 0.72;
    dot.style.width = `${size}px`;
    dot.style.height = `${size}px`;
    dot.style.left = `${clientX - rect.left}px`;
    dot.style.top = `${clientY - rect.top}px`;
    el.appendChild(dot);
    setTimeout(() => { if (dot.parentNode) dot.parentNode.removeChild(dot); }, 560);
  }

  function releasePressed(triggerBounce) {
    const el = activePressedEl;
    if (!el) return;
    activePressedEl = null;
    el.classList.remove('moti-pressed');
    if (triggerBounce && !el.closest('.floating-handle-wrap.dragging')) {
      el.classList.remove('moti-rebound');
      void el.offsetWidth;
      el.classList.add('moti-rebound');
      clearTimeout(el._motiReboundT);
      el._motiReboundT = setTimeout(() => el.classList.remove('moti-rebound'), 400);
    }
  }

  function initGlobalPressables() {
    if (typeof document === 'undefined' || initGlobalPressables._done) return;
    initGlobalPressables._done = true;

    document.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const target = e.target && e.target.closest ? e.target.closest(PRESSABLE_SELECTOR) : null;
      if (!target || target.disabled) return;
      activePressedEl = target;
      target.classList.remove('moti-rebound');
      target.classList.add('moti-pressed');
      spawnRipple(target, e.clientX, e.clientY);
    }, { passive: true });

    document.addEventListener('pointerup', () => releasePressed(true), { passive: true });
    document.addEventListener('pointercancel', () => releasePressed(false), { passive: true });
  }

  // ---- AnimatePresence: Modal / Popup In & Out ----
  function openModal(el, displayMode = 'grid') {
    if (!el) return;
    clearTimeout(exitTimers.get(el));
    el.classList.remove('moti-modal-out', 'hidden');
    if (displayMode) el.style.display = displayMode;
    el.classList.remove('moti-modal-in');
    void el.offsetWidth;
    el.classList.add('moti-modal-in');
  }

  function closeModal(el, useHiddenClass = false) {
    if (!el) return;
    const isAlreadyHidden = useHiddenClass
      ? el.classList.contains('hidden')
      : el.style.display === 'none';
    if (isAlreadyHidden) return;

    clearTimeout(exitTimers.get(el));
    el.classList.remove('moti-modal-in');
    void el.offsetWidth;
    el.classList.add('moti-modal-out');

    const t = setTimeout(() => {
      el.classList.remove('moti-modal-out');
      if (useHiddenClass) el.classList.add('hidden');
      else el.style.display = 'none';
    }, 195);
    exitTimers.set(el, t);
  }

  // ---- AnimatePresence: Pad Floating Overlay Drawer In & Out ----
  function openOverlay(drawer, scrim) {
    if (!drawer) return;
    clearTimeout(exitTimers.get(drawer));
    if (scrim) {
      clearTimeout(exitTimers.get(scrim));
      scrim.classList.remove('hidden', 'moti-scrim-out');
      void scrim.offsetWidth;
      scrim.classList.add('moti-scrim-in');
    }
    drawer.classList.remove('hidden', 'moti-ov-out', 'moti-ov-in');
    void drawer.offsetWidth;
    drawer.classList.add('moti-ov-in');
    staggerChildren(drawer, '.call-tile', 26, 280);
  }

  function closeOverlay(drawer, scrim) {
    if (!drawer || drawer.classList.contains('hidden')) return;
    clearTimeout(exitTimers.get(drawer));
    drawer.classList.remove('moti-ov-in');
    void drawer.offsetWidth;
    drawer.classList.add('moti-ov-out');

    if (scrim && !scrim.classList.contains('hidden')) {
      clearTimeout(exitTimers.get(scrim));
      scrim.classList.remove('moti-scrim-in');
      void scrim.offsetWidth;
      scrim.classList.add('moti-scrim-out');
      const st = setTimeout(() => {
        scrim.classList.add('hidden');
        scrim.classList.remove('moti-scrim-out');
      }, 190);
      exitTimers.set(scrim, st);
    }

    const dt = setTimeout(() => {
      drawer.classList.add('hidden');
      drawer.classList.remove('moti-ov-out');
    }, 195);
    exitTimers.set(drawer, dt);
  }

  // ---- Staggered Grid / List Moti Entrance ----
  function staggerChildren(container, selector, stepMs = 28, maxDelayMs = 300) {
    if (!container) return;
    const nodes = container.querySelectorAll(selector);
    nodes.forEach((node, idx) => {
      node.classList.remove('moti-enter-item');
      node.style.setProperty('--moti-delay', `${Math.min(maxDelayMs, idx * stepMs)}ms`);
      void node.offsetWidth;
      node.classList.add('moti-enter-item');
    });
  }

  // ---- Toast Spring Show / Hide (for /call-pad/) ----
  function showSpringToast(el, msg, durationMs = 2500) {
    if (!el) return;
    clearTimeout(exitTimers.get(el));
    el.textContent = msg;
    el.classList.remove('hidden', 'moti-toast-out', 'moti-toast-in');
    void el.offsetWidth;
    el.classList.add('moti-toast-in');

    const t = setTimeout(() => {
      el.classList.remove('moti-toast-in');
      el.classList.add('moti-toast-out');
      const t2 = setTimeout(() => {
        el.classList.add('hidden');
        el.classList.remove('moti-toast-out');
      }, 185);
      exitTimers.set(el, t2);
    }, durationMs);
    exitTimers.set(el, t);
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initGlobalPressables);
    } else {
      initGlobalPressables();
    }
  }

  root.Moti = {
    openModal,
    closeModal,
    openOverlay,
    closeOverlay,
    staggerChildren,
    showSpringToast
  };
})(typeof window !== 'undefined' ? window : globalThis);
