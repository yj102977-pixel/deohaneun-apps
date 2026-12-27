/**
 * LuminaConti Built-in Korean 찬송가 (Full Melody Notes) + 대표 CCM Worship Library
 * + Zero-CORS Online CCM Search (Apple Music KR JSONP)
 */
(function (root) {
  'use strict';

  const BUILTIN_SONGS = [
    // ==================== 새찬송가 (실제 오선지 멜로디 음표 + 가사 + 코드) ====================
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

    // ==================== 대표 CCM · 워십 리드시트 (조표 + 코드진행 + 송폼 A/B/C/D) ====================
    {
      id: 'ccm-markers-grace',
      category: 'CCM',
      title: '주 은혜임을',
      artist: '마커스워십',
      originalKey: 'D',
      bpm: 68,
      timeSignature: '4/4',
      defaultSongForm: 'A B A B C B',
      hasMelody: false,
      sections: [
        {
          code: 'A',
          label: 'Verse (잔잔한 피아노)',
          bars: [
            { chords: ['D', 'A/C#'], lyric: '1마디 · 피아노 도입' },
            { chords: ['Bm7', 'D/A'], lyric: '2마디 · 부드럽게' },
            { chords: ['G', 'D/F#'], lyric: '3마디 · 패드 진입' },
            { chords: ['Em7', 'A7sus4'], lyric: '4마디 · 후렴 연결' }
          ]
        },
        {
          code: 'B',
          label: 'Chorus (후렴 · 다이나믹 UP)',
          bars: [
            { chords: ['D', 'F#m7'], lyric: '후렴 1 · 찬양 고백' },
            { chords: ['Bm7', 'D/A'], lyric: '후렴 2 · 드럼/베이스 인' },
            { chords: ['G', 'D/F#'], lyric: '후렴 3 · 풍성하게' },
            { chords: ['Em7', 'A'], lyric: '후렴 4 · 빌드업' }
          ]
        },
        {
          code: 'C',
          label: 'Bridge (브릿지 · 고조)',
          bars: [
            { chords: ['G', 'A/G'], lyric: '브릿지 1 · 서서히 고조' },
            { chords: ['F#m7', 'Bm7'], lyric: '브릿지 2' },
            { chords: ['Em7', 'D/F#'], lyric: '브릿지 3 · 클라이맥스' },
            { chords: ['G', 'A7sus4'], lyric: '후렴으로 전환' }
          ]
        },
        {
          code: 'D',
          label: 'Outro / Tag (여운 엔딩)',
          bars: [
            { chords: ['G', 'D/F#'], lyric: '점점 잔잔하게' },
            { chords: ['Em7', 'A7sus4'], lyric: '리타르단도' },
            { chords: ['Dadd9'], lyric: '마지막 코드 여운' },
            { chords: ['D'], lyric: '종지' }
          ]
        }
      ]
    },
    {
      id: 'ccm-son-eunhye',
      category: 'CCM',
      title: '은혜',
      artist: '손경민',
      originalKey: 'G',
      bpm: 70,
      timeSignature: '4/4',
      defaultSongForm: 'A B A B C B',
      hasMelody: false,
      sections: [
        {
          code: 'A',
          label: 'Verse (1·2절)',
          bars: [
            { chords: ['G', 'D/F#'], lyric: '1마디 · 따뜻하게' },
            { chords: ['Em7', 'G/D'], lyric: '2마디' },
            { chords: ['C', 'G/B'], lyric: '3마디' },
            { chords: ['Am7', 'D7sus4'], lyric: '4마디' }
          ]
        },
        {
          code: 'B',
          label: 'Chorus (후렴 · 모든 것이 은혜)',
          bars: [
            { chords: ['G', 'B7'], lyric: '후렴 1' },
            { chords: ['Em7', 'G7/D'], lyric: '후렴 2' },
            { chords: ['C', 'G/B'], lyric: '후렴 3' },
            { chords: ['Am7', 'D7'], lyric: '후렴 4' }
          ]
        },
        {
          code: 'C',
          label: 'Bridge (클라이맥스)',
          bars: [
            { chords: ['C', 'D/C'], lyric: '브릿지 1' },
            { chords: ['Bm7', 'Em7'], lyric: '브릿지 2' },
            { chords: ['Am7', 'D7'], lyric: '브릿지 3' },
            { chords: ['G', 'D7sus4'], lyric: '후렴 반복' }
          ]
        }
      ]
    },
    {
      id: 'ccm-jus-flowers',
      category: 'CCM',
      title: '꽃들도',
      artist: '제이어스 (J-US)',
      originalKey: 'G',
      bpm: 82,
      timeSignature: '4/4',
      defaultSongForm: 'A B A B C B',
      hasMelody: false,
      sections: [
        {
          code: 'A',
          label: 'Verse',
          bars: [
            { chords: ['Cadd9', 'D/C'], lyric: '1마디 · 밝고 서정적' },
            { chords: ['Bm7', 'Em7'], lyric: '2마디' },
            { chords: ['Am7', 'D7sus4'], lyric: '3마디' },
            { chords: ['G', 'G7'], lyric: '4마디' }
          ]
        },
        {
          code: 'B',
          label: 'Chorus (후렴)',
          bars: [
            { chords: ['C', 'D'], lyric: '후렴 1 · 다함께' },
            { chords: ['Bm7', 'Em7'], lyric: '후렴 2' },
            { chords: ['Am7', 'D7'], lyric: '후렴 3' },
            { chords: ['G', 'G/B'], lyric: '후렴 4' }
          ]
        },
        {
          code: 'C',
          label: 'Bridge',
          bars: [
            { chords: ['C', 'G/B'], lyric: '브릿지 1' },
            { chords: ['Am7', 'D'], lyric: '브릿지 2' },
            { chords: ['Bm7', 'Em7'], lyric: '브릿지 3' },
            { chords: ['Am7', 'D7sus4'], lyric: '후렴 연결' }
          ]
        }
      ]
    },
    {
      id: 'ccm-markers-calling',
      category: 'CCM',
      title: '부르신 곳에서',
      artist: '마커스워십',
      originalKey: 'A',
      bpm: 74,
      timeSignature: '4/4',
      defaultSongForm: 'A B A B C B',
      hasMelody: false,
      sections: [
        {
          code: 'A',
          label: 'Verse',
          bars: [
            { chords: ['A', 'E/G#'], lyric: '1마디' },
            { chords: ['F#m7', 'A/E'], lyric: '2마디' },
            { chords: ['D', 'A/C#'], lyric: '3마디' },
            { chords: ['Bm7', 'E7sus4'], lyric: '4마디' }
          ]
        },
        {
          code: 'B',
          label: 'Chorus (후렴)',
          bars: [
            { chords: ['A', 'C#m7'], lyric: '후렴 1' },
            { chords: ['F#m7', 'A/E'], lyric: '후렴 2' },
            { chords: ['D', 'E/D'], lyric: '후렴 3' },
            { chords: ['C#m7', 'F#m7'], lyric: '후렴 4' }
          ]
        },
        {
          code: 'C',
          label: 'Bridge (결단 고백)',
          bars: [
            { chords: ['D', 'E/D'], lyric: '브릿지 1' },
            { chords: ['C#m7', 'F#m7'], lyric: '브릿지 2' },
            { chords: ['Bm7', 'A/C#'], lyric: '브릿지 3' },
            { chords: ['D', 'E7sus4'], lyric: '후렴 연결' }
          ]
        }
      ]
    },
    {
      id: 'ccm-welove-time',
      category: 'CCM',
      title: '시간을 뚫고',
      artist: '위러브 (WELOVE)',
      originalKey: 'D',
      bpm: 112,
      timeSignature: '4/4',
      defaultSongForm: 'A B A B C B',
      hasMelody: false,
      sections: [
        {
          code: 'A',
          label: 'Verse (모던 워십 그루브)',
          bars: [
            { chords: ['D', 'G/D'], lyric: '1마디 · 일렉/신스' },
            { chords: ['Bm7', 'A'], lyric: '2마디' },
            { chords: ['G', 'D/F#'], lyric: '3마디' },
            { chords: ['Em7', 'Asus4'], lyric: '4마디' }
          ]
        },
        {
          code: 'B',
          label: 'Chorus (후렴 · 풀밴드)',
          bars: [
            { chords: ['G', 'A'], lyric: '후렴 1 · 힘차게' },
            { chords: ['Bm7', 'D/F#'], lyric: '후렴 2' },
            { chords: ['G', 'A'], lyric: '후렴 3' },
            { chords: ['D'], lyric: '후렴 4' }
          ]
        },
        {
          code: 'C',
          label: 'Bridge (빌드업)',
          bars: [
            { chords: ['G', 'D/F#'], lyric: '브릿지 1 · 탐 빌드업' },
            { chords: ['Em7', 'A'], lyric: '브릿지 2' },
            { chords: ['Bm7', 'A/C#'], lyric: '브릿지 3' },
            { chords: ['G', 'A'], lyric: '풀밴드 폭발' }
          ]
        }
      ]
    },
    {
      id: 'ccm-markers-heart',
      category: 'CCM',
      title: '주님 마음 내게 주소서',
      artist: '마커스워십',
      originalKey: 'G',
      bpm: 120,
      timeSignature: '4/4',
      defaultSongForm: 'A B A B C B',
      hasMelody: false,
      sections: [
        {
          code: 'A',
          label: 'Verse (경쾌한 찬양)',
          bars: [
            { chords: ['G', 'D/F#'], lyric: '1마디 · 업템포' },
            { chords: ['Em7', 'D'], lyric: '2마디' },
            { chords: ['C', 'G/B'], lyric: '3마디' },
            { chords: ['Am7', 'D'], lyric: '4마디' }
          ]
        },
        {
          code: 'B',
          label: 'Chorus',
          bars: [
            { chords: ['G', 'C'], lyric: '후렴 1' },
            { chords: ['D', 'Em7'], lyric: '후렴 2' },
            { chords: ['C', 'G/B'], lyric: '후렴 3' },
            { chords: ['Am7', 'D7'], lyric: '후렴 4' }
          ]
        },
        {
          code: 'C',
          label: 'Bridge',
          bars: [
            { chords: ['C', 'D/C'], lyric: '브릿지 1' },
            { chords: ['Bm7', 'Em7'], lyric: '브릿지 2' },
            { chords: ['Am7', 'G/B'], lyric: '브릿지 3' },
            { chords: ['C', 'D'], lyric: '후렴 점프' }
          ]
        }
      ]
    },
    {
      id: 'ccm-markers-onlyjesus',
      category: 'CCM',
      title: '오직 예수뿐이네',
      artist: '마커스워십',
      originalKey: 'E',
      bpm: 68,
      timeSignature: '4/4',
      defaultSongForm: 'A B A B C B',
      hasMelody: false,
      sections: [
        {
          code: 'A',
          label: 'Verse (기도 고백)',
          bars: [
            { chords: ['E', 'B/D#'], lyric: '1마디' },
            { chords: ['C#m7', 'E/B'], lyric: '2마디' },
            { chords: ['A', 'E/G#'], lyric: '3마디' },
            { chords: ['F#m7', 'B7sus4'], lyric: '4마디' }
          ]
        },
        {
          code: 'B',
          label: 'Chorus (후렴)',
          bars: [
            { chords: ['E', 'G#m7'], lyric: '후렴 1' },
            { chords: ['C#m7', 'E/B'], lyric: '후렴 2' },
            { chords: ['A', 'B/A'], lyric: '후렴 3' },
            { chords: ['G#m7', 'C#m7'], lyric: '후렴 4' }
          ]
        },
        {
          code: 'C',
          label: 'Bridge',
          bars: [
            { chords: ['A', 'B/A'], lyric: '브릿지 1' },
            { chords: ['G#m7', 'C#m7'], lyric: '브릿지 2' },
            { chords: ['F#m7', 'E/G#'], lyric: '브릿지 3' },
            { chords: ['A', 'B7sus4'], lyric: '후렴 연결' }
          ]
        }
      ]
    },
    {
      id: 'ccm-anointing-presence',
      category: 'CCM',
      title: '주님의 임재 앞에서',
      artist: '어노인팅',
      originalKey: 'A',
      bpm: 72,
      timeSignature: '4/4',
      defaultSongForm: 'A B A B',
      hasMelody: false,
      sections: [
        {
          code: 'A',
          label: 'Verse',
          bars: [
            { chords: ['A', 'D/A'], lyric: '1마디 · 깊은 예배' },
            { chords: ['E/A', 'A'], lyric: '2마디' },
            { chords: ['F#m7', 'Bm7'], lyric: '3마디' },
            { chords: ['E7sus4', 'E7'], lyric: '4마디' }
          ]
        },
        {
          code: 'B',
          label: 'Chorus',
          bars: [
            { chords: ['D', 'E/D'], lyric: '후렴 1' },
            { chords: ['C#m7', 'F#m7'], lyric: '후렴 2' },
            { chords: ['Bm7', 'E7'], lyric: '후렴 3' },
            { chords: ['A', 'A7'], lyric: '후렴 4' }
          ]
        }
      ]
    },
    {
      id: 'ccm-jus-return',
      category: 'CCM',
      title: '여호와께 돌아가자',
      artist: '제이어스 (J-US)',
      originalKey: 'D',
      bpm: 76,
      timeSignature: '4/4',
      defaultSongForm: 'A B A B C B',
      hasMelody: false,
      sections: [
        {
          code: 'A',
          label: 'Verse',
          bars: [
            { chords: ['Bm7', 'G'], lyric: '1마디' },
            { chords: ['D', 'A/C#'], lyric: '2마디' },
            { chords: ['Bm7', 'G'], lyric: '3마디' },
            { chords: ['Em7', 'A7sus4'], lyric: '4마디' }
          ]
        },
        {
          code: 'B',
          label: 'Chorus (후렴)',
          bars: [
            { chords: ['G', 'A/G'], lyric: '후렴 1' },
            { chords: ['F#m7', 'Bm7'], lyric: '후렴 2' },
            { chords: ['Em7', 'A'], lyric: '후렴 3' },
            { chords: ['D', 'D7/F#'], lyric: '후렴 4' }
          ]
        },
        {
          code: 'C',
          label: 'Bridge',
          bars: [
            { chords: ['G', 'D/F#'], lyric: '브릿지 1' },
            { chords: ['Em7', 'A'], lyric: '브릿지 2' },
            { chords: ['Bm7', 'A/C#'], lyric: '브릿지 3' },
            { chords: ['G', 'Asus4'], lyric: '후렴으로' }
          ]
        }
      ]
    },
    {
      id: 'ccm-waymaker',
      category: 'CCM',
      title: 'Way Maker (길을 만드시는 분)',
      artist: '워십 CCM',
      originalKey: 'E',
      bpm: 68,
      timeSignature: '4/4',
      defaultSongForm: 'A B A B C B',
      hasMelody: false,
      sections: [
        {
          code: 'A',
          label: 'Verse',
          bars: [
            { chords: ['A2'], lyric: '1마디' },
            { chords: ['E'], lyric: '2마디' },
            { chords: ['B'], lyric: '3마디' },
            { chords: ['C#m7'], lyric: '4마디' }
          ]
        },
        {
          code: 'B',
          label: 'Chorus (Way Maker)',
          bars: [
            { chords: ['A2'], lyric: '후렴 1 · 길을 만드시는 분' },
            { chords: ['E'], lyric: '후렴 2' },
            { chords: ['B'], lyric: '후렴 3' },
            { chords: ['C#m7'], lyric: '후렴 4' }
          ]
        },
        {
          code: 'C',
          label: 'Bridge (멈추지 않으시네)',
          bars: [
            { chords: ['A2'], lyric: '브릿지 1 · 반복 빌드업' },
            { chords: ['E'], lyric: '브릿지 2' },
            { chords: ['B'], lyric: '브릿지 3' },
            { chords: ['C#m7'], lyric: '브릿지 4' }
          ]
        }
      ]
    },
    {
      id: 'ccm-anointing-wholeheart',
      category: 'CCM',
      title: '온 맘 다해',
      artist: '어노인팅',
      originalKey: 'G',
      bpm: 74,
      timeSignature: '4/4',
      defaultSongForm: 'A B A B',
      hasMelody: false,
      sections: [
        {
          code: 'A',
          label: 'Verse',
          bars: [
            { chords: ['G', 'D/F#'], lyric: '1마디' },
            { chords: ['Em7', 'Bm7'], lyric: '2마디' },
            { chords: ['C', 'G/B'], lyric: '3마디' },
            { chords: ['Am7', 'D7sus4'], lyric: '4마디' }
          ]
        },
        {
          code: 'B',
          label: 'Chorus',
          bars: [
            { chords: ['G', 'D/F#'], lyric: '후렴 1' },
            { chords: ['Em7', 'G/D'], lyric: '후렴 2' },
            { chords: ['C', 'D/C'], lyric: '후렴 3' },
            { chords: ['Bm7', 'Em7'], lyric: '후렴 4' }
          ]
        }
      ]
    },
    {
      id: 'ccm-lord-i-lift',
      category: 'CCM',
      title: '주의 이름 높이며',
      artist: '경배와 찬양',
      originalKey: 'G',
      bpm: 116,
      timeSignature: '4/4',
      defaultSongForm: 'A B A B',
      hasMelody: false,
      sections: [
        {
          code: 'A',
          label: 'Verse (경쾌한 오프닝)',
          bars: [
            { chords: ['G', 'C'], lyric: '1마디' },
            { chords: ['D', 'C'], lyric: '2마디' },
            { chords: ['G', 'C'], lyric: '3마디' },
            { chords: ['D', 'C'], lyric: '4마디' }
          ]
        },
        {
          code: 'B',
          label: 'Chorus (하늘에서 이 땅에)',
          bars: [
            { chords: ['G', 'C'], lyric: '후렴 1' },
            { chords: ['D', 'C'], lyric: '후렴 2' },
            { chords: ['G', 'C'], lyric: '후렴 3' },
            { chords: ['D', 'G'], lyric: '후렴 4' }
          ]
        }
      ]
    },
    {
      id: 'ccm-knows-my-name',
      category: 'CCM',
      title: '내 이름 아시죠',
      artist: '워십 CCM',
      originalKey: 'D',
      bpm: 72,
      timeSignature: '4/4',
      defaultSongForm: 'A B A B C B',
      hasMelody: false,
      sections: [
        {
          code: 'A',
          label: 'Verse',
          bars: [
            { chords: ['D', 'A/C#'], lyric: '1마디' },
            { chords: ['Bm7', 'F#m7'], lyric: '2마디' },
            { chords: ['G', 'D/F#'], lyric: '3마디' },
            { chords: ['Em7', 'A7sus4'], lyric: '4마디' }
          ]
        },
        {
          code: 'B',
          label: 'Chorus',
          bars: [
            { chords: ['D', 'G/B'], lyric: '후렴 1' },
            { chords: ['A', 'D'], lyric: '후렴 2' },
            { chords: ['G', 'D/F#'], lyric: '후렴 3' },
            { chords: ['Em7', 'A7'], lyric: '후렴 4' }
          ]
        },
        {
          code: 'C',
          label: 'Bridge',
          bars: [
            { chords: ['G', 'A/G'], lyric: '브릿지 1' },
            { chords: ['F#m7', 'Bm7'], lyric: '브릿지 2' },
            { chords: ['Em7', 'A'], lyric: '브릿지 3' },
            { chords: ['D'], lyric: '브릿지 4' }
          ]
        }
      ]
    },
    {
      id: 'ccm-anointing-thanks',
      category: 'CCM',
      title: '감사함으로',
      artist: '어노인팅',
      originalKey: 'C',
      bpm: 118,
      timeSignature: '4/4',
      defaultSongForm: 'A B A B C B',
      hasMelody: false,
      sections: [
        {
          code: 'A',
          label: 'Verse (기쁨의 찬양)',
          bars: [
            { chords: ['C', 'G/B'], lyric: '1마디 · 신나게' },
            { chords: ['Am7', 'C/G'], lyric: '2마디' },
            { chords: ['F', 'C/E'], lyric: '3마디' },
            { chords: ['Dm7', 'G7sus4'], lyric: '4마디' }
          ]
        },
        {
          code: 'B',
          label: 'Chorus',
          bars: [
            { chords: ['C', 'Em7'], lyric: '후렴 1' },
            { chords: ['Am7', 'C/G'], lyric: '후렴 2' },
            { chords: ['F', 'G/F'], lyric: '후렴 3' },
            { chords: ['Em7', 'Am7'], lyric: '후렴 4' }
          ]
        },
        {
          code: 'C',
          label: 'Bridge',
          bars: [
            { chords: ['F', 'G'], lyric: '브릿지 1' },
            { chords: ['Em7', 'Am7'], lyric: '브릿지 2' },
            { chords: ['Dm7', 'G7'], lyric: '브릿지 3' },
            { chords: ['C'], lyric: '브릿지 4' }
          ]
        }
      ]
    }
  ];

  function createTemplateSongFromOnline(title, artist, key = 'G', bpm = 76) {
    const M = root.LuminaMusicEngine;
    const baseKey = M ? M.normalizeKeyId(key) : 'G';
    // Generate diatonic worship chord template in the song's key (I - V/7 - vi7 - I/5 | IV - I/3 - ii7 - V7sus4)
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
    return BUILTIN_SONGS.filter((s) => {
      if (category === 'hymn' && s.category !== '찬송가') return false;
      if (category === 'ccm' && s.category !== 'CCM') return false;
      if (!q) return true;
      const hay = `${s.title} ${s.artist} ${s.category} ${s.hymnNo ? s.hymnNo + '장' : ''} ${s.originalKey}`.toLowerCase();
      return hay.includes(q);
    });
  }

  async function searchOnlineCCM(query) {
    const q = String(query || '').trim();
    if (!q) return [];
    const hasWorship = /ccm|찬양|워십|찬송|마커스|어노인팅|제이어스|위러브|손경민|예수전도단/i.test(q);
    const term = hasWorship ? q : `${q} CCM`;
    try {
      const data = await jsonpFetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=KR&media=music&entity=song&limit=8`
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

  root.LuminaSongLibrary = {
    BUILTIN_SONGS,
    searchLocal,
    searchOnlineCCM,
    createTemplateSongFromOnline
  };
})(typeof window !== 'undefined' ? window : globalThis);
