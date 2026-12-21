import { Muxer, StreamTarget } from 'mp4-muxer';

export interface Mp4ProgressInfo {
  pct: number;
  currentFrame: number;
  totalFrames: number;
  renderFps: number;
  etaSec: number;
  hardwareAcceleration: HardwareAcceleration;
  videoCodec: string;
}

export interface OfflineMp4Config {
  width: number;
  height: number;
  fps: number;
  videoBitrate: number;
  startTimeSec?: number;
  durationSec: number;
  audioSamples: Float32Array;
  audioBuffer: AudioBuffer | null;
  audioSampleRate: number;
  renderCanvas: HTMLCanvasElement;
  drawFrameAt: (sec: number) => void | Promise<void>;
  onProgress: (
    pct: number,
    currentFrame: number,
    totalFrames: number,
    info?: Mp4ProgressInfo
  ) => void;
  signal?: AbortSignal;
}

interface SupportedCodecs {
  videoCodec: string;
  hardwareAcceleration: HardwareAcceleration;
  latencyMode: LatencyMode;
  audioCodec: 'aac' | 'opus';
  audioCodecString: string;
  audioSampleRate: number;
  audioChannels: number;
}

const H264_PROFILES = [
  'avc1.64002a', // High Profile Level 4.2 (1080p60)
  'avc1.4d002a', // Main Profile Level 4.2
  'avc1.42002a', // Baseline Profile Level 4.2
  'avc1.640032', // High Profile Level 5.0 (fallback for high bitrate/portrait 1080p60)
  'avc1.640028', // High Profile Level 4.0 (1080p30)
  'avc1.4d0028', // Main Profile Level 4.0
  'avc1.420028', // Baseline Profile Level 4.0
  'avc1.42E01E', // Baseline Profile Level 3.0 (<= 720p)
];

interface StreamChunk {
  start: number;
  data: Uint8Array<ArrayBuffer>;
}

/**
 * Accumulates MP4 StreamTarget chunks in bounded Uint8Array slices while supporting
 * random-access patches (such as mp4-muxer patching the `mdat` header size during finalize()).
 */
export function createPatchableStreamAccumulator() {
  const chunks: StreamChunk[] = [];
  let totalLength = 0;

  const write = (data: Uint8Array, position: number) => {
    if (!Number.isInteger(position) || position < 0) {
      throw new Error(`Invalid MP4 stream write position: ${position}`);
    }
    if (data.byteLength === 0) return;

    // Fast path: sequential append
    if (position === totalLength) {
      const copy = new Uint8Array(data.byteLength);
      copy.set(data);
      chunks.push({ start: position, data: copy });
      totalLength += data.byteLength;
      return;
    }

    // Fill gap if writer ever seeks past current EOF
    if (position > totalLength) {
      const gapLen = position - totalLength;
      chunks.push({ start: totalLength, data: new Uint8Array(gapLen) });
      totalLength = position;
      const copy = new Uint8Array(data.byteLength);
      copy.set(data);
      chunks.push({ start: position, data: copy });
      totalLength += data.byteLength;
      return;
    }

    // Random-access patch (e.g. mdat box size update at offset ~32 on finalize)
    let srcOffset = 0;
    let remaining = data.byteLength;
    let curPos = position;

    for (let i = 0; i < chunks.length && remaining > 0; i++) {
      const chunk = chunks[i];
      const chunkEnd = chunk.start + chunk.data.byteLength;
      if (chunkEnd <= curPos) continue;
      if (chunk.start >= curPos + remaining) break;

      const localOffset = curPos - chunk.start;
      const writable = Math.min(remaining, chunk.data.byteLength - localOffset);
      chunk.data.set(data.subarray(srcOffset, srcOffset + writable), localOffset);
      srcOffset += writable;
      curPos += writable;
      remaining -= writable;
    }

    // If patch extends beyond existing EOF, append the trailing bytes
    if (remaining > 0) {
      const tail = new Uint8Array(remaining);
      tail.set(data.subarray(srcOffset));
      chunks.push({ start: curPos, data: tail });
      totalLength += remaining;
    }
  };

  const toBlob = (mimeType = 'video/mp4') =>
    new Blob(
      chunks.map((c) => c.data),
      { type: mimeType }
    );

  const getByteLength = () => totalLength;

  return { write, toBlob, getByteLength };
}

export function isWebCodecsAvailable(): boolean {
  return (
    typeof VideoEncoder !== 'undefined' &&
    typeof AudioEncoder !== 'undefined' &&
    typeof VideoFrame !== 'undefined' &&
    typeof AudioData !== 'undefined'
  );
}

export async function probeWebCodecsMp4Support(
  width: number,
  height: number,
  fps: number,
  videoBitrate: number,
  sourceSampleRate: number,
  sourceChannels: number
): Promise<SupportedCodecs | null> {
  if (!isWebCodecsAvailable()) return null;

  let videoCodec: string | null = null;
  let hardwareAcceleration: HardwareAcceleration = 'no-preference';
  let latencyMode: LatencyMode = 'realtime';
  const accelCandidates: HardwareAcceleration[] = ['prefer-hardware', 'no-preference'];
  const latencyCandidates: LatencyMode[] = ['realtime', 'quality'];

  for (const accel of accelCandidates) {
    for (const lat of latencyCandidates) {
      for (const candidate of H264_PROFILES) {
        try {
          const support = await VideoEncoder.isConfigSupported({
            codec: candidate,
            width,
            height,
            bitrate: videoBitrate,
            bitrateMode: 'variable',
            framerate: fps,
            hardwareAcceleration: accel,
            latencyMode: lat,
          });
          if (support.supported) {
            videoCodec = candidate;
            hardwareAcceleration = accel;
            latencyMode = lat;
            break;
          }
        } catch {
          // Try next H.264 profile / latency mode
        }
      }
      if (videoCodec) break;
    }
    if (videoCodec) break;
  }
  if (!videoCodec) return null;

  const targetChannels = Math.min(2, Math.max(1, sourceChannels));
  const srCandidates = Array.from(new Set([sourceSampleRate, 48000, 44100]));

  // Prefer AAC-LC (mp4a.40.2) for widest player compatibility; fallback to Opus in MP4
  for (const sr of srCandidates) {
    try {
      const support = await AudioEncoder.isConfigSupported({
        codec: 'mp4a.40.2',
        sampleRate: sr,
        numberOfChannels: targetChannels,
        bitrate: 192_000,
      });
      if (support.supported) {
        return {
          videoCodec,
          hardwareAcceleration,
          latencyMode,
          audioCodec: 'aac',
          audioCodecString: 'mp4a.40.2',
          audioSampleRate: sr,
          audioChannels: targetChannels,
        };
      }
    } catch {
      // Try next sample rate
    }
  }

  for (const sr of [48000, sourceSampleRate]) {
    try {
      const support = await AudioEncoder.isConfigSupported({
        codec: 'opus',
        sampleRate: sr,
        numberOfChannels: targetChannels,
        bitrate: 192_000,
      });
      if (support.supported) {
        return {
          videoCodec,
          hardwareAcceleration,
          latencyMode,
          audioCodec: 'opus',
          audioCodecString: 'opus',
          audioSampleRate: sr,
          audioChannels: targetChannels,
        };
      }
    } catch {
      // Try next sample rate
    }
  }

  return null;
}

async function prepareChannelData(
  audioSamples: Float32Array,
  audioBuffer: AudioBuffer | null,
  sourceSampleRate: number,
  targetSampleRate: number,
  targetChannels: number
): Promise<Float32Array[]> {
  const srcChannels = audioBuffer ? audioBuffer.numberOfChannels : 1;
  const srcLength = audioBuffer ? audioBuffer.length : audioSamples.length;
  const srcSr = audioBuffer ? audioBuffer.sampleRate : sourceSampleRate;

  // Fast path: sample rate matches and channel count fits directly
  if (srcSr === targetSampleRate) {
    const out: Float32Array[] = [];
    if (audioBuffer) {
      for (let ch = 0; ch < targetChannels; ch++) {
        const channelIdx = Math.min(ch, srcChannels - 1);
        out.push(audioBuffer.getChannelData(channelIdx));
      }
    } else {
      for (let ch = 0; ch < targetChannels; ch++) {
        out.push(audioSamples);
      }
    }
    return out;
  }

  // Resample cleanly with OfflineAudioContext if sample rate differs
  const targetLen = Math.max(1, Math.round((srcLength / srcSr) * targetSampleRate));
  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;
  if (!OfflineCtx) {
    throw new Error('เบราว์เซอร์ไม่รองรับการปรับ Sample Rate ของเสียง');
  }

  const offline = new OfflineCtx(targetChannels, targetLen, targetSampleRate);
  const srcBuf = offline.createBuffer(targetChannels, srcLength, srcSr);
  if (audioBuffer) {
    for (let ch = 0; ch < targetChannels; ch++) {
      srcBuf.getChannelData(ch).set(audioBuffer.getChannelData(Math.min(ch, srcChannels - 1)));
    }
  } else {
    for (let ch = 0; ch < targetChannels; ch++) {
      srcBuf.getChannelData(ch).set(audioSamples);
    }
  }

  const srcNode = offline.createBufferSource();
  srcNode.buffer = srcBuf;
  srcNode.connect(offline.destination);
  srcNode.start(0);
  const rendered = await offline.startRendering();

  const out: Float32Array[] = [];
  for (let ch = 0; ch < targetChannels; ch++) {
    out.push(rendered.getChannelData(ch));
  }
  return out;
}

const sleepMs = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function waitForEncoderQueue(
  encoder: VideoEncoder | AudioEncoder,
  maxQueueSize: number,
  signal: AbortSignal | undefined,
  getFailure: () => Error | null
): Promise<void> {
  if (encoder.encodeQueueSize <= maxQueueSize) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      encoder.removeEventListener('dequeue', onCheck);
      signal?.removeEventListener('abort', onAbort);
      clearTimeout(fallbackTimer);
    };
    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (err) reject(err);
      else resolve();
    };
    const onAbort = () => finish(new Error('RENDER_ABORTED'));
    const onCheck = () => {
      if (signal?.aborted) {
        finish(new Error('RENDER_ABORTED'));
        return;
      }
      const fail = getFailure();
      if (fail) {
        finish(fail);
        return;
      }
      if (encoder.encodeQueueSize <= maxQueueSize || encoder.state !== 'configured') {
        finish();
      }
    };

    // Event-driven wakeup as soon as hardware/software encoder dequeues a frame
    encoder.addEventListener('dequeue', onCheck);
    signal?.addEventListener('abort', onAbort, { once: true });
    // Safety fallback in case a platform does not emit dequeue timely
    const fallbackTimer = setTimeout(onCheck, 20);
    onCheck();
  });
}

export async function exportVideoWithWebCodecs(
  config: OfflineMp4Config
): Promise<Blob> {
  const {
    width,
    height,
    fps,
    videoBitrate,
    startTimeSec = 0,
    durationSec,
    audioSamples,
    audioBuffer,
    audioSampleRate,
    renderCanvas,
    drawFrameAt,
    onProgress,
    signal,
  } = config;

  const srcChannels = audioBuffer ? audioBuffer.numberOfChannels : 1;
  const srcSr = audioBuffer ? audioBuffer.sampleRate : audioSampleRate;
  const codecs = await probeWebCodecsMp4Support(
    width,
    height,
    fps,
    videoBitrate,
    srcSr,
    srcChannels
  );
  if (!codecs) {
    throw new Error('WEBCODECS_UNSUPPORTED');
  }

  const streamAccumulator = createPatchableStreamAccumulator();
  let streamWriteError: Error | null = null;
  const target = new StreamTarget({
    onData: (data, position) => {
      try {
        streamAccumulator.write(data, position);
      } catch (err) {
        streamWriteError = err instanceof Error ? err : new Error(String(err));
      }
    },
    chunked: true,
    chunkSize: 16 * 1024 * 1024,
  });

  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width,
      height,
      frameRate: fps,
    },
    audio: {
      codec: codecs.audioCodec,
      numberOfChannels: codecs.audioChannels,
      sampleRate: codecs.audioSampleRate,
    },
    // Keep finalization lightweight by writing the MP4 sequentially in bounded chunks.
    fastStart: false,
    firstTimestampBehavior: 'offset',
  });

  let encoderFailure: Error | null = null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      muxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      encoderFailure = err instanceof Error ? err : new Error(String(err));
    },
  });

  const audioEncoder = new AudioEncoder({
    output: (chunk, meta) => {
      muxer.addAudioChunk(chunk, meta);
    },
    error: (err) => {
      encoderFailure = err instanceof Error ? err : new Error(String(err));
    },
  });

  try {
    videoEncoder.configure({
      codec: codecs.videoCodec,
      width,
      height,
      bitrate: videoBitrate,
      bitrateMode: 'variable',
      framerate: fps,
      hardwareAcceleration: codecs.hardwareAcceleration,
      latencyMode: codecs.latencyMode,
    });

    audioEncoder.configure({
      codec: codecs.audioCodecString,
      sampleRate: codecs.audioSampleRate,
      numberOfChannels: codecs.audioChannels,
      bitrate: 192_000,
    });

    // 1. Encode complete audio track cleanly for the exact full target durationSec
    const channelData = await prepareChannelData(
      audioSamples,
      audioBuffer,
      audioSampleRate,
      codecs.audioSampleRate,
      codecs.audioChannels
    );
    const srcLen = channelData[0].length;
    const startSampleOffset = Math.max(0, Math.round(startTimeSec * codecs.audioSampleRate));
    const totalAudioFrames = Math.max(1, Math.round(durationSec * codecs.audioSampleRate));
    const chunkFrames = 4096;

    const reusablePlanarBuffer = new Float32Array(chunkFrames * codecs.audioChannels);

    for (let offset = 0; offset < totalAudioFrames; offset += chunkFrames) {
      if (signal?.aborted) throw new Error('RENDER_ABORTED');
      if (encoderFailure) throw encoderFailure;

      const count = Math.min(chunkFrames, totalAudioFrames - offset);
      const planarBuffer =
        count === chunkFrames
          ? reusablePlanarBuffer
          : new Float32Array(count * codecs.audioChannels);
      for (let ch = 0; ch < codecs.audioChannels; ch++) {
        const chSrc = channelData[ch];
        const dstStart = ch * count;
        for (let i = 0; i < count; i++) {
          planarBuffer[dstStart + i] = chSrc[(startSampleOffset + offset + i) % srcLen];
        }
      }

      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate: codecs.audioSampleRate,
        numberOfChannels: codecs.audioChannels,
        numberOfFrames: count,
        timestamp: Math.round((offset / codecs.audioSampleRate) * 1_000_000),
        data: planarBuffer,
      });

      audioEncoder.encode(audioData);
      audioData.close();

      while (audioEncoder.encodeQueueSize > 32) {
        await waitForEncoderQueue(audioEncoder, 32, signal, () => encoderFailure);
      }
    }

    // 2. Render & encode every video frame deterministically (0 .. totalFrames - 1)
    const totalFrames = Math.max(1, Math.round(durationSec * fps));
    const frameDurationUs = Math.round((1 / fps) * 1_000_000);
    const keyframeInterval = Math.max(1, fps * 2);
    const renderStartMs = performance.now();
    let lastProgressUpdateMs = 0;

    for (let f = 0; f < totalFrames; f++) {
      if (signal?.aborted) throw new Error('RENDER_ABORTED');
      if (encoderFailure) throw encoderFailure;

      const sec = f / fps;
      const frameDraw = drawFrameAt(sec);
      if (frameDraw) await frameDraw;

      const timestampUs = Math.round((f / fps) * 1_000_000);
      const videoFrame = new VideoFrame(renderCanvas, {
        timestamp: timestampUs,
        duration: frameDurationUs,
      });

      videoEncoder.encode(videoFrame, { keyFrame: f % keyframeInterval === 0 });
      videoFrame.close();

      while (videoEncoder.encodeQueueSize > 16) {
        await waitForEncoderQueue(videoEncoder, 16, signal, () => encoderFailure);
      }

      const now = performance.now();
      if (
        f === 0 ||
        f === totalFrames - 1 ||
        now - lastProgressUpdateMs >= 400
      ) {
        lastProgressUpdateMs = now;
        const doneFrames = f + 1;
        const elapsedSec = Math.max(0.05, (now - renderStartMs) / 1000);
        const renderFps = doneFrames / elapsedSec;
        const etaSec = Math.max(0, (totalFrames - doneFrames) / Math.max(1, renderFps));
        const pct = Math.min(97, Math.floor((doneFrames / totalFrames) * 96));
        onProgress(pct, doneFrames, totalFrames, {
          pct,
          currentFrame: doneFrames,
          totalFrames,
          renderFps,
          etaSec,
          hardwareAcceleration: codecs.hardwareAcceleration,
          videoCodec: codecs.videoCodec,
        });
        await sleepMs(0);
      }
    }

    if (encoderFailure) throw encoderFailure;
    onProgress(98, totalFrames, totalFrames);

    await Promise.all([videoEncoder.flush(), audioEncoder.flush()]);
    if (encoderFailure) throw encoderFailure;
    if (signal?.aborted) throw new Error('RENDER_ABORTED');
    onProgress(99, totalFrames, totalFrames);
    await sleepMs(0);

    muxer.finalize();
    if (streamWriteError) throw streamWriteError;

    onProgress(100, totalFrames, totalFrames);

    return streamAccumulator.toBlob('video/mp4');
  } finally {
    try {
      if (videoEncoder.state !== 'closed') videoEncoder.close();
    } catch {
      // ignore close error
    }
    try {
      if (audioEncoder.state !== 'closed') audioEncoder.close();
    } catch {
      // ignore close error
    }
  }
}
