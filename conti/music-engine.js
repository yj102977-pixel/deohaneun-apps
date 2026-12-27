/**
 * LuminaConti Music Theory, Transposition, Integrity Verification & Vector Sheet Music Engraving Engine
 * - Exact 12-key transposition for chords (including slash bass chords) AND staff melody notes
 * - Automatic mathematical verification of every transposed chord root, slash bass & melody note
 * - Title transposition indicator "(원키-변경키)" right next to song title (e.g., "주 은혜임을 (D키-C키)")
 * - Crisp SVG sheet engraving with top-left Song Form box, Key Signature, chords, staff & lyrics
 */
(function (root) {
  'use strict';

  const KEYS = [
    { id: 'C',  label: 'C',  shortLabel: 'C',  pc: 0,  preferFlats: false, sigType: 'none',  sigCount: 0 },
    { id: 'Db', label: 'D♭', shortLabel: 'D♭', pc: 1,  preferFlats: true,  sigType: 'flat',  sigCount: 5 },
    { id: 'D',  label: 'D',  shortLabel: 'D',  pc: 2,  preferFlats: false, sigType: 'sharp', sigCount: 2 },
    { id: 'Eb', label: 'E♭', shortLabel: 'E♭', pc: 3,  preferFlats: true,  sigType: 'flat',  sigCount: 3 },
    { id: 'E',  label: 'E',  shortLabel: 'E',  pc: 4,  preferFlats: false, sigType: 'sharp', sigCount: 4 },
    { id: 'F',  label: 'F',  shortLabel: 'F',  pc: 5,  preferFlats: true,  sigType: 'flat',  sigCount: 1 },
    { id: 'Gb', label: 'F♯/G♭', shortLabel: 'G♭', pc: 6, preferFlats: true, sigType: 'flat', sigCount: 6 },
    { id: 'G',  label: 'G',  shortLabel: 'G',  pc: 7,  preferFlats: false, sigType: 'sharp', sigCount: 1 },
    { id: 'Ab', label: 'A♭', shortLabel: 'A♭', pc: 8,  preferFlats: true,  sigType: 'flat',  sigCount: 4 },
    { id: 'A',  label: 'A',  shortLabel: 'A',  pc: 9,  preferFlats: false, sigType: 'sharp', sigCount: 3 },
    { id: 'Bb', label: 'B♭', shortLabel: 'B♭', pc: 10, preferFlats: true,  sigType: 'flat',  sigCount: 2 },
    { id: 'B',  label: 'B',  shortLabel: 'B',  pc: 11, preferFlats: false, sigType: 'sharp', sigCount: 5 }
  ];

  const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const FLAT_NAMES  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

  const NOTE_PC_MAP = {
    'C': 0, 'B#': 0,
    'C#': 1, 'Db': 1,
    'D': 2,
    'D#': 3, 'Eb': 3,
    'E': 4, 'Fb': 4,
    'F': 5, 'E#': 5,
    'F#': 6, 'Gb': 6,
    'G': 7,
    'G#': 8, 'Ab': 8,
    'A': 9,
    'A#': 10, 'Bb': 10,
    'B': 11, 'Cb': 11
  };

  const LETTER_DIATONIC = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 };
  const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
  const FLAT_ORDER  = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];

  // Treble clef key-signature staff steps (0 = E4 bottom line, 8 = F5 top line)
  const SHARP_STEPS = [8, 5, 9, 6, 3, 7, 4]; // F5, C5, G5, D5, A4, E5, B4
  const FLAT_STEPS  = [4, 7, 3, 6, 2, 5, 1]; // B4, E5, A4, D5, G4, C5, F4

  function normalizeKeyId(raw) {
    if (!raw) return 'C';
    let clean = String(raw).trim()
      .replace(/키$/g, '')
      .replace(/♯/g, '#')
      .replace(/♭/g, 'b')
      .replace(/m$/i, '');
    if (clean.length >= 1) {
      clean = clean[0].toUpperCase() + clean.slice(1);
    }
    if (clean === 'C#') return 'Db';
    if (clean === 'D#') return 'Eb';
    if (clean === 'F#' || clean === 'F#/Gb' || clean === 'F#/G♭') return 'Gb';
    if (clean === 'G#') return 'Ab';
    if (clean === 'A#') return 'Bb';
    const found = KEYS.find((k) => k.id.toLowerCase() === clean.toLowerCase());
    return found ? found.id : 'C';
  }

  function getKeyMeta(keyId) {
    const id = normalizeKeyId(keyId);
    return KEYS.find((k) => k.id === id) || KEYS[0];
  }

  function formatPrettyAccidentals(str) {
    return String(str || '').replace(/#/g, '♯').replace(/([A-G])b/g, '$1♭');
  }

  function getKeyChangeTag(originalKey, currentKey) {
    const origId = normalizeKeyId(originalKey);
    const curId = normalizeKeyId(currentKey || origId);
    if (origId === curId) return '';
    const o = getKeyMeta(origId).shortLabel;
    const c = getKeyMeta(curId).shortLabel;
    return `(${o}키-${c}키)`;
  }

  function getSemitoneDelta(fromKey, toKey) {
    const f = getKeyMeta(fromKey).pc;
    const t = getKeyMeta(toKey).pc;
    let diff = (t - f + 12) % 12;
    if (diff > 6) diff -= 12; // Shortest signed delta in [-5 .. +6]
    return diff;
  }

  function spellPitchClass(pc, preferFlats) {
    const norm = ((pc % 12) + 12) % 12;
    return preferFlats ? FLAT_NAMES[norm] : SHARP_NAMES[norm];
  }

  function parseChordParts(chordStr) {
    const raw = String(chordStr || '').trim();
    if (!raw || raw === '-' || raw === '%' || /^n\.?c\.?$/i.test(raw)) return null;
    const normalized = raw.replace(/♯/g, '#').replace(/♭/g, 'b');
    const match = normalized.match(/^([A-Ga-g][#b]?)([^/]*)(?:\/([A-Ga-g][#b]?))?$/);
    if (!match) return null;
    const rootNote = match[1][0].toUpperCase() + match[1].slice(1);
    const quality = match[2] || '';
    const bassNote = match[3] ? (match[3][0].toUpperCase() + match[3].slice(1)) : '';
    const rootPc = NOTE_PC_MAP[rootNote];
    if (rootPc == null) return null;
    const bassPc = bassNote ? NOTE_PC_MAP[bassNote] : null;
    if (bassNote && bassPc == null) return null;
    return { rootNote, rootPc, quality, bassNote, bassPc };
  }

  function transposeSingleRoot(rootStr, delta, preferFlats) {
    const clean = String(rootStr || '').replace(/♯/g, '#').replace(/♭/g, 'b');
    const norm = clean.length ? (clean[0].toUpperCase() + clean.slice(1)) : '';
    const pc = NOTE_PC_MAP[norm];
    if (pc == null) return rootStr;
    return spellPitchClass(pc + delta, preferFlats);
  }

  function transposeChord(chordStr, fromKey, toKey) {
    const raw = String(chordStr || '').trim();
    if (!raw || raw === '-' || raw === '%' || /^n\.?c\.?$/i.test(raw)) return raw;

    const parts = parseChordParts(raw);
    if (!parts) return formatPrettyAccidentals(raw);

    const toMeta = getKeyMeta(toKey);
    const delta = getSemitoneDelta(fromKey, toKey);
    if (delta === 0) {
      return formatPrettyAccidentals(parts.rootNote + parts.quality + (parts.bassNote ? '/' + parts.bassNote : ''));
    }

    const newRoot = transposeSingleRoot(parts.rootNote, delta, toMeta.preferFlats);
    const newBass = parts.bassNote ? '/' + transposeSingleRoot(parts.bassNote, delta, toMeta.preferFlats) : '';
    return formatPrettyAccidentals(newRoot + parts.quality + newBass);
  }

  function parseNoteToMidi(noteStr) {
    const m = String(noteStr || '').trim().replace(/♯/g, '#').replace(/♭/g, 'b').match(/^([A-Ga-g][#b]?)(-?\d)$/);
    if (!m) return null;
    const noteName = m[1][0].toUpperCase() + m[1].slice(1);
    const pc = NOTE_PC_MAP[noteName];
    if (pc == null) return null;
    const oct = parseInt(m[2], 10);
    return (oct + 1) * 12 + pc;
  }

  function getKeySignatureMap(keyMeta) {
    const map = { C: 0, D: 0, E: 0, F: 0, G: 0, A: 0, B: 0 };
    if (keyMeta.sigType === 'sharp') {
      for (let i = 0; i < keyMeta.sigCount; i++) map[SHARP_ORDER[i]] = 1;
    } else if (keyMeta.sigType === 'flat') {
      for (let i = 0; i < keyMeta.sigCount; i++) map[FLAT_ORDER[i]] = -1;
    }
    return map;
  }

  function transposeNoteToStaff(noteStr, delta, toKey) {
    if (!noteStr || noteStr === 'R') return { isRest: true };
    const midi = parseNoteToMidi(noteStr);
    if (midi == null) return { isRest: true };

    let nextMidi = midi + delta;
    // Keep melody comfortably readable in treble clef range (A3=57 .. A5=81)
    while (nextMidi > 81) nextMidi -= 12;
    while (nextMidi < 57) nextMidi += 12;

    const toMeta = getKeyMeta(toKey);
    const pc = ((nextMidi % 12) + 12) % 12;
    const oct = Math.floor(nextMidi / 12) - 1;
    const spelled = spellPitchClass(pc, toMeta.preferFlats);
    const letter = spelled[0];
    const acc = spelled.length > 1 ? (spelled[1] === '#' ? 1 : -1) : 0;

    // Step relative to E4 (bottom staff line = 0; E4 = octave 4, diatonic 2)
    const step = (oct - 4) * 7 + (LETTER_DIATONIC[letter] - 2);
    const sigMap = getKeySignatureMap(toMeta);
    let shownAcc = '';
    if (acc !== sigMap[letter]) {
      shownAcc = acc === 1 ? '♯' : acc === -1 ? '♭' : '♮';
    }
    return { isRest: false, origMidi: midi, midi: nextMidi, step, shownAcc, spelled: formatPrettyAccidentals(spelled) + oct };
  }

  // ========================================================================
  // Automated Mathematical Transposition Verification (Pre-Broadcast Gate)
  // ========================================================================
  function verifySongTransposition(song) {
    const origKey = normalizeKeyId(song.originalKey || 'C');
    const targetKey = normalizeKeyId(song.currentKey || origKey);
    const expectedDelta = getSemitoneDelta(origKey, targetKey);
    const modDelta = ((expectedDelta % 12) + 12) % 12;
    const keyChanged = origKey !== targetKey;
    const keyChangeTag = getKeyChangeTag(origKey, targetKey);
    const toMeta = getKeyMeta(targetKey);

    let chordsChecked = 0;
    let notesChecked = 0;
    const samplePairs = [];
    const errors = [];
    const warnings = [];

    if (song.customImageDataUrl && keyChanged) {
      warnings.push('첨부된 이미지 악보 자체 그림은 원본 키이며, 상단 제목·코드 띠는 변경 키로 자동 이조되었습니다.');
    }

    const sections = Array.isArray(song.sections) ? song.sections : [];
    sections.forEach((sec, sIdx) => {
      const bars = Array.isArray(sec.bars) ? sec.bars : [];
      bars.forEach((bar, bIdx) => {
        const chords = Array.isArray(bar.chords) ? bar.chords : (bar.chord ? [bar.chord] : []);
        chords.forEach((origChord) => {
          const origParts = parseChordParts(origChord);
          if (!origParts) return;
          const transposed = transposeChord(origChord, origKey, targetKey);
          const nextParts = parseChordParts(transposed);
          chordsChecked++;

          if (!nextParts) {
            errors.push(`[${song.title}] ${sec.code}구간 ${bIdx + 1}마디 코드(${origChord} → ${transposed}) 파싱 오류`);
            return;
          }
          const actualRootShift = ((nextParts.rootPc - origParts.rootPc) + 12) % 12;
          if (actualRootShift !== modDelta) {
            errors.push(`[${song.title}] ${sec.code}구간 ${bIdx + 1}마디 근음 이조 불일치: ${origChord} → ${transposed}`);
          }
          if (origParts.bassPc != null) {
            if (nextParts.bassPc == null) {
              errors.push(`[${song.title}] ${sec.code}구간 ${bIdx + 1}마디 베이스음 누락: ${origChord} → ${transposed}`);
            } else {
              const actualBassShift = ((nextParts.bassPc - origParts.bassPc) + 12) % 12;
              if (actualBassShift !== modDelta) {
                errors.push(`[${song.title}] ${sec.code}구간 ${bIdx + 1}마디 베이스 이조 불일치: ${origChord} → ${transposed}`);
              }
            }
          }
          if (origParts.quality !== nextParts.quality) {
            errors.push(`[${song.title}] ${sec.code}구간 ${bIdx + 1}마디 코드 성질 변경: ${origChord} → ${transposed}`);
          }
          if (samplePairs.length < 4 && !samplePairs.some((p) => p.from === formatPrettyAccidentals(origChord))) {
            samplePairs.push({ from: formatPrettyAccidentals(origChord), to: transposed });
          }
        });

        const notes = Array.isArray(bar.notes) ? bar.notes : [];
        notes.forEach((n) => {
          if (!n || !n.p || n.p === 'R') return;
          const info = transposeNoteToStaff(n.p, expectedDelta, targetKey);
          notesChecked++;
          if (info.isRest || info.origMidi == null) {
            errors.push(`[${song.title}] ${sec.code}구간 ${bIdx + 1}마디 음표(${n.p}) 변환 실패`);
            return;
          }
          const actualNoteShift = (((info.midi - info.origMidi) % 12) + 12) % 12;
          if (actualNoteShift !== modDelta) {
            errors.push(`[${song.title}] ${sec.code}구간 ${bIdx + 1}마디 음표 이조 불일치: ${n.p} → ${info.spelled}`);
          }
        });
      });
    });

    // Verify rendered SVG actually contains the target key, key-change tag (if transposed) & Song Form
    const svg = renderSongSheetSVG(song, { songNumber: 1 });
    if (!svg.includes(`Key: ${toMeta.label}`)) {
      errors.push(`[${song.title}] 악보 헤더 키(${toMeta.label}) 표시 누락`);
    }
    if (keyChanged && !svg.includes(keyChangeTag)) {
      errors.push(`[${song.title}] 제목 옆 전조 표기 ${keyChangeTag} 누락`);
    }

    return {
      ok: errors.length === 0,
      title: song.title || '제목 없음',
      originalKey: origKey,
      currentKey: targetKey,
      keyChanged,
      keyChangeTag,
      delta: expectedDelta,
      songFormDisplay: formatSongFormDisplay(song.songForm) || '자유 진행',
      chordsChecked,
      notesChecked,
      samplePairs,
      errors,
      warnings
    };
  }

  function verifyContiTransposition(songs) {
    const list = Array.isArray(songs) ? songs : [];
    const perSong = list.map((s) => verifySongTransposition(s));
    const allErrors = perSong.reduce((acc, r) => acc.concat(r.errors), []);
    const allWarnings = perSong.reduce((acc, r) => acc.concat(r.warnings), []);
    const totalChords = perSong.reduce((sum, r) => sum + r.chordsChecked, 0);
    const totalNotes = perSong.reduce((sum, r) => sum + r.notesChecked, 0);
    const transposedCount = perSong.filter((r) => r.keyChanged).length;

    return {
      ok: allErrors.length === 0,
      songCount: list.length,
      transposedCount,
      totalChords,
      totalNotes,
      perSong,
      errors: allErrors,
      warnings: allWarnings
    };
  }

  function parseSongFormTokens(raw) {
    const clean = String(raw || '').trim().toUpperCase();
    if (!clean) return [];
    if (/[\s\-·→>,/]+/.test(clean)) {
      return clean.split(/[\s\-·→>,/]+/).filter(Boolean).slice(0, 20);
    }
    return clean.split('').filter((ch) => /[A-Z0-9]/.test(ch)).slice(0, 20);
  }

  function formatSongFormDisplay(raw) {
    const tokens = parseSongFormTokens(raw);
    if (!tokens.length) return '';
    return tokens.join(' - ');
  }

  function escapeXml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ========================================================================
  // Crisp Printable SVG Sheet Music Engraver
  // - Top-Left: Prominent SONG FORM box
  // - Top-Center: Song Title + (원키-변경키) transposition tag right next to title!
  // - Top-Right: Key badge + verified indicator
  // ========================================================================
  function renderSongSheetSVG(song, opts = {}) {
    const origKey = normalizeKeyId(song.originalKey || 'C');
    const targetKey = normalizeKeyId(song.currentKey || origKey);
    const toMeta = getKeyMeta(targetKey);
    const delta = getSemitoneDelta(origKey, targetKey);
    const keyChanged = origKey !== targetKey;
    const keyChangeTag = getKeyChangeTag(origKey, targetKey);
    const songFormTokens = parseSongFormTokens(song.songForm || song.defaultSongForm || '');
    const songFormText = songFormTokens.length ? songFormTokens.join(' · ') : '자유 진행';
    const timeSig = song.timeSignature || '4/4';
    const [beatsNumStr, beatsDenStr] = timeSig.split('/');
    const beatsPerBar = Math.max(2, parseInt(beatsNumStr || '4', 10) || 4);
    const sections = Array.isArray(song.sections) ? song.sections : [];

    const W = 820;
    const marginX = 30;
    const headerH = 118;
    const lineGap = 10;
    const staffH = lineGap * 4;
    const systemH = 128;
    const sectionHeaderH = 30;

    const layoutBlocks = [];
    let cursorY = headerH + 8;

    sections.forEach((sec) => {
      const bars = Array.isArray(sec.bars) ? sec.bars : [];
      if (!bars.length) return;
      layoutBlocks.push({
        type: 'sectionHeader',
        y: cursorY,
        code: sec.code || 'A',
        label: sec.label || ''
      });
      cursorY += sectionHeaderH;

      const barsPerRow = 4;
      for (let i = 0; i < bars.length; i += barsPerRow) {
        layoutBlocks.push({
          type: 'system',
          y: cursorY,
          bars: bars.slice(i, i + barsPerRow),
          isFirstOfSong: layoutBlocks.filter((b) => b.type === 'system').length === 0,
          isLastBarOfSection: i + barsPerRow >= bars.length,
          hasMelody: Boolean(song.hasMelody)
        });
        cursorY += systemH;
      }
      cursorY += 8;
    });

    const totalH = Math.max(260, cursorY + 26);
    const parts = [];
    parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${totalH}" width="100%" class="conti-sheet-svg" role="img" aria-label="${escapeXml(song.title)} 악보">`);

    // Crisp sheet paper background
    parts.push(`<rect x="0" y="0" width="${W}" height="${totalH}" rx="14" fill="#ffffff"/>`);

    // ---- TOP-LEFT: PROMINENT SONG FORM BOX (Per-song top-left) ----
    const sfBoxW = Math.min(220, Math.max(146, songFormText.length * 10.2 + 30));
    const sfFontSize = songFormText.length > 18 ? 14 : (songFormText.length > 12 ? 17 : 21);
    parts.push(`
      <g class="songform-corner-box">
        <rect x="${marginX}" y="16" width="${sfBoxW}" height="72" rx="12" fill="#0f172a" stroke="#38bdf8" stroke-width="2.2"/>
        <text x="${marginX + 13}" y="35" font-size="10" font-weight="800" fill="#7dd3fc" letter-spacing="1.1" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">SONG FORM · 송폼</text>
        <text x="${marginX + 13}" y="68" font-size="${sfFontSize}" font-weight="900" fill="#ffffff" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">${escapeXml(songFormText)}</text>
      </g>
    `);

    // ---- TOP-RIGHT: KEY + VERIFIED BADGE ----
    const keyBoxW = 148;
    const keyBoxX = W - marginX - keyBoxW;
    const keySub = keyChanged
      ? `전조확인 ✓ (${delta > 0 ? '+' : ''}${delta}반음)`
      : `원키 · ♩=${song.bpm || 76} · ${timeSig}`;
    parts.push(`
      <g>
        <rect x="${keyBoxX}" y="16" width="${keyBoxW}" height="72" rx="12" fill="${keyChanged ? '#eff6ff' : '#f8fafc'}" stroke="${keyChanged ? '#2563eb' : '#cbd5e1'}" stroke-width="2"/>
        <text x="${keyBoxX + keyBoxW / 2}" y="49" text-anchor="middle" font-size="23" font-weight="900" fill="${keyChanged ? '#1d4ed8' : '#0f172a'}" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">Key: ${escapeXml(toMeta.label)}</text>
        <text x="${keyBoxX + keyBoxW / 2}" y="73" text-anchor="middle" font-size="11" font-weight="800" fill="${keyChanged ? '#059669' : '#64748b'}" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">${escapeXml(keySub)}</text>
      </g>
    `);

    // ---- TOP-CENTER: SONG TITLE + (원키-변경키) RIGHT BESIDE TITLE ----
    const centerLeft = marginX + sfBoxW + 10;
    const centerRight = keyBoxX - 10;
    const titleX = (centerLeft + centerRight) / 2;
    const orderPrefix = opts.songNumber ? `${opts.songNumber}. ` : '';
    const baseTitle = orderPrefix + (song.title || '제목 없음');
    const combinedLen = baseTitle.length + (keyChanged ? keyChangeTag.length + 1 : 0);
    const titleFontSize = combinedLen > 24 ? 15.5 : (combinedLen > 18 ? 18 : (combinedLen > 14 ? 20 : 22.5));

    const titleTspan = keyChanged
      ? `${escapeXml(baseTitle)} <tspan fill="#1d4ed8" font-weight="900">${escapeXml(keyChangeTag)}</tspan>`
      : escapeXml(baseTitle);

    parts.push(`
      <text x="${titleX}" y="46" text-anchor="middle" font-size="${titleFontSize}" font-weight="900" fill="#0f172a" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">${titleTspan}</text>
      <text x="${titleX}" y="72" text-anchor="middle" font-size="12.5" font-weight="600" fill="#475569" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">${escapeXml(song.artist || song.category || '')}${song.hymnNo ? ' · 새찬송가 ' + song.hymnNo + '장' : ''}${keyChanged ? ' · ♩=' + (song.bpm || 76) + ' · ' + timeSig : ''}</text>
    `);

    // Subtle divider line under header
    parts.push(`<line x1="${marginX}" y1="${headerH - 8}" x2="${W - marginX}" y2="${headerH - 8}" stroke="#e2e8f0" stroke-width="1.5"/>`);

    // Render Sections & Systems
    for (const blk of layoutBlocks) {
      if (blk.type === 'sectionHeader') {
        const isInForm = songFormTokens.includes(String(blk.code).toUpperCase());
        parts.push(`
          <g>
            <rect x="${marginX}" y="${blk.y}" width="32" height="24" rx="6" fill="${isInForm ? '#1d4ed8' : '#334155'}"/>
            <text x="${marginX + 16}" y="${blk.y + 17}" text-anchor="middle" font-size="14" font-weight="900" fill="#ffffff" font-family="-apple-system, sans-serif">${escapeXml(blk.code)}</text>
            <text x="${marginX + 42}" y="${blk.y + 17}" font-size="13.5" font-weight="800" fill="#1e293b" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">${escapeXml(blk.label || ('구간 ' + blk.code))}</text>
          </g>
        `);
        continue;
      }

      const staffTop = blk.y + 34;
      const staffBottom = staffTop + staffH;
      const stepToY = (step) => staffBottom - step * (lineGap / 2);

      for (let ln = 0; ln < 5; ln++) {
        const y = staffTop + ln * lineGap;
        parts.push(`<line x1="${marginX}" y1="${y}" x2="${W - marginX}" y2="${y}" stroke="#64748b" stroke-width="1.15"/>`);
      }
      parts.push(`<line x1="${marginX}" y1="${staffTop}" x2="${marginX}" y2="${staffBottom}" stroke="#0f172a" stroke-width="2"/>`);

      // Treble Clef symbol
      parts.push(`<text x="${marginX + 5}" y="${staffBottom - 3}" font-size="45" fill="#0f172a" font-family="'Bravura', 'Apple Symbols', 'Times New Roman', serif">𝄞</text>`);

      // Key Signature accidentals
      let contentStartX = marginX + 38;
      if (toMeta.sigType === 'sharp' && toMeta.sigCount > 0) {
        for (let i = 0; i < toMeta.sigCount; i++) {
          const ay = stepToY(SHARP_STEPS[i]) + 5;
          parts.push(`<text x="${contentStartX}" y="${ay}" font-size="16" font-weight="800" fill="#0f172a" font-family="serif">♯</text>`);
          contentStartX += 10;
        }
        contentStartX += 6;
      } else if (toMeta.sigType === 'flat' && toMeta.sigCount > 0) {
        for (let i = 0; i < toMeta.sigCount; i++) {
          const ay = stepToY(FLAT_STEPS[i]) + 4;
          parts.push(`<text x="${contentStartX}" y="${ay}" font-size="17" font-weight="800" fill="#0f172a" font-family="serif">♭</text>`);
          contentStartX += 10;
        }
        contentStartX += 6;
      }

      if (blk.isFirstOfSong) {
        parts.push(`
          <text x="${contentStartX + 4}" y="${staffTop + 17}" text-anchor="middle" font-size="17" font-weight="900" fill="#0f172a" font-family="Georgia, serif">${escapeXml(beatsNumStr || '4')}</text>
          <text x="${contentStartX + 4}" y="${staffTop + 37}" text-anchor="middle" font-size="17" font-weight="900" fill="#0f172a" font-family="Georgia, serif">${escapeXml(beatsDenStr || '4')}</text>
        `);
        contentStartX += 20;
      }

      const usableW = (W - marginX) - contentStartX;
      const barCount = blk.bars.length;
      const barW = usableW / Math.max(1, barCount);

      blk.bars.forEach((bar, bIdx) => {
        const bx = contentStartX + bIdx * barW;
        const barRightX = bx + barW;

        if (bIdx === barCount - 1 && blk.isLastBarOfSection) {
          parts.push(`<line x1="${barRightX - 5}" y1="${staffTop}" x2="${barRightX - 5}" y2="${staffBottom}" stroke="#0f172a" stroke-width="1.3"/>`);
          parts.push(`<line x1="${barRightX}" y1="${staffTop}" x2="${barRightX}" y2="${staffBottom}" stroke="#0f172a" stroke-width="3.2"/>`);
        } else {
          parts.push(`<line x1="${barRightX}" y1="${staffTop}" x2="${barRightX}" y2="${staffBottom}" stroke="#334155" stroke-width="1.3"/>`);
        }

        // Transposed Chords above staff
        const chords = Array.isArray(bar.chords) ? bar.chords : (bar.chord ? [bar.chord] : []);
        chords.forEach((ch, cIdx) => {
          if (!ch) return;
          const tr = transposeChord(ch, origKey, targetKey);
          const cx = bx + 10 + (cIdx * (barW - 14)) / Math.max(1, chords.length);
          parts.push(`<text x="${cx}" y="${staffTop - 13}" font-size="15.5" font-weight="900" fill="${keyChanged ? '#1d4ed8' : '#0369a1'}" font-family="-apple-system, 'SF Pro Display', sans-serif">${escapeXml(tr)}</text>`);
        });

        // Melody Notes OR Rhythm Slashes
        const notes = Array.isArray(bar.notes) ? bar.notes : [];
        if (notes.length > 0) {
          const totalBeats = notes.reduce((s, n) => s + (Number(n.d) || 1), 0) || beatsPerBar;
          let beatCursor = 0;
          notes.forEach((n) => {
            const dur = Number(n.d) || 1;
            const nx = bx + 16 + ((beatCursor + 0.15) / totalBeats) * (barW - 24);
            beatCursor += dur;

            const info = transposeNoteToStaff(n.p, delta, targetKey);
            if (info.isRest) {
              parts.push(`<text x="${nx}" y="${staffTop + 26}" text-anchor="middle" font-size="18" fill="#475569" font-family="serif">𝄽</text>`);
            } else {
              const ny = stepToY(info.step);
              if (info.step <= -2) {
                for (let s = -2; s >= info.step; s -= 2) {
                  const ly = stepToY(s);
                  parts.push(`<line x1="${nx - 9}" y1="${ly}" x2="${nx + 9}" y2="${ly}" stroke="#0f172a" stroke-width="1.2"/>`);
                }
              }
              if (info.step >= 10) {
                for (let s = 10; s <= info.step; s += 2) {
                  const ly = stepToY(s);
                  parts.push(`<line x1="${nx - 9}" y1="${ly}" x2="${nx + 9}" y2="${ly}" stroke="#0f172a" stroke-width="1.2"/>`);
                }
              }
              if (info.shownAcc) {
                parts.push(`<text x="${nx - 14}" y="${ny + 4}" font-size="13" font-weight="800" fill="#0f172a" font-family="serif">${info.shownAcc}</text>`);
              }
              const isHollow = dur >= 2;
              parts.push(`<ellipse cx="${nx}" cy="${ny}" rx="5.5" ry="4.1" transform="rotate(-18 ${nx} ${ny})" fill="${isHollow ? '#ffffff' : '#0f172a'}" stroke="#0f172a" stroke-width="${isHollow ? 1.8 : 1.1}"/>`);
              if (dur === 1.5 || dur === 3) {
                parts.push(`<circle cx="${nx + 9}" cy="${ny - 1}" r="1.8" fill="#0f172a"/>`);
              }
              if (dur < 4) {
                if (info.step < 4) {
                  parts.push(`<line x1="${nx + 5}" y1="${ny}" x2="${nx + 5}" y2="${ny - 27}" stroke="#0f172a" stroke-width="1.4"/>`);
                  if (dur <= 0.5) {
                    parts.push(`<path d="M ${nx + 5} ${ny - 27} Q ${nx + 13} ${ny - 21} ${nx + 10} ${ny - 13}" fill="none" stroke="#0f172a" stroke-width="1.6"/>`);
                  }
                } else {
                  parts.push(`<line x1="${nx - 5}" y1="${ny}" x2="${nx - 5}" y2="${ny + 27}" stroke="#0f172a" stroke-width="1.4"/>`);
                  if (dur <= 0.5) {
                    parts.push(`<path d="M ${nx - 5} ${ny + 27} Q ${nx + 3} ${ny + 21} ${nx + 1} ${ny + 13}" fill="none" stroke="#0f172a" stroke-width="1.6"/>`);
                  }
                }
              }
            }
          });
        } else {
          const slashes = Math.min(4, Math.max(2, beatsPerBar));
          for (let s = 0; s < slashes; s++) {
            const sx = bx + 18 + (s * (barW - 28)) / slashes;
            parts.push(`<line x1="${sx - 4}" y1="${staffTop + 28}" x2="${sx + 4}" y2="${staffTop + 12}" stroke="#334155" stroke-width="2.6" stroke-linecap="round"/>`);
          }
        }

        if (bar.lyric) {
          parts.push(`<text x="${bx + 10}" y="${staffBottom + 24}" font-size="12.5" font-weight="600" fill="#1e293b" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">${escapeXml(bar.lyric)}</text>`);
        }
      });
    }

    if (song.leaderNote) {
      parts.push(`<text x="${marginX}" y="${totalH - 10}" font-size="11.5" font-weight="700" fill="#0369a1" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">💬 인도자 메모: ${escapeXml(song.leaderNote)}</text>`);
    }

    parts.push('</svg>');
    return parts.join('');
  }

  // ========================================================================
  // Smart Pasted Chord-Text Auto-Parser (Paste chords from any website!)
  // ========================================================================
  function parsePastedChordSheet(rawText) {
    const lines = String(rawText || '').replace(/\r/g, '').split('\n');
    const sections = [];
    let current = { code: 'A', label: 'Verse (A 구간)', bars: [] };
    const chordTokenRe = /^[A-G][#b♯♭]?(?:maj|min|dim|aug|sus|add|m|M)?[0-9]*(?:[#b♯♭][0-9]+)?(?:\([^)]+\))?(?:\/[A-G][#b♯♭]?)?$/;

    const pushCurrentIfFilled = () => {
      if (current.bars.length > 0) sections.push(current);
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      // Detect section headers like [A], [Verse], [Chorus], A., B구간, 후렴, 브릿지
      const secMatch = line.match(/^\[?\s*(A|B|C|D|E|Intro|Verse|Chorus|Pre-?Chorus|Bridge|Tag|Outro|절|후렴|브릿지|간주|전주)\s*\]?[:.\s-]*(.*)$/i);
      if (secMatch && line.length < 36) {
        const tag = secMatch[1].toUpperCase();
        if (!chordTokenRe.test(line)) {
          pushCurrentIfFilled();
          let code = 'A';
          if (tag === 'B' || tag === 'CHORUS' || tag === '후렴') code = 'B';
          else if (tag === 'C' || tag === 'BRIDGE' || tag === '브릿지') code = 'C';
          else if (tag === 'D' || tag === 'OUTRO' || tag === 'TAG') code = 'D';
          else if (/^[A-E]$/.test(tag)) code = tag;
          else if (tag === 'INTRO' || tag === '전주') code = 'I';
          current = { code, label: (secMatch[2] || secMatch[1]).trim(), bars: [] };
          continue;
        }
      }

      // If barlines "|" exist, split directly into bars
      if (line.includes('|')) {
        const parts = line.split('|').map((p) => p.trim()).filter(Boolean);
        for (const p of parts) {
          const tokens = p.split(/\s+/).filter((t) => chordTokenRe.test(t));
          if (tokens.length) {
            current.bars.push({ chords: tokens.slice(0, 4), lyric: '' });
          }
        }
        continue;
      }

      // Otherwise check if line is predominantly chords (space/dash separated)
      const tokens = line.split(/[\s,\-→]+/).filter(Boolean);
      const chordTokens = tokens.filter((t) => chordTokenRe.test(t));
      if (chordTokens.length > 0 && chordTokens.length >= tokens.length * 0.6) {
        // Group into bars (1 or 2 chords per bar cleanly)
        if (chordTokens.length <= 4) {
          chordTokens.forEach((c) => current.bars.push({ chords: [c], lyric: '' }));
        } else {
          for (let i = 0; i < chordTokens.length; i += 2) {
            current.bars.push({ chords: chordTokens.slice(i, i + 2), lyric: '' });
          }
        }
      } else if (current.bars.length > 0) {
        // Attach lyric snippet to the most recent bar without lyrics
        const emptyBar = current.bars.find((b) => !b.lyric);
        if (emptyBar) emptyBar.lyric = line.slice(0, 18);
      }
    }

    pushCurrentIfFilled();
    if (!sections.length) return null;

    // Auto-detect likely original key from the first chord root
    const firstChord = sections[0]?.bars[0]?.chords[0] || 'G';
    const firstParts = parseChordParts(firstChord);
    const detectedKey = firstParts ? normalizeKeyId(firstParts.rootNote) : 'G';
    const formTokens = sections.map((s) => s.code);

    return {
      detectedKey,
      songForm: formTokens.join(' '),
      sections
    };
  }

  root.LuminaMusicEngine = {
    KEYS,
    normalizeKeyId,
    getKeyMeta,
    getKeyChangeTag,
    formatPrettyAccidentals,
    getSemitoneDelta,
    parseChordParts,
    transposeChord,
    transposeNoteToStaff,
    verifySongTransposition,
    verifyContiTransposition,
    parseSongFormTokens,
    formatSongFormDisplay,
    renderSongSheetSVG,
    parsePastedChordSheet
  };
})(typeof window !== 'undefined' ? window : globalThis);
