/**
 * LuminaConti Expanded Worship Library (62 Built-in Korean 찬송가 + 대표 CCM)
 * + Live Online Search for ANY Song (Apple Music KR JSONP) + Direct Web Sheet Shortcuts
 */
(function (root) {
  'use strict';

  // Helper to build clean worship lead sheets quickly from compact bar specs
  function ccmSong(id, title, artist, originalKey, bpm, timeSignature, defaultSongForm, sectionSpecs) {
    return {
      id,
      category: 'CCM',
      title,
      artist,
      originalKey,
      bpm,
      timeSignature: timeSignature || '4/4',
      defaultSongForm: defaultSongForm || 'A B A B C B',
      hasMelody: false,
      sections: sectionSpecs.map(([code, label, barStr]) => ({
        code,
        label,
        bars: barStr.split('|').map((chunk, idx) => {
          const [chordsPart, lyricPart] = chunk.split('::');
          return {
            chords: chordsPart.trim().split(/\s+/).filter(Boolean),
            lyric: (lyricPart || `${idx + 1}마디`).trim()
          };
        })
      }))
    };
  }

  function hymnChordSong(hymnNo, title, engTitle, originalKey, bpm, timeSignature, sectionSpecs) {
    return {
      id: `hymn-${hymnNo}`,
      category: '찬송가',
      hymnNo,
      title,
      artist: `새찬송가 ${hymnNo}장${engTitle ? ' (' + engTitle + ')' : ''}`,
      originalKey,
      bpm,
      timeSignature: timeSignature || '4/4',
      defaultSongForm: 'A B A B',
      hasMelody: false,
      sections: sectionSpecs.map(([code, label, barStr]) => ({
        code,
        label,
        bars: barStr.split('|').map((chunk, idx) => {
          const [chordsPart, lyricPart] = chunk.split('::');
          return {
            chords: chordsPart.trim().split(/\s+/).filter(Boolean),
            lyric: (lyricPart || `${idx + 1}마디`).trim()
          };
        })
      }))
    };
  }

  const BUILTIN_SONGS = [
    // ==================== 새찬송가 (10곡 실제 오선지 멜로디 음표 + 가사 + 코드) ====================
    {
      id: 'hymn-305',
      category: '찬송가',
      hymnNo: 305,
      title: '나 같은 죄인 살리신',
      artist: '새찬송가 305장 (Amazing Grace)',
      originalKey: 'G',
      bpm: 72,
      timeSignature: '3/4',
      defaultSongForm: 'A B A B',
      hasMelody: true,
      sections: [
        {
          code: 'A',
          label: '1절 전반',
          bars: [
            { chords: ['G'], notes: [{ p: 'D4', d: 1 }, { p: 'G4', d: 2 }], lyric: '나 같 은' },
            { chords: ['G'], notes: [{ p: 'B4', d: 0.5 }, { p: 'G4', d: 0.5 }, { p: 'B4', d: 2 }], lyric: '죄 인' },
            { chords: ['D7'], notes: [{ p: 'A4', d: 1 }, { p: 'G4', d: 2 }], lyric: '살 리' },
            { chords: ['Em', 'G'], notes: [{ p: 'E4', d: 1 }, { p: 'D4', d: 2 }], lyric: '신 주' }
          ]
        },
        {
          code: 'B',
          label: '1절 후반 (은혜 놀라와)',
          bars: [
            { chords: ['G'], notes: [{ p: 'D4', d: 1 }, { p: 'G4', d: 2 }], lyric: '은 혜' },
            { chords: ['C', 'G'], notes: [{ p: 'B4', d: 0.5 }, { p: 'G4', d: 0.5 }, { p: 'B4', d: 2 }], lyric: '놀 라' },
            { chords: ['D7'], notes: [{ p: 'A4', d: 1 }, { p: 'D5', d: 2 }], lyric: '와' },
            { chords: ['G'], notes: [{ p: 'B4', d: 1 }, { p: 'G4', d: 2 }], lyric: '아 멘' }
          ]
        }
      ]
    },
    {
      id: 'hymn-28',
      category: '찬송가',
      hymnNo: 28,
      title: '복의 근원 강림하사',
      artist: '새찬송가 28장 (Come, Thou Fount)',
      originalKey: 'D',
      bpm: 84,
      timeSignature: '3/4',
      defaultSongForm: 'A B A B',
      hasMelody: true,
      sections: [
        {
          code: 'A',
          label: 'A 구간 (복의 근원)',
          bars: [
            { chords: ['D'], notes: [{ p: 'F#4', d: 0.5 }, { p: 'E4', d: 0.5 }, { p: 'D4', d: 1 }, { p: 'D4', d: 1 }], lyric: '복 의 근 원' },
            { chords: ['A7'], notes: [{ p: 'F#4', d: 1 }, { p: 'A4', d: 1 }, { p: 'E4', d: 1 }], lyric: '강 림 하 사' },
            { chords: ['D', 'G'], notes: [{ p: 'F#4', d: 1 }, { p: 'G4', d: 1 }, { p: 'A4', d: 1 }], lyric: '찬 송 하 게' },
            { chords: ['A7', 'D'], notes: [{ p: 'F#4', d: 1 }, { p: 'E4', d: 1 }, { p: 'D4', d: 1 }], lyric: '하 소 서' }
          ]
        },
        {
          code: 'B',
          label: 'B 구간 (한량없이 자비하심)',
          bars: [
            { chords: ['D', 'Bm'], notes: [{ p: 'A4', d: 1 }, { p: 'B4', d: 1 }, { p: 'A4', d: 1 }], lyric: '한 량 없 이' },
            { chords: ['G', 'A'], notes: [{ p: 'G4', d: 1 }, { p: 'F#4', d: 1 }, { p: 'E4', d: 1 }], lyric: '자 비 하 심' },
            { chords: ['D', 'G'], notes: [{ p: 'F#4', d: 1 }, { p: 'A4', d: 1 }, { p: 'B4', d: 1 }], lyric: '측 량 할 길' },
            { chords: ['A7', 'D'], notes: [{ p: 'A4', d: 1 }, { p: 'E4', d: 1 }, { p: 'D4', d: 1 }], lyric: '없 도 다' }
          ]
        }
      ]
    },
    {
      id: 'hymn-79',
      category: '찬송가',
      hymnNo: 79,
      title: '주 하나님 지으신 모든 세계',
      artist: '새찬송가 79장 (How Great Thou Art)',
      originalKey: 'Bb',
      bpm: 74,
      timeSignature: '4/4',
      defaultSongForm: 'A B A B',
      hasMelody: true,
      sections: [
        {
          code: 'A',
          label: '절 (주 하나님 지으신)',
          bars: [
            { chords: ['Bb'], notes: [{ p: 'F4', d: 1 }, { p: 'F4', d: 1 }, { p: 'D4', d: 1 }, { p: 'F4', d: 1 }], lyric: '주 하 나 님' },
            { chords: ['Eb'], notes: [{ p: 'G4', d: 1 }, { p: 'G4', d: 1 }, { p: 'G4', d: 1 }, { p: 'Eb4', d: 1 }], lyric: '지 으 신 모 든' },
            { chords: ['Bb', 'F7'], notes: [{ p: 'F4', d: 2 }, { p: 'D4', d: 1 }, { p: 'C4', d: 1 }], lyric: '세 계 내' },
            { chords: ['Bb'], notes: [{ p: 'Bb3', d: 2 }, { p: 'D4', d: 2 }], lyric: '마 음 속' }
          ]
        },
        {
          code: 'B',
          label: '후렴 (주님의 높고 위대하심을)',
          bars: [
            { chords: ['Bb', 'Eb'], notes: [{ p: 'F4', d: 1 }, { p: 'Bb4', d: 1 }, { p: 'D5', d: 1 }, { p: 'C5', d: 1 }], lyric: '주 님 의 높 고' },
            { chords: ['Bb', 'Gm'], notes: [{ p: 'Bb4', d: 2 }, { p: 'G4', d: 1 }, { p: 'F4', d: 1 }], lyric: '위 대 하 심' },
            { chords: ['Cm7', 'F7'], notes: [{ p: 'G4', d: 1 }, { p: 'A4', d: 1 }, { p: 'Bb4', d: 1 }, { p: 'C5', d: 1 }], lyric: '내 영 혼 이' },
            { chords: ['Bb'], notes: [{ p: 'Bb4', d: 3 }, { p: 'R', d: 1 }], lyric: '찬 양 하 네' }
          ]
        }
      ]
    },
    {
      id: 'hymn-288',
      category: '찬송가',
      hymnNo: 288,
      title: '예수를 나의 구주 삼고',
      artist: '새찬송가 288장 (Blessed Assurance)',
      originalKey: 'D',
      bpm: 92,
      timeSignature: '3/4',
      defaultSongForm: 'A B A B',
      hasMelody: true,
      sections: [
        {
          code: 'A',
          label: '절 (예수를 나의 구주 삼고)',
          bars: [
            { chords: ['D'], notes: [{ p: 'F#4', d: 1 }, { p: 'E4', d: 1 }, { p: 'D4', d: 1 }], lyric: '예 수 를' },
            { chords: ['G', 'D'], notes: [{ p: 'A4', d: 2 }, { p: 'G4', d: 1 }], lyric: '나 의 구 주' },
            { chords: ['Bm', 'E7'], notes: [{ p: 'F#4', d: 1 }, { p: 'A4', d: 1 }, { p: 'F#4', d: 1 }], lyric: '삼 고 성 령' },
            { chords: ['A7'], notes: [{ p: 'E4', d: 3 }], lyric: '과 피 로' }
          ]
        },
        {
          code: 'B',
          label: '후렴 (이것이 나의 간증이요)',
          bars: [
            { chords: ['D'], notes: [{ p: 'A4', d: 1 }, { p: 'A4', d: 1 }, { p: 'A4', d: 1 }], lyric: '이 것 이' },
            { chords: ['G', 'D'], notes: [{ p: 'D5', d: 2 }, { p: 'B4', d: 1 }], lyric: '나 의 간 증' },
            { chords: ['G', 'A7'], notes: [{ p: 'B4', d: 1 }, { p: 'A4', d: 1 }, { p: 'G4', d: 1 }], lyric: '나 사 는 동' },
            { chords: ['D'], notes: [{ p: 'F#4', d: 1 }, { p: 'E4', d: 1 }, { p: 'D4', d: 1 }], lyric: '안 찬 송 해' }
          ]
        }
      ]
    },
    {
      id: 'hymn-384',
      category: '찬송가',
      hymnNo: 384,
      title: '나의 갈 길 다 가도록',
      artist: '새찬송가 384장 (All the Way My Savior Leads Me)',
      originalKey: 'G',
      bpm: 76,
      timeSignature: '3/4',
      defaultSongForm: 'A B A B',
      hasMelody: true,
      sections: [
        {
          code: 'A',
          label: '전반 (나의 갈 길 다 가도록)',
          bars: [
            { chords: ['G'], notes: [{ p: 'B4', d: 1 }, { p: 'B4', d: 1 }, { p: 'A4', d: 1 }], lyric: '나 의 갈 길' },
            { chords: ['C', 'G'], notes: [{ p: 'G4', d: 2 }, { p: 'E4', d: 1 }], lyric: '다 가 도 록' },
            { chords: ['Em', 'Am'], notes: [{ p: 'D4', d: 1 }, { p: 'G4', d: 1 }, { p: 'B4', d: 1 }], lyric: '예 수 인 도' },
            { chords: ['D7'], notes: [{ p: 'A4', d: 3 }], lyric: '하 시 니' }
          ]
        },
        {
          code: 'B',
          label: '후반 (하늘 평안)',
          bars: [
            { chords: ['G', 'G7'], notes: [{ p: 'B4', d: 1 }, { p: 'D5', d: 1 }, { p: 'B4', d: 1 }], lyric: '무 슨 일 을' },
            { chords: ['C', 'Am'], notes: [{ p: 'C5', d: 2 }, { p: 'A4', d: 1 }], lyric: '만 나 든 지' },
            { chords: ['G/D', 'D7'], notes: [{ p: 'G4', d: 1 }, { p: 'B4', d: 1 }, { p: 'A4', d: 1 }], lyric: '만 사 형 통' },
            { chords: ['G'], notes: [{ p: 'G4', d: 3 }], lyric: '하 리 라' }
          ]
        }
      ]
    },
    {
      id: 'hymn-405',
      category: '찬송가',
      hymnNo: 405,
      title: '주의 친절한 팔에 안기세',
      artist: '새찬송가 405장 (Leaning on the Everlasting Arms)',
      originalKey: 'G',
      bpm: 98,
      timeSignature: '4/4',
      defaultSongForm: 'A B A B',
      hasMelody: true,
      sections: [
        {
          code: 'A',
          label: '절 (주의 친절한 팔에)',
          bars: [
            { chords: ['G'], notes: [{ p: 'D4', d: 1 }, { p: 'G4', d: 1 }, { p: 'B4', d: 1 }, { p: 'B4', d: 1 }], lyric: '주 의 친 절 한' },
            { chords: ['C'], notes: [{ p: 'C5', d: 1 }, { p: 'A4', d: 1 }, { p: 'G4', d: 2 }], lyric: '팔 에 안 기 세' },
            { chords: ['G', 'Em'], notes: [{ p: 'B4', d: 1 }, { p: 'B4', d: 1 }, { p: 'A4', d: 1 }, { p: 'G4', d: 1 }], lyric: '우 리 맘 이 평' },
            { chords: ['D7'], notes: [{ p: 'A4', d: 3 }, { p: 'R', d: 1 }], lyric: '안 하 리 니' }
          ]
        },
        {
          code: 'B',
          label: '후렴 (주의 팔에 그 크신 팔에)',
          bars: [
            { chords: ['G'], notes: [{ p: 'D5', d: 2 }, { p: 'B4', d: 2 }], lyric: '주 의 팔 에' },
            { chords: ['C'], notes: [{ p: 'C5', d: 2 }, { p: 'A4', d: 2 }], lyric: '그 크 신 팔 에' },
            { chords: ['G/D', 'D7'], notes: [{ p: 'B4', d: 1 }, { p: 'G4', d: 1 }, { p: 'A4', d: 2 }], lyric: '영 원 토 록' },
            { chords: ['G'], notes: [{ p: 'G4', d: 3 }, { p: 'R', d: 1 }], lyric: '안 기 세' }
          ]
        }
      ]
    },
    {
      id: 'hymn-370',
      category: '찬송가',
      hymnNo: 370,
      title: '주 안에 있는 나에게',
      artist: '새찬송가 370장',
      originalKey: 'G',
      bpm: 86,
      timeSignature: '3/4',
      defaultSongForm: 'A B A B',
      hasMelody: true,
      sections: [
        {
          code: 'A',
          label: '절 (주 안에 있는 나에게)',
          bars: [
            { chords: ['G'], notes: [{ p: 'D4', d: 1 }, { p: 'B4', d: 1 }, { p: 'A4', d: 1 }], lyric: '주 안 에 있' },
            { chords: ['G'], notes: [{ p: 'G4', d: 2 }, { p: 'D4', d: 1 }], lyric: '는 나 에 게' },
            { chords: ['C', 'Am'], notes: [{ p: 'E4', d: 1 }, { p: 'G4', d: 1 }, { p: 'A4', d: 1 }], lyric: '딴 근 심 있' },
            { chords: ['D7'], notes: [{ p: 'A4', d: 3 }], lyric: '으 랴' }
          ]
        },
        {
          code: 'B',
          label: '후렴 (그 두려움이 변하여)',
          bars: [
            { chords: ['G'], notes: [{ p: 'B4', d: 1 }, { p: 'D5', d: 1 }, { p: 'B4', d: 1 }], lyric: '그 두 려 움' },
            { chords: ['C'], notes: [{ p: 'C5', d: 2 }, { p: 'A4', d: 1 }], lyric: '이 변 하 여' },
            { chords: ['G/D', 'D7'], notes: [{ p: 'B4', d: 1 }, { p: 'A4', d: 1 }, { p: 'F#4', d: 1 }], lyric: '내 기 도 되' },
            { chords: ['G'], notes: [{ p: 'G4', d: 3 }], lyric: '었 고' }
          ]
        }
      ]
    },
    {
      id: 'hymn-310',
      category: '찬송가',
      hymnNo: 310,
      title: '아 하나님의 은혜로',
      artist: '새찬송가 310장',
      originalKey: 'D',
      bpm: 88,
      timeSignature: '4/4',
      defaultSongForm: 'A B A B',
      hasMelody: true,
      sections: [
        {
          code: 'A',
          label: '절 (아 하나님의 은혜로)',
          bars: [
            { chords: ['D'], notes: [{ p: 'F#4', d: 1 }, { p: 'G4', d: 1 }, { p: 'A4', d: 1 }, { p: 'A4', d: 1 }], lyric: '아 하 나 님 의' },
            { chords: ['G', 'D'], notes: [{ p: 'B4', d: 1 }, { p: 'G4', d: 1 }, { p: 'F#4', d: 2 }], lyric: '은 혜 로 이' },
            { chords: ['Bm', 'E7'], notes: [{ p: 'E4', d: 1 }, { p: 'F#4', d: 1 }, { p: 'G4', d: 1 }, { p: 'F#4', d: 1 }], lyric: '쓸 데 없 는 자' },
            { chords: ['A7'], notes: [{ p: 'E4', d: 3 }, { p: 'R', d: 1 }], lyric: '구 속 하 여' }
          ]
        },
        {
          code: 'B',
          label: '후렴 (내가 믿고 또 의지함은)',
          bars: [
            { chords: ['D'], notes: [{ p: 'A4', d: 1 }, { p: 'D5', d: 1 }, { p: 'D5', d: 1 }, { p: 'B4', d: 1 }], lyric: '내 가 믿 고 또' },
            { chords: ['G', 'D'], notes: [{ p: 'A4', d: 2 }, { p: 'F#4', d: 2 }], lyric: '의 지 함 은' },
            { chords: ['Em7', 'A7'], notes: [{ p: 'G4', d: 1 }, { p: 'F#4', d: 1 }, { p: 'E4', d: 1 }, { p: 'A4', d: 1 }], lyric: '내 모 든 형 편' },
            { chords: ['D'], notes: [{ p: 'D4', d: 3 }, { p: 'R', d: 1 }], lyric: '아 시 는 주' }
          ]
        }
      ]
    },
    {
      id: 'hymn-545',
      category: '찬송가',
      hymnNo: 545,
      title: '이 눈에 아무 증거 아니 뵈어도',
      artist: '새찬송가 545장',
      originalKey: 'G',
      bpm: 96,
      timeSignature: '4/4',
      defaultSongForm: 'A B A B',
      hasMelody: true,
      sections: [
        {
          code: 'A',
          label: '절 (이 눈에 아무 증거)',
          bars: [
            { chords: ['G'], notes: [{ p: 'D4', d: 1 }, { p: 'G4', d: 1 }, { p: 'A4', d: 1 }, { p: 'B4', d: 1 }], lyric: '이 눈 에 아 무' },
            { chords: ['C', 'G'], notes: [{ p: 'C5', d: 1 }, { p: 'B4', d: 1 }, { p: 'A4', d: 2 }], lyric: '증 거 아 니 뵈' },
            { chords: ['Em', 'Am'], notes: [{ p: 'G4', d: 1 }, { p: 'A4', d: 1 }, { p: 'B4', d: 1 }, { p: 'G4', d: 1 }], lyric: '믿 음 만 을 가' },
            { chords: ['D7'], notes: [{ p: 'A4', d: 3 }, { p: 'R', d: 1 }], lyric: '지 고 늘 걸 으' }
          ]
        },
        {
          code: 'B',
          label: '후렴 (걸어가세 믿음 위에 서서)',
          bars: [
            { chords: ['G'], notes: [{ p: 'D5', d: 1 }, { p: 'D5', d: 1 }, { p: 'B4', d: 2 }], lyric: '걸 어 가 세' },
            { chords: ['C', 'Am'], notes: [{ p: 'C5', d: 1 }, { p: 'B4', d: 1 }, { p: 'A4', d: 2 }], lyric: '믿 음 위 에 서' },
            { chords: ['G/D', 'D7'], notes: [{ p: 'B4', d: 1 }, { p: 'A4', d: 1 }, { p: 'G4', d: 1 }, { p: 'F#4', d: 1 }], lyric: '의 심 버 리 고' },
            { chords: ['G'], notes: [{ p: 'G4', d: 3 }, { p: 'R', d: 1 }], lyric: '걸 어 가 세' }
          ]
        }
      ]
    },
    {
      id: 'hymn-435',
      category: '찬송가',
      hymnNo: 435,
      title: '나의 영원하신 기업',
      artist: '새찬송가 435장 (Close to Thee)',
      originalKey: 'G',
      bpm: 78,
      timeSignature: '3/4',
      defaultSongForm: 'A B A B',
      hasMelody: true,
      sections: [
        {
          code: 'A',
          label: '절 (나의 영원하신 기업)',
          bars: [
            { chords: ['G'], notes: [{ p: 'B4', d: 1 }, { p: 'A4', d: 1 }, { p: 'G4', d: 1 }], lyric: '나 의 영 원' },
            { chords: ['C', 'G'], notes: [{ p: 'E4', d: 2 }, { p: 'G4', d: 1 }], lyric: '하 신 기 업' },
            { chords: ['Em', 'Am7'], notes: [{ p: 'D4', d: 1 }, { p: 'G4', d: 1 }, { p: 'B4', d: 1 }], lyric: '생 명 보 다' },
            { chords: ['D7'], notes: [{ p: 'A4', d: 3 }], lyric: '귀 하 다' }
          ]
        },
        {
          code: 'B',
          label: '후렴 (주께로 가까이)',
          bars: [
            { chords: ['C'], notes: [{ p: 'C5', d: 2 }, { p: 'B4', d: 1 }], lyric: '주 께 로' },
            { chords: ['G'], notes: [{ p: 'A4', d: 2 }, { p: 'G4', d: 1 }], lyric: '가 까 이' },
            { chords: ['Am7', 'D7'], notes: [{ p: 'E4', d: 1 }, { p: 'G4', d: 1 }, { p: 'A4', d: 1 }], lyric: '나 를 이 끄' },
            { chords: ['G'], notes: [{ p: 'G4', d: 3 }], lyric: '소 서' }
          ]
        }
      ]
    },

    // ==================== 추가 주요 새찬송가 12곡 (총 22곡 찬송가) ====================
    hymnChordSong(1, '만복의 근원 하나님', 'Doxology', 'G', 82, '4/4', [
      ['A', '송영 전반', 'G D/F# | Em Bm | C G/B | Am7 D'],
      ['B', '송영 후반 (아멘)', 'G D | Em C | G/D D7 | G']
    ]),
    hymnChordSong(9, '하늘에 가득 찬 영광의 하나님', 'Holy, Holy, Holy', 'D', 88, '4/4', [
      ['A', '1절 전반', 'D Bm | A D | G D | A7 D'],
      ['B', '1절 후반', 'D Bm | F#m7 Bm | G A7 | D']
    ]),
    hymnChordSong(21, '다 찬양하여라', 'Praise to the Lord', 'F', 102, '3/4', [
      ['A', '절 전반', 'F C | Dm Am | Bb F/A | Gm7 C7'],
      ['B', '절 후반', 'F Dm | Bb C7 | F/C C7 | F']
    ]),
    hymnChordSong(31, '찬양하라 복되신 구세주 예수', 'Praise Him! Praise Him!', 'G', 108, '6/8', [
      ['A', '절', 'G | C G | G Em | A7 D7'],
      ['B', '후렴', 'G C | G/D D7 | G C | G/D D7 G']
    ]),
    hymnChordSong(88, '내 진정 사모하는', 'Lily of the Valley', 'F', 98, '4/4', [
      ['A', '절', 'F | Bb F | F Dm | G7 C7'],
      ['B', '후렴', 'F Bb | F Dm | Gm7 C7 | F']
    ]),
    hymnChordSong(94, '주 예수보다 더 귀한 것은 없네', "I'd Rather Have Jesus", 'C', 74, '3/4', [
      ['A', '절', 'C F | C Am | Dm7 G7 | C'],
      ['B', '후렴', 'G7 C | F Dm | C/G G7 | C']
    ]),
    hymnChordSong(150, '갈보리산 위에', 'The Old Rugged Cross', 'Bb', 76, '6/8', [
      ['A', '절', 'Bb | Eb | F7 | Bb'],
      ['B', '후렴 (최후 승리를 얻기까지)', 'F7 | Bb | Eb | Bb/F F7 Bb']
    ]),
    hymnChordSong(254, '내 주의 보혈은', 'I Hear Thy Welcome Voice', 'Eb', 78, '3/4', [
      ['A', '절', 'Eb | Ab Eb | Eb Cm | F7 Bb7'],
      ['B', '후렴 (내가 주께로 지금 가오니)', 'Eb Ab | Eb Cm | Fm7 Bb7 | Eb']
    ]),
    hymnChordSong(301, '지금까지 지내온 것', 'Through All the Changing Scenes', 'D', 82, '3/4', [
      ['A', '전반', 'D G | D A7 | Bm Em | A7 D'],
      ['B', '후반', 'D G | F#m Bm | Em7 A7 | D']
    ]),
    hymnChordSong(304, '그 크신 하나님의 사랑', 'The Love of God', 'D', 80, '3/4', [
      ['A', '절', 'D | G D | Bm E7 | A7'],
      ['B', '후렴 (하나님 크신 사랑은)', 'G | D Bm | Em7 A7 | D']
    ]),
    hymnChordSong(369, '죄짐 맡은 우리 구주', 'What a Friend We Have in Jesus', 'F', 88, '4/4', [
      ['A', '전반', 'F | Bb F | F Dm | Gm7 C7'],
      ['B', '후반', 'F | Bb F | Bb F/C | C7 F']
    ]),
    hymnChordSong(413, '내 평생에 가는 길', 'It Is Well with My Soul', 'C', 74, '4/4', [
      ['A', '절', 'C G/B | Am7 G | F Dm7 | G7 C'],
      ['B', '후렴 (내 영혼 평안해)', 'C | G7 | C F | C/G G7 C']
    ]),

    // ==================== 대표 한국 CCM · 워십 40곡 ====================
    ccmSong('ccm-markers-grace', '주 은혜임을', '마커스워십', 'D', 68, '4/4', 'A B A B C B', [
      ['A', 'Verse (잔잔한 피아노)', 'D A/C#::1마디 피아노 | Bm7 D/A::2마디 부드럽게 | G D/F#::3마디 패드 | Em7 A7sus4::4마디 연결'],
      ['B', 'Chorus (후렴 · 다이나믹 UP)', 'D F#m7::후렴 1 | Bm7 D/A::후렴 2 | G D/F#::후렴 3 | Em7 A::후렴 4'],
      ['C', 'Bridge (브릿지 · 고조)', 'G A/G::브릿지 1 | F#m7 Bm7::브릿지 2 | Em7 D/F#::브릿지 3 | G A7sus4::후렴 전환'],
      ['D', 'Outro / Tag', 'G D/F#::점점 잔잔 | Em7 A7sus4::리타르단도 | Dadd9::여운 | D::종지']
    ]),
    ccmSong('ccm-son-eunhye', '은혜', '손경민', 'G', 70, '4/4', 'A B A B C B', [
      ['A', 'Verse (1·2절)', 'G D/F#::1마디 따뜻하게 | Em7 G/D::2마디 | C G/B::3마디 | Am7 D7sus4::4마디'],
      ['B', 'Chorus (모든 것이 은혜)', 'G B7::후렴 1 | Em7 G7/D::후렴 2 | C G/B::후렴 3 | Am7 D7::후렴 4'],
      ['C', 'Bridge (클라이맥스)', 'C D/C::브릿지 1 | Bm7 Em7::브릿지 2 | Am7 D7::브릿지 3 | G D7sus4::후렴 반복']
    ]),
    ccmSong('ccm-jus-flowers', '꽃들도', '제이어스 (J-US)', 'G', 82, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'Cadd9 D/C::1마디 서정적 | Bm7 Em7::2마디 | Am7 D7sus4::3마디 | G G7::4마디'],
      ['B', 'Chorus (후렴)', 'C D::후렴 1 | Bm7 Em7::후렴 2 | Am7 D7::후렴 3 | G G/B::후렴 4'],
      ['C', 'Bridge', 'C G/B::브릿지 1 | Am7 D::브릿지 2 | Bm7 Em7::브릿지 3 | Am7 D7sus4::후렴 연결']
    ]),
    ccmSong('ccm-markers-calling', '부르신 곳에서', '마커스워십', 'A', 74, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'A E/G#::1마디 | F#m7 A/E::2마디 | D A/C#::3마디 | Bm7 E7sus4::4마디'],
      ['B', 'Chorus (후렴)', 'A C#m7::후렴 1 | F#m7 A/E::후렴 2 | D E/D::후렴 3 | C#m7 F#m7::후렴 4'],
      ['C', 'Bridge (결단 고백)', 'D E/D::브릿지 1 | C#m7 F#m7::브릿지 2 | Bm7 A/C#::브릿지 3 | D E7sus4::후렴 연결']
    ]),
    ccmSong('ccm-welove-time', '시간을 뚫고', '위러브 (WELOVE)', 'D', 112, '4/4', 'A B A B C B', [
      ['A', 'Verse (모던 워십)', 'D G/D::1마디 | Bm7 A::2마디 | G D/F#::3마디 | Em7 Asus4::4마디'],
      ['B', 'Chorus (풀밴드)', 'G A::후렴 1 | Bm7 D/F#::후렴 2 | G A::후렴 3 | D::후렴 4'],
      ['C', 'Bridge (빌드업)', 'G D/F#::브릿지 1 | Em7 A::브릿지 2 | Bm7 A/C#::브릿지 3 | G A::폭발']
    ]),
    ccmSong('ccm-markers-heart', '주님 마음 내게 주소서', '마커스워십', 'G', 120, '4/4', 'A B A B C B', [
      ['A', 'Verse (업템포)', 'G D/F#::1마디 | Em7 D::2마디 | C G/B::3마디 | Am7 D::4마디'],
      ['B', 'Chorus', 'G C::후렴 1 | D Em7::후렴 2 | C G/B::후렴 3 | Am7 D7::후렴 4'],
      ['C', 'Bridge', 'C D/C::브릿지 1 | Bm7 Em7::브릿지 2 | Am7 G/B::브릿지 3 | C D::후렴 점프']
    ]),
    ccmSong('ccm-markers-onlyjesus', '오직 예수뿐이네', '마커스워십', 'E', 68, '4/4', 'A B A B C B', [
      ['A', 'Verse (기도 고백)', 'E B/D#::1마디 | C#m7 E/B::2마디 | A E/G#::3마디 | F#m7 B7sus4::4마디'],
      ['B', 'Chorus', 'E G#m7::후렴 1 | C#m7 E/B::후렴 2 | A B/A::후렴 3 | G#m7 C#m7::후렴 4'],
      ['C', 'Bridge', 'A B/A::브릿지 1 | G#m7 C#m7::브릿지 2 | F#m7 E/G#::브릿지 3 | A B7sus4::후렴 연결']
    ]),
    ccmSong('ccm-anointing-presence', '주님의 임재 앞에서', '어노인팅', 'A', 72, '4/4', 'A B A B', [
      ['A', 'Verse', 'A D/A::1마디 | E/A A::2마디 | F#m7 Bm7::3마디 | E7sus4 E7::4마디'],
      ['B', 'Chorus', 'D E/D::후렴 1 | C#m7 F#m7::후렴 2 | Bm7 E7::후렴 3 | A A7::후렴 4']
    ]),
    ccmSong('ccm-jus-return', '여호와께 돌아가자', '제이어스 (J-US)', 'D', 76, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'Bm7 G::1마디 | D A/C#::2마디 | Bm7 G::3마디 | Em7 A7sus4::4마디'],
      ['B', 'Chorus', 'G A/G::후렴 1 | F#m7 Bm7::후렴 2 | Em7 A::후렴 3 | D D7/F#::후렴 4'],
      ['C', 'Bridge', 'G D/F#::브릿지 1 | Em7 A::브릿지 2 | Bm7 A/C#::브릿지 3 | G Asus4::후렴으로']
    ]),
    ccmSong('ccm-waymaker', 'Way Maker (길을 만드시는 분)', '워십 CCM', 'E', 68, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'A2::1마디 | E::2마디 | B::3마디 | C#m7::4마디'],
      ['B', 'Chorus (Way Maker)', 'A2::후렴 1 | E::후렴 2 | B::후렴 3 | C#m7::후렴 4'],
      ['C', 'Bridge (멈추지 않으시네)', 'A2::브릿지 1 | E::브릿지 2 | B::브릿지 3 | C#m7::브릿지 4']
    ]),
    ccmSong('ccm-anointing-wholeheart', '온 맘 다해', '어노인팅', 'G', 74, '4/4', 'A B A B', [
      ['A', 'Verse', 'G D/F#::1마디 | Em7 Bm7::2마디 | C G/B::3마디 | Am7 D7sus4::4마디'],
      ['B', 'Chorus', 'G D/F#::후렴 1 | Em7 G/D::후렴 2 | C D/C::후렴 3 | Bm7 Em7::후렴 4']
    ]),
    ccmSong('ccm-lord-i-lift', '주의 이름 높이며', '경배와 찬양', 'G', 116, '4/4', 'A B A B', [
      ['A', 'Verse (경쾌한 오프닝)', 'G C::1마디 | D C::2마디 | G C::3마디 | D C::4마디'],
      ['B', 'Chorus (하늘에서 이 땅에)', 'G C::후렴 1 | D C::후렴 2 | G C::후렴 3 | D G::후렴 4']
    ]),
    ccmSong('ccm-knows-my-name', '내 이름 아시죠', '워십 CCM', 'D', 72, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'D A/C#::1마디 | Bm7 F#m7::2마디 | G D/F#::3마디 | Em7 A7sus4::4마디'],
      ['B', 'Chorus', 'D G/B::후렴 1 | A D::후렴 2 | G D/F#::후렴 3 | Em7 A7::후렴 4'],
      ['C', 'Bridge', 'G A/G::브릿지 1 | F#m7 Bm7::브릿지 2 | Em7 A::브릿지 3 | D::브릿지 4']
    ]),
    ccmSong('ccm-anointing-thanks', '감사함으로', '어노인팅', 'C', 118, '4/4', 'A B A B C B', [
      ['A', 'Verse (기쁨의 찬양)', 'C G/B::1마디 | Am7 C/G::2마디 | F C/E::3마디 | Dm7 G7sus4::4마디'],
      ['B', 'Chorus', 'C Em7::후렴 1 | Am7 C/G::후렴 2 | F G/F::후렴 3 | Em7 Am7::후렴 4'],
      ['C', 'Bridge', 'F G::브릿지 1 | Em7 Am7::브릿지 2 | Dm7 G7::브릿지 3 | C::브릿지 4']
    ]),
    // --- 추가 대표 CCM 26곡 ---
    ccmSong('ccm-markers-happy', '기뻐하며 왕께 노래 부르리', '마커스워십', 'G', 124, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'G C/G::1마디 | D/G G::2마디 | Em7 C::3마디 | Am7 D7sus4::4마디'],
      ['B', 'Chorus', 'G D/F#::후렴 1 | Em7 D::후렴 2 | C G/B::후렴 3 | Am7 D::후렴 4'],
      ['C', 'Bridge', 'C D::브릿지 1 | Bm7 Em7::브릿지 2 | Am7 D::브릿지 3 | G::브릿지 4']
    ]),
    ccmSong('ccm-markers-always', '예수 늘 함께 하시네', '마커스워십', 'E', 66, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'E B/D#::1마디 | C#m7 E/B::2마디 | A E/G#::3마디 | F#m7 B7sus4::4마디'],
      ['B', 'Chorus', 'A B/A::후렴 1 | G#m7 C#m7::후렴 2 | F#m7 B7::후렴 3 | E E7::후렴 4'],
      ['C', 'Bridge', 'A B::브릿지 1 | C#m7 B/D#::브릿지 2 | E A::브릿지 3 | F#m7 B7sus4::후렴 연결']
    ]),
    ccmSong('ccm-markers-thatlove', '그 사랑', '마커스워십', 'G', 70, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'G D/F#::1마디 | Em7 G/D::2마디 | C G/B::3마디 | Am7 D7sus4::4마디'],
      ['B', 'Chorus', 'C D/C::후렴 1 | Bm7 Em7::후렴 2 | Am7 D7::후렴 3 | G G7::후렴 4'],
      ['C', 'Bridge', 'C G/B::브릿지 1 | Am7 D::브릿지 2 | Bm7 Em7::브릿지 3 | Am7 D7sus4::후렴']
    ]),
    ccmSong('ccm-markers-mountain', '주님은 산 같아서', '마커스워십', 'G', 74, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'G C/G::1마디 | D/F# G::2마디 | Em7 Bm7::3마디 | C D7sus4::4마디'],
      ['B', 'Chorus', 'G D/F#::후렴 1 | Em7 Bm7::후렴 2 | C G/B::후렴 3 | Am7 D7::후렴 4'],
      ['C', 'Bridge', 'C D/C::브릿지 1 | Bm7 Em7::브릿지 2 | Am7 G/B::브릿지 3 | C D7sus4::후렴']
    ]),
    ccmSong('ccm-markers-working', '주가 일하시네', '김브라이언 / 마커스', 'G', 76, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'G D/F#::1마디 | Em7 C::2마디 | G D/F#::3마디 | Am7 D7sus4::4마디'],
      ['B', 'Chorus', 'C D/C::후렴 1 | Bm7 Em7::후렴 2 | Am7 D7::후렴 3 | G G7::후렴 4'],
      ['C', 'Bridge', 'C D::브릿지 1 | Em7 D/F#::브릿지 2 | G C::브릿지 3 | Am7 D7sus4::후렴']
    ]),
    ccmSong('ccm-hiswill-wilderness', '광야를 지나며', '히즈윌 (HisWill)', 'Bb', 68, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'Bb F/A::1마디 | Gm7 Bb/F::2마디 | Eb Bb/D::3마디 | Cm7 F7sus4::4마디'],
      ['B', 'Chorus', 'Eb F/Eb::후렴 1 | Dm7 Gm7::후렴 2 | Cm7 F7::후렴 3 | Bb Bb7::후렴 4'],
      ['C', 'Bridge', 'Eb F::브릿지 1 | Dm7 Gm7::브릿지 2 | Cm7 Bb/D::브릿지 3 | Eb F7sus4::후렴']
    ]),
    ccmSong('ccm-jus-gaze', '시선', '예수전도단 / 김명선', 'C', 70, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'C G/B::1마디 | Am7 C/G::2마디 | F C/E::3마디 | Dm7 G7sus4::4마디'],
      ['B', 'Chorus (모든 시선을 주님께)', 'F G/F::후렴 1 | Em7 Am7::후렴 2 | Dm7 G7::후렴 3 | C C7::후렴 4'],
      ['C', 'Bridge', 'F G::브릿지 1 | Em7 Am7::브릿지 2 | Dm7 C/E::브릿지 3 | F G7sus4::후렴']
    ]),
    ccmSong('ccm-jus-asiam', '내 모습 이대로', '제이어스 (J-US)', 'A', 72, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'A E/G#::1마디 | F#m7 A/E::2마디 | D A/C#::3마디 | Bm7 E7sus4::4마디'],
      ['B', 'Chorus', 'D E/D::후렴 1 | C#m7 F#m7::후렴 2 | Bm7 E7::후렴 3 | A A7::후렴 4'],
      ['C', 'Bridge', 'D E::브릿지 1 | F#m7 E/G#::브릿지 2 | A D::브릿지 3 | Bm7 E7sus4::후렴']
    ]),
    ccmSong('ccm-jus-loveneverfails', '가장 높은 곳에서 (Love Never Fails)', '제이어스 (J-US)', 'C', 74, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'C F/C::1마디 | G/B C::2마디 | Am7 F::3마디 | Dm7 G7sus4::4마디'],
      ['B', 'Chorus', 'C G/B::후렴 1 | Am7 F::후렴 2 | C/E F::후렴 3 | Dm7 G::후렴 4'],
      ['C', 'Bridge', 'F G::브릿지 1 | Am7 G/B::브릿지 2 | C F::브릿지 3 | Dm7 G7sus4::후렴']
    ]),
    ccmSong('ccm-anointing-blood', '예수 피를 힘입어', '어노인팅', 'E', 78, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'E B/D#::1마디 | C#m7 A::2마디 | E/G# A::3마디 | F#m7 B7sus4::4마디'],
      ['B', 'Chorus', 'E B/D#::후렴 1 | C#m7 G#m7::후렴 2 | A E/G#::후렴 3 | F#m7 B::후렴 4'],
      ['C', 'Bridge', 'A B::브릿지 1 | C#m7 B/D#::브릿지 2 | A B::브릿지 3 | E::브릿지 4']
    ]),
    ccmSong('ccm-anointing-worshipper', '나는 예배자입니다', '어노인팅', 'G', 76, '4/4', 'A B A B', [
      ['A', 'Verse', 'G D/F#::1마디 | Em7 G/D::2마디 | C G/B::3마디 | Am7 D7sus4::4마디'],
      ['B', 'Chorus', 'C D/C::후렴 1 | Bm7 Em7::후렴 2 | Am7 D7::후렴 3 | G::후렴 4']
    ]),
    ccmSong('ccm-anointing-fullheart', '내 마음을 가득 채운', '어노인팅', 'A', 76, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'A D/A::1마디 | E/A A::2마디 | F#m7 D::3마디 | Bm7 E7sus4::4마디'],
      ['B', 'Chorus', 'A E/G#::후렴 1 | F#m7 C#m7::후렴 2 | D A/C#::후렴 3 | Bm7 E7::후렴 4'],
      ['C', 'Bridge', 'D E/D::브릿지 1 | C#m7 F#m7::브릿지 2 | Bm7 E7::브릿지 3 | A::브릿지 4']
    ]),
    ccmSong('ccm-anointing-holyspirit', '성령이 오셨네', '어노인팅 / 김도현', 'G', 74, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'G D/F#::1마디 | Em7 Bm7::2마디 | C G/B::3마디 | Am7 D7sus4::4마디'],
      ['B', 'Chorus (성령이 오셨네)', 'G B7::후렴 1 | Em7 G/D::후렴 2 | C D/C::후렴 3 | Bm7 Em7::후렴 4'],
      ['C', 'Bridge', 'Am7 D7::브릿지 1 | Bm7 Em7::브릿지 2 | Am7 D7::브릿지 3 | G::종지']
    ]),
    ccmSong('ccm-anointing-ourking', '예수 우리 왕이여', '어노인팅', 'D', 72, '4/4', 'A B A B', [
      ['A', 'Verse', 'D A/C#::1마디 | Bm7 D/A::2마디 | G D/F#::3마디 | Em7 A7sus4::4마디'],
      ['B', 'Chorus', 'G A/G::후렴 1 | F#m7 Bm7::후렴 2 | Em7 A7::후렴 3 | D::후렴 4']
    ]),
    ccmSong('ccm-ywam-fatherheart', '하나님 아버지의 마음', '예수전도단', 'G', 70, '4/4', 'A B A B', [
      ['A', 'Verse', 'G D/F#::1마디 | Em7 G/D::2마디 | C G/B::3마디 | Am7 D7sus4::4마디'],
      ['B', 'Chorus', 'G D/F#::후렴 1 | Em7 Bm7::후렴 2 | C D7::후렴 3 | G::후렴 4']
    ]),
    ccmSong('ccm-ywam-hope', '예수 열방의 소망', '예수전도단', 'E', 80, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'E B/D#::1마디 | C#m7 A::2마디 | E B::3마디 | A B7sus4::4마디'],
      ['B', 'Chorus', 'E A::후렴 1 | B C#m7::후렴 2 | A E/G#::후렴 3 | F#m7 B::후렴 4'],
      ['C', 'Bridge', 'A B/A::브릿지 1 | G#m7 C#m7::브릿지 2 | F#m7 B::브릿지 3 | E::브릿지 4']
    ]),
    ccmSong('ccm-ywam-heaven', '하늘 위에 주님 밖에', '예수전도단', 'A', 76, '4/4', 'A B A B', [
      ['A', 'Verse', 'A E/G#::1마디 | F#m7 C#m7::2마디 | D A/C#::3마디 | Bm7 E7sus4::4마디'],
      ['B', 'Chorus', 'D E/D::후렴 1 | C#m7 F#m7::후렴 2 | Bm7 E7::후렴 3 | A::후렴 4']
    ]),
    ccmSong('ccm-ywam-untilcome', '주님 다시 오실 때까지', '고형원 / 예수전도단', 'E', 70, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'E B/D#::1마디 | C#m7 E/B::2마디 | A E/G#::3마디 | F#m7 B7sus4::4마디'],
      ['B', 'Chorus', 'E G#m7::후렴 1 | C#m7 E/B::후렴 2 | A B/A::후렴 3 | G#m7 C#m7::후렴 4'],
      ['C', 'Bridge', 'F#m7 B7::브릿지 1 | G#m7 C#m7::브릿지 2 | F#m7 B7::브릿지 3 | E::종지']
    ]),
    ccmSong('ccm-power-blood', '주의 보혈 능력있도다', '찬양팀 워십', 'G', 112, '4/4', 'A B A B', [
      ['A', 'Verse', 'G C::1마디 | D7 G::2마디 | G C::3마디 | D7 G::4마디'],
      ['B', 'Chorus (주의 보혈)', 'G C::후렴 1 | D7 G::후렴 2 | G C::후렴 3 | G/D D7 G::후렴 4']
    ]),
    ccmSong('ccm-good-god', '좋으신 하나님', '경배와 찬양', 'F', 88, '4/4', 'A B A B', [
      ['A', 'Verse', 'F C/E::1마디 | Dm7 F/C::2마디 | Bb F/A::3마디 | Gm7 C7sus4::4마디'],
      ['B', 'Chorus', 'Bb C/Bb::후렴 1 | Am7 Dm7::후렴 2 | Gm7 C7::후렴 3 | F::후렴 4']
    ]),
    ccmSong('ccm-shout-lord', '내 구주 예수님 (Shout to the Lord)', '힐송 / 다윗의장막', 'A', 74, '4/4', 'A B A B', [
      ['A', 'Verse', 'A E::1마디 | F#m7 E D::2마디 | A/C# D::3마디 | A/E F#m7 G D/F# E::4마디'],
      ['B', 'Chorus (온 땅이여 주님께)', 'A F#m7::후렴 1 | D E::후렴 2 | A F#m7::후렴 3 | D E::후렴 4']
    ]),
    ccmSong('ccm-above-all', '모든 능력과 모든 권세 (Above All)', '워십 CCM', 'A', 72, '4/4', 'A B A B', [
      ['A', 'Verse', 'A/C# D::1마디 | E A::2마디 | A/C# D::3마디 | E A::4마디'],
      ['B', 'Chorus (십자가 고통 당하사)', 'A Bm7::후렴 1 | E/G# A::후렴 2 | A Bm7::후렴 3 | E A::후렴 4']
    ]),
    ccmSong('ccm-welove-empathy', '공감하시네', '위러브 (WELOVE)', 'C', 74, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'C G/B::1마디 | Am7 F::2마디 | C/E F::3마디 | Dm7 G7sus4::4마디'],
      ['B', 'Chorus', 'F G/F::후렴 1 | Em7 Am7::후렴 2 | Dm7 G7::후렴 3 | C C7::후렴 4'],
      ['C', 'Bridge', 'F G::브릿지 1 | Am7 G/B::브릿지 2 | F G::브릿지 3 | C::브릿지 4']
    ]),
    ccmSong('ccm-welove-love', '낮은 곳으로', '위러브 (WELOVE)', 'D', 72, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'D A/C#::1마디 | Bm7 G::2마디 | D/F# G::3마디 | Em7 A7sus4::4마디'],
      ['B', 'Chorus', 'G A/G::후렴 1 | F#m7 Bm7::후렴 2 | Em7 A7::후렴 3 | D D7::후렴 4'],
      ['C', 'Bridge', 'G A::브릿지 1 | Bm7 A/C#::브릿지 2 | G A::브릿지 3 | D::브릿지 4']
    ]),
    ccmSong('ccm-isaiah6tyone-name', '주님의 이름을 부르는 자', '아이자야씩스티원', 'G', 122, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'G C::1마디 | Em7 D::2마디 | G C::3마디 | Em7 D::4마디'],
      ['B', 'Chorus', 'C G::후렴 1 | D Em7::후렴 2 | C G::후렴 3 | D::후렴 4'],
      ['C', 'Bridge', 'C D::브릿지 1 | Em7 G/B::브릿지 2 | C D::브릿지 3 | G::브릿지 4']
    ]),
    ccmSong('ccm-son-happy', '행복', '손경민 / 하니', 'C', 76, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'C G/B::1마디 | Am7 C/G::2마디 | F C/E::3마디 | Dm7 G7sus4::4마디'],
      ['B', 'Chorus (이것이 행복이라오)', 'C E7::후렴 1 | Am7 C7/G::후렴 2 | F C/E::후렴 3 | Dm7 G7::후렴 4'],
      ['C', 'Bridge', 'F G/F::브릿지 1 | Em7 Am7::브릿지 2 | Dm7 G7::브릿지 3 | C::종지']
    ]),

    // ==================== 대폭 확충 찬송가 14곡 + 대표 한국 CCM 34곡 (총 110곡!) ====================
    hymnChordSong(151, '만왕의 왕 내 주께서', 'Alas! And Did My Savior Bleed', 'D', 84, '4/4', [
      ['A', '절', 'D G | D A7 | D Bm | Em7 A7'],
      ['B', '후렴 (십자가 십자가)', 'D | G D | G D/A | A7 D']
    ]),
    hymnChordSong(212, '겸손히 주를 섬길 때', 'O Master, Let Me Walk with Thee', 'D', 82, '3/4', [
      ['A', '전반', 'D A/C# | Bm D/A | G D/F# | Em7 A7'],
      ['B', '후반', 'D G | F#m Bm | Em7 A7 | D']
    ]),
    hymnChordSong(273, '나 주를 멀리 떠났다', "I've Wandered Far Away from God", 'G', 76, '3/4', [
      ['A', '절', 'G | C G | Em A7 | D7'],
      ['B', '후렴 (주 예수여 이제 옵니다)', 'G C | G Em | Am7 D7 | G']
    ]),
    hymnChordSong(338, '내 주를 가까이 하게 함은', 'Nearer, My God, to Thee', 'F', 74, '4/4', [
      ['A', '전반', 'F Bb | F C7 | F Bb | F/C C7 F'],
      ['B', '후반', 'F Bb | Dm C7 | F Bb | F/C C7 F']
    ]),
    hymnChordSong(348, '마귀들과 싸울지라', 'Stand Up, Stand Up for Jesus', 'Bb', 108, '4/4', [
      ['A', '절', 'Bb Eb | Bb F7 | Bb Eb | F7 Bb'],
      ['B', '후렴 (영광 영광 할렐루야)', 'Bb Eb | Bb Gm | Cm7 F7 | Bb']
    ]),
    hymnChordSong(357, '주 믿는 사람 일어나', 'Faith Is the Victory', 'F', 106, '6/8', [
      ['A', '절', 'F Bb | F C7 | F Dm | G7 C7'],
      ['B', '후렴 (믿음이 이기네)', 'F | Bb F | Gm7 C7 | F']
    ]),
    hymnChordSong(420, '너 성결키 위해', 'Take Time to Be Holy', 'F', 80, '6/8', [
      ['A', '전반', 'F | C7 F | Bb F | G7 C7'],
      ['B', '후반', 'F | Bb F | C7 | F']
    ]),
    hymnChordSong(438, '내 영혼이 은총 입어', 'Since Christ My Soul from Sin Set Free', 'G', 92, '3/4', [
      ['A', '절', 'G | C G | G Em | A7 D7'],
      ['B', '후렴 (할렐루야 찬양하세)', 'G C | G Em | Am7 D7 | G']
    ]),
    hymnChordSong(455, '주님의 마음을 본받는 자', 'More Like the Master', 'F', 82, '4/4', [
      ['A', '절', 'F Bb | F C7 | Dm Gm7 | C7'],
      ['B', '후렴 (내 맘에 주님을 본받아)', 'F Bb | F Dm | Gm7 C7 | F']
    ]),
    hymnChordSong(488, '이 몸의 소망 무엔가', 'My Hope Is Built on Nothing Less', 'F', 90, '3/4', [
      ['A', '절', 'F C7 | F Bb | F Dm | C7 F'],
      ['B', '후렴 (주는 반석이시니)', 'F | Bb | F/C C7 | F']
    ]),
    hymnChordSong(502, '빛의 사자들이여', 'Heralds of Light', 'Bb', 112, '4/4', [
      ['A', '절', 'Bb | Eb Bb | Gm Cm7 | F7'],
      ['B', '후렴 (주님 부탁하신 말씀)', 'Bb Eb | Bb Gm | Cm7 F7 | Bb']
    ]),
    hymnChordSong(540, '주의 음성을 내가 들으니', 'I Am Thine, O Lord', 'G', 82, '4/4', [
      ['A', '절', 'G C | G D7 | G Em | A7 D7'],
      ['B', '후렴 (주여 나를 이끄소서)', 'G C | G Em | Am7 D7 | G']
    ]),
    hymnChordSong(563, '예수 사랑하심은', 'Jesus Loves Me', 'D', 96, '4/4', [
      ['A', '절', 'D | G D | D Bm | Em7 A7'],
      ['B', '후렴 (날 사랑하심)', 'D G | D A7 | D G | D/A A7 D']
    ]),
    hymnChordSong(585, '내 주는 강한 성이요', 'A Mighty Fortress Is Our God', 'C', 94, '4/4', [
      ['A', '전반', 'C G/B | Am G | F C/E | Dm7 G7 C'],
      ['B', '후반', 'C F | G Am | Dm7 G7 | C']
    ]),

    // --- 추가 대표 CCM 34곡 ---
    ccmSong('ccm-god-grace-park', '하나님의 은혜', '신상우 / 조은아', 'D', 70, '4/4', 'A B A B', [
      ['A', 'Verse (나를 지으신 이가 하나님)', 'D A/C# | Bm7 D/A | G D/F# | Em7 A7sus4'],
      ['B', 'Chorus (나의 나 된 것은)', 'G A/G | F#m7 Bm7 | Em7 A7 | D']
    ]),
    ccmSong('ccm-lord-only-look', '주만 바라볼찌라', '경배와 찬양', 'G', 72, '4/4', 'A B A B', [
      ['A', 'Verse (하나님의 사랑을 사모하는 자)', 'G D/F# | Em7 Bm7 | C G/B | Am7 D7sus4'],
      ['B', 'Chorus (주만 바라볼찌라)', 'C D/C | Bm7 Em7 | Am7 D7 | G']
    ]),
    ccmSong('ccm-expectation', '기대 (주 안에 우린 하나)', '소리엘 / 워십', 'G', 76, '4/4', 'A B A B', [
      ['A', 'Verse', 'G D/F# | Em7 G/D | C G/B | Am7 D7sus4'],
      ['B', 'Chorus', 'G B7 | Em7 G/D | C D7 | G']
    ]),
    ccmSong('ccm-markers-wayoflife', '주가 보이신 생명의 길', '마커스워십', 'E', 76, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'E B/D# | C#m7 E/B | A E/G# | F#m7 B7sus4'],
      ['B', 'Chorus', 'E G#m7 | C#m7 E/B | A B/A | G#m7 C#m7'],
      ['C', 'Bridge', 'A B | G#m7 C#m7 | F#m7 B7 | E']
    ]),
    ccmSong('ccm-markers-healer', '예수 나의 치료자', '마커스워십', 'G', 72, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'G D/F# | Em7 G/D | C G/B | Am7 D7sus4'],
      ['B', 'Chorus', 'G C | D Em7 | C G/B | Am7 D7'],
      ['C', 'Bridge', 'C D/C | Bm7 Em7 | Am7 D7 | G']
    ]),
    ccmSong('ccm-markers-safe', '내 영혼은 안전합니다', '어노인팅 / 마커스', 'G', 70, '4/4', 'A B A B', [
      ['A', 'Verse', 'G C/G | D/F# G | Em7 Bm7 | C D7sus4'],
      ['B', 'Chorus', 'C D/C | Bm7 Em7 | Am7 D7 | G']
    ]),
    ccmSong('ccm-markers-saintsong', '성도의 노래', '마커스워십', 'D', 74, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'D A/C# | Bm7 G | D/F# G | Em7 A7sus4'],
      ['B', 'Chorus', 'G A/G | F#m7 Bm7 | Em7 A7 | D D7'],
      ['C', 'Bridge', 'G A | Bm7 A/C# | G A | D']
    ]),
    ccmSong('ccm-markers-breathe', '주 사랑이 나를 숨쉬게 해', '마커스워십', 'E', 116, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'E A | B E | C#m7 A | B'],
      ['B', 'Chorus', 'E B/D# | C#m7 A | E B | E'],
      ['C', 'Bridge', 'A B | C#m7 B/D# | A B | E']
    ]),
    ccmSong('ccm-markers-plan', '날 향한 계획', '마커스워십', 'A', 74, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'A E/G# | F#m7 A/E | D A/C# | Bm7 E7sus4'],
      ['B', 'Chorus', 'D E/D | C#m7 F#m7 | Bm7 E7 | A A7'],
      ['C', 'Bridge', 'D E | C#m7 F#m7 | Bm7 E7sus4 | A']
    ]),
    ccmSong('ccm-markers-kingdom', '주의 나라가 임할 때', '마커스워십', 'G', 120, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'G C | Em7 D | G C | Em7 D'],
      ['B', 'Chorus', 'G D/F# | Em7 C | G D | C'],
      ['C', 'Bridge', 'C D | Em7 D/F# | G C | D']
    ]),
    ccmSong('ccm-markers-shine', '주의 사랑 비추소서', '마커스워십', 'G', 76, '4/4', 'A B A B', [
      ['A', 'Verse', 'G D/F# | Em7 Bm7 | C G/B | Am7 D7sus4'],
      ['B', 'Chorus', 'C D/C | Bm7 Em7 | Am7 D7 | G']
    ]),
    ccmSong('ccm-anointing-reason', '그가 오신 이유', '마커스 / 어노인팅', 'E', 70, '4/4', 'A B A B C B', [
      ['A', 'Verse', 'E B/D# | C#m7 E/B | A E/G# | F#m7 B7sus4'],
      ['B', 'Chorus', 'A B/A | G#m7 C#m7 | F#m7 B7 | E E7'],
      ['C', 'Bridge', 'A B | C#m7 B/D# | F#m7 B7 | E']
    ]),
    ccmSong('ccm-jacob-blessing', '야곱의 축복', '소리엘', 'G', 78, '4/4', 'A B A B', [
      ['A', 'Verse (너는 담장 너머로 뻗은 나무)', 'G D/F# | Em7 Bm7 | C G/B | Am7 D7'],
      ['B', 'Chorus (하나님의 꿈이)', 'C D/C | Bm7 Em7 | Am7 D7 | G']
    ]),
    ccmSong('ccm-born-to-be-loved', '당신은 사랑받기 위해 태어난 사람', '이민섭', 'D', 82, '4/4', 'A B A B', [
      ['A', 'Verse', 'D A/C# | Bm7 F#m7 | G D/F# | Em7 A7'],
      ['B', 'Chorus', 'D A/C# | Bm7 D/A | G A7 | D']
    ]),
    ccmSong('ccm-in-your-heart', '이 시간 너의 맘속에', '축복송 CCM', 'G', 76, '4/4', 'A B A B', [
      ['A', 'Verse', 'G D/F# | Em7 G/D | C G/B | Am7 D7'],
      ['B', 'Chorus', 'C D/C | Bm7 Em7 | Am7 D7 | G']
    ]),
    ccmSong('ccm-every-move', '내 모든 삶의 행동 (Every Move I Make)', '워십 CCM', 'G', 124, '4/4', 'A B A B', [
      ['A', 'Verse', 'G C | D C | G C | D C'],
      ['B', 'Chorus (나나나)', 'G C | D C | G C | D G']
    ]),
    ccmSong('ccm-holyspirit-fire', '성령의 불타는 교회', '워십 CCM', 'A', 126, '4/4', 'A B A B', [
      ['A', 'Verse', 'A D | E A | F#m7 D | E'],
      ['B', 'Chorus', 'A D | E F#m7 | D E | A']
    ]),
    ccmSong('ccm-almighty-holy', '거룩하신 전능의 주', '어노인팅 / 워십', 'G', 118, '4/4', 'A B A B', [
      ['A', 'Verse', 'G D/F# | Em7 C | G D | C D'],
      ['B', 'Chorus', 'G C | D Em7 | C D | G']
    ]),
    ccmSong('ccm-like-you', '주님과 같이 (There Is None Like You)', '호산나 인테그리티', 'G', 68, '4/4', 'A B A B', [
      ['A', 'Verse', 'G D/F# | C/E G/D | C G/B | Am7 D7'],
      ['B', 'Chorus', 'G D/F# | C/E G/D | C D7 | G']
    ]),
    ccmSong('ccm-i-worship', '예배합니다 (완전하신 나의 주)', '어노인팅', 'G', 72, '4/4', 'A B A B', [
      ['A', 'Verse', 'G D/F# | Em7 G/D | C G/B | Am7 D7sus4'],
      ['B', 'Chorus (예배합니다)', 'C D/C | Bm7 Em7 | Am7 D7 | G']
    ]),
    ccmSong('ccm-still', '주 품에 품으소서 (Still)', '힐송 / 어노인팅', 'C', 68, '4/4', 'A B A B', [
      ['A', 'Verse', 'C G/B | Am7 F | Dm7 G | C'],
      ['B', 'Chorus (거친 파도 날 향해 와도)', 'F G | C C/E | F G | Am7']
    ]),
    ccmSong('ccm-my-king', '왕이신 나의 하나님', '시편 145 / 워십', 'G', 76, '4/4', 'A B A B', [
      ['A', 'Verse', 'G D/F# | Em7 Bm7 | C G/B | Am7 D7'],
      ['B', 'Chorus (높이 계신 주님께)', 'G C | D Em7 | C D7 | G']
    ]),
    ccmSong('ccm-nothing-compare', '나 무엇과도 주님을', '워십 CCM', 'D', 72, '4/4', 'A B A B', [
      ['A', 'Verse', 'D A/C# | Bm7 F#m7 | G D/F# | Em7 A7'],
      ['B', 'Chorus (주 사랑해요)', 'G A/G | F#m7 Bm7 | Em7 A7 | D']
    ]),
    ccmSong('ccm-great-is-thy-faithfulness', '오 신실하신 주', '새찬송가 393 / 워십', 'D', 74, '3/4', 'A B A B', [
      ['A', 'Verse', 'D G | A7 D | G D/F# | E7 A7'],
      ['B', 'Chorus (오 신실하신 주)', 'A7 D | B7 Em | A7 D | G A7 D']
    ]),
    ccmSong('ccm-almighty-god', '전능하신 나의 주 하나님은', '어노인팅 / 경배와찬양', 'G', 76, '4/4', 'A B A B', [
      ['A', 'Verse', 'G D/F# | Em7 Bm7 | C G/B | Am7 D7'],
      ['B', 'Chorus (나의 주 하나님)', 'C D/C | Bm7 Em7 | Am7 D7 | G']
    ]),
    ccmSong('ccm-my-strength', '나의 힘이 되신 여호와여', '시편 18 / 워십', 'G', 76, '4/4', 'A B A B', [
      ['A', 'Verse', 'G D/F# | Em7 Bm7 | C G/B | Am7 D7'],
      ['B', 'Chorus', 'C D/C | Bm7 Em7 | Am7 D7 | G']
    ]),
    ccmSong('ccm-come-to-you', '주께 가오니 (Power of Your Love)', '힐송 / 워십', 'G', 72, '4/4', 'A B A B', [
      ['A', 'Verse', 'G D/F# | Em7 Bm7 | Em7 C | D7'],
      ['B', 'Chorus (주 날개 아래)', 'C D | G D/F# Em7 | C D | G']
    ]),
    ccmSong('ccm-my-rock', '나의 반석이신 하나님', '어노인팅 / 워십', 'G', 118, '4/4', 'A B A B', [
      ['A', 'Verse', 'G C | D G | Em7 C | D'],
      ['B', 'Chorus', 'G C | D Em7 | C D7 | G']
    ]),
    ccmSong('ccm-barren-land', '이 땅의 황무함을 보소서 (부흥)', '고형원 / 예수전도단', 'D', 72, '4/4', 'A B A B', [
      ['A', 'Verse', 'D A/C# | Bm7 F#m7 | G D/F# | Em7 A7'],
      ['B', 'Chorus (부흥이 있으리라)', 'G A/G | F#m7 Bm7 | Em7 A7 | D']
    ]),
    ccmSong('ccm-thy-lovingkindness', '주의 인자가 생명보다 나으므로', '경배와 찬양', 'D', 86, '4/4', 'A B A B', [
      ['A', 'Verse', 'D | Em7 | A7 | D'],
      ['B', 'Chorus', 'D7 | G | D A7 | D']
    ]),
    ccmSong('ccm-cant-live-without', '주 없이 살 수 없네', '새찬송가 292 / 어노인팅', 'D', 76, '4/4', 'A B A B', [
      ['A', 'Verse', 'D G | D A7 | Bm7 G | Em7 A7'],
      ['B', 'Chorus', 'D G | F#m7 Bm7 | Em7 A7 | D']
    ]),
    ccmSong('ccm-i-love-you-jesus', '사랑합니다 나의 예수님', '경배와 찬양', 'G', 74, '4/4', 'A B A B', [
      ['A', 'Verse', 'G D/F# | Em7 Bm7 | C G/B | Am7 D7'],
      ['B', 'Chorus', 'C D/C | Bm7 Em7 | Am7 D7 | G']
    ]),
    ccmSong('ccm-weak-made-strong', '약할 때 강함 되시네 (You Are My All in All)', '워십 CCM', 'F', 80, '4/4', 'A B A B', [
      ['A', 'Verse', 'F C/E | Dm7 F/C | Bb C | F'],
      ['B', 'Chorus (예수 어린 양)', 'F C/E | Dm7 F/C | Bb C | F']
    ]),
    ccmSong('ccm-great-glory', '주님 큰 영광 받으소서', '어노인팅 / 워십', 'G', 78, '4/4', 'A B A B', [
      ['A', 'Verse', 'G D/F# | Em7 G/D | C G/B | Am7 D7'],
      ['B', 'Chorus', 'C D/C | Bm7 Em7 | Am7 D7 | G']
    ])
  ];

  function createTemplateSongFromOnline(title, artist, key = 'G', bpm = 76) {
    const M = root.LuminaMusicEngine;
    const baseKey = M ? M.normalizeKeyId(key) : 'G';
    const tr = (c) => (M ? M.transposeChord(c, 'C', baseKey) : c);
    return {
      id: 'custom-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      category: 'CCM (검색)',
      title: String(title || '새 찬양').trim(),
      artist: String(artist || '찬양팀').trim(),
      originalKey: baseKey,
      bpm,
      timeSignature: '4/4',
      defaultSongForm: 'A B A B C B',
      hasMelody: false,
      sections: [
        {
          code: 'A',
          label: 'Verse (절)',
          bars: [
            { chords: [tr('C'), tr('G/B')], lyric: '1마디' },
            { chords: [tr('Am7'), tr('C/G')], lyric: '2마디' },
            { chords: [tr('F'), tr('C/E')], lyric: '3마디' },
            { chords: [tr('Dm7'), tr('G7sus4')], lyric: '4마디' }
          ]
        },
        {
          code: 'B',
          label: 'Chorus (후렴)',
          bars: [
            { chords: [tr('C'), tr('Em7')], lyric: '후렴 1' },
            { chords: [tr('Am7'), tr('C/G')], lyric: '후렴 2' },
            { chords: [tr('F'), tr('G/F')], lyric: '후렴 3' },
            { chords: [tr('Em7'), tr('Am7')], lyric: '후렴 4' }
          ]
        },
        {
          code: 'C',
          label: 'Bridge (브릿지)',
          bars: [
            { chords: [tr('F'), tr('G')], lyric: '브릿지 1' },
            { chords: [tr('Em7'), tr('Am7')], lyric: '브릿지 2' },
            { chords: [tr('Dm7'), tr('G7')], lyric: '브릿지 3' },
            { chords: [tr('C')], lyric: '브릿지 4' }
          ]
        }
      ]
    };
  }

  function jsonpFetch(baseUrl, cbParam = 'callback', timeoutMs = 5500) {
    return new Promise((resolve, reject) => {
      if (typeof document === 'undefined') { reject(new Error('No DOM')); return; }
      const cb = '__contiJsonp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
      const sep = baseUrl.includes('?') ? '&' : '?';
      const s = document.createElement('script');
      let done = false;
      const clean = () => {
        try { delete window[cb]; } catch (_) { window[cb] = undefined; }
        if (s.parentNode) s.parentNode.removeChild(s);
      };
      const t = setTimeout(() => { if (!done) { done = true; clean(); reject(new Error('timeout')); } }, timeoutMs);
      window[cb] = (data) => { if (!done) { done = true; clearTimeout(t); clean(); resolve(data); } };
      s.onerror = () => { if (!done) { done = true; clearTimeout(t); clean(); reject(new Error('error')); } };
      s.async = true;
      s.src = baseUrl + sep + cbParam + '=' + cb;
      document.head.appendChild(s);
    });
  }

  function searchLocal(query, category = 'all') {
    const q = String(query || '').trim().toLowerCase();
    const qNoSpace = q.replace(/\s+/g, '');
    return BUILTIN_SONGS.filter((s) => {
      if (category === 'hymn' && s.category !== '찬송가') return false;
      if (category === 'ccm' && s.category !== 'CCM') return false;
      if (!q) return true;
      const hay = `${s.title} ${s.artist} ${s.category} ${s.hymnNo ? s.hymnNo + '장' : ''} ${s.originalKey}`.toLowerCase();
      return hay.includes(q) || hay.replace(/\s+/g, '').includes(qNoSpace);
    });
  }

  async function searchOnlineCCM(query) {
    const q = String(query || '').trim();
    if (!q) return [];
    const hasWorship = /ccm|찬양|워십|찬송|마커스|어노인팅|제이어스|위러브|손경민|예수전도단|히즈윌|아이자야/i.test(q);
    const term = hasWorship ? q : `${q} CCM`;
    try {
      const data = await jsonpFetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=KR&media=music&entity=song&limit=10`
      );
      const seen = new Set();
      return (data && data.results ? data.results : [])
        .filter((r) => {
          const key = `${r.trackName}|${r.artistName}`;
          if (!r.trackName || seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .map((r) => ({
          id: `online-${r.trackId}`,
          isOnlineResult: true,
          category: 'CCM (온라인 검색)',
          title: r.trackName,
          artist: r.artistName || 'CCM',
          originalKey: 'G',
          bpm: 76,
          timeSignature: '4/4',
          defaultSongForm: 'A B A B C B'
        }));
    } catch (_) {
      return [];
    }
  }

  function getExternalSheetLinks(query) {
    const q = String(query || '').trim();
    const encNaver = encodeURIComponent(`${q} 악보 코드`);
    const encGoogle = encodeURIComponent(`${q} 찬양 악보 코드`);
    return {
      naverImages: `https://search.naver.com/search.naver?where=image&query=${encNaver}`,
      googleImages: `https://www.google.com/search?tbm=isch&q=${encGoogle}`,
      naverWeb: `https://search.naver.com/search.naver?query=${encNaver}`
    };
  }

  root.LuminaSongLibrary = {
    BUILTIN_SONGS,
    searchLocal,
    searchOnlineCCM,
    createTemplateSongFromOnline,
    getExternalSheetLinks
  };
})(typeof window !== 'undefined' ? window : globalThis);
