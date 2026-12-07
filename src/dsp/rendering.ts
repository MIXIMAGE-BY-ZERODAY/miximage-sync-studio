/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { MasteringPreset, SampleRate, MasterRenderReport } from "../types";
import {
  measureIntegratedLufs,
  measureShortTermAndLra,
  measureTruePeakDb,
  measureStereoMidSideMetrics,
  computeMultiObjectiveComplianceScore,
  applyLookaheadLimiterWithStats,
  yieldToUi,
} from "./loudness";
// @ts-ignore
import Flac from "libflacjs/dist/libflac.min.js";

/**
 * Converts Decibel values to Linear Gain multiplier
 */
export function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

/**
 * Converts Linear Gain multiplier to Decibel values
 */
export function gainToDb(gain: number): number {
  return 20 * Math.log10(Math.max(gain, 1e-10));
}

/**
 * Encodes an AudioBuffer into a WAV Blob supporting 16-bit, 24-bit, and 32-bit Float bit depths.
 */
export function encodeWAV(
  audioBuffer: AudioBuffer,
  bitDepth: 16 | 24 | 32 = 16,
  onProgress?: (percent: number) => void
): Blob {
  const sampleRate = audioBuffer.sampleRate;
  const numChannels = audioBuffer.numberOfChannels;
  const numSamples = audioBuffer.length;

  const bytesPerSample = bitDepth === 32 ? 4 : bitDepth === 24 ? 3 : 2;
  const formatTag = bitDepth === 32 ? 3 : 1; // 3 = IEEE Float, 1 = PCM integer
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamples * blockAlign;

  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeString(view, 0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(view, 8, "WAVE");
  writeString(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, formatTag, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeString(view, 36, "data");
  view.setUint32(40, dataSize, true);

  const channelData: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channelData.push(audioBuffer.getChannelData(c));
  }

  const reportStep = Math.max(8192, Math.floor(numSamples / 10));

  if (bitDepth === 16) {
    const int16View = new Int16Array(buffer, 44, numSamples * numChannels);
    let ptr = 0;
    const lsb = 1 / 32768; // TPDF dither, ±1 LSB
    for (let i = 0; i < numSamples; i++) {
      if (onProgress && i % reportStep === 0) {
        onProgress(Math.floor((i / numSamples) * 100));
      }
      for (let c = 0; c < numChannels; c++) {
        const raw = channelData[c][i];
        const s = (Number.isFinite(raw) ? raw : 0) + (Math.random() - Math.random()) * lsb;
        const clamped = s < -1 ? -1 : s > 1 ? 1 : s;
        int16View[ptr++] = Math.round(clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff);
      }
    }
  } else if (bitDepth === 24) {
    const uint8View = new Uint8Array(buffer, 44, dataSize);
    let ptr = 0;
    for (let i = 0; i < numSamples; i++) {
      if (onProgress && i % reportStep === 0) {
        onProgress(Math.floor((i / numSamples) * 100));
      }
      for (let c = 0; c < numChannels; c++) {
        const raw = channelData[c][i];
        const s = Number.isFinite(raw) ? raw : 0;
        const clamped = s < -1 ? -1 : s > 1 ? 1 : s;
        const intSample = Math.floor(
          clamped < 0 ? clamped * 0x800000 : clamped * 0x7fffff
        );
        uint8View[ptr++] = intSample & 0xff;
        uint8View[ptr++] = (intSample >> 8) & 0xff;
        uint8View[ptr++] = (intSample >> 16) & 0xff;
      }
    }
  } else if (bitDepth === 32) {
    const float32View = new Float32Array(buffer, 44, numSamples * numChannels);
    let ptr = 0;
    for (let i = 0; i < numSamples; i++) {
      if (onProgress && i % reportStep === 0) {
        onProgress(Math.floor((i / numSamples) * 100));
      }
      for (let c = 0; c < numChannels; c++) {
        const raw = channelData[c][i];
        float32View[ptr++] = Number.isFinite(raw) ? raw : 0;
      }
    }
  }

  if (onProgress) onProgress(100);
  return new Blob([buffer], { type: "audio/wav" });
}

/**
 * Encodes an AudioBuffer into a Lossless FLAC (.flac) Blob with strict timeout protection.
 * Falls back cleanly to 24-bit Lossless WAV if libflac WASM is unavailable on static hosts.
 */
export async function encodeFLAC(
  audioBuffer: AudioBuffer,
  onProgress?: (percent: number) => void
): Promise<Blob> {
  return new Promise((resolve) => {
    let settled = false;
    const finishWithFallback = () => {
      if (settled) return;
      settled = true;
      const wavFallback = encodeWAV(audioBuffer, 24, onProgress);
      resolve(wavFallback);
    };

    const safetyTimer = setTimeout(() => {
      finishWithFallback();
    }, 3500);

    try {
      const initAndEncode = () => {
        if (settled) return;
        clearTimeout(safetyTimer);

        try {
          const sampleRate = audioBuffer.sampleRate;
          const numChannels = audioBuffer.numberOfChannels;
          const numSamples = audioBuffer.length;
          const bps = 16;
          const compressionLevel = 5;

          const encoder = Flac.create_libflac_encoder(
            sampleRate,
            numChannels,
            bps,
            compressionLevel,
            0
          );
          if (!encoder) {
            finishWithFallback();
            return;
          }

          const flacChunks: Uint8Array[] = [];
          Flac.init_encoder_stream(encoder, (buffer: Uint8Array) => {
            flacChunks.push(new Uint8Array(buffer));
          });

          const channelData: Float32Array[] = [];
          for (let c = 0; c < numChannels; c++) {
            channelData.push(audioBuffer.getChannelData(c));
          }

          const chunkSize = 65536;
          let sampleIndex = 0;

          const processNextChunk = () => {
            if (settled) return;
            try {
              const end = Math.min(sampleIndex + chunkSize, numSamples);
              const currentChunkLength = end - sampleIndex;

              const interleaved = new Int32Array(currentChunkLength * numChannels);
              let ptr = 0;
              for (let i = sampleIndex; i < end; i++) {
                for (let c = 0; c < numChannels; c++) {
                  const sample = channelData[c][i];
                  const clamped = sample < -1 ? -1 : sample > 1 ? 1 : sample;
                  interleaved[ptr++] = Math.floor(
                    clamped < 0 ? clamped * 32768 : clamped * 32767
                  );
                }
              }

              Flac.FLAC__stream_encoder_process_interleaved(
                encoder,
                interleaved,
                currentChunkLength
              );
              sampleIndex = end;

              if (onProgress) {
                onProgress(Math.floor((sampleIndex / numSamples) * 100));
              }

              if (sampleIndex < numSamples) {
                setTimeout(processNextChunk, 0);
              } else {
                Flac.FLAC__stream_encoder_finish(encoder);
                Flac.FLAC__stream_encoder_delete(encoder);
                settled = true;
                if (onProgress) onProgress(100);
                if (flacChunks.length > 0) {
                  resolve(new Blob(flacChunks, { type: "audio/flac" }));
                } else {
                  resolve(encodeWAV(audioBuffer, 24));
                }
              }
            } catch {
              finishWithFallback();
            }
          };

          processNextChunk();
        } catch {
          finishWithFallback();
        }
      };

      if (Flac && typeof Flac.isReady === "function" && Flac.isReady()) {
        initAndEncode();
      } else if (Flac && typeof Flac.on === "function") {
        Flac.on("ready", () => {
          initAndEncode();
        });
      } else {
        finishWithFallback();
      }
    } catch {
      finishWithFallback();
    }
  });
}

function writeString(view: DataView, offset: number, string: string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}

/**
 * Renders the input AudioBuffer through the Mastering DSP pipeline using OfflineAudioContext.
 * Chain: Source -> Pre-EQ Headroom Staging -> EQ (HPF, LSF, Mid Peak, HSF) -> Bus Glue Compressor -> Makeup Gain
 *        -> Iterative ITU-R BS.1770-5 Loudness Convergence (±0.15 LU) + 8x Oversampled True-Peak Limiter
 *        with Section 4.2 / 5.3 P99 Gain-Reduction Feasibility Constraint.
 */
export async function renderMasteredAudio(
  originalBuffer: AudioBuffer,
  preset: MasteringPreset,
  onProgress?: (progress: number) => void,
  targetSampleRate: SampleRate = 48000,
  options?: {
    strictStandard?: boolean;
    targetLufs?: number;
    targetTruePeak?: number;
  }
): Promise<AudioBuffer> {
  const sampleRate = targetSampleRate || preset.sampleRate || 48000;
  const numChannels = originalBuffer.numberOfChannels;
  const targetLength = Math.max(1, Math.ceil(originalBuffer.duration * sampleRate));

  onProgress?.(10);

  const offlineContext = new OfflineAudioContext(numChannels, targetLength, sampleRate);
  const source = offlineContext.createBufferSource();
  source.buffer = originalBuffer;

  // Measure original peak to set conservative pre-EQ headroom
  let originalPeak = 0;
  for (let c = 0; c < numChannels; c++) {
    const data = originalBuffer.getChannelData(c);
    const step = Math.max(1, Math.floor(data.length / 50000));
    for (let i = 0; i < data.length; i += step) {
      const s = data[i];
      if (!Number.isFinite(s)) continue;
      const absVal = Math.abs(s);
      if (absVal > originalPeak) originalPeak = absVal;
    }
  }

  const inputGain = offlineContext.createGain();
  let stagingGainDb = 0;
  if (originalPeak > 0) {
    const currentPeakDb = gainToDb(originalPeak);
    stagingGainDb = Math.max(-2.5, Math.min(3.0, -2.0 - currentPeakDb));
  }
  const totalInputGainDb = stagingGainDb + (preset.inputGain || 0);
  inputGain.gain.setValueAtTime(dbToGain(totalInputGainDb), 0);

  // 3. EQ - Low Cut Filter (Sub-bass rumble removal)
  const lowCut = offlineContext.createBiquadFilter();
  lowCut.type = "highpass";
  lowCut.frequency.setValueAtTime(
    Math.max(18, Math.min(120, preset.eq?.lowCut?.frequency || 30)),
    0
  );
  lowCut.Q.setValueAtTime(preset.eq?.lowCut?.Q || 0.707, 0);

  // 4. EQ - Low Shelf Filter (Bass warmth & punch)
  const lowShelf = offlineContext.createBiquadFilter();
  lowShelf.type = "lowshelf";
  lowShelf.frequency.setValueAtTime(preset.eq?.lowShelf?.frequency || 85, 0);
  lowShelf.Q.setValueAtTime(preset.eq?.lowShelf?.Q || 0.707, 0);
  lowShelf.gain.setValueAtTime(preset.eq?.lowShelf?.gain ?? 1.0, 0);

  // 5. EQ - Mid Peak Filter (Vocal presence & body / De-Mud)
  const midPeak = offlineContext.createBiquadFilter();
  midPeak.type = "peaking";
  midPeak.frequency.setValueAtTime(preset.eq?.midPeak?.frequency || 1800, 0);
  midPeak.Q.setValueAtTime(preset.eq?.midPeak?.Q || 1.0, 0);
  midPeak.gain.setValueAtTime(preset.eq?.midPeak?.gain ?? 0.5, 0);

  // 6. EQ - High Shelf Filter (Air & harmonic sheen)
  const highShelf = offlineContext.createBiquadFilter();
  highShelf.type = "highshelf";
  highShelf.frequency.setValueAtTime(preset.eq?.highShelf?.frequency || 10000, 0);
  highShelf.Q.setValueAtTime(preset.eq?.highShelf?.Q || 0.707, 0);
  highShelf.gain.setValueAtTime(preset.eq?.highShelf?.gain ?? 1.2, 0);

  // 7. Dynamics Bus Compressor (Glue)
  const compressor = offlineContext.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(preset.compressor?.threshold ?? -14, 0);
  compressor.knee.setValueAtTime(preset.compressor?.knee ?? 6, 0);
  compressor.ratio.setValueAtTime(preset.compressor?.ratio ?? 1.8, 0);
  compressor.attack.setValueAtTime(preset.compressor?.attack ?? 0.03, 0);
  compressor.release.setValueAtTime(preset.compressor?.release ?? 0.12, 0);

  // 8. Makeup Gain Node
  const makeupGain = offlineContext.createGain();
  makeupGain.gain.setValueAtTime(dbToGain(preset.makeupGain ?? 1.6), 0);

  source.connect(inputGain);
  inputGain.connect(lowCut);
  lowCut.connect(lowShelf);
  lowShelf.connect(midPeak);
  midPeak.connect(highShelf);
  highShelf.connect(compressor);
  compressor.connect(makeupGain);
  makeupGain.connect(offlineContext.destination);

  source.start(0);

  onProgress?.(25);
  const masteredBuffer = await offlineContext.startRendering();
  onProgress?.(50);
  await yieldToUi();

  // 9. Platform Loudness Targeting (ITU-R BS.1770-5) + 8x Oversampled True-Peak Limiter
  const requestedTargetLufs = clampNum(options?.targetLufs ?? preset.targetLufs ?? -14, -24, -6);
  let effectiveTargetLufs = requestedTargetLufs;
  const targetTp = clampNum(options?.targetTruePeak ?? preset.targetTruePeak ?? preset.limiter?.ceiling ?? -1.0, -3, -0.1);
  const limiterRelease = clampNum(preset.limiter?.release ?? 0.09, 0.03, 0.4);
  const isStrict = options?.strictStandard ?? false;

  const inputChannels: Float32Array[] = [];
  for (let c = 0; c < originalBuffer.numberOfChannels; c++) {
    inputChannels.push(originalBuffer.getChannelData(c));
  }
  const inputLufs = measureIntegratedLufs(inputChannels, originalBuffer.sampleRate);
  const inputTp = measureTruePeakDb(inputChannels);

  const out: Float32Array[] = [];
  const pre: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    const d = masteredBuffer.getChannelData(c);
    out.push(d);
    pre.push(new Float32Array(d)); // untouched copy of the processed chain for iterations
  }

  const chainLufs = measureIntegratedLufs(pre, sampleRate);
  onProgress?.(58);
  await yieldToUi();

  let gainDb = Number.isFinite(chainLufs) ? effectiveTargetLufs - chainLufs : 0;
  gainDb = clampNum(gainDb, -30, 24);

  // Sample-domain ceiling sits slightly below the 8x dBTP target to leave headroom for inter-sample overs
  let sampleCeilingDb = targetTp - 0.25;
  let outLufs = chainLufs;
  let outTp = -Infinity;
  let maxGr = 0;
  let p99Gr = 0;
  let medianGr = 0;
  let targetRelaxedDb = 0;

  // Section 4.2: Maximum allowable P99 Gain Reduction before relaxing LUFS target (only when non-strict)
  const maxAllowedP99Gr = preset.platform === "club" ? 4.2 : 2.2;
  const maxIter = isStrict ? 10 : 6;

  for (let iter = 0; iter < maxIter; iter++) {
    const g = dbToGain(gainDb);
    for (let c = 0; c < numChannels; c++) {
      const src = pre[c];
      const dst = out[c];
      for (let i = 0; i < dst.length; i++) dst[i] = src[i] * g;
    }

    const limStats = applyLookaheadLimiterWithStats(
      out,
      sampleRate,
      dbToGain(sampleCeilingDb),
      limiterRelease
    );
    maxGr = limStats.maxGrDb;
    p99Gr = limStats.p99GrDb;
    medianGr = limStats.medianGrDb;
    outTp = measureTruePeakDb(out);

    // Inter-sample overs still above the 8x dBTP target: tighten sample ceiling and re-run
    if (outTp > targetTp + 0.02) {
      sampleCeilingDb -= (outTp - targetTp) + 0.04;
      onProgress?.(60 + iter * 3);
      await yieldToUi();
      continue;
    }

    outLufs = measureIntegratedLufs(out, sampleRate);
    onProgress?.(60 + iter * 3);
    await yieldToUi();

    if (!Number.isFinite(outLufs)) break;

    // Only relax target if strictStandard is NOT enabled
    if (!isStrict && p99Gr > maxAllowedP99Gr && targetRelaxedDb < 1.5) {
      const relaxStep = Math.min(1.5 - targetRelaxedDb, (p99Gr - maxAllowedP99Gr) * 0.65);
      targetRelaxedDb += relaxStep;
      effectiveTargetLufs = requestedTargetLufs - targetRelaxedDb;
    }

    const err = effectiveTargetLufs - outLufs;
    // Strict compliance pass criterion: |L_K - L_I*| <= 0.08 LU when strict, 0.15 LU otherwise
    const passThreshold = isStrict ? 0.08 : 0.15;
    if (Math.abs(err) <= passThreshold) break;
    if (err > 0 && maxGr > 11.5) break;
    gainDb = clampNum(gainDb + err, -30, 24);
  }

  // Final 8x True-Peak guarantee: ensure output never exceeds target dBTP
  if (outTp > targetTp) {
    const safetyCeiling = dbToGain(targetTp - Math.max(0.04, outTp - targetTp) - 0.06);
    const extraStats = applyLookaheadLimiterWithStats(
      out,
      sampleRate,
      safetyCeiling,
      limiterRelease
    );
    maxGr = Math.max(maxGr, extraStats.maxGrDb);
    p99Gr = Math.max(p99Gr, extraStats.p99GrDb);
    medianGr = Math.max(medianGr, extraStats.medianGrDb);
    outTp = measureTruePeakDb(out);
  }

  // Measure final BS.1770-5 Integrated LUFS, 3s Short-Term Loudness, and EBU Tech 3342 LRA
  const finalLoudness = measureShortTermAndLra(out, sampleRate);
  outLufs = finalLoudness.integratedLufs;
  const safeOutLufs = Number.isFinite(outLufs) ? outLufs : -70;
  const safeOutTp = Number.isFinite(outTp) ? outTp : -70;

  // Section 5.2 & 7.1: Stereo Mid/Side energy preservation & Multi-Objective Score J(theta)
  const inMs = measureStereoMidSideMetrics(inputChannels, 32);
  const outMs = measureStereoMidSideMetrics(out, 32);
  const sideEnergyDeltaDb = Number(
    Math.abs((outMs.midSideRatioDb || 0) - (inMs.midSideRatioDb || 0)).toFixed(2)
  );
  const multiObjectiveScore = computeMultiObjectiveComplianceScore({
    outputLufs: safeOutLufs,
    targetLufs: effectiveTargetLufs,
    outputTruePeakDb: safeOutTp,
    targetTruePeakDb: targetTp,
    outputLra: finalLoudness.lra,
    p99GrDb: p99Gr,
    maxAllowedP99GrDb: maxAllowedP99Gr,
    sideEnergyDeltaDb,
  });

  lastRenderReport = {
    platform: preset.platform,
    targetLufs: effectiveTargetLufs,
    targetTruePeak: targetTp,
    inputLufs: Number.isFinite(inputLufs) ? inputLufs : -70,
    inputTruePeak: Number.isFinite(inputTp) ? inputTp : -70,
    outputLufs: safeOutLufs,
    outputTruePeak: safeOutTp,
    limiterMaxGrDb: maxGr,
    limiterP99GrDb: p99Gr,
    limiterMedianGrDb: medianGr,
    outputLra: finalLoudness.lra,
    outputShortTermSdLu: finalLoudness.shortTermSdLu,
    outputMaxShortTermLufs: Number.isFinite(finalLoudness.maxShortTermLufs)
      ? finalLoudness.maxShortTermLufs
      : safeOutLufs + 2.0,
    outputPlrDb: safeOutTp - safeOutLufs,
    sideEnergyDeltaDb,
    multiObjectiveScore,
    targetRelaxedDb: targetRelaxedDb > 0.05 ? Number(targetRelaxedDb.toFixed(2)) : 0,
    normalizationGainDb: gainDb,
  };

  // Guaranteed write of finalized PCM data to a clean AudioBuffer so encodeWAV encodes real tuned audio!
  let resultBuffer: AudioBuffer = masteredBuffer;
  const AudioCtx = typeof window !== "undefined"
    ? (window.AudioContext || (window as any).webkitAudioContext)
    : null;
  if (AudioCtx) {
    try {
      const ctx = new AudioCtx();
      resultBuffer = ctx.createBuffer(numChannels, targetLength, sampleRate);
      for (let c = 0; c < numChannels; c++) {
        resultBuffer.copyToChannel(out[c], c);
      }
      ctx.close();
    } catch {
      for (let c = 0; c < numChannels; c++) {
        if (typeof masteredBuffer.copyToChannel === "function") {
          masteredBuffer.copyToChannel(out[c], c);
        }
      }
      resultBuffer = masteredBuffer;
    }
  } else {
    for (let c = 0; c < numChannels; c++) {
      if (typeof masteredBuffer.copyToChannel === "function") {
        masteredBuffer.copyToChannel(out[c], c);
      }
    }
  }

  onProgress?.(100);
  return resultBuffer;
}

const clampNum = (v: number, min: number, max: number) =>
  Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : min;

let lastRenderReport: MasterRenderReport | null = null;

/** Measured loudness report of the most recent renderMasteredAudio() call */
export function getLastRenderReport(): MasterRenderReport | null {
  return lastRenderReport;
}

/** Human readable one-liner (Thai) for logs / UI (ITU-R BS.1770-5, EBU Tech 3342 LRA & 8x dBTP) */
export function formatRenderReport(r: MasterRenderReport | null): string {
  if (!r) return "";
  const ok =
    Math.abs(r.outputLufs - r.targetLufs) <= 0.35 &&
    r.outputTruePeak <= r.targetTruePeak + 0.08;
  const lraPart = typeof r.outputLra === "number" ? ` • LRA ${r.outputLra.toFixed(1)} LU` : "";
  const p99Part =
    typeof r.limiterP99GrDb === "number"
      ? ` • Limiter P99 GR ${r.limiterP99GrDb.toFixed(1)} dB (Max ${r.limiterMaxGrDb.toFixed(1)} dB)`
      : ` • Limiter GR สูงสุด ${r.limiterMaxGrDb.toFixed(1)} dB`;
  const scorePart =
    typeof r.multiObjectiveScore === "number" ? ` • J(θ) Score ${r.multiObjectiveScore}%` : "";
  return `${ok ? "✅" : "⚠️"} วัดผลจริง (BS.1770-5 / 8x dBTP): ${r.outputLufs.toFixed(1)} LUFS / ${r.outputTruePeak.toFixed(2)} dBTP (เป้า ${r.targetLufs.toFixed(1)} LUFS / ${r.targetTruePeak.toFixed(1)} dBTP)${lraPart} • ต้นฉบับ ${r.inputLufs.toFixed(1)} LUFS${p99Part}${scorePart}`;
}
