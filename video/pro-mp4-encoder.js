/**
 * LuminaCut Pro MP4 Encoder — Broadcast-Standard H.264 (AVC) + AAC-LC fastStart MP4
 * Designed for 100% playback compatibility in ProPresenter (프로영사), QuickTime,
 * macOS, Windows, iOS Photos, Android, YouTube, and Instagram.
 */
(function (root) {
  'use strict';

  const MUXER_MIRRORS = [
    'https://cdn.jsdelivr.net/npm/mp4-muxer@5.1.3/build/mp4-muxer.mjs',
    'https://unpkg.com/mp4-muxer@5.1.3/build/mp4-muxer.mjs'
  ];

  let muxerModPromise = null;

  async function loadMp4Muxer() {
    if (muxerModPromise) return muxerModPromise;
    muxerModPromise = (async () => {
      let lastErr = null;
      for (const url of MUXER_MIRRORS) {
        try {
          const mod = await import(url);
          if (mod && mod.Muxer && mod.ArrayBufferTarget) return mod;
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr || new Error('mp4-muxer load failed');
    })().catch((err) => {
      muxerModPromise = null;
      throw err;
    });
    return muxerModPromise;
  }

  async function pickSupportedH264Config(width, height, fps, bitrate) {
    if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
    const w = width & ~1;
    const h = height & ~1;
    // ProPresenter / AVFoundation gold-standard H.264 profiles (Main & Baseline)
    const codecs = ['avc1.4d002a', 'avc1.420028', 'avc1.42001f', 'avc1.640028'];
    const hwModes = ['prefer-hardware', 'no-preference'];

    for (const codec of codecs) {
      for (const hardwareAcceleration of hwModes) {
        const cfg = {
          codec,
          width: w,
          height: h,
          bitrate,
          framerate: fps,
          avc: { format: 'avc' },
          hardwareAcceleration
        };
        try {
          const res = await VideoEncoder.isConfigSupported(cfg);
          if (res && res.supported) return cfg;
        } catch (_) {}
      }
    }
    return null;
  }

  async function pickSupportedAacConfig(sampleRate = 44100, channels = 2, bitrate = 128000) {
    if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') return null;
    const cfg = {
      codec: 'mp4a.40.2',
      sampleRate,
      numberOfChannels: channels,
      bitrate
    };
    try {
      const res = await AudioEncoder.isConfigSupported(cfg);
      if (res && res.supported) return cfg;
    } catch (_) {}
    return null;
  }

  async function isProMP4Supported(width, height, fps = 30) {
    const vCfg = await pickSupportedH264Config(width, height, fps, 4_500_000);
    return Boolean(vCfg);
  }

  async function createProMP4Session(opts) {
    const fps = opts.fps || 30;
    const width = (opts.width || 720) & ~1;
    const height = (opts.height || 1280) & ~1;
    const bitrate = opts.bitrate || 5_000_000;
    const sampleRate = opts.sampleRate || 44100;

    const vCfg = await pickSupportedH264Config(width, height, fps, bitrate);
    if (!vCfg) throw new Error('WebCodecs H.264 not supported');

    const aCfg = opts.hasAudio !== false ? await pickSupportedAacConfig(sampleRate, 2, 128000) : null;
    const { Muxer, ArrayBufferTarget } = await loadMp4Muxer();

    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: {
        codec: 'avc',
        width,
        height
      },
      audio: aCfg
        ? {
            codec: 'aac',
            numberOfChannels: 2,
            sampleRate
          }
        : undefined,
      fastStart: 'in-memory',
      firstTimestampBehavior: 'offset'
    });

    let encoderError = null;
    const videoEncoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (err) => { encoderError = err; }
    });
    videoEncoder.configure(vCfg);

    let audioEncoder = null;
    if (aCfg) {
      audioEncoder = new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: (err) => { encoderError = err; }
      });
      audioEncoder.configure(aCfg);
    }

    const frameDurUs = Math.round(1_000_000 / fps);

    return {
      width,
      height,
      fps,
      sampleRate,
      hasAudio: Boolean(audioEncoder),
      codecLabel: `${vCfg.codec}${audioEncoder ? ' + AAC' : ''}`,

      async encodeCanvasFrame(canvas, frameIndex) {
        if (encoderError) throw encoderError;
        while (videoEncoder.encodeQueueSize > 8) {
          await new Promise((r) => setTimeout(r, 8));
          if (encoderError) throw encoderError;
        }
        const timestamp = Math.round(frameIndex * frameDurUs);
        const frame = new VideoFrame(canvas, { timestamp, duration: frameDurUs });
        try {
          // 1-second GOP keyframe interval for instant ProPresenter cueing & scrubbing
          videoEncoder.encode(frame, { keyFrame: frameIndex % fps === 0 });
        } finally {
          frame.close();
        }
      },

      async encodeAudioBuffer(audioBuffer) {
        if (!audioEncoder || !audioBuffer) return;
        if (encoderError) throw encoderError;

        const sr = audioBuffer.sampleRate;
        const totalFrames = audioBuffer.length;
        const ch0 = audioBuffer.getChannelData(0);
        const ch1 = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : ch0;
        const chunkSize = 1024;

        for (let offset = 0; offset < totalFrames; offset += chunkSize) {
          if (encoderError) throw encoderError;
          while (audioEncoder.encodeQueueSize > 16) {
            await new Promise((r) => setTimeout(r, 5));
            if (encoderError) throw encoderError;
          }
          const count = Math.min(chunkSize, totalFrames - offset);
          const planar = new Float32Array(count * 2);
          planar.set(ch0.subarray(offset, offset + count), 0);
          planar.set(ch1.subarray(offset, offset + count), count);

          const audioData = new AudioData({
            format: 'f32-planar',
            sampleRate: sr,
            numberOfFrames: count,
            numberOfChannels: 2,
            timestamp: Math.round((offset / sr) * 1_000_000),
            data: planar
          });
          try {
            audioEncoder.encode(audioData);
          } finally {
            audioData.close();
          }
        }
      },

      async finalize() {
        if (encoderError) throw encoderError;
        await videoEncoder.flush();
        videoEncoder.close();
        if (audioEncoder) {
          await audioEncoder.flush();
          audioEncoder.close();
        }
        if (encoderError) throw encoderError;
        muxer.finalize();
        return new Blob([target.buffer], { type: 'video/mp4' });
      },

      abort() {
        try { if (videoEncoder.state !== 'closed') videoEncoder.close(); } catch (_) {}
        try { if (audioEncoder && audioEncoder.state !== 'closed') audioEncoder.close(); } catch (_) {}
      }
    };
  }

  root.LuminaProMP4 = {
    loadMp4Muxer,
    isProMP4Supported,
    createProMP4Session
  };
})(typeof window !== 'undefined' ? window : globalThis);
