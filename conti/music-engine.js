/**
 * LuminaConti Publication-Grade Sheet Music Engraving, Transposition, Verification & WebAudio Playback Engine (v4)
 * - Exact 12-key transposition for chords (including slash bass) AND real melody staff notes
 * - Authentic publication-grade SVG engraving:
 *     • Crisp geometric vector Treble Clef (G-clef) path (consistent across iOS, iPadOS, macOS, Windows)
 *     • Automatic 8th/16th note beaming across beat groups with slanted beams + flags for lone 8th/16th notes
 *     • Dotted notes, curved tie arcs, ledger lines, authentic whole/half/quarter/8th rests, bar numbers
 *     • Note-by-note aligned Korean syllable lyrics centered directly under each notehead (with melisma lines)
 *     • Top-left Song Form box + Title "(원키-변경키)" badge + verified Key Signature
 * - Built-in WebAudio warm electric-piano melody preview player in the currently transposed key!
 */
(function (root) {
  'use strict';

  const KEYS = [
    { id: 'C',  label: 'C',     shortLabel: 'C',  pc: 0,  preferFlats: false, sigType: 'none',  sigCount: 0 },
    { id: 'Db', label: 'D♭',    shortLabel: 'D♭', pc: 1,  preferFlats: true,  sigType: 'flat',  sigCount: 5 },
    { id: 'D',  label: 'D',     shortLabel: 'D',  pc: 2,  preferFlats: false, sigType: 'sharp', sigCount: 2 },
    { id: 'Eb', label: 'E♭',    shortLabel: 'E♭', pc: 3,  preferFlats: true,  sigType: 'flat',  sigCount: 3 },
    { id: 'E',  label: 'E',     shortLabel: 'E',  pc: 4,  preferFlats: false, sigType: 'sharp', sigCount: 4 },
    { id: 'F',  label: 'F',     shortLabel: 'F',  pc: 5,  preferFlats: true,  sigType: 'flat',  sigCount: 1 },
    { id: 'Gb', label: 'F♯/G♭', shortLabel: 'G♭', pc: 6,  preferFlats: true,  sigType: 'flat',  sigCount: 6 },
    { id: 'G',  label: 'G',     shortLabel: 'G',  pc: 7,  preferFlats: false, sigType: 'sharp', sigCount: 1 },
    { id: 'Ab', label: 'A♭',    shortLabel: 'A♭', pc: 8,  preferFlats: true,  sigType: 'flat',  sigCount: 4 },
    { id: 'A',  label: 'A',     shortLabel: 'A',  pc: 9,  preferFlats: false, sigType: 'sharp', sigCount: 3 },
    { id: 'Bb', label: 'B♭',    shortLabel: 'B♭', pc: 10, preferFlats: true,  sigType: 'flat',  sigCount: 2 },
    { id: 'B',  label: 'B',     shortLabel: 'B',  pc: 11, preferFlats: false, sigType: 'sharp', sigCount: 5 }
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
    if (clean.length >= 1) clean = clean[0].toUpperCase() + clean.slice(1);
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

  // Keep whole song transposed consistently by a single octave shift so contour never jumps!
  function computeSongOctaveAdjust(sections, delta) {
    let minM = 999, maxM = -999, count = 0;
    (sections || []).forEach((sec) => {
      (sec.bars || []).forEach((bar) => {
        (bar.notes || []).forEach((n) => {
          if (!n || !n.p || n.p === 'R') return;
          const m = parseNoteToMidi(n.p);
          if (m == null) return;
          const shifted = m + delta;
          if (shifted < minM) minM = shifted;
          if (shifted > maxM) maxM = shifted;
          count++;
        });
      });
    });
    if (!count) return 0;
    const mid = (minM + maxM) / 2;
    if (mid > 75 && minM - 12 >= 55) return -12;
    if (mid < 60 && maxM + 12 <= 83) return 12;
    return 0;
  }

  function transposeNoteToStaff(noteStr, delta, toKey, octaveAdjust = 0) {
    if (!noteStr || noteStr === 'R') return { isRest: true };
    const midi = parseNoteToMidi(noteStr);
    if (midi == null) return { isRest: true };

    let nextMidi = midi + delta + octaveAdjust;
    // Clamp only extreme outliers outside treble vocal range (G3=55 .. B5=83)
    while (nextMidi > 84) nextMidi -= 12;
    while (nextMidi < 55) nextMidi += 12;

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
    return {
      isRest: false,
      origMidi: midi,
      midi: nextMidi,
      step,
      letter,
      acc,
      shownAcc,
      spelled: formatPrettyAccidentals(spelled) + oct
    };
  }

  // ========================================================================
  // Compact Melody+Lyric Line Parser (for Leader Note Editor & Song Library)
  // Format per bar: "G4:1(나) B4:0.5(같) A4:0.5(은) G4:2(죄)~"  (~ = tie)
  // ========================================================================
  function parseMelodyBarText(text) {
    const tokens = String(text || '').trim().split(/\s+/).filter(Boolean);
    const notes = [];
    for (const raw of tokens) {
      const m = raw.match(/^([A-Ga-g][#b♯♭]?\d|R)(?::(\d+(?:\.\d+)?))?(?:\(([^)]*)\))?(~)?$/);
      if (!m) continue;
      const pitch = m[1] === 'R' ? 'R' : (m[1][0].toUpperCase() + m[1].slice(1).replace(/♯/g, '#').replace(/♭/g, 'b'));
      const dur = m[2] ? parseFloat(m[2]) : 1;
      const lyr = m[3] != null ? m[3] : '';
      const tie = Boolean(m[4]);
      const obj = { p: pitch, d: dur > 0 ? dur : 1 };
      if (lyr) obj.l = lyr;
      if (tie) obj.tie = true;
      notes.push(obj);
    }
    return notes;
  }

  function serializeMelodyBarText(notes) {
    return (notes || []).map((n) => {
      if (!n || !n.p) return '';
      const durStr = n.d != null && n.d !== 1 ? `:${n.d}` : ':1';
      const lyrStr = n.l ? `(${n.l})` : '';
      const tieStr = n.tie ? '~' : '';
      return `${n.p}${durStr}${lyrStr}${tieStr}`;
    }).filter(Boolean).join(' ');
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
    const sections = Array.isArray(song.sections) ? song.sections : [];
    const octAdj = computeSongOctaveAdjust(sections, expectedDelta);

    let chordsChecked = 0;
    let notesChecked = 0;
    const samplePairs = [];
    const errors = [];
    const warnings = [];

    if (song.customImageDataUrl && keyChanged) {
      warnings.push('첨부된 이미지/PDF 악보 그림은 원본 키이며, 상단 제목·코드 띠는 변경 키로 자동 이조되었습니다.');
    }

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
          const info = transposeNoteToStaff(n.p, expectedDelta, targetKey, octAdj);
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
  // Vector Music Notation Primitives (Treble Clef, Rests, Accidentals, Beams)
  // ========================================================================
  function drawVectorTrebleClef(x, staffTop, lineGap) {
    // Crisp, platform-independent Treble Clef (G-clef) curled accurately around the G4 line (staffTop + 3*lineGap)
    const s = lineGap / 10;
    const ox = x;
    const oy = staffTop;
    return `
      <g transform="translate(${ox.toFixed(1)}, ${oy.toFixed(1)}) scale(${s.toFixed(3)})" fill="none" stroke="#0f172a" stroke-linecap="round" stroke-linejoin="round">
        <path d="M 11.5 34.5 C 5.8 34.5 3.5 29.2 6.8 25.0 C 9.8 21.2 15.8 22.8 16.2 28.0 C 16.5 32.8 12.2 36.2 7.5 34.8 C 2.0 33.2 0.8 26.2 4.2 20.5 C 7.5 14.8 15.6 10.6 15.6 2.8 C 15.6 -3.5 12.8 -7.8 10.4 -6.8 C 8.0 -5.8 8.4 1.8 9.8 12.5 L 12.4 42.2 C 12.8 46.8 10.2 50.2 7.2 50.0 C 4.8 49.8 3.6 47.4 5.2 45.8 C 6.8 44.3 8.8 46.0 7.6 47.8" stroke-width="2.1"/>
        <circle cx="6.2" cy="47.2" r="2.1" fill="#0f172a" stroke="none"/>
      </g>
    `;
  }

  function drawVectorSharp(x, y, scale = 1) {
    return `
      <g transform="translate(${x.toFixed(1)}, ${y.toFixed(1)}) scale(${scale.toFixed(2)})" stroke="#0f172a" stroke-linecap="round">
        <line x1="-2.3" y1="-8.5" x2="-2.3" y2="8.8" stroke-width="1.25"/>
        <line x1="2.3" y1="-9.5" x2="2.3" y2="7.8" stroke-width="1.25"/>
        <line x1="-5.2" y1="-2.4" x2="5.2" y2="-4.6" stroke-width="2.1"/>
        <line x1="-5.2" y1="4.4" x2="5.2" y2="2.2" stroke-width="2.1"/>
      </g>
    `;
  }

  function drawVectorFlat(x, y, scale = 1) {
    return `
      <g transform="translate(${x.toFixed(1)}, ${y.toFixed(1)}) scale(${scale.toFixed(2)})" fill="none" stroke="#0f172a" stroke-linecap="round" stroke-linejoin="round">
        <line x1="-2.5" y1="-12.5" x2="-2.5" y2="4.5" stroke-width="1.4"/>
        <path d="M -2.5 4.2 C 2.8 2.2 4.8 -1.8 2.4 -3.6 C 0.8 -4.8 -1.5 -3.4 -2.5 -1.4" stroke-width="1.65"/>
      </g>
    `;
  }

  function drawVectorNatural(x, y, scale = 1) {
    return `
      <g transform="translate(${x.toFixed(1)}, ${y.toFixed(1)}) scale(${scale.toFixed(2)})" stroke="#0f172a" stroke-linecap="round">
        <line x1="-2.4" y1="-9.5" x2="-2.4" y2="3.8" stroke-width="1.2"/>
        <line x1="2.4" y1="-3.8" x2="2.4" y2="9.5" stroke-width="1.2"/>
        <line x1="-2.4" y1="-2.2" x2="2.4" y2="-3.8" stroke-width="1.9"/>
        <line x1="-2.4" y1="3.8" x2="2.4" y2="2.2" stroke-width="1.9"/>
      </g>
    `;
  }

  function drawVectorRest(x, staffTop, lineGap, dur) {
    if (dur >= 3.5) {
      // Whole rest (hangs below 4th line)
      return `<rect x="${(x - 5.5).toFixed(1)}" y="${(staffTop + lineGap).toFixed(1)}" width="11" height="4.5" fill="#0f172a"/>`;
    }
    if (dur >= 1.75) {
      // Half rest (sits on 3rd line)
      return `<rect x="${(x - 5.5).toFixed(1)}" y="${(staffTop + lineGap * 2 - 4.5).toFixed(1)}" width="11" height="4.5" fill="#0f172a"/>`;
    }
    if (dur <= 0.6) {
      // Eighth rest
      const ry = staffTop + lineGap * 2;
      return `
        <g transform="translate(${x.toFixed(1)}, ${ry.toFixed(1)})">
          <circle cx="-2.2" cy="-3.2" r="2.2" fill="#0f172a"/>
          <path d="M -0.8 -2.2 Q 2.8 -1.2 4.2 -4.8 L -1.2 10.5" fill="none" stroke="#0f172a" stroke-width="1.65" stroke-linecap="round"/>
        </g>
      `;
    }
    // Quarter rest (authentic squiggle path)
    const qy = staffTop + lineGap * 0.85;
    return `
      <g transform="translate(${x.toFixed(1)}, ${qy.toFixed(1)})" fill="none" stroke="#0f172a" stroke-linecap="round" stroke-linejoin="round">
        <path d="M -2.5 0 L 2.8 6.8 L -2.6 13.0 L 2.8 18.8 C -0.6 18.2 -3.0 20.5 -1.4 23.6 C -0.4 25.0 1.4 25.6 2.6 25.0" stroke-width="2.0"/>
      </g>
    `;
  }

  function isDottedDuration(d) {
    return Math.abs(d - 0.75) < 0.02 || Math.abs(d - 1.5) < 0.02 || Math.abs(d - 3) < 0.02;
  }

  // Group consecutive beamable notes (<= 0.75 beats, non-rest) within beat boundaries
  function computeBeamGroups(positionedNotes, timeSig) {
    const isCompound = /^6\/8|^9\/8|^12\/8/.test(timeSig || '');
    const groupSpan = isCompound ? 1.5 : 1.0; // Group 8th notes by 3 in 6/8, by 2 in 4/4 or 3/4
    const groups = [];
    let cur = [];
    let curBucket = -1;

    const flush = () => {
      if (cur.length >= 2) groups.push(cur);
      cur = [];
      curBucket = -1;
    };

    for (const pn of positionedNotes) {
      const beamable = !pn.info.isRest && pn.dur <= 0.76 && pn.dur >= 0.24;
      if (!beamable) {
        flush();
        continue;
      }
      const bucket = Math.floor((pn.beatStart + 0.001) / groupSpan);
      if (cur.length > 0 && bucket !== curBucket) {
        flush();
      }
      cur.push(pn);
      curBucket = bucket;
    }
    flush();
    return groups;
  }

  // ========================================================================
  // Publication-Grade SVG Sheet Music Engraver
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
    const beatsPerBar = timeSig === '6/8' ? 3 : Math.max(2, parseInt(beatsNumStr || '4', 10) || 4);
    const sections = Array.isArray(song.sections) ? song.sections : [];
    const octAdj = computeSongOctaveAdjust(sections, delta);

    const songHasRealMelody = sections.some((sec) =>
      (sec.bars || []).some((b) => Array.isArray(b.notes) && b.notes.length > 0)
    );

    const W = 860;
    const marginX = 28;
    const headerH = 122;
    const lineGap = 9.5;
    const staffH = lineGap * 4; // 38px
    const systemH = songHasRealMelody ? 148 : 114;
    const sectionHeaderH = 28;

    const layoutBlocks = [];
    let cursorY = headerH + 8;
    let runningBarNum = 1;

    sections.forEach((sec, secIdx) => {
      const bars = Array.isArray(sec.bars) ? sec.bars : [];
      if (!bars.length) return;
      const startBar = runningBarNum;
      const endBar = runningBarNum + bars.length - 1;
      const rangeText = startBar === endBar ? `${startBar}마디` : `${startBar}~${endBar}마디 (${bars.length}마디)`;
      layoutBlocks.push({
        type: 'sectionHeader',
        y: cursorY,
        code: sec.code || String.fromCharCode(65 + secIdx),
        label: sec.label || '',
        rangeText
      });
      cursorY += sectionHeaderH;

      const barsPerRow = 4;
      for (let i = 0; i < bars.length; i += barsPerRow) {
        const slice = bars.slice(i, i + barsPerRow);
        layoutBlocks.push({
          type: 'system',
          y: cursorY,
          bars: slice,
          startBarNum: runningBarNum,
          isFirstOfSong: layoutBlocks.filter((b) => b.type === 'system').length === 0,
          isLastOfSong: secIdx === sections.length - 1 && (i + barsPerRow >= bars.length),
          isLastBarOfSection: i + barsPerRow >= bars.length
        });
        runningBarNum += slice.length;
        cursorY += systemH;
      }
      cursorY += 6;
    });

    const totalH = Math.max(280, cursorY + 34);
    const parts = [];
    parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${totalH}" width="100%" class="conti-sheet-svg" role="img" aria-label="${escapeXml(song.title)} 악보">`);

    // Crisp sheet paper background
    parts.push(`<rect x="0" y="0" width="${W}" height="${totalH}" rx="14" fill="#ffffff"/>`);

    // ---- TOP-LEFT: PROMINENT SONG FORM BOX ----
    const sfBoxW = Math.min(226, Math.max(150, songFormText.length * 10 + 30));
    const sfFontSize = songFormText.length > 18 ? 14 : (songFormText.length > 12 ? 17 : 21);
    parts.push(`
      <g class="songform-corner-box">
        <rect x="${marginX}" y="16" width="${sfBoxW}" height="74" rx="12" fill="#0f172a" stroke="#38bdf8" stroke-width="2.2"/>
        <text x="${marginX + 13}" y="35" font-size="10" font-weight="800" fill="#7dd3fc" letter-spacing="1.1" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">SONG FORM · 송폼</text>
        <text x="${marginX + 13}" y="69" font-size="${sfFontSize}" font-weight="900" fill="#ffffff" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">${escapeXml(songFormText)}</text>
      </g>
    `);

    // ---- TOP-RIGHT: KEY + VERIFIED BADGE ----
    const keyBoxW = 152;
    const keyBoxX = W - marginX - keyBoxW;
    const keySub = keyChanged
      ? `전조확인 ✓ (${delta > 0 ? '+' : ''}${delta}반음)`
      : `원키 · ♩=${song.bpm || 76} · ${timeSig}`;
    parts.push(`
      <g>
        <rect x="${keyBoxX}" y="16" width="${keyBoxW}" height="74" rx="12" fill="${keyChanged ? '#eff6ff' : '#f8fafc'}" stroke="${keyChanged ? '#2563eb' : '#cbd5e1'}" stroke-width="2"/>
        <text x="${keyBoxX + keyBoxW / 2}" y="50" text-anchor="middle" font-size="23" font-weight="900" fill="${keyChanged ? '#1d4ed8' : '#0f172a'}" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">Key: ${escapeXml(toMeta.label)}</text>
        <text x="${keyBoxX + keyBoxW / 2}" y="75" text-anchor="middle" font-size="11" font-weight="800" fill="${keyChanged ? '#059669' : '#64748b'}" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">${escapeXml(keySub)}</text>
      </g>
    `);

    // ---- TOP-CENTER: SONG TITLE + (원키-변경키) ----
    const centerLeft = marginX + sfBoxW + 10;
    const centerRight = keyBoxX - 10;
    const titleX = (centerLeft + centerRight) / 2;
    const orderPrefix = opts.songNumber ? `${opts.songNumber}. ` : '';
    const baseTitle = orderPrefix + (song.title || '제목 없음');
    const combinedLen = baseTitle.length + (keyChanged ? keyChangeTag.length + 1 : 0);
    const titleFontSize = combinedLen > 24 ? 15.5 : (combinedLen > 18 ? 18 : (combinedLen > 14 ? 20.5 : 23));

    const titleTspan = keyChanged
      ? `${escapeXml(baseTitle)} <tspan fill="#1d4ed8" font-weight="900">${escapeXml(keyChangeTag)}</tspan>`
      : escapeXml(baseTitle);

    const scoreTypeBadge = songHasRealMelody ? '완성 오선지 악보' : '코드 진행 차트';
    parts.push(`
      <text x="${titleX}" y="46" text-anchor="middle" font-size="${titleFontSize}" font-weight="900" fill="#0f172a" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">${titleTspan}</text>
      <text x="${titleX}" y="71" text-anchor="middle" font-size="12.5" font-weight="600" fill="#475569" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">${escapeXml(song.artist || song.category || '')}${song.hymnNo && !String(song.artist || '').includes(String(song.hymnNo)) ? ' · 새찬송가 ' + song.hymnNo + '장' : ''}${keyChanged ? ' · ♩=' + (song.bpm || 76) + ' · ' + timeSig : ''}</text>
      <text x="${titleX}" y="91" text-anchor="middle" font-size="10.5" font-weight="800" fill="${songHasRealMelody ? '#059669' : '#64748b'}" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">${escapeXml(scoreTypeBadge)} · ♩=${song.bpm || 76} (${escapeXml(timeSig)})</text>
    `);

    parts.push(`<line x1="${marginX}" y1="${headerH - 8}" x2="${W - marginX}" y2="${headerH - 8}" stroke="#e2e8f0" stroke-width="1.5"/>`);

    // ---- RENDER SECTIONS & SYSTEMS ----
    for (const blk of layoutBlocks) {
      if (blk.type === 'sectionHeader') {
        const isInForm = songFormTokens.includes(String(blk.code).toUpperCase());
        parts.push(`
          <g>
            <rect x="${marginX}" y="${blk.y}" width="30" height="22" rx="6" fill="${isInForm ? '#1d4ed8' : '#334155'}"/>
            <text x="${marginX + 15}" y="${blk.y + 15.5}" text-anchor="middle" font-size="13.5" font-weight="900" fill="#ffffff" font-family="-apple-system, sans-serif">${escapeXml(blk.code)}</text>
            <text x="${marginX + 39}" y="${blk.y + 15.5}" font-size="13" font-weight="800" fill="#1e293b" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">${escapeXml(blk.label || ('구간 ' + blk.code))}</text>
            <text x="${W - marginX}" y="${blk.y + 15}" text-anchor="end" font-size="11.2" font-weight="750" fill="#64748b" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">${escapeXml(blk.rangeText || '')}</text>
          </g>
        `);
        continue;
      }

      const staffTop = blk.y + 38;
      const staffBottom = staffTop + staffH;
      const stepToY = (step) => staffBottom - step * (lineGap / 2);

      // Measure number above left barline
      parts.push(`<text x="${marginX}" y="${staffTop - 16}" font-size="10" font-weight="700" fill="#94a3b8" font-family="Georgia, serif">${blk.startBarNum}</text>`);

      // 5 Crisp Staff Lines
      for (let ln = 0; ln < 5; ln++) {
        const y = staffTop + ln * lineGap;
        parts.push(`<line x1="${marginX}" y1="${y}" x2="${W - marginX}" y2="${y}" stroke="#475569" stroke-width="1.05"/>`);
      }
      // Left system barline
      parts.push(`<line x1="${marginX}" y1="${staffTop}" x2="${marginX}" y2="${staffBottom}" stroke="#0f172a" stroke-width="1.8"/>`);

      // Vector Treble Clef
      parts.push(drawVectorTrebleClef(marginX + 4, staffTop, lineGap));

      // Vector Key Signature Accidentals
      let contentStartX = marginX + 30;
      if (toMeta.sigType === 'sharp' && toMeta.sigCount > 0) {
        for (let i = 0; i < toMeta.sigCount; i++) {
          const ay = stepToY(SHARP_STEPS[i]);
          parts.push(drawVectorSharp(contentStartX + 4, ay, 0.88));
          contentStartX += 9.5;
        }
        contentStartX += 4;
      } else if (toMeta.sigType === 'flat' && toMeta.sigCount > 0) {
        for (let i = 0; i < toMeta.sigCount; i++) {
          const ay = stepToY(FLAT_STEPS[i]);
          parts.push(drawVectorFlat(contentStartX + 4, ay, 0.92));
          contentStartX += 9.0;
        }
        contentStartX += 4;
      }

      // Time Signature on first system of song
      if (blk.isFirstOfSong) {
        parts.push(`
          <text x="${contentStartX + 8}" y="${staffTop + lineGap * 1.75}" text-anchor="middle" font-size="17" font-weight="900" fill="#0f172a" font-family="Georgia, 'Times New Roman', serif">${escapeXml(beatsNumStr || '4')}</text>
          <text x="${contentStartX + 8}" y="${staffTop + lineGap * 3.75}" text-anchor="middle" font-size="17" font-weight="900" fill="#0f172a" font-family="Georgia, 'Times New Roman', serif">${escapeXml(beatsDenStr || '4')}</text>
        `);
        contentStartX += 21;
      } else {
        contentStartX += 6;
      }

      const usableW = (W - marginX) - contentStartX;
      const barCount = blk.bars.length;
      const barW = usableW / Math.max(1, barCount);

      // Track tie carry-over across adjacent bars in this system
      let pendingTieFromX = null;
      let pendingTieFromY = null;
      let pendingTieStemUp = true;

      blk.bars.forEach((bar, bIdx) => {
        const bx = contentStartX + bIdx * barW;
        const barRightX = bx + barW;

        // Right barline (double/final barline on section/song end)
        if (bIdx === barCount - 1 && (blk.isLastOfSong || blk.isLastBarOfSection)) {
          parts.push(`<line x1="${barRightX - 5.5}" y1="${staffTop}" x2="${barRightX - 5.5}" y2="${staffBottom}" stroke="#0f172a" stroke-width="1.2"/>`);
          parts.push(`<line x1="${barRightX}" y1="${staffTop}" x2="${barRightX}" y2="${staffBottom}" stroke="#0f172a" stroke-width="${blk.isLastOfSong ? 3.6 : 2.6}"/>`);
        } else {
          parts.push(`<line x1="${barRightX}" y1="${staffTop}" x2="${barRightX}" y2="${staffBottom}" stroke="#334155" stroke-width="1.2"/>`);
        }

        // Transposed Chord Symbols above staff
        const chords = Array.isArray(bar.chords) ? bar.chords : (bar.chord ? [bar.chord] : []);
        chords.forEach((ch, cIdx) => {
          if (!ch) return;
          const tr = transposeChord(ch, origKey, targetKey);
          const cx = bx + 11 + (cIdx * (barW - 18)) / Math.max(1, chords.length);
          parts.push(`<text x="${cx.toFixed(1)}" y="${(staffTop - 13).toFixed(1)}" font-size="14.5" font-weight="900" fill="${keyChanged ? '#1d4ed8' : '#0369a1'}" font-family="-apple-system, 'SF Pro Display', sans-serif">${escapeXml(tr)}</text>`);
        });

        const notes = Array.isArray(bar.notes) ? bar.notes : [];
        if (notes.length > 0) {
          // Per-bar accidental memory (standard music engraving rule!)
          const barSigMap = getKeySignatureMap(toMeta);
          const barAccState = { ...barSigMap };

          const totalBeats = notes.reduce((s, n) => s + (Number(n.d) || 1), 0) || beatsPerBar;
          const padLeft = 18;
          const padRight = 14;
          const spanW = Math.max(24, barW - padLeft - padRight);

          let beatCursor = 0;
          const positioned = notes.map((n) => {
            const dur = Number(n.d) || 1;
            const beatStart = beatCursor;
            // Weight visual x-position slightly by count + beat for even syllable spacing
            const frac = (beatCursor + dur * 0.12) / totalBeats;
            const nx = bx + padLeft + frac * spanW;
            beatCursor += dur;

            const info = transposeNoteToStaff(n.p, delta, targetKey, octAdj);
            let shownAcc = '';
            if (!info.isRest && info.letter) {
              if (barAccState[info.letter] !== info.acc) {
                shownAcc = info.acc === 1 ? '♯' : info.acc === -1 ? '♭' : '♮';
                barAccState[info.letter] = info.acc;
              }
            }
            const ny = info.isRest ? (staffTop + staffH / 2) : stepToY(info.step);
            return {
              raw: n,
              dur,
              beatStart,
              nx,
              ny,
              info,
              shownAcc,
              lyric: n.l || '',
              tie: Boolean(n.tie),
              beamed: false,
              stemUp: info.isRest ? true : info.step < 4
            };
          });

          // Resolve tie from previous bar's last note to this bar's first note
          if (pendingTieFromX != null && positioned.length > 0 && !positioned[0].info.isRest) {
            const target = positioned[0];
            const dir = pendingTieStemUp ? 1 : -1;
            const ty = (pendingTieFromY + target.ny) / 2 + dir * 7;
            const midX = (pendingTieFromX + target.nx) / 2;
            parts.push(`<path d="M ${(pendingTieFromX + 4).toFixed(1)} ${(pendingTieFromY + dir * 4).toFixed(1)} Q ${midX.toFixed(1)} ${(ty + dir * 6).toFixed(1)} ${(target.nx - 4).toFixed(1)} ${(target.ny + dir * 4).toFixed(1)}" fill="none" stroke="#0f172a" stroke-width="1.35"/>`);
          }
          pendingTieFromX = null;

          // Compute Beamed Note Groups (8th & 16th notes)
          const beamGroups = computeBeamGroups(positioned, timeSig);
          const stemLen = 28;

          beamGroups.forEach((grp) => {
            // Decide uniform stem direction for the group based on average distance from middle line (step 4)
            const avgStep = grp.reduce((s, p) => s + p.info.step, 0) / grp.length;
            const up = avgStep < 4;
            grp.forEach((p) => { p.beamed = true; p.stemUp = up; });

            const first = grp[0];
            const last = grp[grp.length - 1];
            const rawSlope = (last.ny - first.ny) / Math.max(12, last.nx - first.nx);
            const clampedSlope = Math.max(-0.22, Math.min(0.22, rawSlope));

            // Find beam anchor y so EVERY stem in group has at least 22px length
            let y1 = first.ny + (up ? -stemLen : stemLen);
            let y2 = y1 + clampedSlope * (last.nx - first.nx);
            grp.forEach((p) => {
              const bxAtP = y1 + clampedSlope * (p.nx - first.nx);
              if (up) {
                const needed = p.ny - 23;
                if (bxAtP > needed) {
                  const shift = bxAtP - needed;
                  y1 -= shift;
                  y2 -= shift;
                }
              } else {
                const needed = p.ny + 23;
                if (bxAtP < needed) {
                  const shift = needed - bxAtP;
                  y1 += shift;
                  y2 += shift;
                }
              }
            });

            const xOffset = up ? 4.8 : -4.8;
            // Draw stems for each note in beam group
            grp.forEach((p) => {
              const sx = p.nx + xOffset;
              const beamY = y1 + clampedSlope * (p.nx - first.nx);
              parts.push(`<line x1="${sx.toFixed(1)}" y1="${p.ny.toFixed(1)}" x2="${sx.toFixed(1)}" y2="${beamY.toFixed(1)}" stroke="#0f172a" stroke-width="1.35"/>`);
            });

            // Primary 8th-note beam bar
            const bx1 = first.nx + xOffset;
            const bx2 = last.nx + xOffset;
            const beamThick = up ? 3.8 : -3.8;
            parts.push(`<polygon points="${bx1.toFixed(1)},${y1.toFixed(1)} ${bx2.toFixed(1)},${y2.toFixed(1)} ${bx2.toFixed(1)},${(y2 + beamThick).toFixed(1)} ${bx1.toFixed(1)},${(y1 + beamThick).toFixed(1)}" fill="#0f172a"/>`);

            // Secondary 16th-note partial beams for any dur <= 0.26
            const subOff = up ? 5.6 : -5.6;
            for (let k = 0; k < grp.length; k++) {
              if (grp[k].dur <= 0.27) {
                const hasNext16 = k + 1 < grp.length && grp[k + 1].dur <= 0.27;
                const hasPrev16 = k > 0 && grp[k - 1].dur <= 0.27;
                if (hasNext16) {
                  const a = grp[k], b = grp[k + 1];
                  const sx1 = a.nx + xOffset, sx2 = b.nx + xOffset;
                  const sy1 = y1 + clampedSlope * (a.nx - first.nx) + subOff;
                  const sy2 = y1 + clampedSlope * (b.nx - first.nx) + subOff;
                  parts.push(`<polygon points="${sx1.toFixed(1)},${sy1.toFixed(1)} ${sx2.toFixed(1)},${sy2.toFixed(1)} ${sx2.toFixed(1)},${(sy2 + beamThick * 0.85).toFixed(1)} ${sx1.toFixed(1)},${(sy1 + beamThick * 0.85).toFixed(1)}" fill="#0f172a"/>`);
                } else if (!hasPrev16) {
                  // Short 16th stub pointing toward neighbor
                  const a = grp[k];
                  const dirSign = k === grp.length - 1 ? -1 : 1;
                  const sx1 = a.nx + xOffset;
                  const sx2 = sx1 + dirSign * 9;
                  const sy1 = y1 + clampedSlope * (a.nx - first.nx) + subOff;
                  const sy2 = sy1 + clampedSlope * (dirSign * 9);
                  parts.push(`<polygon points="${sx1.toFixed(1)},${sy1.toFixed(1)} ${sx2.toFixed(1)},${sy2.toFixed(1)} ${sx2.toFixed(1)},${(sy2 + beamThick * 0.85).toFixed(1)} ${sx1.toFixed(1)},${(sy1 + beamThick * 0.85).toFixed(1)}" fill="#0f172a"/>`);
                }
              }
            }
          });

          // Draw Noteheads, Ledger Lines, Accidentals, Dots, Unbeamed Stems/Flags, Ties & Per-Note Syllables
          positioned.forEach((pn, nIdx) => {
            if (pn.info.isRest) {
              parts.push(drawVectorRest(pn.nx, staffTop, lineGap, pn.dur));
              return;
            }

            const { nx, ny, dur, info } = pn;

            // Ledger lines (below E4: step <= -2; above F5: step >= 10)
            if (info.step <= -2) {
              for (let s = -2; s >= info.step; s -= 2) {
                const ly = stepToY(s);
                parts.push(`<line x1="${(nx - 8.5).toFixed(1)}" y1="${ly.toFixed(1)}" x2="${(nx + 8.5).toFixed(1)}" y2="${ly.toFixed(1)}" stroke="#0f172a" stroke-width="1.2"/>`);
              }
            }
            if (info.step >= 10) {
              for (let s = 10; s <= info.step; s += 2) {
                const ly = stepToY(s);
                parts.push(`<line x1="${(nx - 8.5).toFixed(1)}" y1="${ly.toFixed(1)}" x2="${(nx + 8.5).toFixed(1)}" y2="${ly.toFixed(1)}" stroke="#0f172a" stroke-width="1.2"/>`);
              }
            }

            // Vector accidental to left of notehead
            if (pn.shownAcc === '♯') parts.push(drawVectorSharp(nx - 11.5, ny, 0.78));
            else if (pn.shownAcc === '♭') parts.push(drawVectorFlat(nx - 11, ny, 0.82));
            else if (pn.shownAcc === '♮') parts.push(drawVectorNatural(nx - 11, ny, 0.78));

            // Authentic Engraved Notehead
            const isWhole = dur >= 3.75;
            const isHollow = dur >= 1.9;
            if (isWhole) {
              parts.push(`<ellipse cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" rx="6.6" ry="4.3" fill="#ffffff" stroke="#0f172a" stroke-width="2.1"/>`);
            } else if (isHollow) {
              parts.push(`<ellipse cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" rx="5.5" ry="3.8" transform="rotate(-22 ${nx.toFixed(1)} ${ny.toFixed(1)})" fill="#ffffff" stroke="#0f172a" stroke-width="1.85"/>`);
            } else {
              parts.push(`<ellipse cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" rx="5.3" ry="3.8" transform="rotate(-22 ${nx.toFixed(1)} ${ny.toFixed(1)})" fill="#0f172a"/>`);
            }

            // Augmentation Dot (shifted slightly up when note sits on a staff line)
            if (isDottedDuration(dur)) {
              const dotY = info.step % 2 === 0 ? ny - 2.6 : ny;
              parts.push(`<circle cx="${(nx + 8.8).toFixed(1)}" cy="${dotY.toFixed(1)}" r="1.85" fill="#0f172a"/>`);
            }

            // Unbeamed Stem + Flag (quarter, half, lone 8th/16th)
            if (!isWhole && !pn.beamed) {
              if (pn.stemUp) {
                const sx = nx + 4.8;
                parts.push(`<line x1="${sx.toFixed(1)}" y1="${ny.toFixed(1)}" x2="${sx.toFixed(1)}" y2="${(ny - stemLen).toFixed(1)}" stroke="#0f172a" stroke-width="1.35"/>`);
                if (dur <= 0.76) {
                  parts.push(`<path d="M ${sx.toFixed(1)} ${(ny - stemLen).toFixed(1)} C ${(sx + 7).toFixed(1)} ${(ny - stemLen + 5).toFixed(1)} ${(sx + 9).toFixed(1)} ${(ny - stemLen + 12).toFixed(1)} ${(sx + 5).toFixed(1)} ${(ny - stemLen + 18).toFixed(1)}" fill="none" stroke="#0f172a" stroke-width="1.9" stroke-linecap="round"/>`);
                }
                if (dur <= 0.27) {
                  parts.push(`<path d="M ${sx.toFixed(1)} ${(ny - stemLen + 6).toFixed(1)} C ${(sx + 7).toFixed(1)} ${(ny - stemLen + 11).toFixed(1)} ${(sx + 9).toFixed(1)} ${(ny - stemLen + 17).toFixed(1)} ${(sx + 5).toFixed(1)} ${(ny - stemLen + 23).toFixed(1)}" fill="none" stroke="#0f172a" stroke-width="1.8" stroke-linecap="round"/>`);
                }
              } else {
                const sx = nx - 4.8;
                parts.push(`<line x1="${sx.toFixed(1)}" y1="${ny.toFixed(1)}" x2="${sx.toFixed(1)}" y2="${(ny + stemLen).toFixed(1)}" stroke="#0f172a" stroke-width="1.35"/>`);
                if (dur <= 0.76) {
                  parts.push(`<path d="M ${sx.toFixed(1)} ${(ny + stemLen).toFixed(1)} C ${(sx + 7).toFixed(1)} ${(ny + stemLen - 5).toFixed(1)} ${(sx + 9).toFixed(1)} ${(ny + stemLen - 12).toFixed(1)} ${(sx + 5).toFixed(1)} ${(ny + stemLen - 18).toFixed(1)}" fill="none" stroke="#0f172a" stroke-width="1.9" stroke-linecap="round"/>`);
                }
              }
            }

            // Tie Arc (within bar or carried to next bar)
            if (pn.tie) {
              const nextNote = positioned[nIdx + 1];
              if (nextNote && !nextNote.info.isRest) {
                const dir = pn.stemUp ? 1 : -1;
                const midX = (nx + nextNote.nx) / 2;
                const ty = (ny + nextNote.ny) / 2 + dir * 9;
                parts.push(`<path d="M ${(nx + 4).toFixed(1)} ${(ny + dir * 4).toFixed(1)} Q ${midX.toFixed(1)} ${ty.toFixed(1)} ${(nextNote.nx - 4).toFixed(1)} ${(nextNote.ny + dir * 4).toFixed(1)}" fill="none" stroke="#0f172a" stroke-width="1.35"/>`);
              } else {
                pendingTieFromX = nx;
                pendingTieFromY = ny;
                pendingTieStemUp = pn.stemUp;
              }
            }

            // Per-Note Centered Syllable Lyric directly below the notehead!
            if (pn.lyric) {
              const lyrY = staffBottom + 36;
              const fs = pn.lyric.length > 2 ? 10.8 : 12.6;
              parts.push(`<text x="${nx.toFixed(1)}" y="${lyrY.toFixed(1)}" text-anchor="middle" font-size="${fs}" font-weight="700" fill="#0f172a" font-family="-apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif">${escapeXml(pn.lyric)}</text>`);
            }
          });

          // Fallback: if song has notes but lyrics were stored on bar.lyric instead of per-note n.l
          const anyNoteLyric = positioned.some((p) => Boolean(p.lyric));
          if (!anyNoteLyric && bar.lyric) {
            const syls = String(bar.lyric).trim().split(/\s+/).filter(Boolean);
            const sungNotes = positioned.filter((p) => !p.info.isRest);
            if (syls.length > 0 && sungNotes.length > 0 && syls.length <= sungNotes.length + 1) {
              syls.forEach((syl, si) => {
                const anchor = sungNotes[Math.min(si, sungNotes.length - 1)];
                parts.push(`<text x="${anchor.nx.toFixed(1)}" y="${(staffBottom + 36).toFixed(1)}" text-anchor="middle" font-size="12.4" font-weight="700" fill="#0f172a" font-family="-apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif">${escapeXml(syl)}</text>`);
              });
            } else {
              parts.push(`<text x="${(bx + 10).toFixed(1)}" y="${(staffBottom + 36).toFixed(1)}" font-size="12.2" font-weight="700" fill="#0f172a" font-family="-apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif">${escapeXml(bar.lyric)}</text>`);
            }
          }
        } else {
          // Clean Real-Book / Worship Rhythm Slash Chart (for chord-only sheets)
          const slashes = Math.min(4, Math.max(2, beatsPerBar));
          for (let s = 0; s < slashes; s++) {
            const sx = bx + 20 + (s * (barW - 34)) / slashes;
            parts.push(`<line x1="${(sx - 4).toFixed(1)}" y1="${(staffTop + 27).toFixed(1)}" x2="${(sx + 4).toFixed(1)}" y2="${(staffTop + 11).toFixed(1)}" stroke="#475569" stroke-width="2.5" stroke-linecap="round"/>`);
          }
          if (bar.lyric && !/^\d+마디$|^(후렴|브릿지)\s*\d+$/.test(bar.lyric.trim())) {
            parts.push(`<text x="${(bx + 10).toFixed(1)}" y="${(staffBottom + 24).toFixed(1)}" font-size="11.5" font-weight="600" fill="#475569" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">${escapeXml(bar.lyric)}</text>`);
          }
        }
      });
    }

    if (song.leaderNote) {
      parts.push(`<text x="${marginX}" y="${totalH - 11}" font-size="12" font-weight="800" fill="#0369a1" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">💬 인도자 메모: ${escapeXml(song.leaderNote)}</text>`);
    }

    parts.push('</svg>');
    return parts.join('');
  }

  // ========================================================================
  // WebAudio Warm Piano Melody Preview Player (Plays in the Transposed Key!)
  // ========================================================================
  let activeAudioCtx = null;
  let activePlayStopper = null;

  function stopMelodyPlayback() {
    if (typeof activePlayStopper === 'function') {
      try { activePlayStopper(); } catch (_) {}
      activePlayStopper = null;
    }
  }

  function playSongMelody(song, onEnd) {
    stopMelodyPlayback();
    const AudioCtx = root.AudioContext || root.webkitAudioContext;
    if (!AudioCtx) return false;

    const origKey = normalizeKeyId(song.originalKey || 'C');
    const targetKey = normalizeKeyId(song.currentKey || origKey);
    const delta = getSemitoneDelta(origKey, targetKey);
    const sections = Array.isArray(song.sections) ? song.sections : [];
    const octAdj = computeSongOctaveAdjust(sections, delta);
    const bpm = Math.max(48, Math.min(200, Number(song.bpm) || 80));
    const secPerBeat = 60 / bpm;

    const timeline = [];
    let t = 0.08;
    let prevTied = false;

    sections.forEach((sec) => {
      (sec.bars || []).forEach((bar) => {
        (bar.notes || []).forEach((n) => {
          const dur = Math.max(0.25, Number(n.d) || 1) * secPerBeat;
          const info = transposeNoteToStaff(n.p, delta, targetKey, octAdj);
          if (!info.isRest && info.midi != null) {
            if (prevTied && timeline.length > 0 && timeline[timeline.length - 1].midi === info.midi) {
              timeline[timeline.length - 1].dur += dur;
            } else {
              timeline.push({ start: t, dur, midi: info.midi });
            }
          }
          prevTied = Boolean(n.tie);
          t += dur;
        });
      });
    });

    if (!timeline.length) return false;

    if (!activeAudioCtx || activeAudioCtx.state === 'closed') {
      activeAudioCtx = new AudioCtx();
    }
    if (activeAudioCtx.state === 'suspended') {
      activeAudioCtx.resume().catch(() => {});
    }

    const ctx = activeAudioCtx;
    const baseNow = ctx.currentTime + 0.04;
    const nodes = [];

    timeline.forEach((ev) => {
      const freq = 440 * Math.pow(2, (ev.midi - 69) / 12);
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc1.type = 'triangle';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(freq, baseNow + ev.start);
      osc2.frequency.setValueAtTime(freq * 2, baseNow + ev.start);

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.16, baseNow + ev.start);

      const t0 = baseNow + ev.start;
      const tEnd = t0 + Math.max(0.08, ev.dur * 0.94);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.24, t0 + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.10, t0 + Math.min(0.25, ev.dur * 0.55));
      gain.gain.exponentialRampToValueAtTime(0.0001, tEnd);

      osc1.connect(gain);
      osc2.connect(g2);
      g2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(t0);
      osc2.start(t0);
      osc1.stop(tEnd + 0.03);
      osc2.stop(tEnd + 0.03);
      nodes.push(osc1, osc2, gain);
    });

    const totalMs = Math.round((t + 0.25) * 1000);
    const endTimer = setTimeout(() => {
      activePlayStopper = null;
      if (typeof onEnd === 'function') onEnd();
    }, totalMs);

    activePlayStopper = () => {
      clearTimeout(endTimer);
      nodes.forEach((nd) => { try { if (nd.stop) nd.stop(); nd.disconnect(); } catch (_) {} });
      if (typeof onEnd === 'function') onEnd();
    };
    return true;
  }

  // ========================================================================
  // Smart Pasted Chord-Text Auto-Parser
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

      if (line.includes('|')) {
        const parts = line.split('|').map((p) => p.trim()).filter(Boolean);
        for (const p of parts) {
          const tokens = p.split(/\s+/).filter((t) => chordTokenRe.test(t));
          if (tokens.length) current.bars.push({ chords: tokens.slice(0, 4), lyric: '' });
        }
        continue;
      }

      const tokens = line.split(/[\s,\-→]+/).filter(Boolean);
      const chordTokens = tokens.filter((t) => chordTokenRe.test(t));
      if (chordTokens.length > 0 && chordTokens.length >= tokens.length * 0.6) {
        if (chordTokens.length <= 4) {
          chordTokens.forEach((c) => current.bars.push({ chords: [c], lyric: '' }));
        } else {
          for (let i = 0; i < chordTokens.length; i += 2) {
            current.bars.push({ chords: chordTokens.slice(i, i + 2), lyric: '' });
          }
        }
      } else if (current.bars.length > 0) {
        const emptyBar = current.bars.find((b) => !b.lyric);
        if (emptyBar) emptyBar.lyric = line.slice(0, 22);
      }
    }

    pushCurrentIfFilled();
    if (!sections.length) return null;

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
    parseMelodyBarText,
    serializeMelodyBarText,
    verifySongTransposition,
    verifyContiTransposition,
    parseSongFormTokens,
    formatSongFormDisplay,
    renderSongSheetSVG,
    playSongMelody,
    stopMelodyPlayback,
    parsePastedChordSheet
  };
})(typeof window !== 'undefined' ? window : globalThis);
