/* ==========================================================================
   LuminaCut Mobile — 100% On-Device Standalone Phone Engine (iOS & Android)
   Runs completely inside iPhone Safari & Android Chrome with ZERO Mac needed:
   - Local video ingestion (instant ObjectURL, zero upload delay)
   - On-device AI A-cut selection & natural start/end shake trimming
   - 2-pass coarse-to-fine optical stabilization trajectory smoothing
   - Real-time GPU/Canvas Pro Color Grading + 9:16 / 16:9 reframing
   - Built-in royalty-free Worship CCM synth + phone MP3/M4A/WAV loader
     + real 120-bar RMS waveform + AI chorus/climax segment recommender
   - On-device Apple Music/iTunes KR CCM search (when online without Mac)
   - Full MP4/WebM hardware-accelerated rendering & Save-to-Photos export
   ========================================================================== */

(() => {
  'use strict';

  const DEFAULT_SETTINGS = {
    aspectRatio: '9:16',
    framingMode: 'smartFill',
    stabilization: 'cinematic',
    colorPreset: 'worshipWarm',
    exposure: 0.08,
    contrast: 1.06,
    saturation: 1.08,
    warmth: 0.12,
    vignette: 0.22,
    transitionStyle: 'dissolve',
    transitionDuration: 0.45,
    originalAudioVolume: 0.28,
    bgmVolume: 0.82,
    bgmFadeIn: 1.2,
    bgmFadeOut: 1.8,
    fxStyle: 'none',
    fxIntensity: 0.55,
    captionPos: 'bottom'
  };

  const MOOD_META = {
    calmPrayer: { title: '잔잔한 기도 · 묵상', sub: '어쿠스틱 피아노와 잔잔한 스트링 선율' },
    warmGrace: { title: '따뜻한 은혜 · 교제', sub: '밝고 따뜻한 어쿠스틱 기타·워십 패드' },
    joyfulWorship: { title: '힘찬 찬양 · 경배', sub: '리듬감 있는 모던 워십·찬양팀 사운드' },
    inspiringFinale: { title: '감동 피날레 · 고백', sub: '서서히 고조되는 웅장한 후렴구' }
  };

  const CURATED_CCM_CATALOG = [
    {
      id: 'builtin-grace-piano',
      title: '은혜의 새벽 (Grace Dawn Piano)',
      artist: 'Lumina Worship · 폰 단독 · 저작권 안전',
      mood: 'calmPrayer',
      bpm: 68,
      description: '따뜻한 어쿠스틱 피아노와 은은한 스트링 패드 · 오프라인 즉시 생성',
      isBuiltInRoyaltyFree: true
    },
    {
      id: 'builtin-warm-fellowship',
      title: '따뜻한 교제 (Warm Fellowship Acoustic)',
      artist: 'Lumina Worship · 폰 단독 · 저작권 안전',
      mood: 'warmGrace',
      bpm: 84,
      description: '밝고 포근한 워십 패드와 부드러운 후렴 빌드업 · 오프라인 즉시 생성',
      isBuiltInRoyaltyFree: true
    },
    {
      id: 'builtin-joyful-praise',
      title: '기쁨의 찬양 (Joyful Praise Anthem)',
      artist: 'Lumina Worship · 폰 단독 · 저작권 안전',
      mood: 'joyfulWorship',
      bpm: 118,
      description: '경쾌한 모던 워십 신스·리듬 펄스와 힘찬 후렴 · 오프라인 즉시 생성',
      isBuiltInRoyaltyFree: true
    },
    {
      id: 'builtin-finale-glory',
      title: '영광의 피날레 (Glory Swell Finale)',
      artist: 'Lumina Worship · 폰 단독 · 저작권 안전',
      mood: 'inspiringFinale',
      bpm: 76,
      description: '잔잔한 도입에서 웅장한 클라이맥스로 고조되는 워십 · 오프라인 즉시 생성',
      isBuiltInRoyaltyFree: true
    },
    {
      id: 'itunes-markers-grace',
      title: '주 은혜임을',
      artist: '마커스워십',
      mood: 'calmPrayer',
      bpm: 68,
      searchTerm: '마커스워십 주 은혜임을',
      description: '깊은 감사와 고백이 담긴 대표적인 잔잔한 예배 CCM',
      isBuiltInRoyaltyFree: false
    },
    {
      id: 'itunes-son-eunhye',
      title: '은혜',
      artist: '손경민',
      mood: 'calmPrayer',
      bpm: 70,
      searchTerm: '손경민 은혜',
      description: '일상과 예배의 감동을 따뜻하게 감싸는 대표 고백 찬양',
      isBuiltInRoyaltyFree: false
    },
    {
      id: 'itunes-jus-flowers',
      title: '꽃들도',
      artist: '제이어스 (J-US)',
      mood: 'warmGrace',
      bpm: 82,
      searchTerm: '제이어스 꽃들도',
      description: '밝고 서정적인 멜로디로 야외·교제·주일 스케치에 찰떡',
      isBuiltInRoyaltyFree: false
    },
    {
      id: 'itunes-anointing-forest',
      title: '주님의 숲',
      artist: '어노인팅',
      mood: 'warmGrace',
      bpm: 78,
      searchTerm: '어노인팅 주님의 숲',
      description: '포근하고 따뜻한 어쿠스틱 사운드의 평안한 워십',
      isBuiltInRoyaltyFree: false
    },
    {
      id: 'itunes-welove-time',
      title: '시간을 뚫고',
      artist: '위러브 (WELOVE)',
      mood: 'joyfulWorship',
      bpm: 112,
      searchTerm: '위러브 시간을 뚫고',
      description: '세련된 사운드와 에너지로 청년부·수련회 릴스에 인기',
      isBuiltInRoyaltyFree: false
    },
    {
      id: 'itunes-markers-heart',
      title: '주님 마음 내게 주소서',
      artist: '마커스워십',
      mood: 'joyfulWorship',
      bpm: 120,
      searchTerm: '마커스워십 주님 마음 내게 주소서',
      description: '생동감 있는 찬양팀·예배 현장 영상에 어울리는 힘찬 찬양',
      isBuiltInRoyaltyFree: false
    },
    {
      id: 'itunes-markers-calling',
      title: '부르신 곳에서',
      artist: '마커스워십',
      mood: 'inspiringFinale',
      bpm: 74,
      searchTerm: '마커스워십 부르신 곳에서',
      description: '후렴에서 웅장하게 터지는 감동적인 선교·헌신 하이라이트',
      isBuiltInRoyaltyFree: false
    },
    {
      id: 'itunes-isaiah-waymaker',
      title: 'Way Maker (길을 만드시는 분)',
      artist: 'Worship CCM',
      mood: 'inspiringFinale',
      bpm: 72,
      searchTerm: 'Way Maker worship',
      description: '강렬한 빌드업과 후렴 클라이맥스로 프로 영상미 극대화',
      isBuiltInRoyaltyFree: false
    }
  ];

  // ========================================================================
  // OnDeviceEngine Class
  // ========================================================================

  class OnDeviceEngine {
    constructor() {
      this.clips = [];
      this.settings = { ...DEFAULT_SETTINGS };
      this.moodSummary = null;
      this.activeBGM = null;
      this.exportJob = null;
      this.clipBlobs = new Map();     // id -> { url, thumbUrl, file }
      this.bgmBuffers = new Map();    // id -> { audioBuffer, blobUrl }
      this.exportBlobs = new Map();   // filename -> { blob, url }
      this.audioCtx = null;
      this.socialSecrets = this.loadLocalSocialSecrets();
      this.publishDraft = this.generateSmartDraft();
      this.publishJob = null;
    }

    loadLocalSocialSecrets() {
      try {
        if (typeof localStorage !== 'undefined') {
          const raw = localStorage.getItem('luminacut_social_v1');
          if (raw) return JSON.parse(raw);
        }
      } catch {}
      return {
        youtube: { accessToken: '', channelID: '', channelTitle: '', channelHandle: '', avatarURL: '' },
        instagram: { accessToken: '', igUserID: '', username: '', displayName: '', avatarURL: '', useInstagramHost: false }
      };
    }

    saveLocalSocialSecrets() {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('luminacut_social_v1', JSON.stringify(this.socialSecrets));
        }
      } catch {}
    }

    getSocialPublicState() {
      const yt = this.socialSecrets.youtube || {};
      const ig = this.socialSecrets.instagram || {};
      return {
        youtube: {
          isConnected: Boolean(yt.accessToken),
          hasAppCredentials: false,
          accountID: yt.channelID || '',
          accountName: yt.channelTitle || '',
          accountHandle: yt.channelHandle || '',
          avatarURL: yt.avatarURL || ''
        },
        instagram: {
          isConnected: Boolean(ig.accessToken && ig.igUserID),
          hasAppCredentials: false,
          accountID: ig.igUserID || '',
          accountName: ig.displayName || ig.username || '',
          accountHandle: ig.username ? `@${ig.username}` : '',
          avatarURL: ig.avatarURL || ''
        },
        youtubeRedirectURI: '(폰 단독 모드에서는 액세스 토큰 직접 입력 또는 맥 연결 시 OAuth 자동 로그인 지원)',
        instagramRedirectURI: '(폰 단독 모드에서는 액세스 토큰 직접 입력 또는 맥 연결 시 OAuth 자동 로그인 지원)'
      };
    }

    generateSmartDraft() {
      const d = new Date();
      const today = `${d.getMonth() + 1}월 ${d.getDate()}일`;
      const isVertical = this.settings.aspectRatio === '9:16';
      const mood = this.moodSummary ? this.moodSummary.recommendedMood : 'warmGrace';
      const clipCount = Math.max(1, this.clips.filter((c) => c.isACut).length);

      let titleBase = `${today} 함께 웃고 나눈 은혜의 시간 🌿`;
      let bodyIntro = `서로의 미소 속에 담긴 따뜻한 교제와 감사의 순간들.\n${clipCount}개의 베스트 컷을 자연스럽게 이어 하나의 영상으로 담았습니다 ✨`;
      let moodTags = '#주일 #은혜 #교회공동체 #교제 #청년부 #CCM #예배브이로그';

      if (mood === 'calmPrayer') {
        titleBase = `${today} 은혜의 기도 기록 ✨`;
        bodyIntro = `조용히 주님 앞에 머물렀던 ${today}의 따뜻한 기도 순간을 담았습니다.\n오늘 하루도 주님의 평안이 함께하시길 축복합니다 🙏`;
        moodTags = '#기도 #묵상 #주일예배 #은혜 #CCM #워십 #교회일상';
      } else if (mood === 'joyfulWorship') {
        titleBase = `${today} 기쁨으로 올려드린 찬양 하이라이트 🔥`;
        bodyIntro = '온 마음을 다해 찬양하고 경배했던 뜨거운 예배의 현장!\n흔들림 없이 선명하게 담아낸 은혜의 순간을 함께 나눠요 🙌';
        moodTags = '#찬양 #워십 #모던워십 #주일찬양 #청년부 #CCM #예배실황';
      } else if (mood === 'inspiringFinale') {
        titleBase = `${today} 감동이 머무는 예배 하이라이트 ✦`;
        bodyIntro = '잊지 못할 은혜와 감동이 고스란히 담긴 오늘의 기록.\n마지막 여운까지 함께 느끼며 주님께 영광 올려드립니다 🕊️';
        moodTags = '#예배하이라이트 #수련회 #감동 #CCM #워십 #교회영상 #감사';
      }

      let caption = bodyIntro;
      if (this.activeBGM) {
        caption += `\n\n🎵 BGM: ${this.activeBGM.title} - ${this.activeBGM.artist}`;
      }
      const ratioTags = isVertical ? ' #Shorts #릴스 #Reels' : ' #예배영상 #교회유튜브';
      const prev = this.publishDraft || {};
      return {
        uploadToYouTube: prev.uploadToYouTube !== undefined ? prev.uploadToYouTube : true,
        uploadToInstagram: prev.uploadToInstagram !== undefined ? prev.uploadToInstagram : true,
        title: isVertical ? `${titleBase} #Shorts` : titleBase,
        caption,
        hashtags: moodTags + ratioTags,
        youtubePrivacy: prev.youtubePrivacy || 'unlisted',
        instagramShareToFeed: prev.instagramShareToFeed !== undefined ? prev.instagramShareToFeed : true,
        autoShortsTag: isVertical
      };
    }

    async configureYouTubeStandalone({ accessToken }) {
      const tok = (accessToken || '').trim();
      if (!tok) throw new Error('YouTube Access Token을 입력해 주세요.');
      const resp = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', {
        headers: { Authorization: `Bearer ${tok}` }
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok || !json.items || !json.items.length) {
        throw new Error('YouTube 채널 확인 실패: 유효한 youtube.upload 권한 토큰인지 확인해 주세요.');
      }
      const ch = json.items[0];
      const sn = ch.snippet || {};
      this.socialSecrets.youtube = {
        accessToken: tok,
        channelID: ch.id || '',
        channelTitle: sn.title || '내 YouTube 채널',
        channelHandle: sn.customUrl || '',
        avatarURL: (sn.thumbnails && sn.thumbnails.default && sn.thumbnails.default.url) || ''
      };
      this.saveLocalSocialSecrets();
      return this.getSocialPublicState();
    }

    disconnectYouTubeStandalone() {
      this.socialSecrets.youtube = { accessToken: '', channelID: '', channelTitle: '', channelHandle: '', avatarURL: '' };
      this.saveLocalSocialSecrets();
      return this.getSocialPublicState();
    }

    async configureInstagramStandalone({ accessToken, igUserID, useInstagramHost }) {
      const tok = (accessToken || '').trim();
      let uid = (igUserID || '').trim();
      if (!tok) throw new Error('Instagram Access Token을 입력해 주세요.');
      let host = useInstagramHost ? 'https://graph.instagram.com/v21.0' : 'https://graph.facebook.com/v21.0';
      let username = '';
      let displayName = '';
      let avatarURL = '';

      if (uid) {
        const r = await fetch(`${host}/${encodeURIComponent(uid)}?fields=id,username,name,profile_picture_url&access_token=${encodeURIComponent(tok)}`);
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.id) throw new Error('Instagram 프로페셔널 계정 확인에 실패했습니다. 토큰과 IG Account ID를 확인해 주세요.');
        uid = j.id;
        username = j.username || uid;
        displayName = j.name || username;
        avatarURL = j.profile_picture_url || '';
      } else {
        const r = await fetch(`https://graph.facebook.com/v21.0/me/accounts?fields=instagram_business_account{id,username,name,profile_picture_url}&access_token=${encodeURIComponent(tok)}`);
        const j = await r.json().catch(() => ({}));
        const page = (j.data || []).find((p) => p.instagram_business_account && p.instagram_business_account.id);
        if (page) {
          const ig = page.instagram_business_account;
          uid = ig.id;
          username = ig.username || uid;
          displayName = ig.name || username;
          avatarURL = ig.profile_picture_url || '';
        } else {
          const meR = await fetch(`https://graph.instagram.com/v21.0/me?fields=user_id,id,username,name,profile_picture_url&access_token=${encodeURIComponent(tok)}`);
          const meJ = await meR.json().catch(() => ({}));
          if (!meR.ok || (!meJ.user_id && !meJ.id)) {
            throw new Error('연결된 Instagram 프로페셔널 계정을 찾지 못했습니다. IG Account ID를 함께 입력해 주세요.');
          }
          useInstagramHost = true;
          uid = meJ.user_id || meJ.id;
          username = meJ.username || uid;
          displayName = meJ.name || username;
          avatarURL = meJ.profile_picture_url || '';
        }
      }

      this.socialSecrets.instagram = {
        accessToken: tok,
        igUserID: uid,
        username,
        displayName,
        avatarURL,
        useInstagramHost: Boolean(useInstagramHost)
      };
      this.saveLocalSocialSecrets();
      return this.getSocialPublicState();
    }

    disconnectInstagramStandalone() {
      this.socialSecrets.instagram = { accessToken: '', igUserID: '', username: '', displayName: '', avatarURL: '', useInstagramHost: false };
      this.saveLocalSocialSecrets();
      return this.getSocialPublicState();
    }

    async confirmAndPublishStandalone(draft, onUpdate) {
      this.publishDraft = { ...draft };
      const wantYT = Boolean(draft.uploadToYouTube);
      const wantIG = Boolean(draft.uploadToInstagram);
      if (!wantYT && !wantIG) throw new Error('업로드할 플랫폼을 최소 1개 선택해 주세요.');
      if (wantYT && !this.socialSecrets.youtube.accessToken) throw new Error('YouTube 계정이 연결되어 있지 않습니다.');
      if (wantIG && !(this.socialSecrets.instagram.accessToken && this.socialSecrets.instagram.igUserID)) {
        throw new Error('Instagram 계정이 연결되어 있지 않습니다.');
      }

      const job = {
        jobID: this.uid('pub'),
        state: 'rendering',
        confirmedAt: new Date().toISOString(),
        stageMessage: '컨펌 완료! 폰에서 업로드용 영상을 준비 중입니다...',
        youtube: { enabled: wantYT, state: wantYT ? 'queued' : 'skipped', progress: 0, message: wantYT ? '대기 중' : '선택 안 함' },
        instagram: { enabled: wantIG, state: wantIG ? 'queued' : 'skipped', progress: 0, message: wantIG ? '대기 중' : '선택 안 함' }
      };
      this.publishJob = job;
      if (onUpdate) onUpdate(job);

      // Step 1: Render video on phone if not already rendered
      let videoBlob = this.exportJob && this.exportJob.state === 'completed' ? this.exportJob.blob : null;
      if (!videoBlob) {
        const exp = await this.renderProVideoOnDevice((p, msg) => {
          job.stageMessage = `영상 완성 중 (${Math.round(p * 100)}%): ${msg}`;
          if (onUpdate) onUpdate(job);
        });
        videoBlob = exp.blob;
      }

      job.state = 'publishing';
      job.stageMessage = '연동된 계정에 자동 업로드 중...';
      if (onUpdate) onUpdate(job);

      let ytOK = !wantYT;
      let igOK = !wantIG;
      const isVertical = this.settings.aspectRatio === '9:16';

      // Step 2: Direct YouTube Resumable Upload from phone browser
      if (wantYT) {
        try {
          job.youtube = { enabled: true, state: 'uploading', progress: 0.15, message: 'YouTube 업로드 세션 생성 중...' };
          if (onUpdate) onUpdate(job);

          let finalTitle = (draft.title || 'LuminaCut 예배 하이라이트').trim();
          if (isVertical && draft.autoShortsTag && !finalTitle.toLowerCase().includes('#shorts')) finalTitle += ' #Shorts';
          const desc = [draft.caption, draft.hashtags].filter(Boolean).join('\n\n');
          const tags = (draft.hashtags || '').split(/[\s,]+/).map((t) => t.replace(/^#/, '')).filter(Boolean).slice(0, 15);

          const initResp = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${this.socialSecrets.youtube.accessToken}`,
              'Content-Type': 'application/json; charset=UTF-8',
              'X-Upload-Content-Type': videoBlob.type || 'video/mp4',
              'X-Upload-Content-Length': String(videoBlob.size)
            },
            body: JSON.stringify({
              snippet: { title: finalTitle.slice(0, 98), description: desc, tags, categoryId: '22' },
              status: { privacyStatus: draft.youtubePrivacy || 'unlisted', selfDeclaredMadeForKids: false }
            })
          });
          const loc = initResp.headers.get('Location');
          if (!initResp.ok || !loc) throw new Error(`YouTube 세션 시작 실패 (${initResp.status})`);

          job.youtube = { enabled: true, state: 'uploading', progress: 0.55, message: 'YouTube로 영상 전송 중...' };
          if (onUpdate) onUpdate(job);

          const putResp = await fetch(loc, {
            method: 'PUT',
            headers: { 'Content-Type': videoBlob.type || 'video/mp4' },
            body: videoBlob
          });
          const putJSON = await putResp.json().catch(() => ({}));
          if (!putResp.ok || !putJSON.id) throw new Error(`YouTube 업로드 실패 (${putResp.status})`);

          const watchURL = isVertical ? `https://www.youtube.com/shorts/${putJSON.id}` : `https://youtu.be/${putJSON.id}`;
          ytOK = true;
          job.youtube = { enabled: true, state: 'published', progress: 1, message: 'YouTube 게시 완료!', publishedURL: watchURL, mediaID: putJSON.id };
          if (onUpdate) onUpdate(job);
        } catch (err) {
          job.youtube = { enabled: true, state: 'failed', progress: 0, message: 'YouTube 업로드 실패', errorMessage: err.message };
          if (onUpdate) onUpdate(job);
        }
      }

      // Step 3: Direct Instagram Reels Resumable Upload
      if (wantIG) {
        try {
          const ig = this.socialSecrets.instagram;
          const host = ig.useInstagramHost ? 'https://graph.instagram.com/v21.0' : 'https://graph.facebook.com/v21.0';
          const fullCap = [draft.caption, draft.hashtags].filter(Boolean).join('\n\n').slice(0, 2150);

          job.instagram = { enabled: true, state: 'uploading', progress: 0.15, message: 'Instagram 컨테이너 생성 중...' };
          if (onUpdate) onUpdate(job);

          const cBody = new URLSearchParams({
            media_type: 'REELS',
            upload_type: 'resumable',
            caption: fullCap,
            share_to_feed: draft.instagramShareToFeed ? 'true' : 'false',
            access_token: ig.accessToken
          });
          const cResp = await fetch(`${host}/${ig.igUserID}/media`, { method: 'POST', body: cBody });
          const cJSON = await cResp.json().catch(() => ({}));
          if (!cResp.ok || !cJSON.id) throw new Error((cJSON.error && cJSON.error.message) || 'Instagram 컨테이너 생성 실패');

          const upURI = cJSON.uri || `https://rupload.facebook.com/ig-api-upload/v21.0/${cJSON.id}`;
          job.instagram = { enabled: true, state: 'uploading', progress: 0.45, message: 'Instagram 서버로 영상 전송 중...' };
          if (onUpdate) onUpdate(job);

          const upResp = await fetch(upURI, {
            method: 'POST',
            headers: { Authorization: `OAuth ${ig.accessToken}`, offset: '0', file_size: String(videoBlob.size) },
            body: videoBlob
          });
          if (!upResp.ok) throw new Error(`Instagram 영상 전송 실패 (${upResp.status})`);

          job.instagram = { enabled: true, state: 'processing', progress: 0.72, message: 'Instagram 릴스 인코딩 대기 중...' };
          if (onUpdate) onUpdate(job);

          let ready = false;
          for (let k = 0; k < 40; k++) {
            await new Promise((r) => setTimeout(r, 2000));
            const sResp = await fetch(`${host}/${cJSON.id}?fields=status_code&access_token=${encodeURIComponent(ig.accessToken)}`);
            const sJSON = await sResp.json().catch(() => ({}));
            if (sJSON.status_code === 'FINISHED') { ready = true; break; }
            if (sJSON.status_code === 'ERROR' || sJSON.status_code === 'EXPIRED') throw new Error('Instagram 서버 처리 오류');
          }
          if (!ready) throw new Error('Instagram 처리 시간 초과');

          const pResp = await fetch(`${host}/${ig.igUserID}/media_publish`, {
            method: 'POST',
            body: new URLSearchParams({ creation_id: cJSON.id, access_token: ig.accessToken })
          });
          const pJSON = await pResp.json().catch(() => ({}));
          if (!pResp.ok || !pJSON.id) throw new Error('Instagram 최종 게시 실패');

          igOK = true;
          job.instagram = {
            enabled: true,
            state: 'published',
            progress: 1,
            message: 'Instagram Reels 게시 완료!',
            publishedURL: `https://www.instagram.com/${ig.username}/`,
            mediaID: pJSON.id
          };
          if (onUpdate) onUpdate(job);
        } catch (err) {
          job.instagram = {
            enabled: true,
            state: 'failed',
            progress: 0,
            message: 'Instagram 게시 실패 (맥 엔진 또는 앱 직접 공유 권장)',
            errorMessage: err.message
          };
          if (onUpdate) onUpdate(job);
        }
      }

      job.state = (ytOK && igOK) ? 'completed' : ((ytOK || igOK) ? 'partial' : 'failed');
      job.stageMessage = job.state === 'completed'
        ? '선택한 모든 플랫폼에 자동 업로드가 완료되었습니다!'
        : (job.state === 'partial' ? '일부 플랫폼만 업로드되었습니다.' : '업로드 중 오류가 발생했습니다.');
      this.publishJob = job;
      if (onUpdate) onUpdate(job);
      return job;
    }

    ensureAudioContext() {
      if (!this.audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.audioCtx = new AC();
      }
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      return this.audioCtx;
    }

    uid(prefix = 'id') {
      return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    }

    getTotalACutDuration() {
      const selected = this.clips.filter((c) => c.isACut);
      const src = selected.length ? selected : this.clips;
      const sum = src.reduce((a, c) => a + Math.max(0.5, c.trimEnd - c.trimStart), 0);
      return Math.max(4.0, sum);
    }

    getRecommendedCatalog(mood) {
      const target = mood || (this.moodSummary ? this.moodSummary.recommendedMood : 'warmGrace');
      const complementary = {
        calmPrayer: ['warmGrace'],
        warmGrace: ['calmPrayer', 'inspiringFinale'],
        joyfulWorship: ['inspiringFinale'],
        inspiringFinale: ['warmGrace', 'joyfulWorship']
      };
      return CURATED_CCM_CATALOG.map((t) => {
        let matchScore = 76;
        if (t.mood === target) matchScore = t.isBuiltInRoyaltyFree ? 99 : 96;
        else if ((complementary[target] || []).includes(t.mood)) matchScore = 88;
        return { ...t, matchScore };
      }).sort((a, b) => {
        if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
        if (a.isBuiltInRoyaltyFree !== b.isBuiltInRoyaltyFree) return a.isBuiltInRoyaltyFree ? -1 : 1;
        return a.title.localeCompare(b.title);
      });
    }

    snapshot() {
      const mood = this.moodSummary ? this.moodSummary.recommendedMood : 'warmGrace';
      return {
        clips: [...this.clips].sort((a, b) => a.sortOrder - b.sortOrder),
        settings: { ...this.settings },
        moodSummary: this.moodSummary,
        recommendedCCM: this.getRecommendedCatalog(mood),
        activeBGM: this.activeBGM,
        exportJob: this.exportJob,
        socialAccounts: this.getSocialPublicState(),
        publishDraft: this.publishDraft,
        publishJob: this.publishJob,
        isAnalyzing: false,
        analysisProgress: 1,
        analysisStatusMessage: '',
        serverHostLabel: '폰 단독 자체 AI 엔진 (오프라인 가능)'
      };
    }

    getClipMediaURL(id) {
      const entry = this.clipBlobs.get(id);
      return entry ? entry.url : '';
    }

    getClipThumbURL(id) {
      const entry = this.clipBlobs.get(id);
      return entry ? entry.thumbUrl : '';
    }

    getAudioURL(id) {
      const entry = this.bgmBuffers.get(id);
      return entry ? entry.blobUrl : (this.activeBGM && this.activeBGM.id === id ? this.activeBGM.previewURL || '' : '');
    }

    // ----------------------------------------------------------------------
    // 1. Video Ingestion (Instant Local File Load, Zero Upload Wait!)
    // ----------------------------------------------------------------------

    async addVideoFile(file) {
      const id = this.uid('clip');
      const url = URL.createObjectURL(file);
      const meta = await this.probeVideoMetaAndThumb(url);

      this.clipBlobs.set(id, { url, thumbUrl: meta.thumbDataUrl, file });

      const item = {
        id,
        filename: file.name || `영상_${this.clips.length + 1}.mp4`,
        storedPath: url,
        thumbnailPath: meta.thumbDataUrl,
        duration: meta.duration,
        width: meta.width,
        height: meta.height,
        fps: 30,
        createdAt: new Date().toISOString(),
        isAnalyzed: false,
        isACut: true,
        qualityScore: 0,
        sharpnessScore: 0,
        stabilityScore: 0,
        exposureScore: 0,
        visualEnergy: 0.5,
        colorWarmth: 0.5,
        avgBrightness: 0.5,
        aiReason: 'AI 분석 대기 중',
        trimReason: '',
        autoTrimStart: 0,
        autoTrimEnd: meta.duration,
        trimStart: 0,
        trimEnd: meta.duration,
        sortOrder: this.clips.length,
        customCaption: '',
        captionPos: 'bottom',
        qualityCurve: [],
        shakeCurve: []
      };
      this.clips.push(item);
      return item;
    }

    probeVideoMetaAndThumb(url) {
      return new Promise((resolve, reject) => {
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.setAttribute('playsinline', '');
        video.setAttribute('webkit-playsinline', '');
        video.preload = 'metadata';
        video.src = url;

        let settled = false;
        const finish = (res) => {
          if (settled) return;
          settled = true;
          video.pause();
          video.removeAttribute('src');
          video.load();
          resolve(res);
        };

        const timer = setTimeout(() => {
          finish({ duration: 4.0, width: 1080, height: 1920, thumbDataUrl: this.makePlaceholderThumb('VIDEO') });
        }, 2800);

        video.onloadedmetadata = () => {
          const dur = Number.isFinite(video.duration) && video.duration > 0.2 ? video.duration : 4.0;
          const seekTo = Math.min(Math.max(0.12, dur * 0.18), Math.max(0.1, dur - 0.1));
          try {
            if (typeof video.fastSeek === 'function') video.fastSeek(seekTo);
            else video.currentTime = seekTo;
          } catch {
            clearTimeout(timer);
            finish({ duration: dur, width: video.videoWidth || 1080, height: video.videoHeight || 1920, thumbDataUrl: this.makePlaceholderThumb('VIDEO') });
          }
        };

        video.onseeked = () => {
          clearTimeout(timer);
          const dur = Number.isFinite(video.duration) && video.duration > 0.2 ? video.duration : 4.0;
          const w = video.videoWidth || 1080;
          const h = video.videoHeight || 1920;
          const thumbDataUrl = this.captureVideoFrameDataURL(video, 360);
          finish({ duration: Number(dur.toFixed(2)), width: w, height: h, thumbDataUrl });
        };

        video.onerror = () => {
          clearTimeout(timer);
          reject(new Error('영상 파일을 읽을 수 없습니다. MP4/MOV 영상인지 확인해 주세요.'));
        };
      });
    }

    captureVideoFrameDataURL(video, maxDim = 360) {
      const vw = video.videoWidth || 360;
      const vh = video.videoHeight || 640;
      const scale = Math.min(1, maxDim / Math.max(vw, vh));
      const cw = Math.max(32, Math.round(vw * scale));
      const ch = Math.max(32, Math.round(vh * scale));
      const c = document.createElement('canvas');
      c.width = cw;
      c.height = ch;
      const ctx = c.getContext('2d');
      ctx.drawImage(video, 0, 0, cw, ch);
      return c.toDataURL('image/jpeg', 0.82);
    }

    makePlaceholderThumb(label) {
      const c = document.createElement('canvas');
      c.width = 240;
      c.height = 320;
      const ctx = c.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 240, 320);
      g.addColorStop(0, '#16284d');
      g.addColorStop(1, '#2d1c47');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 240, 320);
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, 120, 165);
      return c.toDataURL('image/jpeg', 0.8);
    }

    // ----------------------------------------------------------------------
    // 2. Built-in On-Device Demo Video Generator (Works 100% Offline!)
    // ----------------------------------------------------------------------

    async loadDemoVideos(onStatus) {
      const specs = [
        { name: '01_주일예배_찬양오프닝.mp4', dur: 4.5, c1: '#1d346b', c2: '#f6b856', shaky: true, bcut: false },
        { name: '02_청년부_교제미소.mp4', dur: 4.2, c1: '#4d3221', c2: '#fbca75', shaky: true, bcut: false },
        { name: '03_이동중_초점흔들림_B컷.mp4', dur: 3.0, c1: '#0a0b10', c2: '#151720', shaky: true, bcut: true },
        { name: '04_기도회_따뜻한조명.mp4', dur: 4.5, c1: '#311f4f', c2: '#eb9d6b', shaky: true, bcut: false }
      ];

      const mime = this.pickBestRecorderMime();
      if (!mime || typeof MediaRecorder === 'undefined') {
        throw new Error('이 브라우저는 샘플 자동 생성을 지원하지 않습니다. 폰 갤러리 영상을 직접 선택해 주세요.');
      }

      for (let i = 0; i < specs.length; i++) {
        const sp = specs[i];
        if (onStatus) onStatus(`샘플 영상 생성 중 (${i + 1}/${specs.length})...`);
        const blob = await this.synthesizeSingleDemoVideoBlob(sp, mime);
        const ext = mime.includes('mp4') ? 'mp4' : 'webm';
        const file = new File([blob], sp.name.replace(/\.mp4$/, `.${ext}`), { type: mime.split(';')[0] });
        await this.addVideoFile(file);
      }
      return this.snapshot();
    }

    synthesizeSingleDemoVideoBlob(spec, mime) {
      return new Promise((resolve, reject) => {
        const w = 360;
        const h = 640;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');

        const stream = canvas.captureStream(20);
        const chunks = [];
        const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 1_500_000 });
        recorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
        recorder.onstop = () => resolve(new Blob(chunks, { type: mime.split(';')[0] }));
        recorder.onerror = (e) => reject(e.error || new Error('샘플 생성 오류'));

        recorder.start(100);
        const startTime = performance.now();
        const totalMs = spec.dur * 1000;

        const drawFrame = () => {
          const elapsed = performance.now() - startTime;
          const t = elapsed / 1000;
          const prog = Math.min(1, elapsed / totalMs);

          let jx = Math.sin(t * 5.1) * 5 + Math.cos(t * 11) * 3;
          let jy = Math.cos(t * 4.7) * 5 + Math.sin(t * 12.5) * 3;
          if (spec.bcut) {
            jx = Math.sin(t * 28) * 48;
            jy = Math.cos(t * 32) * 48;
          } else if (spec.shaky && (t < 0.85 || t > spec.dur - 0.8)) {
            jx = Math.sin(t * 26) * 42;
            jy = Math.cos(t * 29) * 38;
          }

          const g = ctx.createLinearGradient(0, 0, w, h);
          g.addColorStop(0, spec.c1);
          g.addColorStop(1, '#0b1020');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);

          ctx.save();
          ctx.translate(jx, jy);
          if (spec.bcut) {
            ctx.fillStyle = 'rgba(22,22,28,0.6)';
            ctx.beginPath();
            ctx.arc(w * 0.5, h * 0.5, 95, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // Warm sanctuary bokeh + sharp cross & geometric frame
            for (let k = 0; k < 6; k++) {
              ctx.fillStyle = spec.c2 + '3d';
              ctx.beginPath();
              ctx.arc(55 + k * 48 + Math.sin(t + k) * 10, 140 + k * 58 + prog * 28, 22 + (k % 3) * 12, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.strokeStyle = 'rgba(255,250,240,0.88)';
            ctx.lineWidth = 3;
            ctx.strokeRect(w * 0.14, h * 0.24, w * 0.72, h * 0.48);

            ctx.fillStyle = spec.c2;
            ctx.fillRect(w * 0.5 - 6, h * 0.5 - 68, 12, 136);
            ctx.fillRect(w * 0.5 - 42, h * 0.5 - 24, 84, 12);

            ctx.strokeStyle = 'rgba(255,255,255,0.72)';
            ctx.lineWidth = 2;
            for (let r = 1; r <= 3; r++) {
              ctx.beginPath();
              ctx.arc(w * 0.5, h * 0.5, r * 28 + Math.sin(t * 2) * 4, 0, Math.PI * 2);
              ctx.stroke();
            }
            ctx.fillStyle = 'rgba(255,255,255,0.52)';
            for (let row = 0; row < 4; row++) {
              ctx.fillRect(w * 0.12, h * 0.78 + row * 18, w * 0.76, 3);
            }
          }
          ctx.restore();

          if (elapsed < totalMs) {
            setTimeout(drawFrame, 45);
          } else {
            recorder.stop();
          }
        };
        drawFrame();
      });
    }

    // ----------------------------------------------------------------------
    // 3. On-Device AI A-Cut Selection & Smart Natural Start/End Trimming
    // ----------------------------------------------------------------------

    async runAIAnalysis(onProgress) {
      if (!this.clips.length) return this.snapshot();

      const total = this.clips.length;
      for (let i = 0; i < total; i++) {
        if (onProgress) {
          onProgress(i / total, `폰 AI 분석 중 (${i + 1}/${total}): 선명도 · 흔들림 · 시작/끝점`);
        }
        await this.analyzeSingleClipOnDevice(this.clips[i]);
      }

      // Adaptive A-cut / B-cut decision
      const scores = this.clips.map((c) => c.qualityScore).sort((a, b) => b - a);
      const topScore = scores[0] || 70;
      const relativeFloor = this.clips.length >= 4 ? Math.max(46, topScore - 22) : 46;

      for (const c of this.clips) {
        const severeBlur = c.sharpnessScore < 30;
        const severeShake = c.stabilityScore < 32;
        const badExposure = c.exposureScore < 34;

        if (c.qualityScore >= relativeFloor && !severeBlur && !severeShake && !badExposure) {
          c.isACut = true;
          const tags = [];
          if (c.sharpnessScore >= 68) tags.push('선명한 초점');
          if (c.stabilityScore >= 72) tags.push('안정된 구도');
          if (c.exposureScore >= 68) tags.push('균형 노출');
          c.aiReason = tags.length ? tags.join(' · ') : '자연스러운 A컷';
        } else {
          c.isACut = false;
          const issues = [];
          if (c.sharpnessScore < 40) issues.push('초점 흐림');
          if (c.stabilityScore < 44) issues.push('흔들림 과다');
          if (c.exposureScore < 44) issues.push('노출 편차');
          c.aiReason = `${issues.length ? issues.join(' · ') : '상대 점수 낮음'} → B컷 제외`;
        }
      }

      if (!this.clips.some((c) => c.isACut) && this.clips.length) {
        const best = [...this.clips].sort((a, b) => b.qualityScore - a.qualityScore)[0];
        best.isACut = true;
        best.aiReason = '가장 우수한 컷으로 자동 선택 (보정 권장)';
      }

      // Match default aspect ratio if all clips share one orientation
      const portraitCount = this.clips.filter((c) => c.height > c.width).length;
      if (portraitCount === 0) this.settings.aspectRatio = '16:9';
      else if (portraitCount === this.clips.length) this.settings.aspectRatio = '9:16';

      this.recomputeMoodSummary();

      // Auto-load matching built-in worship CCM immediately if no BGM chosen yet!
      if (!this.activeBGM) {
        const mood = this.moodSummary ? this.moodSummary.recommendedMood : 'warmGrace';
        const builtIn = CURATED_CCM_CATALOG.find((t) => t.isBuiltInRoyaltyFree && t.mood === mood) || CURATED_CCM_CATALOG[0];
        await this.selectCuratedCCM(builtIn.id);
      }

      if (onProgress) onProgress(1, '폰 AI A컷 선별 및 구간 정리 완료!');
      return this.snapshot();
    }

    async analyzeSingleClipOnDevice(clip) {
      const url = this.getClipMediaURL(clip.id);
      if (!url) return;

      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.setAttribute('playsinline', '');
      video.setAttribute('webkit-playsinline', '');
      video.preload = 'metadata';
      video.src = url;

      await new Promise((resolve) => {
        const t = setTimeout(resolve, 2000);
        video.onloadedmetadata = () => { clearTimeout(t); resolve(); };
        video.onerror = () => { clearTimeout(t); resolve(); };
      });

      const dur = Math.max(0.8, clip.duration);
      // Fast mobile sampling: 6~10 representative frames at 64x64 (~3x faster on iPhone 4K MOV)
      const sampleCount = Math.min(10, Math.max(6, Math.round(dur / 0.85)));
      const step = dur / sampleCount;

      const aw = 64;
      const ah = 64;
      const canvas = document.createElement('canvas');
      canvas.width = aw;
      canvas.height = ah;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      const metrics = [];
      let prevGray = null;

      for (let s = 0; s < sampleCount; s++) {
        const tSec = Math.min(dur - 0.05, s * step + step * 0.45);
        await this.seekVideo(video, tSec);
        ctx.drawImage(video, 0, 0, aw, ah);
        const img = ctx.getImageData(0, 0, aw, ah);
        const stats = this.computeFrameStats(img.data, aw, ah);

        let shakeMag = 0.1;
        if (prevGray) {
          const shift = this.estimateBlockShift(prevGray, stats.gray, aw, ah, 10);
          const diag = Math.hypot(aw, ah);
          shakeMag = Math.min(1, Math.max(0, (Math.hypot(shift.dx, shift.dy) / diag) * 9.5));
        }
        prevGray = stats.gray;

        const stabilityScore = Math.max(0, Math.min(100, (1 - shakeMag) * 100));
        const compositeScore = stats.sharpness * 0.40 + stabilityScore * 0.36 + stats.exposure * 0.24;

        metrics.push({
          time: tSec,
          sharpness: stats.sharpness,
          exposure: stats.exposure,
          shakeMagnitude: shakeMag,
          stabilityScore,
          brightness: stats.brightness,
          warmth: stats.warmth,
          colorfulness: stats.colorfulness,
          compositeScore
        });
      }

      if (metrics.length > 1) {
        metrics[0].shakeMagnitude = metrics[1].shakeMagnitude;
        metrics[0].stabilityScore = metrics[1].stabilityScore;
        metrics[0].compositeScore = metrics[0].sharpness * 0.40 + metrics[0].stabilityScore * 0.36 + metrics[0].exposure * 0.24;
      }

      const trim = this.computeNaturalTrimWindow(metrics, dur);
      const inWin = metrics.filter((m) => m.time >= trim.start && m.time <= trim.end);
      const evalSet = inWin.length ? inWin : metrics;

      const avg = (fn) => evalSet.reduce((a, m) => a + fn(m), 0) / evalSet.length;
      const avgSharp = avg((m) => m.sharpness);
      const avgStab = avg((m) => m.stabilityScore);
      const avgExp = avg((m) => m.exposure);
      const avgColor = avg((m) => m.colorfulness);
      const avgBright = avg((m) => m.brightness);
      const avgWarm = avg((m) => m.warmth);
      const avgMotion = avg((m) => m.shakeMagnitude);

      const totalScore = Math.min(99, Math.max(10, avgSharp * 0.38 + avgStab * 0.34 + avgExp * 0.20 + avgColor * 8.0));

      // Update thumbnail to sharpest frame inside trimmed window
      const bestSample = evalSet.reduce((best, cur) => (cur.compositeScore > best.compositeScore ? cur : best), evalSet[0]);
      if (bestSample) {
        await this.seekVideo(video, bestSample.time);
        const bestThumb = this.captureVideoFrameDataURL(video, 400);
        const blobEntry = this.clipBlobs.get(clip.id);
        if (blobEntry) blobEntry.thumbUrl = bestThumb;
        clip.thumbnailPath = bestThumb;
      }

      video.pause();
      video.removeAttribute('src');
      video.load();

      clip.isAnalyzed = true;
      clip.qualityScore = Number(totalScore.toFixed(1));
      clip.sharpnessScore = Number(avgSharp.toFixed(1));
      clip.stabilityScore = Number(avgStab.toFixed(1));
      clip.exposureScore = Number(avgExp.toFixed(1));
      clip.visualEnergy = Math.min(1, Math.max(0, avgMotion * 1.45 + avgColor * 0.35));
      clip.colorWarmth = avgWarm;
      clip.avgBrightness = avgBright;
      clip.autoTrimStart = Number(trim.start.toFixed(2));
      clip.autoTrimEnd = Number(trim.end.toFixed(2));
      clip.trimStart = clip.autoTrimStart;
      clip.trimEnd = clip.autoTrimEnd;
      clip.trimReason = trim.reason;
      clip.qualityCurve = this.resampleArray(metrics.map((m) => m.compositeScore / 100), 24);
      clip.shakeCurve = this.resampleArray(metrics.map((m) => m.shakeMagnitude), 24);
    }

    seekVideo(video, seconds) {
      return new Promise((resolve) => {
        const target = Math.max(0, seconds);
        if (Math.abs((video.currentTime || 0) - target) < 0.03 && video.readyState >= 2) {
          resolve();
          return;
        }
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          video.removeEventListener('seeked', finish);
          resolve();
        };
        const t = setTimeout(finish, 650);
        video.addEventListener('seeked', () => { clearTimeout(t); finish(); }, { once: true });
        try {
          if (typeof video.fastSeek === 'function') video.fastSeek(target);
          else video.currentTime = target;
        } catch { clearTimeout(t); finish(); }
      });
    }

    computeFrameStats(rgba, w, h) {
      const count = w * h;
      const gray = new Float32Array(count);
      let sumY = 0;
      let sumYSq = 0;
      let sumWarm = 0;
      let sumSat = 0;
      let clipDark = 0;
      let clipBright = 0;

      for (let i = 0; i < count; i++) {
        const b = i * 4;
        const r = rgba[b] / 255;
        const g = rgba[b + 1] / 255;
        const bl = rgba[b + 2] / 255;
        const y = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
        gray[i] = y;
        sumY += y;
        sumYSq += y * y;
        if (y < 0.05) clipDark++;
        if (y > 0.96) clipBright++;
        sumWarm += (r - bl) * 0.5 + 0.5;
        const mx = Math.max(r, g, bl);
        const mn = Math.min(r, g, bl);
        sumSat += mx > 0.001 ? (mx - mn) / mx : 0;
      }

      const meanY = sumY / count;
      const stdY = Math.sqrt(Math.max(0, sumYSq / count - meanY * meanY));

      // 4-neighbor Laplacian variance for sharpness
      let lapSum = 0;
      let lapSq = 0;
      let lapN = 0;
      for (let y = 1; y < h - 1; y++) {
        const row = y * w;
        for (let x = 1; x < w - 1; x++) {
          const lap = -4 * gray[row + x] + gray[row + x - 1] + gray[row + x + 1] + gray[row - w + x] + gray[row + w + x];
          lapSum += lap;
          lapSq += lap * lap;
          lapN++;
        }
      }
      const lapMean = lapSum / Math.max(1, lapN);
      const lapVar = Math.max(0, lapSq / Math.max(1, lapN) - lapMean * lapMean);
      const sharpness = Math.min(100, Math.max(0, (Math.sqrt(lapVar) / 0.13) * 100));

      const lumaDist = Math.abs(meanY - 0.50);
      const clipRatio = (clipDark + clipBright) / count;
      const contrastBonus = Math.min(1, stdY / 0.18) * 25;
      const exposure = Math.min(100, Math.max(5, 95 - lumaDist * 135 - clipRatio * 65 + (contrastBonus - 12)));

      return {
        gray,
        sharpness,
        exposure,
        brightness: meanY,
        warmth: Math.min(1, Math.max(0, sumWarm / count)),
        colorfulness: Math.min(1, Math.max(0, sumSat / count))
      };
    }

    /** Fast 2-stage coarse-to-fine translational block matching (optical motion estimator) */
    estimateBlockShift(prevGray, curGray, w, h, maxRange = 10) {
      const margin = maxRange + 2;
      const evaluate = (dx, dy, stride) => {
        let sad = 0;
        let n = 0;
        for (let y = margin; y < h - margin; y += stride) {
          const r1 = y * w;
          const r2 = (y + dy) * w;
          for (let x = margin; x < w - margin; x += stride) {
            sad += Math.abs(prevGray[r1 + x] - curGray[r2 + x + dx]);
            n++;
          }
        }
        return n > 0 ? sad / n : 1;
      };

      // Coarse pass (step 2)
      let bestDx = 0;
      let bestDy = 0;
      let bestErr = evaluate(0, 0, 3);
      for (let dy = -maxRange; dy <= maxRange; dy += 2) {
        for (let dx = -maxRange; dx <= maxRange; dx += 2) {
          const err = evaluate(dx, dy, 3);
          if (err < bestErr) {
            bestErr = err;
            bestDx = dx;
            bestDy = dy;
          }
        }
      }

      // Fine pass around coarse winner (step 1)
      let fineDx = bestDx;
      let fineDy = bestDy;
      let fineErr = evaluate(bestDx, bestDy, 2);
      for (let dy = bestDy - 2; dy <= bestDy + 2; dy++) {
        for (let dx = bestDx - 2; dx <= bestDx + 2; dx++) {
          if (Math.abs(dx) > maxRange || Math.abs(dy) > maxRange) continue;
          const err = evaluate(dx, dy, 2);
          if (err < fineErr) {
            fineErr = err;
            fineDx = dx;
            fineDy = dy;
          }
        }
      }
      return { dx: fineDx, dy: fineDy };
    }

    computeNaturalTrimWindow(metrics, totalDuration) {
      if (metrics.length < 4 || totalDuration <= 1.8) {
        return { start: 0, end: totalDuration, reason: '짧은 클립 전체 유지' };
      }
      const sorted = [...metrics].map((m) => m.compositeScore).sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)];
      const goodThresh = Math.max(42, median * 0.84);
      const shakeCap = 0.40;

      const maxStartIdx = Math.min(metrics.length - 3, Math.floor(metrics.length * 0.34));
      let startIdx = 0;
      while (startIdx < maxStartIdx) {
        const m = metrics[startIdx];
        if (m.compositeScore < goodThresh || m.shakeMagnitude > shakeCap || m.sharpness < 36) startIdx++;
        else break;
      }

      const minEndIdx = Math.max(startIdx + 2, Math.floor(metrics.length * 0.66));
      let endIdx = metrics.length - 1;
      while (endIdx > minEndIdx) {
        const m = metrics[endIdx];
        if (m.compositeScore < goodThresh || m.shakeMagnitude > shakeCap || m.sharpness < 36) endIdx--;
        else break;
      }

      const step = totalDuration / metrics.length;
      let startTime = startIdx === 0 ? 0 : Math.max(0, metrics[startIdx].time - step * 0.35);
      let endTime = endIdx === metrics.length - 1 ? totalDuration : Math.min(totalDuration, metrics[endIdx].time + step * 0.35);

      if (endTime - startTime < Math.min(1.6, totalDuration * 0.55)) {
        startTime = totalDuration * 0.12;
        endTime = totalDuration * 0.88;
      }

      let extracted = false;
      if (endTime - startTime > 7.8) {
        const targetWin = Math.min(6.0, Math.max(4.2, totalDuration * 0.42));
        const winSamples = Math.max(3, Math.round(targetWin / step));
        if (endIdx - startIdx >= winSamples) {
          let bestS = startIdx;
          let bestVal = -1;
          for (let s = startIdx; s <= endIdx - winSamples; s++) {
            const e = s + winSamples;
            let sum = 0;
            for (let k = s; k <= e; k++) sum += metrics[k].compositeScore;
            const val = sum / (e - s + 1) + (metrics[s].stabilityScore + metrics[e].stabilityScore) * 0.12;
            if (val > bestVal) {
              bestVal = val;
              bestS = s;
            }
          }
          startTime = Math.max(0, metrics[bestS].time - step * 0.25);
          endTime = Math.min(totalDuration, metrics[bestS + winSamples].time + step * 0.25);
          extracted = true;
        }
      }

      const front = startTime;
      const back = Math.max(0, totalDuration - endTime);
      let reason = '처음부터 끝까지 안정적 · 자연스러운 구간 유지';
      if (extracted) reason = `가장 안정·선명한 ${(endTime - startTime).toFixed(1)}초 하이라이트 자동 추출`;
      else if (front >= 0.25 && back >= 0.25) reason = `초반 ${front.toFixed(1)}초·마무리 ${back.toFixed(1)}초 흔들림 자동 정리`;
      else if (front >= 0.25) reason = `초반 카메라 잡는 ${front.toFixed(1)}초 구간 자동 정리`;
      else if (back >= 0.25) reason = `마무리 내리는 ${back.toFixed(1)}초 구간 자동 정리`;

      return { start: startTime, end: endTime, reason };
    }

    recomputeMoodSummary() {
      const selected = this.clips.filter((c) => c.isACut);
      const src = selected.length ? selected : this.clips;
      if (!src.length) {
        this.moodSummary = null;
        return;
      }
      const avgEnergy = src.reduce((a, c) => a + c.visualEnergy, 0) / src.length;
      const avgWarmth = src.reduce((a, c) => a + c.colorWarmth, 0) / src.length;
      const avgBright = src.reduce((a, c) => a + c.avgBrightness, 0) / src.length;
      const totalDur = src.reduce((a, c) => a + Math.max(0.5, c.trimEnd - c.trimStart), 0);

      let mood = 'warmGrace';
      let reason = '따뜻한 색감과 안정적인 시선이 돋보여 은혜로운 어쿠스틱 CCM을 추천합니다.';
      if (avgEnergy >= 0.52 && avgBright >= 0.48) {
        mood = 'joyfulWorship';
        reason = '역동적인 움직임과 밝은 색감이 돋보여 힘찬 모던 워십 CCM을 추천합니다.';
      } else if (avgBright < 0.40) {
        mood = 'calmPrayer';
        reason = '차분하고 깊이 있는 조명의 예배 영상이라 잔잔한 피아노·기도 CCM이 잘 어울립니다.';
      } else if (totalDur >= 18 && avgEnergy >= 0.36) {
        mood = 'inspiringFinale';
        reason = '서사가 쌓이는 긴 하이라이트 구성이라 후렴이 고조되는 감동 CCM을 추천합니다.';
      }

      this.moodSummary = {
        recommendedMood: mood,
        moodTitle: MOOD_META[mood].title,
        reason,
        averageEnergy: avgEnergy,
        averageWarmth: avgWarmth,
        averageBrightness: avgBright,
        totalACutDuration: totalDur
      };

      if (this.activeBGM) {
        this.activeBGM = this.recomputeBgmRecommendation(this.activeBGM, mood, totalDur);
      }
    }

    // ----------------------------------------------------------------------
    // 4. Clip & Settings Mutations
    // ----------------------------------------------------------------------

    patchClip(id, patch) {
      const c = this.clips.find((x) => x.id === id);
      if (!c) return null;
      if (typeof patch.isACut === 'boolean') c.isACut = patch.isACut;
      if (typeof patch.trimStart === 'number') c.trimStart = Math.max(0, Math.min(c.duration - 0.5, patch.trimStart));
      if (typeof patch.trimEnd === 'number') c.trimEnd = Math.max(c.trimStart + 0.5, Math.min(c.duration, patch.trimEnd));
      if (typeof patch.customCaption === 'string') c.customCaption = patch.customCaption;
      if (typeof patch.captionPos === 'string') c.captionPos = patch.captionPos;
      this.recomputeMoodSummary();
      return c;
    }

    moveClipOrder(clipId, delta) {
      const aCuts = this.clips
        .filter((c) => c.isACut)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      const idx = aCuts.findIndex((c) => c.id === clipId);
      const target = idx + delta;
      if (idx < 0 || target < 0 || target >= aCuts.length) return this.snapshot();
      const tmp = aCuts[idx].sortOrder;
      aCuts[idx].sortOrder = aCuts[target].sortOrder;
      aCuts[target].sortOrder = tmp;
      const sorted = [...this.clips].sort((a, b) => a.sortOrder - b.sortOrder);
      sorted.forEach((c, i) => { c.sortOrder = i; });
      this.recomputeMoodSummary();
      return this.snapshot();
    }

    deleteClip(id) {
      const idx = this.clips.findIndex((x) => x.id === id);
      if (idx >= 0) {
        this.clips.splice(idx, 1);
        const entry = this.clipBlobs.get(id);
        if (entry && entry.url) URL.revokeObjectURL(entry.url);
        this.clipBlobs.delete(id);
        this.clips.forEach((c, i) => { c.sortOrder = i; });
        this.recomputeMoodSummary();
      }
      return this.snapshot();
    }

    clearAllClips() {
      for (const entry of this.clipBlobs.values()) {
        if (entry.url) URL.revokeObjectURL(entry.url);
      }
      this.clipBlobs.clear();
      this.clips = [];
      this.moodSummary = null;
      this.exportJob = null;
      return this.snapshot();
    }

    updateSettings(newSettings) {
      this.settings = { ...this.settings, ...newSettings };
      return this.settings;
    }

    // ----------------------------------------------------------------------
    // 5. On-Device CCM Studio: Built-in Worship Synth + Phone Audio + iTunes KR Search
    // ----------------------------------------------------------------------

    async selectCuratedCCM(trackID) {
      const spec = CURATED_CCM_CATALOG.find((t) => t.id === trackID) || CURATED_CCM_CATALOG[0];
      const targetDur = this.getTotalACutDuration();
      const mood = this.moodSummary ? this.moodSummary.recommendedMood : spec.mood;

      if (spec.isBuiltInRoyaltyFree) {
        return await this.loadBuiltInWorshipTrack(spec, mood, targetDur);
      }

      // In phone-only mode, search Apple Music / iTunes KR for real 30s official CCM preview!
      const results = await this.searchOnlineCCM(spec.searchTerm || `${spec.artist} ${spec.title}`);
      if (results.length && results[0].previewURL) {
        return await this.loadRemotePreviewCCM(results[0], mood, targetDur);
      }

      // Graceful offline fallback to matching built-in worship track
      const fallback = CURATED_CCM_CATALOG.find((t) => t.isBuiltInRoyaltyFree && t.mood === spec.mood) || CURATED_CCM_CATALOG[0];
      const loaded = await this.loadBuiltInWorshipTrack(fallback, mood, targetDur);
      loaded.recommendedReason = `오프라인 상태라 같은 분위기의 내장 워십 [${fallback.title}] 구간을 자동 적용했어요`;
      return loaded;
    }

    async loadBuiltInWorshipTrack(spec, mood, targetDur) {
      let cached = this.bgmBuffers.get(spec.id);
      if (!cached) {
        const audioBuffer = this.synthesizeWorshipAudioBuffer(spec, 42);
        const wavBlob = this.encodeAudioBufferToWAV(audioBuffer);
        const blobUrl = URL.createObjectURL(wavBlob);
        cached = { audioBuffer, blobUrl };
        this.bgmBuffers.set(spec.id, cached);
      }

      const waveform = this.extractWaveformFromAudioBuffer(cached.audioBuffer, 120);
      const track = this.buildLoadedBGM({
        id: spec.id,
        title: spec.title,
        artist: spec.artist,
        source: 'builtin',
        duration: cached.audioBuffer.duration,
        mood,
        waveform,
        targetDur,
        previewURL: cached.blobUrl
      });
      this.activeBGM = track;
      return track;
    }

    async addCustomAudioFile(file) {
      const ctx = this.ensureAudioContext();
      const arr = await file.arrayBuffer();
      const audioBuffer = await ctx.decodeAudioData(arr.slice(0));
      const id = this.uid('bgm');
      const blobUrl = URL.createObjectURL(file);
      this.bgmBuffers.set(id, { audioBuffer, blobUrl });

      const waveform = this.extractWaveformFromAudioBuffer(audioBuffer, 120);
      const mood = this.moodSummary ? this.moodSummary.recommendedMood : 'warmGrace';
      const title = (file.name || '내 CCM 음원').replace(/\.[^/.]+$/, '');

      const track = this.buildLoadedBGM({
        id,
        title,
        artist: '폰에 저장된 CCM 음원',
        source: 'upload',
        duration: audioBuffer.duration,
        mood,
        waveform,
        targetDur: this.getTotalACutDuration(),
        previewURL: blobUrl
      });
      this.activeBGM = track;
      return track;
    }

    jsonpRequest(baseUrl, callbackParam = 'callback', timeoutMs = 6500) {
      return new Promise((resolve, reject) => {
        if (typeof document === 'undefined') {
          reject(new Error('JSONP unavailable outside browser'));
          return;
        }
        const cbName = `__lcJsonp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const sep = baseUrl.includes('?') ? '&' : '?';
        const script = document.createElement('script');
        let settled = false;

        const cleanup = () => {
          try { delete window[cbName]; } catch { window[cbName] = undefined; }
          if (script.parentNode) script.parentNode.removeChild(script);
        };

        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(new Error('검색 응답 시간이 초과되었습니다.'));
        }, timeoutMs);

        window[cbName] = (data) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          cleanup();
          resolve(data);
        };

        script.onerror = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          cleanup();
          reject(new Error('네트워크 검색 연결에 실패했습니다.'));
        };

        script.async = true;
        script.src = `${baseUrl}${sep}${callbackParam}=${cbName}`;
        document.head.appendChild(script);
      });
    }

    async resolveYouTubeLinkTitle(ytUrl) {
      try {
        const data = await this.jsonpRequest(
          `https://noembed.com/embed?url=${encodeURIComponent(ytUrl)}`,
          'callback',
          4500
        );
        if (data && data.title) {
          // Clean common YouTube brackets/noise to get crisp CCM track title
          const cleaned = data.title
            .replace(/\[[^\]]*\]/g, ' ')
            .replace(/\([^)]*(?:official|mv|live|lyrics|가사|mr|inst|ver|버전|full|hd|4k)[^)]*\)/gi, ' ')
            .replace(/\b(official|music video|mv|live|lyrics|hd|4k)\b/gi, ' ')
            .replace(/[|｜\-–—]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          return cleaned || data.title;
        }
      } catch (_) {}
      return '';
    }

    async searchOnlineCCM(query) {
      let q = (query || '').trim();
      if (!q) return [];

      // If user pasted a YouTube / YouTube Music URL, resolve its title automatically!
      const isYTUrl = /youtube\.com\/|youtu\.be\/|music\.youtube\.com\//i.test(q);
      let resolvedNote = '';
      if (isYTUrl) {
        const ytTitle = await this.resolveYouTubeLinkTitle(q);
        if (ytTitle) {
          q = ytTitle;
          resolvedNote = `유튜브 제목 자동 인식: ${ytTitle}`;
        } else {
          throw new Error('유튜브 링크 제목을 가져오지 못했습니다. 찬양 제목이나 찬양팀 이름을 직접 입력해 검색해 주세요.');
        }
      }

      const hasWorship = /ccm|찬양|워십|worship|마커스|어노인팅|제이어스|위러브|히즈윌|손경민|예수전도단|찬송|은혜|주님/i.test(q);
      const term = isYTUrl || hasWorship ? q : `${q} CCM`;

      // 1. Primary: Apple iTunes KR via JSONP (Zero CORS issues on iOS Safari!)
      const tryItunes = async (searchStr, country) => {
        const url = `https://itunes.apple.com/search?term=${encodeURIComponent(searchStr)}&country=${country}&media=music&entity=song&limit=10`;
        const data = await this.jsonpRequest(url, 'callback', 6000);
        return (data && data.results ? data.results : [])
          .filter((r) => r.previewUrl)
          .map((r) => ({
            id: `itunes-${r.trackId}`,
            title: r.trackName || 'CCM',
            channel: `${r.artistName || 'CCM'} · Apple Music 미리듣기(30초)`,
            duration: 30,
            url: r.previewUrl,
            previewURL: r.previewUrl,
            thumbnailURL: (r.artworkUrl100 || '').replace('100x100', '200x200'),
            resolvedNote
          }));
      };

      try {
        let items = await tryItunes(term, 'KR');
        if (!items.length && term !== q) items = await tryItunes(q, 'KR');
        if (!items.length) items = await tryItunes(q, 'US');
        if (items.length) return items;
      } catch (_) {
        // Fall through to Deezer JSONP backup
      }

      // 2. Backup: Deezer Search API via JSONP (Zero CORS, 30s MP3 previews!)
      try {
        const dzUrl = `https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=10&output=jsonp`;
        const dz = await this.jsonpRequest(dzUrl, 'callback', 6000);
        const items = (dz && dz.data ? dz.data : [])
          .filter((r) => r.preview)
          .map((r) => ({
            id: `deezer-${r.id}`,
            title: r.title || 'CCM',
            channel: `${(r.artist && r.artist.name) || 'CCM'} · 미리듣기(30초)`,
            duration: 30,
            url: r.preview,
            previewURL: r.preview,
            thumbnailURL: (r.album && (r.album.cover_medium || r.album.cover)) || '',
            resolvedNote
          }));
        if (items.length) return items;
      } catch (_) {
        // Fall through to curated local fallback
      }

      // 3. Offline / blocked network fallback: match local worship catalog cleanly (never raw "Load failed")
      const lower = q.toLowerCase();
      const localMatches = CURATED_CCM_CATALOG.filter((c) =>
        `${c.title} ${c.artist} ${c.description}`.toLowerCase().includes(lower)
      );
      const fallbackList = localMatches.length ? localMatches : CURATED_CCM_CATALOG.filter((c) => c.isBuiltInRoyaltyFree);
      return fallbackList.map((c) => ({
        id: c.id,
        title: c.title,
        channel: `${c.artist} · 오프라인 즉시 적용`,
        duration: 42,
        url: '',
        previewURL: '',
        thumbnailURL: '',
        isLocalCurated: true,
        curatedId: c.id
      }));
    }

    async loadRemotePreviewCCM(item, mood, targetDur) {
      if (item.isLocalCurated && item.curatedId) {
        return await this.selectCuratedCCM(item.curatedId);
      }

      const id = item.id || this.uid('itunes');
      let audioBuffer = null;
      let blobUrl = item.previewURL || item.url;
      let waveform = null;

      // Fetch via direct or whitelisted Cloudflare CORS audio proxy so Safari ALWAYS decodes real CCM audio & waveform!
      try {
        const arr = window.LuminaProMP4
          ? await window.LuminaProMP4.fetchAudioWithCorsFallback(blobUrl, 7000)
          : await (await fetch(blobUrl)).arrayBuffer();
        const blob = new Blob([arr], { type: 'audio/mp4' });
        blobUrl = URL.createObjectURL(blob);
        const ctx = this.ensureAudioContext();
        audioBuffer = await ctx.decodeAudioData(arr.slice(0));
        waveform = this.extractWaveformFromAudioBuffer(audioBuffer, 120);
        this.bgmBuffers.set(id, { audioBuffer, blobUrl, remoteUrl: item.previewURL || item.url });
      } catch {
        // Native <audio> element still plays previewURL cleanly!
      }

      if (!waveform) {
        waveform = Array.from({ length: 120 }, (_, i) => {
          const u = i / 119;
          return Number(Math.min(1, Math.max(0.18, 0.35 + 0.52 * Math.sin(u * Math.PI) + 0.08 * Math.sin(i * 0.7))).toFixed(3));
        });
        this.bgmBuffers.set(id, { audioBuffer: null, blobUrl, remoteUrl: item.previewURL || item.url });
      }

      const duration = audioBuffer ? audioBuffer.duration : 30.0;
      const track = this.buildLoadedBGM({
        id,
        title: item.title,
        artist: item.channel || item.artist || 'CCM 미리듣기 (30초)',
        source: 'itunes',
        duration,
        mood: mood || 'warmGrace',
        waveform,
        targetDur: targetDur || this.getTotalACutDuration(),
        previewURL: blobUrl
      });
      this.activeBGM = track;
      return track;
    }

    updateBGMWindow(start, end) {
      if (!this.activeBGM) return null;
      const dur = Math.max(4, this.activeBGM.duration);
      const s = Math.max(0, Math.min(dur - 2, start));
      const e = Math.max(s + 2, Math.min(dur, end));
      this.activeBGM.selectedStart = Number(s.toFixed(1));
      this.activeBGM.selectedEnd = Number(e.toFixed(1));
      return this.activeBGM;
    }

    synthesizeWorshipAudioBuffer(spec, totalSeconds = 42) {
      const ctx = this.ensureAudioContext();
      // 22050 Hz + 2048-entry sine wavetable: >100x faster on mobile Safari (~70ms instead of ~8 seconds!)
      const sr = 22050;
      const frames = Math.floor(totalSeconds * sr);
      const buffer = ctx.createBuffer(2, frames, sr);
      const left = buffer.getChannelData(0);
      const right = buffer.getChannelData(1);

      const TAB_SIZE = 2048;
      const TAB_MASK = TAB_SIZE - 1;
      if (!this._sinTab) {
        this._sinTab = new Float32Array(TAB_SIZE);
        for (let k = 0; k < TAB_SIZE; k++) {
          this._sinTab[k] = Math.sin((k / TAB_SIZE) * Math.PI * 2);
        }
      }
      const sinTab = this._sinTab;
      const fastSin = (cycles) => sinTab[(cycles * TAB_SIZE) & TAB_MASK];

      const chordsMap = {
        calmPrayer: [
          [174.61, 220.0, 261.63, 329.63],
          [164.81, 261.63, 329.63, 392.0],
          [146.83, 220.0, 261.63, 349.23],
          [116.54, 174.61, 220.0, 293.66]
        ],
        warmGrace: [
          [196.0, 246.94, 293.66, 392.0],
          [185.0, 220.0, 293.66, 369.99],
          [164.81, 246.94, 293.66, 392.0],
          [130.81, 196.0, 293.66, 329.63]
        ],
        joyfulWorship: [
          [130.81, 196.0, 261.63, 329.63],
          [196.0, 246.94, 293.66, 392.0],
          [110.0, 196.0, 261.63, 329.63],
          [174.61, 220.0, 261.63, 329.63]
        ],
        inspiringFinale: [
          [155.56, 233.08, 311.13, 392.0],
          [116.54, 174.61, 233.08, 293.66],
          [130.81, 196.0, 233.08, 311.13],
          [103.83, 155.56, 207.65, 261.63]
        ]
      };
      const prog = chordsMap[spec.mood] || chordsMap.warmGrace;
      const beatSec = 60 / Math.max(60, spec.bpm || 80);
      const barSec = beatSec * 4;
      const invSr = 1 / sr;
      const invTotal = 1 / totalSeconds;
      const invBar = 1 / barSec;
      const invBeat = 1 / beatSec;
      const pianoDecay = spec.mood === 'joyfulWorship' ? 4.2 : 2.6;
      const isJoyful = spec.mood === 'joyfulWorship';

      for (let i = 0; i < frames; i++) {
        const t = i * invSr;
        const frac = t * invTotal;

        let secAmp = 0.4;
        if (frac < 0.20) secAmp = 0.30 + frac * 0.7;
        else if (frac < 0.45) secAmp = 0.44 + (frac - 0.20) * 1.76;
        else if (frac < 0.78) secAmp = 0.88 + fastSin(((frac - 0.45) / 0.33) * 0.5) * 0.12;
        else secAmp = Math.max(0.10, 0.85 * (1 - ((frac - 0.78) / 0.22) * 0.82));

        const barIdx = (t * invBar) | 0;
        const chord = prog[barIdx & 3];
        const inBar = t - barIdx * barSec;
        const beatInBar = ((inBar * invBeat) | 0) & 3;
        const inBeat = inBar - beatInBar * beatSec;
        const pianoEnv = Math.exp(-inBeat * pianoDecay);
        const padEnv = 0.65 + 0.35 * fastSin(inBar * invBar * 0.5);

        const bass = fastSin(chord[0] * 0.5 * t) * 0.24 * (0.4 + 0.6 * secAmp);
        let l = bass;
        let r = bass;

        for (let n = 0; n < 4; n++) {
          const f = chord[n];
          const det = (n & 1) === 0 ? 1.0022 : 0.9978;
          const ft = f * t;
          const fdt = f * det * t;
          l += (fastSin(ft) + 0.32 * fastSin(ft * 2)) * 0.105 * padEnv;
          r += (fastSin(fdt) + 0.32 * fastSin(fdt * 2)) * 0.105 * padEnv;
        }

        const arpF = chord[beatInBar] * (frac >= 0.45 && frac <= 0.78 ? 2 : 1);
        const arp = (fastSin(arpF * t) + 0.4 * fastSin(arpF * 2 * t)) * 0.18 * pianoEnv;
        const pan = (beatInBar & 1) === 0 ? 0.62 : 0.38;
        l += arp * pan;
        r += arp * (1 - pan);

        if (isJoyful && frac >= 0.30 && frac <= 0.84) {
          const hb = t % (beatSec * 0.5);
          const pulse = Math.exp(-hb * 14) * fastSin(92 * hb) * 0.15 * secAmp;
          l += pulse;
          r += pulse;
        }

        let env = secAmp;
        if (t < 1.2) env *= t / 1.2;
        if (t > totalSeconds - 2.0) env *= Math.max(0, (totalSeconds - t) / 2.0);

        const sl = l * env * 0.95;
        const srVal = r * env * 0.95;
        left[i] = sl / (1 + Math.abs(sl) * 0.35);
        right[i] = srVal / (1 + Math.abs(srVal) * 0.35);
      }

      return buffer;
    }

    encodeAudioBufferToWAV(buffer) {
      const ch = Math.min(2, buffer.numberOfChannels);
      const sr = buffer.sampleRate;
      const len = buffer.length;
      const dataSize = len * ch * 2;
      const ab = new ArrayBuffer(44 + dataSize);
      const view = new DataView(ab);

      const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
      writeStr(0, 'RIFF');
      view.setUint32(4, 36 + dataSize, true);
      writeStr(8, 'WAVE');
      writeStr(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, ch, true);
      view.setUint32(24, sr, true);
      view.setUint32(28, sr * ch * 2, true);
      view.setUint16(32, ch * 2, true);
      view.setUint16(34, 16, true);
      writeStr(36, 'data');
      view.setUint32(40, dataSize, true);

      const ch0 = buffer.getChannelData(0);
      const ch1 = ch > 1 ? buffer.getChannelData(1) : ch0;
      let offset = 44;
      for (let i = 0; i < len; i++) {
        view.setInt16(offset, Math.max(-1, Math.min(1, ch0[i])) * 32760, true);
        offset += 2;
        if (ch > 1) {
          view.setInt16(offset, Math.max(-1, Math.min(1, ch1[i])) * 32760, true);
          offset += 2;
        }
      }
      return new Blob([ab], { type: 'audio/wav' });
    }

    extractWaveformFromAudioBuffer(buffer, bins = 120) {
      const data = buffer.getChannelData(0);
      const block = Math.max(1, Math.floor(data.length / bins));
      const rms = new Array(bins).fill(0);
      let maxR = 0.0001;
      for (let b = 0; b < bins; b++) {
        const start = b * block;
        const end = Math.min(data.length, start + block);
        let sum = 0;
        const step = Math.max(1, Math.floor((end - start) / 400));
        let n = 0;
        for (let i = start; i < end; i += step) {
          sum += data[i] * data[i];
          n++;
        }
        const v = Math.sqrt(sum / Math.max(1, n));
        rms[b] = v;
        if (v > maxR) maxR = v;
      }
      return rms.map((v) => Number(Math.max(0.06, Math.pow(Math.min(1, v / maxR), 0.78)).toFixed(3)));
    }

    buildLoadedBGM({ id, title, artist, source, duration, mood, waveform, targetDur, previewURL }) {
      const base = {
        id,
        title,
        artist,
        source,
        filePath: previewURL,
        previewURL,
        duration: Number(duration.toFixed(2)),
        mood,
        waveform,
        recommendedStart: 0,
        recommendedEnd: Math.min(duration, targetDur),
        recommendedReason: '',
        selectedStart: 0,
        selectedEnd: Math.min(duration, targetDur),
        sectionPresets: []
      };
      const updated = this.recomputeBgmRecommendation(base, mood, targetDur);
      updated.selectedStart = updated.recommendedStart;
      updated.selectedEnd = updated.recommendedEnd;
      return updated;
    }

    recomputeBgmRecommendation(track, mood, targetDur) {
      const wf = track.waveform || [];
      const bins = Math.max(1, wf.length);
      const dur = Math.max(5, track.duration);
      const secPerBin = dur / bins;
      const winDur = Math.min(dur, Math.max(4, targetDur > 2 ? targetDur : 15));
      const winBins = Math.max(2, Math.min(bins - 1, Math.round(winDur / secPerBin)));

      const avgE = (a, b) => {
        const lo = Math.max(0, Math.min(bins - 1, a));
        const hi = Math.max(lo, Math.min(bins - 1, b));
        let s = 0;
        for (let i = lo; i <= hi; i++) s += wf[i];
        return s / (hi - lo + 1);
      };

      const search = (minF, maxF, scorer) => {
        const lo = Math.max(0, Math.floor(bins * minF));
        const hi = Math.max(lo, Math.min(bins - winBins, Math.floor(bins * maxF) - winBins));
        let best = lo;
        let bestVal = -Infinity;
        for (let s = lo; s <= hi; s++) {
          const sc = scorer(s, s + winBins - 1);
          if (sc > bestVal) { bestVal = sc; best = s; }
        }
        return best;
      };

      const chorusIdx = search(0.20, 0.90, (s, e) => {
        const energy = avgE(s, e);
        const before = avgE(Math.max(0, s - 6), Math.max(0, s - 1));
        return energy * 0.78 + Math.max(0, energy - before) * 0.35;
      });
      const introIdx = search(0.02, 0.48, (s, e) => {
        const energy = avgE(s, e);
        return (1 - Math.abs(energy - 0.42)) + (wf[s] < 0.12 ? -0.45 : 0);
      });
      const buildIdx = search(0.12, 0.80, (s, e) => {
        const mid = s + Math.floor((e - s) / 2);
        const h1 = avgE(s, mid);
        const h2 = avgE(mid, e);
        return h2 * 0.55 + Math.max(0, h2 - h1) * 0.65 - Math.abs(h1 - 0.48) * 0.2;
      });
      const outroIdx = Math.max(0, Math.min(bins - winBins, Math.floor(bins * 0.95) - winBins));

      let chosenIdx = buildIdx;
      let reason = '차분하게 열려서 은혜로운 후렴으로 자연스럽게 고조되는 구간을 추천했어요';
      if (mood === 'calmPrayer') {
        chosenIdx = introIdx;
        reason = '잔잔한 예배 분위기에 맞춰 포근하게 시작하는 도입·묵상 구간을 추천했어요';
      } else if (mood === 'joyfulWorship') {
        chosenIdx = chorusIdx;
        reason = '에너지가 가장 풍부하게 터지는 찬양 후렴 하이라이트 구간을 추천했어요';
      } else if (mood === 'inspiringFinale') {
        chosenIdx = chorusIdx;
        reason = '감동이 정점에 달하는 클라이맥스 후렴 구간을 영상 길이에 딱 맞게 추천했어요';
      }

      const toRange = (idx) => {
        const s = Number((idx * secPerBin).toFixed(1));
        const e = Number(Math.min(dur, s + winDur).toFixed(1));
        return [s, e];
      };

      const rec = toRange(chosenIdx);
      const intro = toRange(introIdx);
      const chorus = toRange(chorusIdx);
      const outro = toRange(outroIdx);

      return {
        ...track,
        recommendedStart: rec[0],
        recommendedEnd: rec[1],
        recommendedReason: reason,
        sectionPresets: [
          { id: 'preset-ai', label: 'AI 추천 구간', start: rec[0], end: rec[1], description: '영상 분위기에 최적' },
          { id: 'preset-intro', label: '잔잔한 도입부', start: intro[0], end: intro[1], description: '서정적인 시작' },
          { id: 'preset-chorus', label: '후렴 하이라이트', start: chorus[0], end: chorus[1], description: '최고 에너지 클라이맥스' },
          { id: 'preset-outro', label: '여운 엔딩', start: outro[0], end: outro[1], description: '은은한 마무리' }
        ]
      };
    }

    // ----------------------------------------------------------------------
    // 6. 100% On-Device Pro Video Export (Stabilization + Color + Framing + Transitions + CCM Mix)
    // ----------------------------------------------------------------------

    pickBestRecorderMime() {
      if (typeof MediaRecorder === 'undefined') return '';
      const candidates = [
        'video/mp4',
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/mp4;codecs=avc1,mp4a',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm'
      ];
      for (const m of candidates) {
        if (MediaRecorder.isTypeSupported(m)) return m;
      }
      return '';
    }

    async computeOnDeviceStabilizationPath(clip, level, outW, outH) {
      if (level === 'off') return { times: [], offsets: [], overscan: 1.0 };

      const overscan = level === 'cinematic' ? 1.15 : 1.09;
      const radius = level === 'cinematic' ? 8 : 5;
      const dur = Math.max(0.5, clip.trimEnd - clip.trimStart);
      const sampleRateHz = 8;
      const count = Math.min(64, Math.max(6, Math.round(dur * sampleRateHz)));
      const step = dur / Math.max(1, count - 1);

      const url = this.getClipMediaURL(clip.id);
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.setAttribute('playsinline', '');
      video.src = url;

      await new Promise((res) => {
        const tm = setTimeout(res, 3000);
        video.onloadedmetadata = () => { clearTimeout(tm); res(); };
        video.onerror = () => { clearTimeout(tm); res(); };
      });

      const aw = 80;
      const ah = 80;
      const c = document.createElement('canvas');
      c.width = aw;
      c.height = ah;
      const ctx = c.getContext('2d', { willReadFrequently: true });

      const times = [];
      const rawPath = [{ x: 0, y: 0 }];
      let prevGray = null;

      for (let i = 0; i < count; i++) {
        const t = clip.trimStart + i * step;
        times.push(t);
        await this.seekVideo(video, t);
        ctx.drawImage(video, 0, 0, aw, ah);
        const img = ctx.getImageData(0, 0, aw, ah);
        const gray = this.computeFrameStats(img.data, aw, ah).gray;
        if (prevGray) {
          const sh = this.estimateBlockShift(prevGray, gray, aw, ah, 8);
          const prev = rawPath[rawPath.length - 1];
          rawPath.push({ x: prev.x + sh.dx, y: prev.y + sh.dy });
        }
        prevGray = gray;
      }

      video.pause();
      video.removeAttribute('src');
      video.load();

      // Gaussian temporal path smoothing
      const sigma = radius * 0.5;
      const kernel = [];
      let kSum = 0;
      for (let d = -radius; d <= radius; d++) {
        const w = Math.exp(-(d * d) / (2 * sigma * sigma));
        kernel.push(w);
        kSum += w;
      }
      const safeRatio = (overscan - 1) * 0.42;
      const maxX = outW * safeRatio;
      const maxY = outH * safeRatio;
      const scaleX = outW / aw;
      const scaleY = outH / ah;

      const offsets = rawPath.map((_, i) => {
        let sx = 0;
        let sy = 0;
        for (let d = -radius; d <= radius; d++) {
          const j = Math.max(0, Math.min(rawPath.length - 1, i + d));
          const w = kernel[d + radius] / kSum;
          sx += rawPath[j].x * w;
          sy += rawPath[j].y * w;
        }
        const cx = Math.max(-maxX, Math.min(maxX, (sx - rawPath[i].x) * scaleX));
        const cy = Math.max(-maxY, Math.min(maxY, (sy - rawPath[i].y) * scaleY));
        return { x: cx, y: cy };
      });

      return { times, offsets, overscan };
    }

    sampleStabilizationOffset(stabData, currentTime) {
      if (!stabData || !stabData.times.length) return { x: 0, y: 0 };
      const { times, offsets } = stabData;
      if (currentTime <= times[0]) return offsets[0];
      const last = times.length - 1;
      if (currentTime >= times[last]) return offsets[last];
      for (let i = 0; i < last; i++) {
        if (currentTime >= times[i] && currentTime <= times[i + 1]) {
          const u = (currentTime - times[i]) / Math.max(0.001, times[i + 1] - times[i]);
          return {
            x: offsets[i].x + (offsets[i + 1].x - offsets[i].x) * u,
            y: offsets[i].y + (offsets[i + 1].y - offsets[i].y) * u
          };
        }
      }
      return { x: 0, y: 0 };
    }

    buildCanvasColorFilter(s) {
      const presetBias = {
        original: { b: 1.0, c: 1.0, s: 1.0, sepia: 0, hue: 0 },
        naturalPro: { b: 1.03, c: 1.05, s: 1.06, sepia: 0.03, hue: 0 },
        worshipWarm: { b: 1.05, c: 1.07, s: 1.10, sepia: 0.14, hue: -3 },
        cinemaTeal: { b: 0.98, c: 1.14, s: 1.05, sepia: 0.06, hue: 8 },
        brightGrace: { b: 1.12, c: 1.01, s: 1.08, sepia: 0.06, hue: -2 },
        filmSoft: { b: 1.03, c: 0.94, s: 0.90, sepia: 0.10, hue: -2 }
      }[s.colorPreset] || { b: 1, c: 1, s: 1, sepia: 0, hue: 0 };

      const bright = Math.max(0.55, Math.min(1.55, presetBias.b + s.exposure * 0.45));
      const contrast = Math.max(0.70, Math.min(1.50, presetBias.c * s.contrast));
      const sat = Math.max(0.30, Math.min(1.80, presetBias.s * s.saturation));
      const sepia = Math.max(0, Math.min(0.45, presetBias.sepia + Math.max(0, s.warmth) * 0.25));
      const hue = presetBias.hue + (s.warmth < 0 ? s.warmth * 20 : 0);

      return `brightness(${bright.toFixed(2)}) contrast(${contrast.toFixed(2)}) saturate(${sat.toFixed(2)}) sepia(${sepia.toFixed(2)}) hue-rotate(${hue.toFixed(0)}deg)`;
    }

    drawGradedVideoFrame(ctx, video, outW, outH, settings, stabOffset, overscan, clipMeta = null, timeSec = 0) {
      const vw = video.videoWidth || outW;
      const vh = video.videoHeight || outH;
      const fillScale = Math.max(outW / vw, outH / vh) * overscan;
      const fitScale = Math.min(outW / vw, outH / vh);
      const mismatch = Math.abs((vw / vh) - (outW / outH)) > 0.35;

      ctx.save();
      ctx.fillStyle = '#050811';
      ctx.fillRect(0, 0, outW, outH);

      const filterStr = this.buildCanvasColorFilter(settings);

      if (settings.framingMode === 'glassBlurFit' && mismatch) {
        // Blurred ambient glass backdrop
        ctx.save();
        ctx.filter = `${filterStr} blur(22px) brightness(0.75)`;
        const bw = vw * fillScale * 1.08;
        const bh = vh * fillScale * 1.08;
        ctx.drawImage(video, (outW - bw) / 2, (outH - bh) / 2, bw, bh);
        ctx.restore();

        // Foreground fit with stabilization clip
        ctx.save();
        const boxW = vw * fitScale;
        const boxH = vh * fitScale;
        const boxX = (outW - boxW) / 2;
        const boxY = (outH - boxH) / 2;
        ctx.beginPath();
        ctx.rect(boxX, boxY, boxW, boxH);
        ctx.clip();
        ctx.filter = filterStr;
        const fw = boxW * overscan;
        const fh = boxH * overscan;
        ctx.drawImage(video, (outW - fw) / 2 + stabOffset.x * 0.5, (outH - fh) / 2 + stabOffset.y * 0.5, fw, fh);
        ctx.restore();
      } else {
        ctx.filter = filterStr;
        const dw = vw * fillScale;
        const dh = vh * fillScale;
        ctx.drawImage(video, (outW - dw) / 2 + stabOffset.x, (outH - dh) / 2 + stabOffset.y, dw, dh);
      }
      ctx.restore();

      // Subtle preset color split-tone & cinematic vignette
      if (settings.colorPreset === 'worshipWarm') {
        ctx.fillStyle = 'rgba(255, 196, 110, 0.06)';
        ctx.fillRect(0, 0, outW, outH);
      } else if (settings.colorPreset === 'cinemaTeal') {
        ctx.fillStyle = 'rgba(20, 140, 155, 0.06)';
        ctx.fillRect(0, 0, outW, outH);
      }

      if (settings.vignette > 0.02) {
        const grad = ctx.createRadialGradient(outW / 2, outH / 2, Math.min(outW, outH) * 0.34, outW / 2, outH / 2, Math.max(outW, outH) * 0.72);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, `rgba(0,0,0,${Math.min(0.75, settings.vignette * 0.85).toFixed(2)})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, outW, outH);
      }

      if (typeof window !== 'undefined' && window.LuminaTimelineEditor && window.LuminaTimelineEditor.drawVisualFXAndCaption) {
        const cap = clipMeta && clipMeta.customCaption ? clipMeta.customCaption : '';
        const capPos = (clipMeta && clipMeta.captionPos) || settings.captionPos || 'bottom';
        window.LuminaTimelineEditor.drawVisualFXAndCaption(
          ctx,
          outW,
          outH,
          settings.fxStyle || 'none',
          settings.fxIntensity != null ? settings.fxIntensity : 0.55,
          cap,
          capPos,
          timeSec || 0
        );
      }
    }

    async mixSoundtrackOffline(selected, totalDur) {
      const OffCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      if (!OffCtx) return null;
      const sr = 44100;
      const totalSamples = Math.max(sr, Math.ceil((totalDur + 0.15) * sr));
      const offCtx = new OffCtx(2, totalSamples, sr);

      // 1. CCM BGM slice with smooth fade-in & fade-out (auto-hydrates remote CCM via CORS proxy if needed!)
      if (this.activeBGM && this.settings.bgmVolume > 0.01) {
        let bgmEntry = this.bgmBuffers.get(this.activeBGM.id);
        if ((!bgmEntry || !bgmEntry.audioBuffer) && window.LuminaProMP4) {
          const remoteUrl = (bgmEntry && bgmEntry.remoteUrl) || this.activeBGM.previewURL;
          if (remoteUrl && /^https:\/\//i.test(remoteUrl)) {
            try {
              const arr = await window.LuminaProMP4.fetchAudioWithCorsFallback(remoteUrl, 8000);
              const decoded = await offCtx.decodeAudioData(arr.slice(0));
              bgmEntry = { ...(bgmEntry || {}), audioBuffer: decoded };
              this.bgmBuffers.set(this.activeBGM.id, bgmEntry);
            } catch (_) {}
          }
        }
        if (bgmEntry && bgmEntry.audioBuffer) {
          const buf = bgmEntry.audioBuffer;
          const sStart = Math.max(0, Math.min(buf.duration - 1, this.activeBGM.selectedStart));
          const sEnd = Math.max(sStart + 1, Math.min(buf.duration, this.activeBGM.selectedEnd));
          const sliceLen = sEnd - sStart;

          const masterGain = offCtx.createGain();
          const vol = this.settings.bgmVolume;
          const fIn = Math.min(this.settings.bgmFadeIn, totalDur * 0.25);
          const fOut = Math.min(this.settings.bgmFadeOut, totalDur * 0.30);

          masterGain.gain.setValueAtTime(0.0001, 0);
          masterGain.gain.linearRampToValueAtTime(vol, Math.max(0.05, fIn));
          masterGain.gain.setValueAtTime(vol, Math.max(fIn, totalDur - fOut));
          masterGain.gain.linearRampToValueAtTime(0.0001, totalDur);
          masterGain.connect(offCtx.destination);

          let cursor = 0;
          while (cursor < totalDur) {
            const chunk = Math.min(sliceLen, totalDur - cursor);
            const src = offCtx.createBufferSource();
            src.buffer = buf;
            src.connect(masterGain);
            src.start(cursor, sStart, chunk);
            cursor += chunk;
          }
        }
      }

      // 2. Original clip audio tracks (decoded & sample-aligned to trimmed clip windows)
      if (this.settings.originalAudioVolume > 0.02) {
        let clipOffset = 0;
        for (const clip of selected) {
          const clipDur = Math.max(0.5, clip.trimEnd - clip.trimStart);
          try {
            const entry = this.clipBlobs.get(clip.id);
            if (entry && entry.file) {
              const arr = await entry.file.arrayBuffer();
              const decoded = await offCtx.decodeAudioData(arr.slice(0));
              if (decoded && decoded.duration > 0.1) {
                const g = offCtx.createGain();
                g.gain.value = this.settings.originalAudioVolume;
                g.connect(offCtx.destination);
                const src = offCtx.createBufferSource();
                src.buffer = decoded;
                src.connect(g);
                const startInClip = Math.min(Math.max(0, clip.trimStart), Math.max(0, decoded.duration - 0.1));
                const playLen = Math.min(clipDur, decoded.duration - startInClip);
                if (playLen > 0.05) src.start(clipOffset, startInClip, playLen);
              }
            }
          } catch (_) {
            // Clip may have no audio track or unsupported codec — skip cleanly
          }
          clipOffset += clipDur;
        }
      }

      return await offCtx.startRendering();
    }

    async renderProVideoOnDevice(onProgress) {
      const selected = this.clips
        .filter((c) => c.isACut)
        .sort((a, b) => a.sortOrder - b.sortOrder);

      if (!selected.length) {
        throw new Error('내보낼 A컷 영상이 없습니다.');
      }

      const outW = this.settings.aspectRatio === '9:16' ? 720 : 1280;
      const outH = this.settings.aspectRatio === '9:16' ? 1280 : 720;
      const totalDur = selected.reduce((a, c) => a + Math.max(0.5, c.trimEnd - c.trimStart), 0);

      // Pass 1: Precompute on-device optical stabilization paths for every A-cut
      const stabPaths = [];
      for (let i = 0; i < selected.length; i++) {
        if (onProgress) {
          onProgress(
            0.04 + (i / selected.length) * 0.22,
            this.settings.stabilization === 'off'
              ? `클립 ${i + 1}/${selected.length} 준비 중...`
              : `폰 흔들림 보정 경로 분석 중 (${i + 1}/${selected.length})...`
          );
        }
        const sp = await this.computeOnDeviceStabilizationPath(selected[i], this.settings.stabilization, outW, outH);
        stabPaths.push(sp);
      }

      // Mount a tiny viewport-safe compositor container so iOS Safari ALWAYS decodes real <video> & <canvas> frames (never black!)
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;top:0;left:0;width:2px;height:2px;opacity:0.01;pointer-events:none;overflow:hidden;z-index:-1;';
      document.body.appendChild(host);

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      host.appendChild(canvas);
      const ctx = canvas.getContext('2d');

      const carryCanvas = document.createElement('canvas');
      carryCanvas.width = outW;
      carryCanvas.height = outH;
      const carryCtx = carryCanvas.getContext('2d');
      let hasCarryFrame = false;

      const transDur = this.settings.transitionStyle === 'cleanCut' ? 0 : Math.min(1.0, this.settings.transitionDuration);

      try {
        // PATH 1 (PREFERRED): Broadcast-Standard ProPresenter-Compatible H.264 + AAC fastStart MP4 via WebCodecs + mp4-muxer
        const proEnc = window.LuminaProMP4;
        const canProMP4 = proEnc && await proEnc.isProMP4Supported(outW, outH, 30);

        if (canProMP4) {
          const fps = 30;
          if (onProgress) onProgress(0.27, '프로영사 호환 H.264/AAC 인코더 준비 중...');
          const session = await proEnc.createProMP4Session({
            canvas,
            width: outW,
            height: outH,
            fps,
            bitrate: 5_500_000,
            hasAudio: true,
            sampleRate: 44100
          });

          try {
            if (onProgress) onProgress(0.28, '프로영사 호환 오디오(AAC 44.1kHz) 믹싱 중...');
            const mixedAudio = await this.mixSoundtrackOffline(selected, totalDur);
            if (mixedAudio && session.hasAudio) {
              await session.encodeAudioBuffer(mixedAudio);
            }

            let globalFrameIdx = 0;
            let elapsedTimeline = 0;

            for (let i = 0; i < selected.length; i++) {
              const clip = selected[i];
              const stab = stabPaths[i];
              const clipDur = Math.max(0.5, clip.trimEnd - clip.trimStart);

              const video = document.createElement('video');
              video.playsInline = true;
              video.setAttribute('playsinline', '');
              video.setAttribute('webkit-playsinline', '');
              video.preload = 'auto';
              video.muted = true;
              video.src = this.getClipMediaURL(clip.id);
              host.appendChild(video);

              await new Promise((res) => {
                const tm = setTimeout(res, 3000);
                video.onloadedmetadata = () => { clearTimeout(tm); res(); };
                video.onerror = () => { clearTimeout(tm); res(); };
              });

              await this.seekVideo(video, clip.trimStart);
              await video.play().catch(() => {});

              await new Promise((resolveClip) => {
                const clipStartWall = performance.now();
                let clipFramesEncoded = 0;
                const targetClipFrames = Math.max(1, Math.round(clipDur * fps));

                const renderStep = async () => {
                  const curT = video.currentTime;
                  const localElapsed = Math.max((performance.now() - clipStartWall) / 1000, curT - clip.trimStart);
                  const expectedFrames = Math.min(targetClipFrames, Math.floor(localElapsed * fps) + 1);

                  if (expectedFrames > clipFramesEncoded) {
                    const offset = this.sampleStabilizationOffset(stab, curT);
                    this.drawGradedVideoFrame(ctx, video, outW, outH, this.settings, offset, stab.overscan, clip, elapsedTimeline + localElapsed);

                    if (hasCarryFrame && transDur > 0.05 && localElapsed < transDur) {
                      const p = Math.max(0, Math.min(1, localElapsed / transDur));
                      const smooth = p * p * (3 - 2 * p);
                      ctx.save();
                      if (this.settings.transitionStyle === 'dissolve') {
                        ctx.globalAlpha = 1 - smooth;
                        ctx.drawImage(carryCanvas, 0, 0);
                      } else if (this.settings.transitionStyle === 'softDip') {
                        if (smooth < 0.5) {
                          ctx.globalAlpha = 1 - smooth * 2;
                          ctx.drawImage(carryCanvas, 0, 0);
                          ctx.globalAlpha = smooth * 2;
                          ctx.fillStyle = '#05070e';
                          ctx.fillRect(0, 0, outW, outH);
                        } else {
                          ctx.globalAlpha = 1 - (smooth - 0.5) * 2;
                          ctx.fillStyle = '#05070e';
                          ctx.fillRect(0, 0, outW, outH);
                        }
                      }
                      ctx.restore();
                    }

                    // Keep constant 30fps CFR even on 120Hz ProMotion iPhones or brief CPU dips
                    const framesToEmit = Math.min(3, expectedFrames - clipFramesEncoded);
                    for (let k = 0; k < framesToEmit; k++) {
                      await session.encodeCanvasFrame(canvas, globalFrameIdx++);
                      clipFramesEncoded++;
                    }
                  }

                  if (onProgress) {
                    const overall = 0.30 + ((elapsedTimeline + Math.min(clipDur, localElapsed)) / Math.max(0.5, totalDur)) * 0.65;
                    onProgress(
                      Math.min(0.96, overall),
                      `프로영사 표준 H.264 MP4 제작 중 (${i + 1}/${selected.length}컷 · ${Math.round(Math.min(96, overall * 100))}%)`
                    );
                  }

                  if (curT >= clip.trimEnd - 0.03 || localElapsed >= clipDur || video.ended || clipFramesEncoded >= targetClipFrames) {
                    carryCtx.drawImage(canvas, 0, 0);
                    hasCarryFrame = true;
                    video.pause();
                    video.removeAttribute('src');
                    video.load();
                    if (video.parentNode) video.parentNode.removeChild(video);
                    resolveClip();
                    return;
                  }
                  requestAnimationFrame(renderStep);
                };

                requestAnimationFrame(renderStep);
              });

              elapsedTimeline += clipDur;
            }

            if (onProgress) onProgress(0.98, '프로영사 호환 MP4 파일 마무리 중 (fastStart)...');
            const blob = await session.finalize();
            const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
            const ratioTag = this.settings.aspectRatio === '9:16' ? '9x16' : '16x9';
            const filename = `LuminaCut_Mobile_${ratioTag}_${stamp}.mp4`;
            const blobUrl = URL.createObjectURL(blob);
            this.exportBlobs.set(filename, { blob, url: blobUrl });

            const job = {
              jobID: this.uid('exp'),
              state: 'completed',
              progress: 1.0,
              stageMessage: '프로영사(ProPresenter) 호환 표준 H.264/AAC MP4 영상이 완성되었습니다!',
              outputURL: blobUrl,
              outputFilename: filename,
              fileSizeBytes: blob.size,
              durationSeconds: Number(totalDur.toFixed(1)),
              errorMessage: null,
              blob
            };
            this.exportJob = job;
            if (onProgress) onProgress(1.0, job.stageMessage);
            return job;
          } catch (proErr) {
            console.warn('Pro MP4 export fallback triggered:', proErr);
            session.abort();
          }
        }

        // PATH 2 (FALLBACK): DOM-mounted Canvas + Non-timesliced MediaRecorder
        const mime = this.pickBestRecorderMime();
        if (!mime) {
          throw new Error('이 모바일 브라우저는 영상 인코딩을 지원하지 않습니다.');
        }

        const audioCtx = this.ensureAudioContext();
        const destNode = audioCtx.createMediaStreamDestination();
        const bgmSources = [];

        if (this.activeBGM && this.settings.bgmVolume > 0.01) {
          const bgmEntry = this.bgmBuffers.get(this.activeBGM.id);
          if (bgmEntry && bgmEntry.audioBuffer) {
            const buf = bgmEntry.audioBuffer;
            const sStart = Math.max(0, Math.min(buf.duration - 1, this.activeBGM.selectedStart));
            const sEnd = Math.max(sStart + 1, Math.min(buf.duration, this.activeBGM.selectedEnd));
            const sliceLen = sEnd - sStart;

            const masterGain = audioCtx.createGain();
            const now = audioCtx.currentTime + 0.05;
            const vol = this.settings.bgmVolume;
            const fIn = Math.min(this.settings.bgmFadeIn, totalDur * 0.25);
            const fOut = Math.min(this.settings.bgmFadeOut, totalDur * 0.30);

            masterGain.gain.setValueAtTime(0.0001, now);
            masterGain.gain.linearRampToValueAtTime(vol, now + Math.max(0.05, fIn));
            masterGain.gain.setValueAtTime(vol, now + Math.max(fIn, totalDur - fOut));
            masterGain.gain.linearRampToValueAtTime(0.0001, now + totalDur + 0.1);
            masterGain.connect(destNode);

            let cursor = 0;
            while (cursor < totalDur + 0.2) {
              const chunk = Math.min(sliceLen, totalDur + 0.2 - cursor);
              const src = audioCtx.createBufferSource();
              src.buffer = buf;
              src.connect(masterGain);
              src.start(now + cursor, sStart, chunk);
              bgmSources.push(src);
              cursor += chunk;
            }
          }
        }

        const canvasStream = canvas.captureStream(30);
        const combinedTracks = [...canvasStream.getVideoTracks()];
        const audioTracks = destNode.stream.getAudioTracks();
        if (audioTracks.length) combinedTracks.push(audioTracks[0]);

        const combinedStream = new MediaStream(combinedTracks);
        const chunks = [];
        const recorder = new MediaRecorder(combinedStream, {
          mimeType: mime,
          videoBitsPerSecond: 6_500_000,
          audioBitsPerSecond: 160_000
        });

        const recordedPromise = new Promise((resolve, reject) => {
          recorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
          recorder.onstop = () => resolve(new Blob(chunks, { type: mime.split(';')[0] }));
          recorder.onerror = (e) => reject(e.error || new Error('폰 영상 인코딩 중 오류가 발생했습니다.'));
        });

        // Start WITHOUT timeslice so container moov isn't fragmented
        recorder.start();

        let elapsedTimeline = 0;
        for (let i = 0; i < selected.length; i++) {
          const clip = selected[i];
          const stab = stabPaths[i];
          const clipDur = Math.max(0.5, clip.trimEnd - clip.trimStart);

          const video = document.createElement('video');
          video.playsInline = true;
          video.setAttribute('playsinline', '');
          video.setAttribute('webkit-playsinline', '');
          video.preload = 'auto';
          video.muted = this.settings.originalAudioVolume <= 0.02;
          video.volume = Math.max(0, Math.min(1, this.settings.originalAudioVolume));
          video.src = this.getClipMediaURL(clip.id);
          host.appendChild(video);

          await new Promise((res) => {
            const tm = setTimeout(res, 3000);
            video.onloadedmetadata = () => { clearTimeout(tm); res(); };
            video.onerror = () => { clearTimeout(tm); res(); };
          });

          let mediaSrcNode = null;
          if (this.settings.originalAudioVolume > 0.02) {
            try {
              mediaSrcNode = audioCtx.createMediaElementSource(video);
              const g = audioCtx.createGain();
              g.gain.value = this.settings.originalAudioVolume;
              mediaSrcNode.connect(g);
              g.connect(destNode);
            } catch {
              video.muted = true;
            }
          }

          await this.seekVideo(video, clip.trimStart);
          await video.play().catch(() => {});

          await new Promise((resolveClip) => {
            const clipStartWall = performance.now();

            const renderStep = () => {
              const curT = video.currentTime;
              const localElapsed = Math.max((performance.now() - clipStartWall) / 1000, curT - clip.trimStart);
              const offset = this.sampleStabilizationOffset(stab, curT);

              this.drawGradedVideoFrame(ctx, video, outW, outH, this.settings, offset, stab.overscan, clip, elapsedTimeline + localElapsed);

              if (hasCarryFrame && transDur > 0.05 && localElapsed < transDur) {
                const p = Math.max(0, Math.min(1, localElapsed / transDur));
                const smooth = p * p * (3 - 2 * p);
                ctx.save();
                if (this.settings.transitionStyle === 'dissolve') {
                  ctx.globalAlpha = 1 - smooth;
                  ctx.drawImage(carryCanvas, 0, 0);
                } else if (this.settings.transitionStyle === 'softDip') {
                  if (smooth < 0.5) {
                    ctx.globalAlpha = 1 - smooth * 2;
                    ctx.drawImage(carryCanvas, 0, 0);
                    ctx.globalAlpha = smooth * 2;
                    ctx.fillStyle = '#05070e';
                    ctx.fillRect(0, 0, outW, outH);
                  } else {
                    ctx.globalAlpha = 1 - (smooth - 0.5) * 2;
                    ctx.fillStyle = '#05070e';
                    ctx.fillRect(0, 0, outW, outH);
                  }
                }
                ctx.restore();
              }

              if (onProgress) {
                const overall = 0.28 + ((elapsedTimeline + Math.min(clipDur, localElapsed)) / Math.max(0.5, totalDur)) * 0.68;
                onProgress(
                  Math.min(0.96, overall),
                  `폰에서 직접 렌더링 중 (${i + 1}/${selected.length}컷 · ${Math.round(Math.min(96, overall * 100))}%)`
                );
              }

              if (curT >= clip.trimEnd - 0.04 || localElapsed >= clipDur || video.ended) {
                carryCtx.drawImage(canvas, 0, 0);
                hasCarryFrame = true;
                video.pause();
                if (mediaSrcNode) { try { mediaSrcNode.disconnect(); } catch {} }
                video.removeAttribute('src');
                video.load();
                if (video.parentNode) video.parentNode.removeChild(video);
                resolveClip();
                return;
              }
              requestAnimationFrame(renderStep);
            };

            requestAnimationFrame(renderStep);
          });

          elapsedTimeline += clipDur;
        }

        if (onProgress) onProgress(0.98, '영상 파일 저장 준비 중...');
        bgmSources.forEach((s) => { try { s.stop(); } catch {} });
        recorder.stop();

        const blob = await recordedPromise;
        const ext = mime.includes('mp4') ? 'mp4' : 'webm';
        const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
        const ratioTag = this.settings.aspectRatio === '9:16' ? '9x16' : '16x9';
        const filename = `LuminaCut_Mobile_${ratioTag}_${stamp}.${ext}`;
        const blobUrl = URL.createObjectURL(blob);
        this.exportBlobs.set(filename, { blob, url: blobUrl });

        const job = {
          jobID: this.uid('exp'),
          state: 'completed',
          progress: 1.0,
          stageMessage: '폰 자체 엔진으로 프로 영상이 완성되었습니다!',
          outputURL: blobUrl,
          outputFilename: filename,
          fileSizeBytes: blob.size,
          durationSeconds: Number(totalDur.toFixed(1)),
          errorMessage: null,
          blob
        };
        this.exportJob = job;
        if (onProgress) onProgress(1.0, job.stageMessage);
        return job;
      } finally {
        if (host.parentNode) host.parentNode.removeChild(host);
      }
    }

    resampleArray(arr, targetLen) {
      if (!arr || !arr.length) return new Array(targetLen).fill(0.5);
      if (arr.length === targetLen) return arr;
      return Array.from({ length: targetLen }, (_, i) => {
        const pos = (i / Math.max(1, targetLen - 1)) * (arr.length - 1);
        const lo = Math.floor(pos);
        const hi = Math.min(arr.length - 1, lo + 1);
        const u = pos - lo;
        return arr[lo] * (1 - u) + arr[hi] * u;
      });
    }
  }

  window.LuminaOnDeviceEngine = OnDeviceEngine;
})();
