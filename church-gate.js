/**
 * 더하는교회 스마트 앱 — 전 앱 공통 최초 1회 입장 비밀번호 게이트 (Moti Spring Keypad)
 * - 앱 허브, 호출기(목사님/직원), 패드 오버레이, 콘티, LuminaCut 등 모든 앱 공통 적용
 * - 최초 1회 인증 시 동일 기기의 모든 더하는교회 앱이 자동 유지됨 (localStorage 공유)
 */
(function () {
  'use strict';

  const ACCESS_KEY = 'deohaneun_church_access_v1';
  const ACCESS_TOKEN = 'verified_v1';
  const TARGET_HASH = 'c4f85b84c96b85d4679bb1bf271fa6260d1d888a94906a794efc8a1cf25adca5';
  const SALT = 'deohaneun-church-gate-v1:';

  function isAlreadyUnlocked() {
    try {
      return localStorage.getItem(ACCESS_KEY) === ACCESS_TOKEN;
    } catch (_) {
      return false;
    }
  }

  if (isAlreadyUnlocked()) return;

  function sha256HexSync(str) {
    const bytes = new TextEncoder().encode(str);
    const K = [
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
    ];
    let H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const bitLen = bytes.length * 8;
    const padLen = ((bytes.length + 9 + 63) & ~63);
    const buf = new Uint8Array(padLen);
    buf.set(bytes);
    buf[bytes.length] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
    dv.setUint32(padLen - 4, bitLen >>> 0, false);
    const W = new Uint32Array(64);
    for (let off = 0; off < padLen; off += 64) {
      for (let i = 0; i < 16; i++) W[i] = dv.getUint32(off + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = ((W[i-15] >>> 7) | (W[i-15] << 25)) ^ ((W[i-15] >>> 18) | (W[i-15] << 14)) ^ (W[i-15] >>> 3);
        const s1 = ((W[i-2] >>> 17) | (W[i-2] << 15)) ^ ((W[i-2] >>> 19) | (W[i-2] << 13)) ^ (W[i-2] >>> 10);
        W[i] = (W[i-16] + s0 + W[i-7] + s1) >>> 0;
      }
      let [a,b,c,d,e,f,g,h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ ((~e) & g);
        const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H = [(H[0]+a)>>>0,(H[1]+b)>>>0,(H[2]+c)>>>0,(H[3]+d)>>>0,(H[4]+e)>>>0,(H[5]+f)>>>0,(H[6]+g)>>>0,(H[7]+h)>>>0];
    }
    return H.map((v) => v.toString(16).padStart(8, '0')).join('');
  }

  function mountGate() {
    if (document.getElementById('dcUniversalGate')) return;

    const style = document.createElement('style');
    style.id = 'dcUniversalGateStyle';
    style.textContent = `
      #dcUniversalGate {
        position: fixed;
        inset: 0;
        z-index: 999999;
        display: grid;
        place-items: center;
        padding: 20px;
        font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif;
        color: #f0fdf8;
        background: radial-gradient(circle at 20% 0%, #0f4c36 0%, #061c15 52%, #030b09 100%);
        animation: dcgFadeIn 220ms ease-out both;
      }
      #dcUniversalGate.dcg-out {
        pointer-events: none;
        animation: dcgFadeOut 280ms cubic-bezier(0.4, 0, 1, 1) forwards;
      }
      .dcg-card {
        width: min(370px, 100%);
        padding: 26px 22px 22px;
        border-radius: 30px;
        background: rgba(10, 34, 25, 0.80);
        backdrop-filter: blur(30px) saturate(175%);
        -webkit-backdrop-filter: blur(30px) saturate(175%);
        border: 1px solid rgba(167, 243, 208, 0.34);
        box-shadow: inset 0 1.5px 0 rgba(255, 255, 255, 0.45), 0 26px 64px rgba(0, 0, 0, 0.62);
        text-align: center;
        animation: dcgCardIn 440ms cubic-bezier(0.34, 1.42, 0.64, 1) both;
      }
      #dcUniversalGate.dcg-out .dcg-card {
        animation: dcgCardOut 250ms cubic-bezier(0.4, 0, 1, 1) forwards;
      }
      .dcg-badge {
        width: 56px; height: 56px; margin: 0 auto 10px;
        border-radius: 18px; display: grid; place-items: center; font-size: 27px;
        background: linear-gradient(145deg, rgba(52, 211, 153, 0.36), rgba(5, 150, 105, 0.38));
        border: 1px solid rgba(167, 243, 208, 0.55);
        box-shadow: inset 0 1px 0 rgba(255,255,255,0.5);
      }
      .dcg-eyebrow {
        font-size: 10.5px; font-weight: 900; letter-spacing: 0.12em; color: #6ee7b7; margin-bottom: 4px;
      }
      .dcg-title { margin: 0 0 6px; font-size: 22px; font-weight: 900; letter-spacing: -0.02em; }
      .dcg-sub { margin: 0 0 18px; font-size: 12.8px; line-height: 1.5; color: rgba(209, 250, 229, 0.8); }
      .dcg-dots {
        display: flex; justify-content: center; gap: 14px; margin-bottom: 10px;
      }
      .dcg-dots.shake { animation: dcgShake 360ms ease-in-out; }
      .dcg-dot {
        width: 16px; height: 16px; border-radius: 50%;
        border: 2px solid rgba(167, 243, 208, 0.55);
        background: transparent;
        transition: transform 220ms cubic-bezier(0.34, 1.56, 0.64, 1), background 160ms ease, border-color 160ms ease;
      }
      .dcg-dot.filled {
        background: #34d399; border-color: #a7f3d0; transform: scale(1.18);
        box-shadow: 0 0 12px rgba(52, 211, 153, 0.7);
      }
      .dcg-dot.error {
        background: #fb7185; border-color: #fecdd3;
        box-shadow: 0 0 12px rgba(251, 113, 133, 0.7);
      }
      .dcg-msg {
        min-height: 19px; font-size: 12.2px; font-weight: 800; color: #fda4af; margin-bottom: 12px;
      }
      .dcg-msg.ok { color: #6ee7b7; }
      .dcg-pad {
        display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; max-width: 268px; margin: 0 auto;
      }
      .dcg-key {
        height: 56px; border-radius: 18px;
        border: 1px solid rgba(167, 243, 208, 0.24);
        background: rgba(255, 255, 255, 0.09);
        color: #ffffff; font-size: 22px; font-weight: 800; font-family: inherit;
        cursor: pointer; user-select: none; -webkit-tap-highlight-color: transparent;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28);
        transition: transform 95ms ease, background 120ms ease;
      }
      .dcg-key:active {
        transform: scale(0.91);
        background: rgba(52, 211, 153, 0.32);
      }
      .dcg-key.util { font-size: 14px; font-weight: 800; color: #a7f3d0; background: rgba(255, 255, 255, 0.05); }
      @keyframes dcgFadeIn { from { opacity: 0; } to { opacity: 1; } }
      @keyframes dcgFadeOut { from { opacity: 1; } to { opacity: 0; } }
      @keyframes dcgCardIn { from { opacity: 0; transform: translateY(30px) scale(0.90); } to { opacity: 1; transform: translateY(0) scale(1); } }
      @keyframes dcgCardOut { from { opacity: 1; transform: scale(1); } to { opacity: 0; transform: scale(1.06); } }
      @keyframes dcgShake {
        0%, 100% { transform: translateX(0); }
        20% { transform: translateX(-11px); }
        40% { transform: translateX(11px); }
        60% { transform: translateX(-7px); }
        80% { transform: translateX(7px); }
      }
    `;
    document.head.appendChild(style);

    const wrap = document.createElement('div');
    wrap.id = 'dcUniversalGate';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.innerHTML = `
      <div class="dcg-card">
        <div class="dcg-badge">🌿</div>
        <div class="dcg-eyebrow">DEOHANEUN CHURCH APPS</div>
        <h2 class="dcg-title">더하는교회 입장 인증</h2>
        <p class="dcg-sub">최초 1회 교회 비밀번호 4자리를 입력해 주세요.<br/>한 번 인증하면 모든 더하는교회 앱이 바로 열립니다.</p>
        <div class="dcg-dots" id="dcgDots">
          <span class="dcg-dot"></span><span class="dcg-dot"></span><span class="dcg-dot"></span><span class="dcg-dot"></span>
        </div>
        <div class="dcg-msg" id="dcgMsg"></div>
        <div class="dcg-pad" id="dcgPad">
          <button type="button" class="dcg-key" data-k="1">1</button>
          <button type="button" class="dcg-key" data-k="2">2</button>
          <button type="button" class="dcg-key" data-k="3">3</button>
          <button type="button" class="dcg-key" data-k="4">4</button>
          <button type="button" class="dcg-key" data-k="5">5</button>
          <button type="button" class="dcg-key" data-k="6">6</button>
          <button type="button" class="dcg-key" data-k="7">7</button>
          <button type="button" class="dcg-key" data-k="8">8</button>
          <button type="button" class="dcg-key" data-k="9">9</button>
          <button type="button" class="dcg-key util" data-k="clear">지움</button>
          <button type="button" class="dcg-key" data-k="0">0</button>
          <button type="button" class="dcg-key util" data-k="back">⌫</button>
        </div>
      </div>
    `;
    document.documentElement.appendChild(wrap);

    let entered = '';
    let busy = false;
    const dotsEl = wrap.querySelector('#dcgDots');
    const dots = Array.from(dotsEl.querySelectorAll('.dcg-dot'));
    const msgEl = wrap.querySelector('#dcgMsg');

    function syncDots(isError) {
      dots.forEach((d, idx) => {
        d.classList.toggle('filled', idx < entered.length && !isError);
        d.classList.toggle('error', Boolean(isError));
      });
    }

    function pushDigit(d) {
      if (busy || entered.length >= 4) return;
      entered += d;
      msgEl.textContent = '';
      msgEl.classList.remove('ok');
      syncDots(false);
      if (entered.length === 4) {
        busy = true;
        const hash = sha256HexSync(SALT + entered);
        if (hash === TARGET_HASH) {
          try { localStorage.setItem(ACCESS_KEY, ACCESS_TOKEN); } catch (_) {}
          msgEl.textContent = '✅ 인증 완료! 환영합니다.';
          msgEl.classList.add('ok');
          setTimeout(() => {
            wrap.classList.add('dcg-out');
            setTimeout(() => {
              wrap.remove();
              style.remove();
              window.removeEventListener('keydown', onKeyDown);
            }, 280);
          }, 180);
        } else {
          syncDots(true);
          msgEl.textContent = '비밀번호가 일치하지 않습니다. 다시 입력해 주세요.';
          dotsEl.classList.remove('shake');
          void dotsEl.offsetWidth;
          dotsEl.classList.add('shake');
          setTimeout(() => {
            entered = '';
            busy = false;
            syncDots(false);
          }, 420);
        }
      }
    }

    wrap.querySelector('#dcgPad').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-k]');
      if (!btn || busy) return;
      const k = btn.dataset.k;
      if (k === 'clear') { entered = ''; msgEl.textContent = ''; syncDots(false); }
      else if (k === 'back') { entered = entered.slice(0, -1); msgEl.textContent = ''; syncDots(false); }
      else if (/^\d$/.test(k)) pushDigit(k);
    });

    function onKeyDown(e) {
      if (!document.getElementById('dcUniversalGate')) return;
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); pushDigit(e.key); }
      else if (e.key === 'Backspace') { e.preventDefault(); entered = entered.slice(0, -1); syncDots(false); }
      else if (e.key === 'Escape') { entered = ''; syncDots(false); }
    }
    window.addEventListener('keydown', onKeyDown);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountGate);
  } else {
    mountGate();
  }
})();
