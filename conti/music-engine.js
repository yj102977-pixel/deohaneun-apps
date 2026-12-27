/**
 * LuminaConti Music Theory, Transposition & Vector Sheet Music Engraving Engine
 * - Exact 12-key transposition for chords (including slash bass chords) AND staff melody notes
 * - Proper enharmonic spelling per key signature (sharps vs flats)
 * - Crisp SVG sheet engraving with top-left Song Form box, Key Signature, chords, staff & lyrics
 */
(function (root) {
  'use strict';

  const KEYS = [
    { id: 'C',  label: 'C',  pc: 0,  preferFlats: false, sigType: 'none',  sigCount: 0 },
    { id: 'Db', label: 'D♭', pc: 1,  preferFlats: true,  sigType: 'flat',  sigCount: 5 },
    { id: 'D',  label: 'D',  pc: 2,  preferFlats: false, sigType: 'sharp', sigCount: 2 },
    { id: 'Eb', label: 'E♭', pc: 3,  preferFlats: true,  sigType: 'flat',  sigCount: 3 },
    { id: 'E',  label: 'E',  pc: 4,  preferFlats: false, sigType: 'sharp', sigCount: 4 },
    { id: 'F',  label: 'F',  pc: 5,  preferFlats: true,  sigType: 'flat',  sigCount: 1 },
    { id: 'Gb', label: 'F♯/G♭', pc: 6, preferFlats: true, sigType: 'flat', sigCount: 6 },
    { id: 'G',  label: 'G',  pc: 7,  preferFlats: false, sigType: 'sharp', sigCount: 1 },
    { id: 'Ab', label: 'A♭', pc: 8,  preferFlats: true,  sigType: 'flat',  sigCount: 4 },
    { id: 'A',  label: 'A',  pc: 9,  preferFlats: false, sigType: 'sharp', sigCount: 3 },
    { id: 'Bb', label: 'B♭', pc: 10, preferFlats: true,  sigType: 'flat',  sigCount: 2 },
    { id: 'B',  label: 'B',  pc: 11, preferFlats: false, sigType: 'sharp', sigCount: 5 }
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
    const clean = String(raw).trim().replace(/♯/g, '#').replace(/♭/g, 'b').replace(/m$/i, '');
    if (clean === 'C#') return 'Db';
    if (clean === 'D#') return 'Eb';
    if (clean === 'F#') return 'Gb';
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

  function transposeSingleRoot(rootStr, delta, preferFlats) {
    const clean = String(rootStr || '').replace(/♯/g, '#').replace(/♭/g, 'b');
    const pc = NOTE_PC_MAP[clean];
    if (pc == null) return rootStr;
    return spellPitchClass(pc + delta, preferFlats);
  }

  function transposeChord(chordStr, fromKey, toKey) {
    const raw = String(chordStr || '').trim();
    if (!raw || raw === '-' || raw === '%' || raw === 'N.C.' || raw === 'NC') return raw;

    const toMeta = getKeyMeta(toKey);
    const delta = getSemitoneDelta(fromKey, toKey);
    if (delta === 0) return formatPrettyAccidentals(raw);

    const normalized = raw.replace(/♯/g, '#').replace(/♭/g, 'b');
    const match = normalized.match(/^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/);
    if (!match) return formatPrettyAccidentals(raw);

    const newRoot = transposeSingleRoot(match[1], delta, toMeta.preferFlats);
    const quality = match[2] || '';
    const newBass = match[3] ? '/' + transposeSingleRoot(match[3], delta, toMeta.preferFlats) : '';
    return formatPrettyAccidentals(newRoot + quality + newBass);
  }

  function parseNoteToMidi(noteStr) {
    const m = String(noteStr || '').trim().replace(/♯/g, '#').replace(/♭/g, 'b').match(/^([A-G][#b]?)(-?\d)$/);
    if (!m) return null;
    const pc = NOTE_PC_MAP[m[1]];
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
    // Keep melody comfortably readable in treble clef range (C4=60 .. G5=79)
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
    return { isRest: false, midi: nextMidi, step, shownAcc, spelled: formatPrettyAccidentals(spelled) + oct };
  }

  function parseSongFormTokens(raw) {
    const clean = String(raw || '').trim().toUpperCase();
    if (!clean) return [];
    // If separated by spaces/dashes/arrows/commas, keep tokens; else split letters like "ABAA" -> ["A","B","A","A"]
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
  // Crisp Printable SVG Sheet Music Engraver (Treble Staff + KeySig + Chords + SongForm)
  // ========================================================================

  function renderSongSheetSVG(song, opts = {}) {
    const origKey = normalizeKeyId(song.originalKey || 'C');
    const targetKey = normalizeKeyId(song.currentKey || origKey);
    const toMeta = getKeyMeta(targetKey);
    const delta = getSemitoneDelta(origKey, targetKey);
    const keyChanged = origKey !== targetKey;
    const songFormTokens = parseSongFormTokens(song.songForm || song.defaultSongForm || '');
    const songFormText = songFormTokens.length ? songFormTokens.join(' · ') : '자유 진행';
    const timeSig = song.timeSignature || '4/4';
    const [beatsNumStr, beatsDenStr] = timeSig.split('/');
    const beatsPerBar = Math.max(2, parseInt(beatsNumStr || '4', 10) || 4);
    const sections = Array.isArray(song.sections) ? song.sections : [];

    const W = 820;
    const marginX = 30;
    const headerH = 114;
    const lineGap = 10; // Distance between staff lines (40px total staff height)
    const staffH = lineGap * 4;
    const systemH = 128; // Chord row + staff + lyric row
    const sectionHeaderH = 30;

    // Flatten sections into visual 4-bar systems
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

    const totalH = Math.max(260, cursorY + 24);
    const parts = [];
    parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${totalH}" width="100%" class="conti-sheet-svg" role="img" aria-label="${escapeXml(song.title)} 악보">`);

    // Crisp sheet paper background
    parts.push(`<rect x="0" y="0" width="${W}" height="${totalH}" rx="14" fill="#ffffff"/>`);

    // ---- TOP-LEFT: PROMINENT SONG FORM BOX (Per-song top-left as requested!) ----
    const sfBoxW = Math.min(272, Math.max(150, songFormText.length * 11.5 + 34));
    parts.push(`
      <g class="songform-corner-box">
        <rect x="${marginX}" y="16" width="${sfBoxW}" height="68" rx="12" fill="#0f172a" stroke="#38bdf8" stroke-width="2.2"/>
        <text x="${marginX + 14}" y="35" font-size="10.5" font-weight="800" fill="#7dd3fc" letter-spacing="1.2" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">SONG FORM · 송폼</text>
        <text x="${marginX + 14}" y="67" font-size="${songFormText.length > 16 ? 17 : 22}" font-weight="900" fill="#ffffff" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">${escapeXml(songFormText)}</text>
      </g>
    `);

    // ---- TOP-CENTER: SONG TITLE & ARTIST / HYMN NUMBER ----
    const titleX = W / 2 + 22;
    const orderPrefix = opts.songNumber ? `${opts.songNumber}. ` : '';
    parts.push(`
      <text x="${titleX}" y="44" text-anchor="middle" font-size="24" font-weight="900" fill="#0f172a" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">${escapeXml(orderPrefix + (song.title || '제목 없음'))}</text>
      <text x="${titleX}" y="68" text-anchor="middle" font-size="13" font-weight="600" fill="#475569" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">${escapeXml(song.artist || song.category || '')}${song.hymnNo ? ' · 새찬송가 ' + song.hymnNo + '장' : ''}</text>
    `);

    // ---- TOP-RIGHT: KEY + TEMPO + TIME SIGNATURE BADGE ----
    const keyBoxW = 148;
    const keyBoxX = W - marginX - keyBoxW;
    const keySub = keyChanged
      ? `원키 ${getKeyMeta(origKey).label} → ${toMeta.label} (${delta > 0 ? '+' : ''}${delta})`
      : `원키 · ♩=${song.bpm || 76} · ${timeSig}`;
    parts.push(`
      <g>
        <rect x="${keyBoxX}" y="16" width="${keyBoxW}" height="68" rx="12" fill="${keyChanged ? '#eff6ff' : '#f8fafc'}" stroke="${keyChanged ? '#2563eb' : '#cbd5e1'}" stroke-width="2"/>
        <text x="${keyBoxX + keyBoxW / 2}" y="48" text-anchor="middle" font-size="24" font-weight="900" fill="${keyChanged ? '#1d4ed8' : '#0f172a'}" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">Key: ${escapeXml(toMeta.label)}</text>
        <text x="${keyBoxX + keyBoxW / 2}" y="70" text-anchor="middle" font-size="11" font-weight="700" fill="${keyChanged ? '#2563eb' : '#64748b'}" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">${escapeXml(keySub)}</text>
      </g>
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

      // Draw 5-line musical staff
      const staffTop = blk.y + 34;
      const staffBottom = staffTop + staffH; // E4 line = step 0
      const stepToY = (step) => staffBottom - step * (lineGap / 2);

      for (let ln = 0; ln < 5; ln++) {
        const y = staffTop + ln * lineGap;
        parts.push(`<line x1="${marginX}" y1="${y}" x2="${W - marginX}" y2="${y}" stroke="#64748b" stroke-width="1.15"/>`);
      }
      // Left & right vertical system bars
      parts.push(`<line x1="${marginX}" y1="${staffTop}" x2="${marginX}" y2="${staffBottom}" stroke="#0f172a" stroke-width="2"/>`);

      // Treble Clef symbol
      parts.push(`<text x="${marginX + 5}" y="${staffBottom - 3}" font-size="45" fill="#0f172a" font-family="'Bravura', 'Apple Symbols', 'Times New Roman', serif">𝄞</text>`);

      // Key Signature accidentals (exact transposed sharps/flats!)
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

      // Time signature on first system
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

        // Barline
        if (bIdx === barCount - 1 && blk.isLastBarOfSection) {
          parts.push(`<line x1="${barRightX - 5}" y1="${staffTop}" x2="${barRightX - 5}" y2="${staffBottom}" stroke="#0f172a" stroke-width="1.3"/>`);
          parts.push(`<line x1="${barRightX}" y1="${staffTop}" x2="${barRightX}" y2="${staffBottom}" stroke="#0f172a" stroke-width="3.2"/>`);
        } else {
          parts.push(`<line x1="${barRightX}" y1="${staffTop}" x2="${barRightX}" y2="${staffBottom}" stroke="#334155" stroke-width="1.3"/>`);
        }

        // ---- TRANSPOSED CHORDS ABOVE STAFF ----
        const chords = Array.isArray(bar.chords) ? bar.chords : (bar.chord ? [bar.chord] : []);
        chords.forEach((ch, cIdx) => {
          if (!ch) return;
          const tr = transposeChord(ch, origKey, targetKey);
          const cx = bx + 10 + (cIdx * (barW - 14)) / Math.max(1, chords.length);
          parts.push(`<text x="${cx}" y="${staffTop - 13}" font-size="15.5" font-weight="900" fill="${keyChanged ? '#1d4ed8' : '#0369a1'}" font-family="-apple-system, 'SF Pro Display', sans-serif">${escapeXml(tr)}</text>`);
        });

        // ---- MELODY NOTES OR PRO RHYTHM SLASHES INSIDE STAFF ----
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
              // Ledger lines if below E4 (step <= -2) or above F5 (step >= 10)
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
              // Accidental outside key signature
              if (info.shownAcc) {
                parts.push(`<text x="${nx - 14}" y="${ny + 4}" font-size="13" font-weight="800" fill="#0f172a" font-family="serif">${info.shownAcc}</text>`);
              }
              // Notehead (hollow for half/dotted-half/whole, solid for quarter/eighth)
              const isHollow = dur >= 2;
              parts.push(`<ellipse cx="${nx}" cy="${ny}" rx="5.5" ry="4.1" transform="rotate(-18 ${nx} ${ny})" fill="${isHollow ? '#ffffff' : '#0f172a'}" stroke="#0f172a" stroke-width="${isHollow ? 1.8 : 1.1}"/>`);
              // Dotted note dot
              if (dur === 1.5 || dur === 3) {
                parts.push(`<circle cx="${nx + 9}" cy="${ny - 1}" r="1.8" fill="#0f172a"/>`);
              }
              // Stem (omit on whole notes >= 4)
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
          // Pro Rhythm Slash Notation (for worship band lead sheets!)
          const slashes = Math.min(4, Math.max(2, beatsPerBar));
          for (let s = 0; s < slashes; s++) {
            const sx = bx + 18 + (s * (barW - 28)) / slashes;
            parts.push(`<line x1="${sx - 4}" y1="${staffTop + 28}" x2="${sx + 4}" y2="${staffTop + 12}" stroke="#334155" stroke-width="2.6" stroke-linecap="round"/>`);
          }
        }

        // Lyrics / Cue text cleanly aligned below staff
        if (bar.lyric) {
          parts.push(`<text x="${bx + 10}" y="${staffBottom + 24}" font-size="12.5" font-weight="600" fill="#1e293b" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">${escapeXml(bar.lyric)}</text>`);
        }
      });
    }

    // Optional leader stage memo at bottom of sheet
    if (song.leaderNote) {
      parts.push(`<text x="${marginX}" y="${totalH - 10}" font-size="11.5" font-weight="700" fill="#0369a1" font-family="-apple-system, 'Apple SD Gothic Neo', sans-serif">💬 인도자 메모: ${escapeXml(song.leaderNote)}</text>`);
    }

    parts.push('</svg>');
    return parts.join('');
  }

  root.LuminaMusicEngine = {
    KEYS,
    normalizeKeyId,
    getKeyMeta,
    formatPrettyAccidentals,
    getSemitoneDelta,
    transposeChord,
    transposeNoteToStaff,
    parseSongFormTokens,
    formatSongFormDisplay,
    renderSongSheetSVG
  };
})(typeof window !== 'undefined' ? window : globalThis);
